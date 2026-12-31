import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { once } from 'node:events'
import { apply, Config } from '../index.js'

const owner = { principal: { kind: 'owner' } }
const initial = [
  { match: 'openrouter/anthropic/claude-?', mode: 'direct' },
  { match: 'OpenRouter', host: '::1', port: 8001 },
  { match: 'invalid', host: 'bad/host', port: 1234 },
]

function mount(t, { llm, rules = initial } = {}) {
  const handlers = new Map()
  const cleanups = []
  let rpc
  const ctx = {
    logger: () => ({ warn() {} }),
    effect: fn => { cleanups.push(fn()) },
    get: name => name === 'llm' ? llm : undefined,
    inject(names, setup) {
      if (names.includes('connection')) setup(ctx)
    },
    connection: { rpc: { handle(channel, callback) {
      assert.equal(channel, '/model-proxy')
      rpc = callback
    } } },
    on: (name, callback) => handlers.set(name, callback),
  }
  apply(ctx, Config({ rules }))
  async function dispose() {
    while (cleanups.length) await cleanups.pop()?.()
  }
  t.after(dispose)
  const call = (method, payload = {}, peer = owner, signal = new AbortController().signal) =>
    rpc(method, payload, signal, peer)
  async function value(method, payload) {
    const result = await call(method, payload)
    assert.equal(result.ok, true, result.error?.message)
    return result.value
  }
  const stream = (provider, model, next, extra = {}) =>
    handlers.get('llm/stream')({ provider, model, ...extra }, next)
  return { call, value, stream, dispose }
}

test('only the owner can run diagnostics, and unknown methods and invalid payloads fail safely', async t => {
  const { call } = mount(t)
  for (const method of ['catalog', 'preview', 'probe', 'logs', 'clear']) {
    for (const peer of [{ principal: { kind: 'guest' } }, {}]) {
      const denied = await call(method, {}, peer)
      assert.equal(denied.ok, false)
      assert.equal(denied.error.code, 'model-proxy/forbidden')
    }
  }
  for (const [method, payload] of [
    ['not-a-method', {}], ['constructor', {}], ['logs', null],
    ['probe', { host: 'http://hidden-input', port: 80 }], ['probe', { host: 'localhost', port: '1e3' }],
    ['preview', { provider: 'p', model: 'm', rules: 'bad' }],
    ['preview', { provider: 'p', model: {}, rules: [] }],
  ]) {
    const response = await call(method, payload)
    assert.equal(response.ok, false)
    assert.doesNotMatch(JSON.stringify(response), /hidden-input/)
  }
})

test('catalog uses registered provider IDs and model IDs, isolates failures and drops unrelated metadata', async t => {
  const llm = {
    listProviders: () => [
      { id: 'alias', name: 'Display', apiKey: 'hidden-input' },
      { id: 'broken', name: 'Broken' },
      { id: 'empty', name: 'Empty' },
    ],
    async listModels(provider) {
      if (provider === 'broken') throw new Error('hidden-input')
      if (provider === 'empty') return []
      return [{ id: 'a/b', name: 'Pretty', description: 'hidden-input' }, { id: 'a/b', name: 'Other' }]
    },
  }
  const { value } = mount(t, { llm })
  assert.deepEqual(await value('catalog'), {
    providers: [
      { id: 'alias', name: 'Display', models: [{ id: 'a/b', name: 'Pretty' }], unavailable: false },
      { id: 'broken', name: 'Broken', models: [], unavailable: true },
      { id: 'empty', name: 'Empty', models: [], unavailable: false },
    ],
    truncated: false,
  })
  llm.listProviders = () => []
  assert.deepEqual((await value('catalog')).providers, [])
})

test('catalog cancellation does not wait for a stalled adapter or affect later refreshes', { timeout: 1500 }, async t => {
  const slow = Promise.withResolvers()
  const llm = {
    listProviders: () => [{ id: 'slow', name: 'Slow' }],
    listModels: () => slow.promise,
  }
  const { call, value } = mount(t, { llm })
  const ctrl = new AbortController()
  const pending = call('catalog', {}, owner, ctrl.signal)
  ctrl.abort()
  assert.equal((await pending).error.code, 'model-proxy/cancelled')
  slow.resolve([{ id: 'late' }])
  llm.listModels = () => [{ id: 'fresh', name: 'Fresh' }]
  assert.deepEqual((await value('catalog')).providers[0].models, [{ id: 'fresh', name: 'Fresh' }])
})

test('preview shares live priority, wildcard, case, IPv6, strict and fallback decisions without sending a request', async t => {
  const { value } = mount(t)
  const check = (provider, model) => value('preview', { provider, model })
  assert.deepEqual(await check('OPENROUTER', 'anthropic/claude-a'), {
    mode: 'direct', index: 0, match: initial[0].match, proxyUrl: null,
  })
  assert.deepEqual(await check('openrouter', 'anthropic/Claude-a'), {
    mode: 'proxy', index: 1, match: 'OpenRouter', proxyUrl: 'http://[::1]:8001',
  })
  assert.deepEqual(await check('other', 'm'), { mode: 'default', index: null, match: null, proxyUrl: null })
  assert.equal((await check('invalid', 'm')).mode, 'blocked')
  assert.equal((await check('openrouter', 'anthropic/claude-a ')).mode, 'proxy')
  assert.deepEqual((await value('logs')).entries, [])
})

