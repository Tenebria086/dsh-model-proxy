import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'

const require = createRequire(import.meta.url)
const React = require('react')

let registration
globalThis.window = {
  __ModuleLoader__: {
    load(definition) {
      registration = definition
    },
  },
}
await import('../client.js')

function mount(form, runtime = React, connection, dictionaries = {}) {
  const plugin = registration.factory(name => {
    if (name === 'react') return runtime
    throw new Error(`unexpected browser module: ${name}`)
  })
  assert.deepEqual(plugin.inject, ['slots', 'locale', 'configForms', 'connection'])
  let slot
  const ctx = {
    connection,
    effect: callback => {
      callback()
    },
    locale: {
      register: (_namespace, messages) => { Object.assign(dictionaries, messages); return () => {} },
      bind: () => key => key,
    },
    configForms: {
      get: entryId => {
        assert.equal(entryId, 'model-proxy')
        return form
      },
      whileServed: (_namespaces, callback) => callback(),
    },
    slots: {
      inject: (_name, callback) => callback(),
      register: (options, component) => {
        slot = { options, component }
        return () => {}
      },
    },
  }
  plugin.apply(ctx)
  return { slot, form }
}

test('fresh installs, port hints and both reset messages use the same HTTP default', () => {
  const patch = readFileSync(new URL('../cordis.patch.yml', import.meta.url), 'utf8')
  const dictionaries = {}
  mount({}, React, undefined, dictionaries)
  const port = Number(patch.match(/^\s+port: (\d+)\s*$/m)?.[1])
  assert.equal(port, 7890)
  for (const messages of [dictionaries.zh, dictionaries.en]) {
    assert.ok(messages.portPlaceholder.includes(String(port)))
    assert.ok(messages.resetConfirmDetail.includes('127.0.0.1:' + port))
  }
})

function readySnapshot(rules, extra = {}) {
  return {
    status: 'ready',
    writable: true,
    value: { rules },
    base: { rules },
    user: { rules },
    revision: 1,
    ...extra,
  }
}

function renderSnapshot(snapshot) {
  const { slot, form } = mount({ getSnapshot: () => snapshot, subscribe: () => () => {} })
  assert.equal(slot.options.name, 'settings.section')
  assert.equal(slot.options.id, 'model-proxy')
  assert.equal(slot.options.order, 55)
  return renderToStaticMarkup(React.createElement(slot.component, { t: key => key, form }))
}

test('renders a ready rule as labelled inputs and toolbar actions', () => {
  const html = renderSnapshot(readySnapshot([
    { match: 'openai', mode: 'proxy', host: '127.0.0.1', port: 7890 },
  ]))
  assert.match(html, /class="dmp-root"/)
  assert.match(html, /data-row-key="r\d+"/)
  assert.match(html, /data-field="match"/)
  assert.match(html, /value="openai"/)
  assert.match(html, /value="7890"/)
  assert.match(html, /data-field="mode"/)
  assert.match(html, /data-action="up"/)
  assert.match(html, /data-action="down"/)
  assert.match(html, /data-action="remove"/)
  assert.match(html, />save</)
  assert.match(html, />discard</)
  assert.match(html, />reset</)
  assert.match(html, />addRule</)
  assert.match(html, />customized</)
  assert.doesNotMatch(html, />draftRestored</)
})

test('loading and unavailable states render a status message without inputs', () => {
  for (const status of ['loading', 'unavailable']) {
    const html = renderSnapshot({ status, writable: false, value: undefined, base: undefined, user: undefined, revision: undefined })
    assert.match(html, new RegExp(`>${status}<`))
    assert.doesNotMatch(html, /data-field="match"/)
  }
})

test('read-only configuration keeps text readable but disables editing', () => {
  const html = renderSnapshot(readySnapshot([
    { match: 'openai', mode: 'proxy', host: '127.0.0.1', port: 7890 },
  ], { writable: false }))
  assert.match(html, />readonly</)
  assert.match(html, /readOnly=""/)
  assert.match(html, /disabled=""/)
})

test('empty rules show guidance and default/custom state', () => {
  const html = renderSnapshot(readySnapshot([], { user: undefined }))
  assert.match(html, /class="dmp-empty">empty</)
  assert.match(html, />usingDefault</)
})

