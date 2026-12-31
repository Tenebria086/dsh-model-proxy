import { addAbortListener } from 'node:events'
import { Agent, request } from 'node:http'
import { buildProxyUrl } from './rules.js'

const CONNECT_TARGET = 'api.openai.com:443'

/** @typedef {'connected'|'refused'|'unreachable'|'timeout'|'auth'|'rejected'|'protocol'|'cancelled'} ProbeCode */
/** @typedef {{ ok: boolean, code: ProbeCode, latencyMs: number, status?: number }} ProbeResult */

/** @returns {ProbeCode} */
function networkCode(error) {
  const code = error?.code
  if (code === 'ECONNREFUSED') return 'refused'
  if (code === 'ETIMEDOUT') return 'timeout'
  if (typeof code === 'string' && code.startsWith('HPE_')) return 'protocol'
  return 'unreachable'
}

/**
 * Ask the configured HTTP proxy to establish a tunnel, then close it.
 * @param {string} proxyUrl - canonical URL from buildProxyUrl.
 * @param {{ signal?: AbortSignal, timeoutMs?: number }} options
 * @returns {Promise<ProbeResult>}
 */
export async function probeProxy(proxyUrl, { signal, timeoutMs = 5000 } = {}) {
  const start = performance.now()
  const result = (code, status) => ({
    ok: code === 'connected',
    code,
    latencyMs: Math.round(performance.now() - start),
    ...(status === undefined ? {} : { status }),
  })

  if (signal?.aborted) return result('cancelled')

  let url
  try {
    if (typeof proxyUrl !== 'string') return result('protocol')
    url = new URL(proxyUrl)
    if (buildProxyUrl(url.hostname, url.port || 80) !== proxyUrl) return result('protocol')
  } catch {
    return result('protocol')
  }

  return new Promise(resolve => {
    let client
    let settled = false
    const timer = setTimeout(() => finish('timeout'), timeoutMs)
    const abort = signal && addAbortListener(signal, () => finish('cancelled'))

    function finish(code, status) {
      if (settled) return
      settled = true
      clearTimeout(timer)
      abort?.[Symbol.dispose]()
      client?.destroy()
      resolve(result(code, status))
    }

    try {
      client = request(url, {
        // A fresh agent connects only to the supplied port, independent of the process proxy.
        agent: new Agent(),
        method: 'CONNECT',
        path: CONNECT_TARGET,
        headers: { Host: CONNECT_TARGET },
      })
      client.once('error', error => finish(networkCode(error)))
      client.once('connect', (response, socket) => {
        // Node hands ownership of the CONNECT socket to this listener.
        socket.destroy()
        const status = response.statusCode
        if (!Number.isInteger(status) || status < 100 || status > 599) finish('protocol')
        else if (status === 200) finish('connected', status)
        else if (status === 407) finish('auth', status)
        else finish('rejected', status)
      })
      client.end()
    } catch (error) {
      finish(networkCode(error))
    }
  })
}
