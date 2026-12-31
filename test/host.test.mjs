import test from 'node:test'
import assert from 'node:assert/strict'
import { Agent, getGlobalDispatcher, setGlobalDispatcher } from 'undici'
import { apply, Config } from '../index.js'
import { ProxyRouter } from '../src/router.js'

function mount(t, initial, adapter) {
  const handlers = new Map()
  const warnings = []
  let rules = initial
  let stop
  const ctx = {
    fiber: {},
    logger: () => ({ warn: message => warnings.push(message) }),
    effect: fn => { stop = fn() },
    on: (event, listener) => handlers.set(event, listener),
  }
  const runtime = { adapters: new Map() }
  if (adapter) runtime.adapters.set('custom', { adapter })
  apply(ctx, { rules: { get: () => rules } })
  t.after(() => stop())
  return {
    stop,
    warnings,
    update(next) {
      const candidate = handlers.get('internal/config')(ctx.fiber, () => ({ rules: next }))
      rules = Config(candidate).rules.get()
      handlers.get('loader/volatile-update')([['rules']])
    },
    call(model, next, provider = 'custom') {
      const opts = Object.freeze({ model, provider, sessionId: 'same-chat' })
      return handlers.get('llm/stream').call(runtime, opts, () => next(opts))
    },
  }
}

const ruleA = { match: 'custom/a', host: '127.0.0.1', port: 10001 }
const direct = { match: 'custom/d', mode: 'direct' }

async function* normal() { yield 'normal' }

async function expectBlocked(iterable) {
  const chunks = await Array.fromAsync(iterable)
  assert.equal(chunks.length, 1)
  assert.equal(chunks[0].type, 'finish')
  assert.equal(chunks[0].reason.kind, 'error')
  assert.equal(chunks[0].reason.failure.code, 'INVALID_CONFIG')
  assert.match(chunks[0].reason.failure.message, /model-proxy/)
}

test('invalid proxy blocks its own match before a wildcard without disabling unrelated models', async t => {
  const host = mount(t, [{ ...ruleA, host: 'bad/host' }, { match: '*', mode: 'direct' }])
  await expectBlocked(host.call('a', () => assert.fail('must not invoke the adapter')))
  assert.deepEqual(await Array.fromAsync(host.call('b', normal)), ['normal'])
})

test('an unreadable initial rule table cannot silently allow fallback', async t => {
  const host = mount(t, undefined)
  await expectBlocked(host.call('a', normal))
  host.update([ruleA])
  assert.deepEqual(await Array.fromAsync(host.call('a', normal)), ['normal'])
})

test('an unparseable match at startup stops evaluation at that row until repaired', async t => {
  const host = mount(t, [direct, { ...ruleA, match: 'custom/' }, { match: '*', mode: 'direct' }])
  assert.deepEqual(await Array.fromAsync(host.call('d', normal)), ['normal'])
  await expectBlocked(host.call('a', normal))
  host.update([ruleA])
  assert.deepEqual(await Array.fromAsync(host.call('b', normal)), ['normal'])
})

test('invalid volatile updates leave the previous rules in force; valid repairs are accepted', async t => {
  const host = mount(t, [ruleA])
  for (const bad of [{ host: 'bad/host' }, { match: 'a b' }, { match: 'a/b/' }, { match: '' }]) {
    assert.throws(() => host.update([{ ...ruleA, ...bad }]), /rule 1/)
  }
  const replacement = new Agent()
  const installed = getGlobalDispatcher()
  setGlobalDispatcher(replacement)
  try {
    await expectBlocked(host.call('a', normal))
    assert.deepEqual(await Array.fromAsync(host.call('b', normal)), ['normal'])
    host.update([direct])
    assert.deepEqual(await Array.fromAsync(host.call('a', normal)), ['normal'])
    await expectBlocked(host.call('d', normal))
  } finally {
    setGlobalDispatcher(installed)
    await replacement.close()
  }
})

test('agent creation errors never send the request or disclose the underlying diagnostic', async t => {
  t.mock.method(ProxyRouter.prototype, 'agentFor', () => { throw new Error('hidden-input') })
  const host = mount(t, [ruleA])
  await expectBlocked(host.call('a', () => assert.fail('unexpected fallback')))
  assert.doesNotMatch(host.warnings.join(' '), /hidden-input/)
})

