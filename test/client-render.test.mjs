import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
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

function mount(form, runtime = React) {
  const plugin = registration.factory(name => {
    if (name === 'react') return runtime
    throw new Error(`unexpected browser module: ${name}`)
  })
  assert.deepEqual(plugin.inject, ['slots', 'locale', 'configForms'])
  let slot
  const ctx = {
    effect: callback => {
      callback()
    },
    locale: {
      register: () => () => {},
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
    { match: 'openai', mode: 'proxy', host: '127.0.0.1', port: 44428 },
  ]))
  assert.match(html, /class="dmp-root"/)
  assert.match(html, /data-row-key="r\d+"/)
  assert.match(html, /data-field="match"/)
  assert.match(html, /value="openai"/)
  assert.match(html, /value="44428"/)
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
    { match: 'openai', mode: 'proxy', host: '127.0.0.1', port: 44428 },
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

const draftStorageKey = 'dsh-model-proxy:draft:v1'
const rule = (match, port = 44428) => ({ match, mode: 'proxy', host: '127.0.0.1', port })
const loading = { status: 'loading', writable: false }

// Run the real section and its effects without a browser or DOM dependency.
function openSection(initialSnapshot, storage = new Map()) {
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
  const hooks = []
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
    useCallback: callback => callback,
    useSyncExternalStore: (_subscribe, read) => read(),
    useMemo: memo,
    useRef: current => memo(() => ({ current }), []),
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
  const { slot } = mount(form, runtime)

  function render() {
    for (let pass = 0; pass < 10; pass += 1) {
      cursor = 0
      scheduled = false
      effects = []
      tree = slot.component({ t: key => key, form })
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
  render()
  return {
    storage,
    writes,
    button,
    field: field => elements().find(node => node.props['data-field'] === field),
    actions: action => elements().filter(node => node.props['data-action'] === action),
    shows: label => elements().some(node => node.props.children === label),
    update(next) {
      snapshot = next
      render()
    },
    updateDuringNextMutation(next) {
      nextMutationSnapshot = next
    },
    async click(label) {
      const target = button(label)
      assert.ok(target, 'expected an available ' + label + ' button')
      assert.equal(target.props.disabled, false, 'expected ' + label + ' to be enabled')
      await target.props.onClick()
      render()
    },
    edit(field, value) {
      elements().find(node => node.props['data-field'] === field).props.onChange({ target: { value } })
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
