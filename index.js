/**
 * dsh-model-proxy Host half: routes model inference calls through the HTTP
 * proxy configured for their provider/model while leaving every other
 * outbound request on the process's existing dispatcher.
 *
 * @module dsh-model-proxy
 */

import Schema from '@deepseek-ai/schemastery'
import { compileRules, selectRule } from './src/rules.js'
import { ProxyRouter } from './src/router.js'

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

  ctx.effect(() => {
    router.install()
    return () => router.uninstall()
  }, 'dsh-model-proxy: routing dispatcher')

  let snapshot
  let compiled = []
  const currentRules = () => {
    const rules = config.rules.get() ?? []
    if (rules !== snapshot) {
      snapshot = rules
      const result = compileRules(rules)
      compiled = result.rules
      for (const bad of result.invalid) {
        logger.warn(`rule ${bad.index + 1} ignored: ${bad.reason}`)
      }
    }
    return compiled
  }

  ctx.on('llm/stream', (options, next) => {
    let rule
    try {
      rule = selectRule(currentRules(), options.provider, options.model)
    } catch (error) {
      logger.warn(`cannot evaluate rules: ${error instanceof Error ? error.message : String(error)}`)
      return next()
    }
    if (rule === undefined) return next()

    let agent
    try {
      agent = router.agentFor(rule)
    } catch (error) {
      logger.warn(`cannot use ${rule.proxyUrl ?? 'direct'} for ${options.provider}/${options.model}: ${error instanceof Error ? error.message : String(error)}`)
      return next()
    }
    return router.wrapIterable(router.runWithAgent(agent, () => next()), agent)
  })
}