test('draft preview cannot mutate active routing or silently convert invalid ports', async t => {
  const { value } = mount(t)
  const req = { provider: 'openrouter', model: 'other' }
  const preview = port => value('preview', { ...req, rules: [{ match: '*', mode: 'proxy', host: '127.0.0.1', port }] })
  assert.equal((await preview('7890')).proxyUrl, 'http://127.0.0.1:7890')
  for (const port of ['1e3', '-1', '1.2', '0', '65536', '']) assert.equal((await preview(port)).mode, 'blocked')
  assert.equal((await value('preview', { ...req, rules: [] })).mode, 'default')
  assert.equal((await value('preview', req)).index, 1)
})

test('history tracks lazy, nested, failed and cancelled streams without retaining request or response content', async t => {
  const { stream, value } = mount(t)
  const secret = 'hidden-input'
  const history = async () => (await value('logs')).entries
  const outer = stream('openrouter', 'm', async function* () {
    yield { type: 'text', text: secret }
    yield* stream('other', 'nested', async function* () { yield { type: 'finish', reason: { kind: 'stop' } } })
  }, { messages: [{ content: secret }], sessionId: secret, headers: { Authorization: secret } })
  const iterator = outer[Symbol.asyncIterator]()
  assert.equal((await iterator.next()).value.text, secret)
  const [pending] = await history()
  assert.equal(pending.status, 'pending')
  assert.equal(pending.durationMs, null)
  assert.equal(pending.proxyUrl, 'http://[::1]:8001')
  assert.equal(pending.index, 1)
  assert.equal(pending.match, 'OpenRouter')
  await iterator.next()
  await iterator.next()
  assert.equal(pending.status, 'pending')
  assert.deepEqual((await history()).map(row => [row.mode, row.status]), [['default', 'success'], ['proxy', 'success']])

  const finish = kind => async function* () { yield { type: 'finish', reason: { kind, failure: { message: secret } } } }
  await Array.fromAsync(stream('openrouter', 'anthropic/claude-2', finish('error')))
  await Array.fromAsync(stream('other', 'cancel', finish('aborted')))
  await Array.fromAsync(stream('invalid', 'blocked', () => assert.fail('unexpected adapter')))
  assert.throws(() => stream('other', 'sync', () => { throw new Error(secret) }), /hidden-input/)
  await assert.rejects(Array.fromAsync(stream('other', 'async', async function* () { throw new Error(secret) })), /hidden-input/)
  const cancelled = stream('other', 'early', async function* () { yield 'first'; yield 'second' })[Symbol.asyncIterator]()
  await cancelled.next()
  await cancelled.return()
  const entries = await history()
  assert.deepEqual(entries.map(row => row.status), ['aborted', 'error', 'error', 'blocked', 'aborted', 'error', 'success', 'success'])
  assert.equal(entries[5].mode, 'direct')
  assert.ok(entries.every(row => row.time > 0 && row.durationMs >= 0))
  assert.doesNotMatch(JSON.stringify(entries), /hidden-input|Authorization|messages|sessionId|failure/)
})

test('history has a hard cap and clearing it cannot resurrect a late completion', async t => {
  const { stream, value } = mount(t)
  for (let n = 0; n < 104; n++) await Array.fromAsync(stream('other', 'model-' + n, async function* () {}))
  const { entries, capacity } = await value('logs')
  assert.equal(capacity, 100)
  assert.equal(entries.length, 100)
  assert.equal(entries[0].model, 'model-103')
  assert.equal(entries.at(-1).model, 'model-4')
  const pending = stream('other', 'late', async function* () { yield 42 })[Symbol.asyncIterator]()
  await pending.next()
  assert.deepEqual(await value('clear'), { entries: [], capacity: 100 })
  await pending.next()
  assert.equal((await value('logs')).entries.length, 0)
})

test('signal cancellation immediately updates a paused request and a late stop cannot overwrite it', async t => {
  const { stream, value } = mount(t)
  const controller = new AbortController()
  const iterator = stream('other', 'test', async function* () {
    yield { type: 'text' }
    yield { type: 'finish', reason: { kind: 'stop' } }
  }, { signal: controller.signal })[Symbol.asyncIterator]()
  await iterator.next()
  controller.abort()
  assert.equal((await value('logs')).entries[0].status, 'aborted')
  assert.equal((await iterator.next()).value.reason.kind, 'stop')
  await iterator.return()
  assert.equal((await value('logs')).entries[0].status, 'aborted')
})

test('a duplicate pending probe is refused and disposal cancels the in-flight connection', { timeout: 2500 }, async t => {
  const { value, dispose } = mount(t)
  const server = http.createServer()
  t.after(() => server.close())
  const received = once(server, 'connect')
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const target = { host: '127.0.0.1', port: server.address().port }
  const active = value('probe', target)
  const [, socket] = await received
  socket.resume()
  const closed = once(socket, 'end')
  assert.equal((await value('probe', target)).code, 'busy')
  await dispose()
  assert.equal((await active).code, 'cancelled')
  await closed
  socket.destroy()
})

test('probes are limited to local drafts or saved destinations and use a fixed CONNECT target', async t => {
  const { value } = mount(t)
  const denied = await value('probe', { host: 'example.invalid', port: 80 })
  assert.equal(denied.code, 'not_allowed')
  const server = http.createServer()
  t.after(() => server.close())
  const requests = []
  server.on('connect', (req, socket) => {
    requests.push([req.url, req.headers.authorization, req.headers['proxy-authorization']])
    socket.end('HTTP/1.1 200 Connection Established\r\n\r\n')
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const result = await value('probe', { host: '127.0.0.1', port: server.address().port })
  assert.equal(result.code, 'connected')
  assert.deepEqual(requests, [['api.openai.com:443', undefined, undefined]])
  assert.deepEqual((await value('logs')).entries, [])
})
