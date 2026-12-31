import { isIPv4 } from 'node:net'
import { buildProxyUrl, compileRules, describeRoute, selectRule } from './rules.js'
import { probeProxy } from './probe.js'

const CHANNEL = '/model-proxy'
const MAX_PROVIDERS = 128
const MAX_MODELS = 8192
const MAX_RULES = 512
const MAX_PROBES = 3

function failure(code) {
  return { ok: false, error: { code: 'model-proxy/' + code, message: 'Model proxy ' + code, details: {} } }
}

function text(value, max = 512) {
  return typeof value === 'string' && value.length <= max && value.trim() !== ''
}

function draftRow(row) {
  if (!row || typeof row.match !== 'string' || row.match.length > 1024) return false
  if (row.mode === 'direct') return true
  return typeof row.host === 'string' && row.host.length <= 255 &&
    (typeof row.port === 'number' || typeof row.port === 'string')
}

function preview(input, currentRules) {
  if (!text(input.provider) || !text(input.model)) return failure('invalid')
  const { rules } = input
  // Preview exactly what the Host would match, including ordered blocked
  // rows. Never publish a draft or allocate agents while compiling it.
  if (rules !== undefined && (!Array.isArray(rules) || rules.length > MAX_RULES || !rules.every(draftRow))) {
    return failure('invalid')
  }
  const routes = rules === undefined ? currentRules() : compileRules(rules).routes
  const selected = selectRule(routes, input.provider, input.model)
  return { ok: true, value: describeRoute(selected) }
}

/** Read registered models, not the provider discovery endpoint. Keep partial
 * results when one adapter is unavailable or slow. Only return ID and name.
 */
async function catalog(llm, signal) {
  if (!llm) return failure('unavailable')
  const registered = llm.listProviders()
  let truncated = registered.length > MAX_PROVIDERS
  const providers = registered.slice(0, MAX_PROVIDERS)
    .filter(item => text(item.id))
    .map(({ id, name }) => ({ id, name: text(name) ? name : id, models: [], unavailable: true }))
  const limit = AbortSignal.any([signal, AbortSignal.timeout(4000)])
  const finished = new Map()
  const timedOut = new Promise(resolve => limit.addEventListener('abort', resolve, { once: true }))
  const tasks = providers.map(async ({ id }) => {
    const models = await llm.listModels(id)
    if (!limit.aborted && Array.isArray(models)) finished.set(id, models)
  })
  await Promise.race([Promise.allSettled(tasks), timedOut])
  if (signal.aborted) return failure('cancelled')
  let remaining = MAX_MODELS
  for (const provider of providers) {
    const models = finished.get(provider.id)
    if (!models) continue
    provider.unavailable = false
    const seen = new Set()
    for (const item of models) {
      if (!text(item?.id) || seen.has(item.id)) continue
      if (!remaining) {
        truncated = true
        break
      }
      provider.models.push({ id: item.id, name: text(item.name) ? item.name : item.id })
      seen.add(item.id)
      remaining--
    }
  }
  return { ok: true, value: { providers, truncated } }
}

function isLoopback(url) {
  const { hostname } = new URL(url)
  return hostname === 'localhost' || hostname === '[::1]' || (isIPv4(hostname) && hostname.startsWith('127.'))
}

// Use DSH's authenticated Connection channel rather than a separate HTTP
// listener. No diagnostics service is required to use the router headlessly.
export function mountDiagnostics(ctx, currentRules, history) {
  ctx.inject?.(['connection', 'webServer'], scope => {
    const lifetime = new AbortController()
    const probing = new Set()
    scope.effect(() => () => lifetime.abort(), 'model-proxy: stop diagnostics')
    scope.connection.rpc.handle(CHANNEL, async (method, payload, signal, peer) => {
      if (peer?.principal?.kind !== 'owner') return failure('forbidden')
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return failure('invalid')
      const cancel = AbortSignal.any([lifetime.signal, signal, peer.signal].filter(Boolean))
      if (cancel.aborted) return failure('cancelled')
      try {
        switch (method) {
          case 'catalog': return await catalog(scope.get('llm'), cancel)
          case 'preview': return preview(payload, currentRules)
          case 'clear':
            history.clear()
            return { ok: true, value: history.snapshot() }
          case 'logs': return { ok: true, value: history.snapshot() }
          case 'probe': {
            if (!text(payload.host, 255) || !Number.isInteger(payload.port)) return failure('invalid')
            const url = buildProxyUrl(payload.host, payload.port)
            const refused = code => ({ ok: true, value: { ok: false, code, latencyMs: 0 } })
            // Test unsaved local ports, but never let a draft choose an
            // arbitrary remote server. The CONNECT destination is fixed.
            if (!isLoopback(url) && !currentRules().some(rule => rule.proxyUrl === url)) return refused('not_allowed')
            if (probing.has(url) || probing.size >= MAX_PROBES) return refused('busy')
            probing.add(url)
            try {
              return { ok: true, value: await probeProxy(url, { signal: cancel }) }
            } finally {
              probing.delete(url)
            }
          }
          default: return failure('unknown-method')
        }
      } catch {
        // Never echo raw provider exceptions, request payloads, or URLs.
        return failure('unavailable')
      }
    })
  })
}
