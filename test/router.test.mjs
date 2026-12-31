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
  assert.deepEqual(hits.map(hit => hit.name), ['a', 'b', 'direct'])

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
