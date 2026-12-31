/**
 * DSH 0.4 passes a pinned snapshot to PiAiAdapter.streamWithSnapshot even
 * for previously prepared calls. Its header hook has no transport options.
 * Wrap this one instance, never a prototype or a process-wide WebSocket.
 */
function transportOptions(api, options, rule) {
  if (api === 'openai-codex-responses') {
    // The SDK's WebSocket cache key omits the route. SSE dispatches each
    // request separately and leaves session IDs and prompt cache keys intact.
    return { ...options, transport: 'sse' }
  }
  if (api === 'bedrock-converse-stream') {
    // AWS uses its own HTTP handler. pi-ai checks lowercase keys first and
    // falls back to process.env for empty values. A comma is an empty list
    // of NO_PROXY entries that still overrides ambient bypass rules.
    const proxy = rule.proxyUrl ?? ''
    const bypass = rule.mode === 'direct' ? '*' : ','
    return {
      ...options,
      env: {
        ...options?.env,
        http_proxy: proxy, HTTP_PROXY: proxy, https_proxy: proxy, HTTPS_PROXY: proxy,
        all_proxy: proxy, ALL_PROXY: proxy, no_proxy: bypass, NO_PROXY: bypass,
      },
    }
  }
  return options
}

// A new plugin instance can be enabled while the previous one's last
// iterator is settling. Share the guard until both instances release it.
const guards = new WeakMap()

export class PiTransport {
  constructor(router) {
    this.router = router
    this.bindings = new Map()
  }

  /** Return false when a known non-fetch transport cannot be controlled. */
  ensure(runtime, provider) {
    const adapter = runtime?.adapters?.get(provider)?.adapter
    const binding = guards.get(adapter)
    if (binding) {
      if (adapter.streamWithSnapshot !== binding.wrapper) return false
      binding.routers.add(this.router)
      this.bindings.set(adapter, binding)
      return true
    }
    if (typeof adapter?.streamWithSnapshot !== 'function') {
      return provider !== 'openai-codex' && provider !== 'amazon-bedrock'
    }

    const routers = new Set([this.router])
    const own = Object.getOwnPropertyDescriptor(adapter, 'streamWithSnapshot')
    const original = adapter.streamWithSnapshot
    function wrapper(options, snapshot) {
      let selected
      for (const router of routers) {
        if (router.currentRule()) {
          selected = router
          break
        }
      }
      if (!selected) return original.call(this, options, snapshot)
      if (!selected.isActive()) throw new Error('Model proxy router is no longer active')
      const rule = selected.currentRule()
      const models = snapshot?.models
      if (typeof models?.streamSimple !== 'function' || typeof models.getModel !== 'function') {
        throw new Error('model-proxy: unsupported pi-ai snapshot')
      }
      // A private view for just this stream. Concurrent calls can share the
      // original snapshot and still receive different transport options.
      const view = Object.create(models, {
        getModel: { value: models.getModel.bind(models) },
        streamSimple: { value(model, context, args) {
          if (!selected.isActive()) throw new Error('Model proxy router is no longer active')
          return models.streamSimple(model, context, transportOptions(model.api, args, rule))
        } },
      })
      return original.call(this, options, { ...snapshot, models: view })
    }
    Object.defineProperty(adapter, 'streamWithSnapshot', {
      value: wrapper, writable: true, configurable: true, enumerable: own?.enumerable ?? false,
    })
    const guard = { own, wrapper, routers }
    guards.set(adapter, guard)
    this.bindings.set(adapter, guard)
    return true
  }

  dispose() {
    for (const [adapter, { own, wrapper, routers }] of this.bindings) {
      routers.delete(this.router)
      if (routers.size) continue
      guards.delete(adapter)
      if (adapter.streamWithSnapshot !== wrapper) continue
      if (own) Object.defineProperty(adapter, 'streamWithSnapshot', own)
      else delete adapter.streamWithSnapshot
    }
    this.bindings.clear()
  }
}