test('a direct rule selects direct mode', () => {
  const html = renderSnapshot(readySnapshot([
    { match: 'deepseek-official', mode: 'direct', host: '127.0.0.1', port: 7890 },
  ]))
  assert.match(html, /<option value="direct" selected="">/)
  assert.doesNotMatch(html, /value="7890"/)
})

const draftStorageKey = 'dsh-model-proxy-router:draft:v1'
const rule = (match, port = 7890) => ({ match, mode: 'proxy', host: '127.0.0.1', port })
const loading = { status: 'loading', writable: false }

// Run the real section and its effects without a browser or DOM dependency.
function openSection(initialSnapshot, storage = new Map(), rpc) {
  globalThis.window.sessionStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  }
  globalThis.window.addEventListener = () => {}
  globalThis.window.removeEventListener = () => {}

  const writes = []
  let snapshot = initialSnapshot
  let nextMutationSnapshot
  const form = {
    getSnapshot: () => snapshot,
    subscribe: () => () => {},
    async mutate(operations, expectedRevision) {
      if (nextMutationSnapshot !== undefined) {
        snapshot = nextMutationSnapshot
        nextMutationSnapshot = undefined
      }
      const revision = expectedRevision ?? snapshot.revision
      writes.push({ operations, revision })
      if (revision !== snapshot.revision) return false
      const operation = operations[0]
      const base = snapshot.base
      const rules = operation.op === 'set' ? operation.value : base.rules
      const user = operation.op === 'set' ? { rules } : undefined
      snapshot = readySnapshot(rules, { revision: revision + 1, base, user })
      return true
    },
    set(field, value) {
      return this.mutate([{ op: 'set', path: [field], value }])
    },
    unset(field) {
      return this.mutate([{ op: 'unset', path: [field] }])
    },
  }

  let cursor
  let scheduled
  let effects
  let tree
  let hooks
  let instances = new Map()
  let rendered
  let nextId = 0
  function memo(factory, deps) {
    const index = cursor++
    const prior = hooks[index]
    if (prior === undefined || deps.some((dep, i) => !Object.is(dep, prior.deps[i]))) {
      hooks[index] = { value: factory(prior?.value), deps }
    }
    return hooks[index].value
  }
  const runtime = {
    createElement: React.createElement,
    Fragment: React.Fragment,
    useCallback: (callback, deps) => memo(() => callback, deps),
    useSyncExternalStore: (_subscribe, read) => read(),
    useMemo: memo,
    useRef: current => memo(() => ({ current }), []),
    useId: () => memo(() => 'test-' + nextId++, []),
    useState(initial) {
      const state = memo(() => ({ value: typeof initial === 'function' ? initial() : initial }), [])
      return [state.value, update => {
        const value = typeof update === 'function' ? update(state.value) : update
        if (!Object.is(value, state.value)) {
          state.value = value
          scheduled = true
        }
      }]
    },
    useEffect(effect, deps) {
      memo(prior => {
        const entry = {}
        effects.push(() => {
          prior?.cleanup?.()
          entry.cleanup = effect()
        })
        return entry
      }, deps)
    },
  }
  const connection = typeof rpc === 'function' ? { rpc: { call: rpc } } : rpc
  const { slot } = mount(form, runtime, connection)

  function expand(node, path) {
    if (Array.isArray(node)) return node.map((child, i) => expand(child, path + '/' + (child?.key ?? i)))
    if (!React.isValidElement(node)) return node
    if (typeof node.type !== 'function') {
      return node.props.children === undefined ? node : React.cloneElement(node, {}, expand(node.props.children, path + '/child'))
    }
    const prior = instances.get(path)
    const instance = prior?.type === node.type ? prior : { type: node.type, hooks: [] }
    rendered.set(path, instance)
    hooks = instance.hooks
    cursor = 0
    return expand(node.type(node.props), path + '/render')
  }

  function render() {
    for (let pass = 0; pass < 10; pass += 1) {
      scheduled = false
      effects = []
      rendered = new Map()
      const props = { t: key => key, ...(slot.options.inject?.() ?? { form }) }
      tree = expand(React.createElement(slot.component, props), 'root')
      for (const [path, instance] of instances) {
        if (rendered.get(path) !== instance) for (const hook of instance.hooks) hook.value?.cleanup?.()
      }
      instances = rendered
      for (const effect of effects) effect()
      if (!scheduled) return
    }
    assert.fail('the settings section did not settle')
  }

  function flatten(node) {
    if (Array.isArray(node)) return node.flatMap(flatten)
    if (!React.isValidElement(node)) return []
    return [node, ...flatten(node.props.children)]
  }

  const elements = () => flatten(tree)
  const button = label => elements().find(node => node.type === 'button' && node.props.children === label)
  const field = field => elements().find(node => node.props['data-field'] === field)
  function startClick(label) {
    const target = button(label)
    assert.ok(target, 'expected an available ' + label + ' button')
    assert.notEqual(target.props.disabled, true, 'expected ' + label + ' to be enabled')
    const task = target.props.onClick()
    render()
    return task
  }
  render()
  return {
    storage,
    writes,
    button,
    field,
    actions: action => elements().filter(node => node.props['data-action'] === action),
    shows: label => elements().some(node => node.props.children === label),
    text: () => elements().flatMap(node => [node.props.children].flat().filter(child => typeof child === 'string')).join(' '),
    choices: input => {
      return flatten(field(input)).filter(node => node.type === 'option' && node.props.value).map(node => node.props.value)
    },
    update(next) {
      snapshot = next
      render()
    },
    updateDuringNextMutation(next) {
      nextMutationSnapshot = next
    },
    async click(label) {
      await startClick(label)
      render()
    },
    startClick,
    async flush() {
      await new Promise(resolve => setImmediate(resolve))
      render()
    },
    edit(name, value) {
      const target = field(name)
      assert.ok(target, 'expected field ' + name)
      target.props.onChange({ target: { value } })
      render()
    },
  }
}

