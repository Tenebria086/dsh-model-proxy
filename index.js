/**
 * dsh-model-proxy-router Host half: routes model inference calls through the HTTP
 * proxy configured for their provider/model while leaving every other
 * outbound request on the process's existing dispatcher.
 *
 * @module dsh-model-proxy-router
 */

import Schema from '@deepseek-ai/schemastery'
import { compileRules, selectRule } from './src/rules.js'
import { ProxyRouter } from './src/router.js'
import { PiTransport } from './src/pi-transport.js'
import { RouteHistory } from './src/history.js'
import { mountDiagnostics } from './src/diagnostics.js'

/** Validated configuration for the `model-proxy` row. */
export const Config = Schema.object({
  rules: Schema.array(Schema.object({
    match: Schema.string()
      .description('提供商，或 提供商/模型 模式；可用 * 与 ? 通配，第一条匹配生效')
      .default(''),
    mode: Schema.union(['proxy', 'direct'])
      .description('proxy 走该 HTTP 代理；direct 强制直连')
      .default('proxy'),
    host: Schema.string()
      .description('HTTP 代理主机，不含协议与端口')
      .default('127.0.0.1'),
    port: Schema.number()
      .step(1).min(1).max(65535)
      .description('HTTP 代理端口')
      .default(7890),
  }))
    .description('按顺序匹配的代理规则')
    .default([])
    .volatile(),
})

/**
 * Mount the request-scoped proxy router.
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host plugin context.
 * @param {{ rules: { get: () => unknown } }} config - validated volatile config.
 */
export function apply(ctx, config) {
  const logger = ctx.logger('model-proxy')
  const router = new ProxyRouter()
  const transport = new PiTransport(router)
  const history = new RouteHistory()

  ctx.effect(() => {
    router.install()
    return () => {
      history.clear()
      return router.uninstall(() => transport.dispose())
    }
  }, 'dsh-model-proxy-router: routing dispatcher')

  // Cordis validates a volatile candidate before publishing its references.
  // Reject the entire edit here so a bad destination cannot replace live rules.
  ctx.on('internal/config', (fiber, next) => {
    const raw = next()
    if (fiber !== ctx.fiber) return raw
    const candidate = Config(raw)
    const [bad] = compileRules(candidate.rules.get()).invalid
    if (bad) throw new Error(`model-proxy: rule ${bad.index + 1} — ${bad.reason}`)
    return raw
  })

  let snapshot = Symbol('not loaded')
  let compiled = []
  const currentRules = () => {
    const rules = config.rules.get()
    if (rules !== snapshot) {
      const result = compileRules(rules)
      router.retainRules(result.rules)
      compiled = result.routes
      snapshot = rules
      for (const bad of result.invalid) {
        logger.warn(`model-proxy: rule ${bad.index + 1} — ${bad.reason}`)
      }
    }
    return compiled
  }

  ctx.on('loader/volatile-update', () => { currentRules() })
  mountDiagnostics(ctx, currentRules, history)

  // Return a normal terminal chunk so the session can display the failure
  // without retrying a provider or invoking the underlying network adapter.
  function blocked(options, rule, detail) {
    history.blocked(options, rule)
    const message = 'model-proxy: ' + detail
    logger.warn(message)
    return (async function* () {
      yield { type: 'finish', reason: { kind: 'error', failure: { code: 'INVALID_CONFIG', message } } }
    })()
  }

  ctx.on('llm/stream', function (options, next) {
    let rule
    try {
      rule = selectRule(currentRules(), options.provider, options.model)
    } catch {
      return blocked(options, rule, '无法读取或匹配代理规则，请检查插件配置。')
    }
    if (!rule && !router.currentRule()) return history.track(options, rule, next)
    if (rule?.mode === 'blocked') return blocked(options, rule, `第 ${rule.index + 1} 条规则无效，请检查匹配式、代理地址和端口。`)

    let agent
    if (rule) {
      if (!router.isActive()) return blocked(options, rule, '网络分发器已被替换，请检查其他代理插件。')
      try {
        if (!transport.ensure(this, options.provider)) {
          return blocked(options, rule, '当前 DSH 适配器无法隔离该模型的网络连接，请检查版本。')
        }
        agent = router.agentFor(rule)
      } catch {
        return blocked(options, rule, '无法初始化指定的网络路由，请检查代理规则和 DSH 版本。')
      }
    }
    // An unmatched nested request must clear its parent's store during both
    // stream construction and lazy iteration.
    return history.track(options, rule, () => router.wrapIterable(router.runWithAgent(agent, next), agent))
  })
}
