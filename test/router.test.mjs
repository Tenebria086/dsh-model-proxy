import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { getGlobalDispatcher } from 'undici'
import { ProxyRouter } from '../src/router.js'

function listen(server) {
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)))
}

function trackingServer(hits, name) {
  return http.createServer((request, response) => {
    hits.push({ name, url: request.url })
    response.end(`${name}:${request.url}`)
  })
}

test('routes concurrent requests per async context, keeps fallback, and restores dispatcher', async () => {
  const hits = []
  const serverA = trackingServer(hits, 'a')
  const serverB = trackingServer(hits, 'b')
  const serverDirect = trackingServer(hits, 'direct')
  const [portA, portB] = await Promise.all([listen(serverA), listen(serverB)])
  const portDirect = await listen(serverDirect)

  const router = new ProxyRouter()
  const previous = getGlobalDispatcher()
  router.install()
  const agentA = router.agentFor({ mode: 'proxy', proxyUrl: `http://127.0.0.1:${portA}` })
  const agentB = router.agentFor({ mode: 'proxy', proxyUrl: `http://127.0.0.1:${portB}` })
  try {
    assert.notEqual(getGlobalDispatcher(), previous)

    const [textA, textB] = await Promise.all([
      router.runWithAgent(agentA, () => fetch('http://example.invalid/a').then(response => response.text())),
      router.runWithAgent(agentB, () => fetch('http://example.invalid/b').then(response => response.text())),
    ])
    assert.equal(textA, 'a:http://example.invalid/a')
    assert.equal(textB, 'b:http://example.invalid/b')

    const fallback = await fetch(`http://127.0.0.1:${portDirect}/direct`).then(response => response.text())
    assert.equal(fallback, 'direct:/direct')
  } finally {
    await router.uninstall()
  }
  assert.equal(getGlobalDispatcher(), previous)
  assert.deepEqual(hits.map(hit => hit.name).sort(), ['a', 'b', 'direct'])

  await Promise.all([
    new Promise(resolve => serverA.close(resolve)),
    new Promise(resolve => serverB.close(resolve)),
    new Promise(resolve => serverDirect.close(resolve)),
  ])
})

test('wrapped lazy async generator keeps the selected agent during iteration', async () => {
  const hits = []
  const server = trackingServer(hits, 'proxy')
  const port = await listen(server)
  const router = new ProxyRouter()
  router.install()
  const agent = router.agentFor({ mode: 'proxy', proxyUrl: `http://127.0.0.1:${port}` })
  try {
    async function* lazyStream() {
      const response = await fetch('http://example.invalid/lazy')
      yield await response.text()
    }
    const stream = router.wrapIterable(router.runWithAgent(agent, () => lazyStream()), agent)
    let seen
    for await (const chunk of stream) seen = chunk
    assert.equal(seen, 'proxy:http://example.invalid/lazy')
    assert.deepEqual(hits, [{ name: 'proxy', url: 'http://example.invalid/lazy' }])
  } finally {
    await router.uninstall()
    await new Promise(resolve => server.close(resolve))
  }
})

test('direct rule agent bypasses the outer proxy store', async () => {
  const hits = []
  const serverA = trackingServer(hits, 'a')
  const serverDirect = trackingServer(hits, 'direct')
  const [portA, portDirect] = await Promise.all([listen(serverA), listen(serverDirect)])
  const router = new ProxyRouter()
  router.install()
  const agentA = router.agentFor({ mode: 'proxy', proxyUrl: `http://127.0.0.1:${portA}` })
  const direct = router.agentFor({ mode: 'direct' })
  try {
    // Inside a proxy store, a nested direct context overrides the outer agent.
    const inside = await router.runWithAgent(agentA, () => fetch(`http://example.invalid/in`).then(response => response.text()))
    assert.equal(inside, 'a:http://example.invalid/in')
    const nested = await router.runWithAgent(agentA, () => router.runWithAgent(direct, () => fetch(`http://127.0.0.1:${portDirect}/out`).then(response => response.text())))
    assert.equal(nested, 'direct:/out')
    const after = await router.runWithAgent(agentA, () => fetch('http://example.invalid/after').then(response => response.text()))
    assert.equal(after, 'a:http://example.invalid/after')
  } finally {
    await router.uninstall()
  }
  await Promise.all([
    new Promise(resolve => serverA.close(resolve)),
    new Promise(resolve => serverDirect.close(resolve)),
  ])
})

test('retains only agents still referenced by compiled rules', async t => {
  const router = new ProxyRouter()
  router.install()
  t.after(() => router.uninstall())
  const proxyA = { mode: 'proxy', proxyUrl: 'http://127.0.0.1:8001' }
  const proxyB = { mode: 'proxy', proxyUrl: 'http://127.0.0.1:8002' }
  const direct = { mode: 'direct' }
  const agentA = router.agentFor(proxyA)
  const agentB = router.agentFor(proxyB)
  const directAgent = router.agentFor(direct)

  router.retainRules([proxyB, { ...proxyB }])
  assert.equal(agentA.closed, true)
  assert.equal(directAgent.closed, true)
  assert.equal(router.agentFor(proxyB), agentB)
  assert.equal(agentB.closed, false)

  router.retainRules([proxyA])
  assert.equal(agentB.closed, true)
  assert.notEqual(router.agentFor(proxyA), agentA)
})