test('the first ready snapshot does not turn a loading placeholder into an empty draft', () => {
  const editor = openSection(loading)
  editor.update(readySnapshot([rule('openai')]))
  assert.equal(editor.field('match')?.props.value, 'openai')
  assert.equal(editor.button('save').props.disabled, true)
  assert.equal(editor.storage.has(draftStorageKey), false)
})

test('a clean editor follows a new Host value without creating a draft', () => {
  const editor = openSection(readySnapshot([rule('openai')]))
  editor.update(readySnapshot([rule('other')], { revision: 2 }))
  assert.equal(editor.field('match').props.value, 'other')
  assert.equal(editor.button('save').props.disabled, true)
  assert.equal(editor.shows('externalChanged'), false)
  assert.equal(editor.storage.has(draftStorageKey), false)
})

test('a deliberately empty draft survives a loading remount and can be saved', async () => {
  const baseline = readySnapshot([rule('openai')])
  const editor = openSection(baseline)
  await editor.click('remove')
  assert.ok(editor.storage.has(draftStorageKey))

  const reopened = openSection(loading, editor.storage)
  assert.ok(reopened.storage.has(draftStorageKey))
  reopened.update(baseline)
  assert.equal(reopened.field('match'), undefined)
  assert.equal(reopened.shows('draftRestored'), true)
  assert.equal(reopened.shows('externalChanged'), false)
  await reopened.click('save')
  assert.deepEqual(reopened.writes, [{ operations: [{ op: 'set', path: ['rules'], value: [] }], revision: 1 }])
  assert.equal(reopened.storage.has(draftStorageKey), false)
})

test('a stale restored draft requires confirmation for the specific Host revision', async () => {
  const editor = openSection(readySnapshot([rule('openai')]))
  editor.edit('match', 'draft')
  const reopened = openSection(readySnapshot([rule('other')], { revision: 2 }), editor.storage)
  assert.equal(reopened.field('match').props.value, 'draft')
  assert.equal(reopened.shows('externalChanged'), true)
  await reopened.click('save')
  assert.deepEqual(reopened.writes, [])
  assert.ok(reopened.button('confirmOverwrite'))

  reopened.update(readySnapshot([rule('newest')], { revision: 3 }))
  assert.equal(reopened.button('confirmOverwrite'), undefined)
  await reopened.click('save')
  await reopened.click('confirmOverwrite')
  assert.deepEqual(reopened.writes, [{ operations: [{ op: 'set', path: ['rules'], value: [rule('draft')] }], revision: 3 }])
})

