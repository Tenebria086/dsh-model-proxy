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

const plugin = registration.factory(name => {
  if (name === 'react') return React
  throw new Error(`unexpected browser module: ${name}`)
})
assert.deepEqual(plugin.inject, ['slots', 'locale', 'configForms'])

function mount(snapshot) {
  const form = {
    getSnapshot: () => snapshot,
    subscribe: () => () => {},
    set: async () => true,
    unset: async () => true,
  }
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
  const { slot, form } = mount(snapshot)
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
