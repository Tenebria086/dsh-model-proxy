/**
 * Pure rule compilation and matching for dsh-model-proxy.
 *
 * A rule's `match` is `provider` or `provider/model`. `*` and `?` are glob
 * wildcards inside either segment. Provider matching ignores case; model
 * matching preserves it. The first matching rule wins.
 *
 * @module dsh-model-proxy/rules
 */

const MAX_PORT = 65535

/**
 * Compile one glob segment into an anchored RegExp.
 * @param {string} pattern - glob pattern.
 * @param {boolean} caseInsensitive - ignore case for the whole segment.
 * @returns {RegExp} anchored matcher.
 */
function globToRegExp(pattern, caseInsensitive) {
  let source = '^'
  for (const ch of pattern) {
    if (ch === '*') source += '.*'
    else if (ch === '?') source += '.'
    else source += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  }
  return new RegExp(source + '$', caseInsensitive ? 'i' : '')
}

/**
 * Parse a rule's match expression.
 * @param {unknown} match - the configured expression.
 * @returns {{ provider: RegExp, model: RegExp | undefined } | undefined} compiled matchers, or undefined when empty or malformed.
 */
export function parseMatch(match) {
  const text = String(match ?? '').trim()
  if (text === '') return undefined
  const slash = text.indexOf('/')
  const provider = slash === -1 ? text : text.slice(0, slash)
  const model = slash === -1 ? undefined : text.slice(slash + 1)
  if (provider === '' || (slash !== -1 && model === '')) return undefined
  return {
    provider: globToRegExp(provider, true),
    model: model === undefined ? undefined : globToRegExp(model, false),
  }
}

/**
 * Build and validate the HTTP proxy URL for a rule.
 * @param {unknown} host - proxy host without scheme or port; IPv6 may be bare or bracketed.
 * @param {unknown} port - proxy port 1..65535.
 * @returns {string} `http://host:port` URL.
 */
export function buildProxyUrl(host, port) {
  const rawHost = String(host ?? '').trim()
  const portNumber = Number(port)
  if (rawHost === '' || /[\s/@?#\\]/.test(rawHost)) throw new Error('invalid proxy host')
  if (!Number.isInteger(portNumber) || portNumber < 1 || portNumber > MAX_PORT) {
    throw new Error('invalid proxy port')
  }
  const bracketed = rawHost.includes(':') && !rawHost.startsWith('[') ? `[${rawHost}]` : rawHost
  let url
  try {
    url = new URL(`http://${bracketed}:${portNumber}`)
  } catch {
    throw new Error('invalid proxy host')
  }
  if (url.protocol !== 'http:' || url.hostname === '' || url.pathname !== '/' || url.search !== '') {
    throw new Error('invalid proxy host')
  }
  return url.origin
}

/**
 * Compile a configured rule list. Malformed entries are reported for logging
 * and skipped; valid entries keep their configured order.
 * @param {unknown} rules - the raw `rules` config value.
 * @returns {{ rules: Array<object>, invalid: Array<{ index: number, reason: string }> }} compiled rules and diagnostics.
 */
export function compileRules(rules) {
  const compiled = []
  const invalid = []
  if (!Array.isArray(rules)) return { rules: compiled, invalid }
  for (const [index, raw] of rules.entries()) {
    if (raw === null || typeof raw !== 'object') {
      invalid.push({ index, reason: 'rule is not an object' })
      continue
    }
    const match = parseMatch(raw.match)
    if (match === undefined) {
      invalid.push({ index, reason: 'empty or malformed match' })
      continue
    }
    const mode = raw.mode ?? 'proxy'
    if (mode === 'direct') {
      compiled.push({ mode: 'direct', match })
      continue
    }
    if (mode !== 'proxy') {
      invalid.push({ index, reason: 'mode must be proxy or direct' })
      continue
    }
    let proxyUrl
    try {
      proxyUrl = buildProxyUrl(raw.host, raw.port)
    } catch (error) {
      invalid.push({ index, reason: error instanceof Error ? error.message : String(error) })
      continue
    }
    compiled.push({ mode: 'proxy', match, proxyUrl })
  }
  return { rules: compiled, invalid }
}

/**
 * Pick the first rule matching one model request.
 * @param {ReadonlyArray<object>} compiled - output of {@link compileRules}.
 * @param {unknown} provider - request provider route key.
 * @param {unknown} model - request model id.
 * @returns {object | undefined} the matching rule, or undefined to keep the process default.
 */
export function selectRule(compiled, provider, model) {
  const providerText = String(provider ?? '')
  const modelText = String(model ?? '')
  for (const rule of compiled) {
    if (!rule.match.provider.test(providerText)) continue
    if (rule.match.model !== undefined && !rule.match.model.test(modelText)) continue
    return rule
  }
  return undefined
}