test('a Host update during save preserves the draft and requires a new confirmation', async () => {
  const editor = openSection(readySnapshot([rule('openai')]))
  editor.edit('match', 'draft')
  editor.updateDuringNextMutation(readySnapshot([rule('other')], { revision: 2 }))
  await editor.click('save')

  assert.deepEqual(editor.writes, [{ operations: [{ op: 'set', path: ['rules'], value: [rule('draft')] }], revision: 1 }])
  assert.equal(editor.shows('saveFailed'), true)
  assert.equal(editor.shows('externalChanged'), true)
  assert.equal(editor.field('match').props.value, 'draft')
  assert.ok(editor.storage.has(draftStorageKey))
  await editor.click('save')
  assert.ok(editor.button('confirmOverwrite'))
  assert.equal(editor.writes.length, 1)
})

test('legacy drafts with no baseline are restored and can be discarded safely', async () => {
  const storage = new Map([[draftStorageKey, JSON.stringify([rule('legacy')])]])
  const editor = openSection(loading, storage)
  editor.update(readySnapshot([rule('openai')]))
  assert.equal(editor.field('match').props.value, 'legacy')
  assert.equal(editor.shows('externalChanged'), true)
  await editor.click('save')
  assert.deepEqual(editor.writes, [])
  await editor.click('cancel')
  await editor.click('discard')
  assert.equal(editor.field('match').props.value, 'openai')
  assert.equal(storage.has(draftStorageKey), false)
})

test('reset confirms the current revision, restores inherited rules, and clears the draft', async () => {
  const editor = openSection(readySnapshot([rule('custom')], { base: { rules: [rule('openai')] } }))
  await editor.click('remove')
  await editor.click('reset')
  assert.equal(editor.writes.length, 0)

  await editor.click('confirmReset')
  assert.deepEqual(editor.writes, [{ operations: [{ op: 'unset', path: ['rules'] }], revision: 1 }])
  assert.equal(editor.field('match').props.value, 'openai')
  assert.equal(editor.shows('usingDefault'), true)
  assert.equal(editor.storage.has(draftStorageKey), false)
})

test('a read-only section disables every move and remove action', () => {
  const editor = openSection(readySnapshot([rule('first'), rule('second')], { writable: false }))
  for (const action of ['up', 'down', 'remove']) {
    const buttons = editor.actions(action)
    assert.equal(buttons.length, 2)
    for (const button of buttons) assert.equal(button.props.disabled, true, action)
  }
})

test('invalid port text remains visible and cannot be saved as a different port', async () => {
  for (const input of ['-1', '1.2', '1e3']) {
    const editor = openSection(readySnapshot([rule('openai')]))
    editor.edit('port', input)
    assert.equal(editor.field('port').props.value, input)
    await editor.click('save')
    assert.equal(editor.field('port').props['aria-invalid'], true)
    assert.equal(editor.shows('invalidPort'), true)
    assert.deepEqual(editor.writes, [])
  }
})

function rpcRecorder(replies) {
  const calls = []
  return {
    calls,
    call: async (namespace, method, payload, signal) => {
      assert.equal(namespace, '/model-proxy')
      assert.ok(signal instanceof AbortSignal)
      calls.push({ method, payload, signal })
      const reply = replies[method]
      assert.ok(reply, 'unexpected RPC method ' + method)
      return typeof reply === 'function' ? reply(payload, signal) : reply
    },
  }
}

const ok = value => ({ ok: true, value })
const defaultRoute = { mode: 'default', index: null, match: null, proxyUrl: null }

test('the model catalog supplies dropdown choices and can add an exact slash-separated model as a draft', async () => {
  const rpc = rpcRecorder({ catalog: ok({ providers: [{ id: 'openrouter', name: 'OpenRouter', models: [
    { id: 'anthropic/claude', name: 'Claude' },
  ], unavailable: false }], truncated: false }) })
  const editor = openSection(readySnapshot([rule('openrouter')]), new Map(), rpc.call)
  await editor.click('catalogLoad')
  assert.equal(editor.field('preview-provider').type, 'select')
  assert.deepEqual(editor.choices('preview-provider'), ['openrouter'])
  editor.edit('preview-provider', 'openrouter')
  assert.deepEqual(editor.choices('preview-model'), ['anthropic/claude'])
  assert.equal(editor.field('preview-model').type, 'select')
  editor.edit('preview-model', 'anthropic/claude')
  await editor.click('previewAdd')
  assert.equal(editor.field('match').props.value, 'openrouter/anthropic/claude')
  assert.equal(editor.field('port').props.value, '7890')
  assert.deepEqual(editor.writes, [])
  assert.deepEqual(rpc.calls.map(call => [call.method, call.payload]), [['catalog', {}]])
})

