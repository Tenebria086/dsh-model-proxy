/**
 * Request-scoped proxy routing over undici's process-wide dispatcher.
 *
 * The router reads an AsyncLocalStorage set by the `llm/stream` listener.
 * Requests without a store keep using the dispatcher that was active before
 * this plugin installed, so unrelated traffic is untouched.
 *
 * @module dsh-model-proxy/router
 */

import { AsyncLocalStorage } from 'node:async_hooks'
import { Agent, ProxyAgent, getGlobalDispatcher, setGlobalDispatcher } from 'undici'

/**
 * Installs one routing dispatcher and owns every agent it creates.
 */
export class ProxyRouter {
  constructor() {
    /** Per-request routing context: `{ agent }` while a matched model call runs. */
    this.storage = new AsyncLocalStorage()
    this.previousDispatcher = undefined
    this.router = undefined
    this.proxyAgents = new Map()
    this.directAgent = undefined
    this.installed = false
  }

  /**
   * Replace undici's global dispatcher with the routing dispatcher.
   * Calling it twice is a no-op.
   */
  install() {
    if (this.installed) return
    this.previousDispatcher = getGlobalDispatcher()
    const previous = this.previousDispatcher
    const storage = this.storage
    this.router = {
      dispatch(options, handler) {
        const store = storage.getStore()
        const target = store?.agent ?? previous
        return target.dispatch(options, handler)
      },
      close() {
        return Promise.resolve()
      },
      destroy() {
        return Promise.resolve()
      },
    }
    setGlobalDispatcher(this.router)
    this.installed = true
  }

  /**
   * Get or create the agent for one compiled rule.
   * @param {{ mode: 'proxy', proxyUrl: string } | { mode: 'direct' }} rule - compiled rule.
   * @returns {import('undici').Dispatcher} the agent serving this rule.
   */
  agentFor(rule) {
    if (rule.mode === 'direct') {
      if (this.directAgent === undefined) this.directAgent = new Agent()
      return this.directAgent
    }
    let agent = this.proxyAgents.get(rule.proxyUrl)
    if (agent === undefined) {
      agent = new ProxyAgent({ uri: rule.proxyUrl })
      this.proxyAgents.set(rule.proxyUrl, agent)
    }
    return agent
  }

  /**
   * Run a callback with one agent bound to the current async context.
   * @template T
   * @param {import('undici').Dispatcher} agent - agent selected for this request.
   * @param {() => T} callback - work to run in context.
   * @returns {T} the callback's result.
   */
  runWithAgent(agent, callback) {
    return this.storage.run({ agent }, callback)
  }

  /**
   * Re-enter the agent context around every iteration of a lazily executed
   * async iterable, so the model SDK performs its HTTP call under the store
   * even though the consumer drives iteration later.
   * @param {AsyncIterable<unknown>} iterable - the adapter stream returned by `next()`.
   * @param {import('undici').Dispatcher} agent - agent selected for this request.
   * @returns {AsyncIterable<unknown>} wrapped iterable.
   */
  wrapIterable(iterable, agent) {
    const storage = this.storage
    return {
      [Symbol.asyncIterator]() {
        const iterator = storage.run({ agent }, () => iterable[Symbol.asyncIterator]())
        const bind = name => {
          const method = iterator[name]
          if (typeof method !== 'function') return undefined
          return (...args) => storage.run({ agent }, () => method.apply(iterator, args))
        }
        return { next: bind('next'), return: bind('return'), throw: bind('throw') }
      },
    }
  }

  /**
   * Restore the previous global dispatcher and close every owned agent.
   * @returns {Promise<void>} settlement after restoration and best-effort cleanup.
   */
  async uninstall() {
    if (!this.installed) return
    this.installed = false
    if (getGlobalDispatcher() === this.router) setGlobalDispatcher(this.previousDispatcher)
    const agents = [...this.proxyAgents.values(), ...(this.directAgent === undefined ? [] : [this.directAgent])]
    this.proxyAgents.clear()
    this.directAgent = undefined
    await Promise.allSettled(agents.map(agent => agent.close()))
  }
}