test('retiring a proxy keeps concurrent started streams alive until both finish', async t => {
  const router = new ProxyRouter()
  router.install()
  t.after(() => router.uninstall())
  const rule = { mode: 'proxy', proxyUrl: 'http://127.0.0.1:8001' }
  const agent = router.agentFor(rule)
  const gate = Promise.withResolvers()

  async function* stream() {
    await gate.promise
    yield router.currentRule()
  }

  const first = router.wrapIterable(stream(), agent)[Symbol.asyncIterator]()
  const second = router.wrapIterable(stream(), agent)[Symbol.asyncIterator]()
  const results = Promise.all([first.next(), second.next()])
  t.after(() => Promise.allSettled([results]))
  gate.resolve()
  router.retainRules([])
  assert.equal(agent.closed, false)
  assert.deepEqual(await results, [
    { done: false, value: rule },
    { done: false, value: rule },
  ])

  assert.equal((await first.next()).done, true)
  assert.equal(agent.closed, false)
  assert.equal((await second.return()).done, true)
  assert.equal(agent.closed, true)
})

test('an unstarted iterator releases its pool and can later use its original route', async t => {
  const hits = []
  const server = trackingServer(hits, 'old proxy')
  const port = await listen(server)
  const router = new ProxyRouter()
  router.install()
  t.after(async () => {
    await router.uninstall()
    await new Promise(resolve => server.close(resolve))
  })
  const rule = { mode: 'proxy', proxyUrl: `http://127.0.0.1:${port}` }
  const agent = router.agentFor(rule)

  async function* stream() {
    const response = await fetch('http://example.invalid/lazy')
    yield await response.text()
  }

  const iterator = router.wrapIterable(stream(), agent)[Symbol.asyncIterator]()
  router.retainRules([])
  assert.equal(agent.closed, true)
  assert.deepEqual(await iterator.next(), { done: false, value: 'old proxy:http://example.invalid/lazy' })
  assert.equal((await iterator.next()).done, true)
  assert.deepEqual(hits, [{ name: 'old proxy', url: 'http://example.invalid/lazy' }])
})

test('retired agents are released when iterator operations throw or reject', async t => {
  const router = new ProxyRouter()
  router.install()
  t.after(() => router.uninstall())

  async function* stream() {
    yield 'started'
    throw new Error('iterator failure')
  }

  for (const terminate of [iterator => iterator.next(), iterator => iterator.throw(new Error('caller failure'))]) {
    const agent = router.agentFor({ mode: 'direct' })
    const iterator = router.wrapIterable(stream(), agent)[Symbol.asyncIterator]()
    await iterator.next()
    router.retainRules([])
    assert.equal(agent.closed, false)
    await assert.rejects(terminate(iterator), /failure/)
    assert.equal(agent.closed, true)
  }

  const agent = router.agentFor({ mode: 'direct' })
  const iterable = {
    [Symbol.asyncIterator]() {
      throw new Error('factory failure')
    },
  }
  assert.throws(() => router.wrapIterable(iterable, agent)[Symbol.asyncIterator](), /factory failure/)
  router.retainRules([])
  assert.equal(agent.closed, true)
})

test('return retires an iterator without a return method after its pending work finishes', async t => {
  const router = new ProxyRouter()
  router.install()
  t.after(() => router.uninstall())
  const agent = router.agentFor({ mode: 'direct' })
  const gate = Promise.withResolvers()
  const iterable = {
    [Symbol.asyncIterator]() {
      return { next: () => gate.promise }
    },
  }
  const iterator = router.wrapIterable(iterable, agent)[Symbol.asyncIterator]()
  const pending = iterator.next()
  t.after(() => gate.resolve({ done: false, value: 'finished' }))
  router.retainRules([])

  assert.deepEqual(await iterator.return(), { done: true, value: undefined })
  assert.equal(agent.closed, false)
  gate.resolve({ done: false, value: 'finished' })
  await pending
  assert.equal(agent.closed, true)
})

test('undefined clears the outer route in eager and lazy work', async t => {
  const router = new ProxyRouter()
  router.install()
  t.after(() => router.uninstall())
  const rule = { mode: 'proxy', proxyUrl: 'http://127.0.0.1:8001' }
  const agent = router.agentFor(rule)

  async function* stream() {
    yield router.currentRule()
  }

  await router.runWithAgent(agent, async () => {
    assert.deepEqual(router.currentRule(), rule)
    assert.equal(router.runWithAgent(undefined, () => router.currentRule()), undefined)
    const iterator = router.wrapIterable(stream(), undefined)[Symbol.asyncIterator]()
    assert.deepEqual(await iterator.next(), { done: false, value: undefined })
    assert.deepEqual(router.currentRule(), rule)
  })
})

test('uninstall blocks old stream work and restores the previous dispatcher', async t => {
  const hits = []
  const server = trackingServer(hits, 'default')
  const port = await listen(server)
  const previous = getGlobalDispatcher()
  const router = new ProxyRouter()
  router.install()
  const gate = Promise.withResolvers()
  const agent = router.agentFor({ mode: 'proxy', proxyUrl: 'http://127.0.0.1:8001' })

  async function* stream() {
    await gate.promise
    yield await fetch(`http://127.0.0.1:${port}/old-stream`)
  }

  const pendingIterator = router.wrapIterable(stream(), agent)[Symbol.asyncIterator]()
  const lazyIterator = router.wrapIterable(stream(), agent)[Symbol.asyncIterator]()
  const pending = pendingIterator.next()
  t.after(async () => {
    gate.resolve()
    await Promise.allSettled([pending, router.uninstall()])
    await new Promise(resolve => server.close(resolve))
  })

  assert.equal(router.isActive(), true)
  await router.uninstall()
  assert.equal(router.isActive(), false)
  const newer = new ProxyRouter()
  newer.install()
  t.after(() => newer.uninstall())
  try {
    gate.resolve()
    await assert.rejects(pending, error => /no longer active/.test(error.cause?.message))
    await assert.rejects(lazyIterator.next(), /no longer active/)
    assert.deepEqual(hits, [])
  } finally {
    await newer.uninstall()
  }
  assert.equal(getGlobalDispatcher(), previous)
})