test('a loaded catalog can switch to manual inputs without losing or replacing a custom ID', async () => {
  const rpc = rpcRecorder({ catalog: ok({ providers: [{ id: 'openai', name: 'OpenAI', models: [
    { id: 'catalog-model', name: 'Listed' },
  ] }] }), preview: ok(defaultRoute) })
  const editor = openSection(readySnapshot([]), new Map(), rpc.call)
  await editor.click('catalogLoad')
  editor.edit('preview-provider', 'openai')
  await editor.click('enterIds')
  assert.equal(editor.field('preview-model').type, 'input')
  editor.edit('preview-model', 'custom/gpt')
  await editor.click('chooseIds')
  assert.equal(editor.field('preview-model').props.value, 'custom/gpt')
  assert.ok(editor.choices('preview-model').includes('custom/gpt'))
  await editor.click('runPreview')
  assert.equal(rpc.calls.at(-1).payload.model, 'custom/gpt')
})

test('route preview sends a manual ID and distinguishes saved rules from an unsaved draft', async () => {
  const rpc = rpcRecorder({ preview: payload => ok(payload.rules ? {
    mode: 'proxy', index: 0, match: 'custom/team/*', proxyUrl: 'http://127.0.0.1:1234',
  } : defaultRoute) })
  const editor = openSection(readySnapshot([rule('openai')]), new Map(), rpc.call)
  editor.edit('match', 'custom/team/*')
  editor.edit('port', ' 1234 ')
  editor.edit('preview-provider', ' custom ')
  editor.edit('preview-model', 'team/example')
  await editor.click('runPreview')
  assert.deepEqual(rpc.calls[0].payload, {
    provider: 'custom', model: 'team/example',
    rules: [{ match: 'custom/team/*', mode: 'proxy', host: '127.0.0.1', port: '1234' }],
  })
  assert.match(editor.text(), /custom\/team\/\*/)
  assert.match(editor.text(), /127\.0\.0\.1:1234/)
  editor.edit('preview-source', 'effective')
  assert.doesNotMatch(editor.text(), /127\.0\.0\.1:1234/)
  await editor.click('runPreview')
  assert.deepEqual(rpc.calls[1].payload, { provider: 'custom', model: 'team/example' })
  assert.match(editor.text(), /routeDefault/)
  assert.deepEqual(editor.writes, [])
})

test('catalog choices preserve the original provider and model IDs', async () => {
  const rpc = rpcRecorder({ catalog: ok({ providers: [{ id: ' edge ', name: 'Edge', models: [{ id: ' team/model ', name: 'Model' }],
    unavailable: false }], truncated: false }), preview: ok(defaultRoute) })
  const editor = openSection(readySnapshot([]), new Map(), rpc.call)
  await editor.click('catalogLoad')
  editor.edit('preview-provider', ' edge ')
  assert.deepEqual(editor.choices('preview-model'), [' team/model '])
  editor.edit('preview-model', ' team/model ')
  await editor.click('runPreview')
  assert.deepEqual(rpc.calls[1].payload, { provider: ' edge ', model: ' team/model ' })
  assert.equal(editor.button('previewAdd').props.disabled, true)
})

test('changing preview inputs aborts a request and hides its late result', async () => {
  let finish
  const rpc = rpcRecorder({ preview: payload => payload.model === 'old' ? new Promise(resolve => { finish = resolve }) : ok(defaultRoute) })
  const editor = openSection(readySnapshot([]), new Map(), rpc.call)
  editor.edit('preview-provider', 'openai')
  editor.edit('preview-model', 'old')
  const pending = editor.startClick('runPreview')
  assert.equal(editor.shows('previewRunning'), true)
  editor.edit('preview-model', 'new')
  assert.equal(rpc.calls[0].signal.aborted, true)
  await editor.click('runPreview')
  finish(ok({ mode: 'direct', index: 0, match: 'obsolete', proxyUrl: null }))
  await pending
  await editor.flush()
  assert.match(editor.text(), /routeDefault/)
  assert.doesNotMatch(editor.text(), /obsolete/)
})