test('a dispatcher replacement between selection and iteration cannot receive a matched request', async t => {
  const host = mount(t, [ruleA])
  const late = host.call('a', normal)
  const inProgress = host.call('a', async function* () {
    yield 'start'
    yield 'must not continue'
  })[Symbol.asyncIterator]()
  assert.equal((await inProgress.next()).value, 'start')
  const installed = getGlobalDispatcher()
  const other = new Agent()
  setGlobalDispatcher(other)
  try {
    await assert.rejects(Array.fromAsync(late), /no longer active/)
    await assert.rejects(inProgress.next(), /no longer active/)
  } finally {
    setGlobalDispatcher(installed)
    await other.close()
  }
})

test('uninstall during preparation cannot send through a cached socket, even after re-enable', async t => {
  const adapter = {
    async *streamWithSnapshot() { yield 'unexpected cached socket' },
  }
  const original = adapter.streamWithSnapshot
  const old = mount(t, [ruleA], adapter)
  const gate = Promise.withResolvers()
  const started = Promise.withResolvers()
  const stream = old.call('a', async function* () {
    started.resolve()
    await gate.promise
    yield* adapter.streamWithSnapshot({}, {})
  })
  const iterator = stream[Symbol.asyncIterator]()
  const pending = iterator.next()
  await started.promise
  await old.stop()
  const newer = mount(t, [ruleA], adapter)
  await Array.fromAsync(newer.call('a', normal))
  gate.resolve()
  await assert.rejects(pending, /no longer active/)
  assert.equal((await iterator.return()).done, true)
  await newer.stop()
  assert.equal(adapter.streamWithSnapshot, original)
})

test('unsupported Codex or Bedrock adapter versions fail closed on matched routes only', async t => {
  const host = mount(t, [{ ...ruleA, match: '*/a' }])
  for (const provider of ['openai-codex', 'amazon-bedrock']) {
    await expectBlocked(host.call('a', normal, provider))
    assert.deepEqual(await Array.fromAsync(host.call('other', normal, provider)), ['normal'])
  }
})

test('pi-ai transport overrides are request-local, work for aliases and leave native options intact', async t => {
  const profile = Object.freeze({ transport: 'websocket-cached', env: { AWS_PROFILE: 'local' } })
  const models = {
    getModel: (_provider, model) => ({ api: model === 'other' ? 'openai-responses' : 'openai-codex-responses' }),
    streamSimple: (_model, _messages, options) => options,
  }
  const snapshot = Object.freeze({ models, profiles: new Map() })
  const adapter = {
    modelOf: (view, provider, id) => view.models.getModel(provider, id),
    async *streamWithSnapshot(opts, view) {
      await Promise.resolve()
      const model = this.modelOf(view, opts.provider, opts.model)
      yield view.models.streamSimple(model, {}, profile)
    },
  }
  const original = adapter.streamWithSnapshot
  const host = mount(t, [ruleA, direct, { match: 'custom/other', mode: 'direct' }], adapter)
  const call = model => Array.fromAsync(host.call(model, opts => adapter.streamWithSnapshot(opts, snapshot)))
  const [[first], [second], [third], [fourth]] = await Promise.all(['a', 'd', 'unmatched', 'other'].map(call))
  assert.equal(first.transport, 'sse')
  assert.equal(second.transport, 'sse')
  assert.equal(third, profile)
  assert.equal(fourth, profile)
  assert.equal(profile.transport, 'websocket-cached')
  host.update([])
  assert.equal((await call('a'))[0], profile)
  t.after(() => assert.equal(adapter.streamWithSnapshot, original))
})

test('Bedrock gets a request-specific proxy environment, including direct and NO_PROXY overrides', async t => {
  const env = Object.freeze({ AWS_PROFILE: 'local', NO_PROXY: '*', https_proxy: 'http://previous' })
  const models = {
    getModel: () => ({ api: 'bedrock-converse-stream' }),
    streamSimple: (_model, _messages, options) => options.env,
  }
  const adapter = {
    modelOf: view => view.models.getModel(),
    async *streamWithSnapshot(_opts, view) {
      yield view.models.streamSimple(this.modelOf(view), {}, { env })
    },
  }
  const host = mount(t, [ruleA, direct], adapter)
  const call = model => Array.fromAsync(host.call(model, opts => adapter.streamWithSnapshot(opts, { models })))
  const [[a], [d], [other]] = await Promise.all(['a', 'd', 'other'].map(call))
  assert.equal(a.https_proxy, 'http://127.0.0.1:10001')
  assert.equal(a.http_proxy, 'http://127.0.0.1:10001')
  assert.notEqual(a.no_proxy, '*')
  assert.equal(a.AWS_PROFILE, 'local')
  assert.equal(d.no_proxy, '*')
  assert.equal(other, env)
})
