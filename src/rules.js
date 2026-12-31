/**
 * Pure rule compilation and matching for dsh-model-proxy-router.
 *
 * A rule's `match` is `provider` or `provider/model`. `*` and `?` are glob
 * wildcards inside either segment. Provider matching ignores case; model
 * matching preserves it. The first matching rule wins.
 *
 * @module dsh-model-proxy-router/rules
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
  if (text === '' || /\s/.test(text) || text.endsWith('/')) return undefined
  const slash = text.indexOf('/')
  const provider = slash === -1 ? text : text.slice(0, slash)
  const model = slash === -1 ? undefined : text.slice(slash + 1)
  if (provider === '') return undefined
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
  if (typeof port !== 'number' && (typeof port !== 'string' || !/^\d+$/.test(port.trim()))) {
    throw new Error('invalid proxy port')
  }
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
 * Retain the position of unusable proxy destinations so the Host can block
 * their matches instead of falling through to another rule or direct access.
 * @param {unknown} rules - the raw `rules` config value.
 * @returns {{ rules: Array<object>, routes: Array<object>, invalid: Array<{ index: number, reason: string }> }} compiled rules and diagnostics.
 */
export function compileRules(rules) {
  const compiled = []
  const invalid = []
  if (!Array.isArray(rules)) throw new TypeError('model-proxy: rules must be an array')
  for (const [index, raw] of rules.entries()) {
    const expression = typeof raw?.match === 'string' ? raw.match.trim() : ''
    // An unreadable match has unknown scope. On initial load there is no
    // previous good snapshot, so keep earlier matches but never skip this row.
    const block = (reason, match = parseMatch('*')) => {
      invalid.push({ index, reason })
      compiled.push({ mode: 'blocked', match, index, expression })
    }
    if (raw === null || typeof raw !== 'object') {
      block('rule is not an object')
      continue
    }
    const match = parseMatch(expression)
    if (match === undefined) {
      block('empty or malformed match')
      continue
    }
    const mode = raw.mode ?? 'proxy'
    if (mode === 'direct') {
      compiled.push({ mode: 'direct', match, index, expression })
      continue
    }
    if (mode !== 'proxy') {
      block('mode must be proxy or direct', match)
      continue
    }
    let proxyUrl
    try {
      proxyUrl = buildProxyUrl(raw.host, raw.port)
    } catch (error) {
      block(error instanceof Error ? error.message : String(error), match)
      continue
    }
    compiled.push({ mode: 'proxy', match, proxyUrl, index, expression })
  }
  return { rules: compiled.filter(rule => rule.mode !== 'blocked'), routes: compiled, invalid }
}

/** Return only the fields shared by rule previews and the request history. */
export function describeRoute(rule) {
  return {
    mode: rule?.mode ?? 'default',
    index: rule?.index ?? null,
    match: rule?.expression || null,
    proxyUrl: rule?.proxyUrl ?? null,
  }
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