test('testing a proxy uses the unsaved endpoint and presents Host feedback without saving it', async () => {
  const rpc = rpcRecorder({ probe: ok({ ok: true, code: 'connected', latencyMs: 42 }) })
  const editor = openSection(readySnapshot([rule('openai')]), new Map(), rpc.call)
  editor.edit('host', ' 127.0.0.1 ')
  editor.edit('port', '12345')
  await editor.click('probeStart')
  assert.deepEqual(rpc.calls.map(call => [call.method, call.payload]), [['probe', { host: '127.0.0.1', port: 12345 }]])
  assert.match(editor.text(), /probe_connected/)
  assert.match(editor.text(), /42/)
  assert.deepEqual(editor.writes, [])
  editor.edit('port', '-1')
  assert.equal(editor.button('probeStart').props.disabled, true)
  assert.doesNotMatch(editor.text(), /probe_connected/)
})

test('recent routing logs load only when opened and support refresh and clear', async () => {
  const entry = { id: 1, time: 1700000000000, provider: 'openai', model: 'demo-model', mode: 'proxy', index: 0,
    match: 'openai', proxyUrl: 'http://127.0.0.1:7890', status: 'success', durationMs: 17 }
  const rpc = rpcRecorder({ logs: ok({ entries: [entry], capacity: 100 }), clear: ok({ entries: [], capacity: 100 }) })
  const editor = openSection(readySnapshot([]), new Map(), rpc.call)
  assert.deepEqual(rpc.calls, [])
  await editor.click('logsOpen')
  assert.match(editor.text(), /demo-model/)
  assert.match(editor.text(), /logSuccess/)
  assert.match(editor.text(), /127\.0\.0\.1:7890/)
  await editor.click('logsRefresh')
  await editor.click('logsClear')
  assert.equal(editor.shows('logsEmpty'), true)
  assert.deepEqual(rpc.calls.map(call => call.method), ['logs', 'logs', 'clear'])
  await editor.click('logsClose')
  assert.equal(editor.shows('logsEmpty'), false)
})

test('failed routing logs can be retried and closing pending logs aborts the request', async () => {
  let finish
  const rpc = rpcRecorder({ logs: () => rpc.calls.length === 1 ? { ok: false, error: { code: 'unavailable' } }
    : new Promise(resolve => { finish = resolve }) })
  const editor = openSection(readySnapshot([]), new Map(), rpc.call)
  await editor.click('logsOpen')
  assert.equal(editor.shows('rpcError'), true)
  const pending = editor.startClick('logsRefresh')
  assert.equal(editor.shows('logsLoading'), true)
  await editor.click('logsClose')
  assert.equal(rpc.calls[1].signal.aborted, true)
  finish(ok({ entries: [], capacity: 100 }))
  await pending
  await editor.flush()
  assert.equal(editor.shows('logsEmpty'), false)
})

test('routing tools can be inspected in a read-only form while adding rules stays disabled', () => {
  const editor = openSection(readySnapshot([rule('openai')], { writable: false }), new Map(), async () => ok(defaultRoute))
  editor.edit('preview-provider', 'openai')
  editor.edit('preview-model', 'model')
  assert.equal(editor.button('previewAdd').props.disabled, true)
  assert.notEqual(editor.button('runPreview').props.disabled, true)
  assert.notEqual(editor.button('probeStart').props.disabled, true)
})

test('missing RPC connection leaves rule editing available and shows an unavailable status', async () => {
  const editor = openSection(readySnapshot([rule('openai')]))
  assert.equal(editor.shows('rpcUnavailable'), true)
  editor.edit('port', '12345')
  await editor.click('save')
  assert.equal(editor.writes[0].operations[0].value[0].port, 12345)
})

test('a Host disconnect aborts diagnostics while keeping the draft editor usable', async () => {
  let finish
  let state = 'connected'
  const rpc = rpcRecorder({ probe: () => new Promise(resolve => { finish = resolve }) })
  const connection = { rpc: { call: rpc.call }, state: { getSnapshot: () => state, subscribe: () => () => {} } }
  const editor = openSection(readySnapshot([rule('openai')]), new Map(), connection)
  const pending = editor.startClick('probeStart')
  state = 'disconnected'
  await editor.flush()
  assert.equal(rpc.calls[0].signal.aborted, true)
  assert.equal(editor.shows('rpcUnavailable'), true)
  finish(ok({ ok: true, code: 'connected', latencyMs: 5 }))
  await pending
  await editor.flush()
  assert.doesNotMatch(editor.text(), /probe_connected/)
  editor.edit('port', '1234')
  assert.equal(editor.button('save').props.disabled, false)
})
