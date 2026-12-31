/**
 * Request-scoped proxy routing over undici's process-wide dispatcher.
 *
 * The router reads an AsyncLocalStorage set by the `llm/stream` listener.
 * Requests without a store keep using the dispatcher that was active before
 * this plugin installed, so unrelated traffic is untouched.
 *
 * @module dsh-model-proxy-router/router
 */

import { AsyncLocalStorage } from 'node:async_hooks'
import { Agent, ProxyAgent, getGlobalDispatcher, setGlobalDispatcher } from 'undici'

const requestRoute = new AsyncLocalStorage()
const routingDispatchers = new WeakMap()

function ruleKey(rule) {
  return rule.mode === 'direct' ? null : rule.proxyUrl
}

function inactiveError() {
  return new Error('Model proxy router is no longer active')
}

function restoreDispatcher(state) {
  if (state.active || state.pending !== 0) return
  const onIdle = state.onIdle
  state.onIdle = undefined
  onIdle?.()
  if (getGlobalDispatcher() !== state.dispatcher) return
  let previous = state.previous
  let previousState = routingDispatchers.get(previous)
  while (previousState && !previousState.active && previousState.pending === 0) {
    previous = previousState.previous
    previousState = routingDispatchers.get(previous)
  }
  setGlobalDispatcher(previous)
}

/**
 * Installs one routing dispatcher and owns every agent it creates.
 */
export class ProxyRouter {
  constructor() {
    this.state = undefined
    this.agents = new Map()
    this.entriesByAgent = new WeakMap()
    this.ownedEntries = new Set()
  }

  /**
   * Replace undici's global dispatcher with the routing dispatcher.
   * Calling it twice is a no-op.
   */
  install() {
    if (this.state?.active) return
    const previous = getGlobalDispatcher()
    const state = { owner: this, previous, dispatcher: undefined, active: true, pending: 0 }
    state.dispatcher = {
      dispatch(options, handler) {
        const route = requestRoute.getStore()
        if (route?.state !== state || route.agent === undefined) return previous.dispatch(options, handler)
        if (!state.active) throw inactiveError()
        return route.agent.dispatch(options, handler)
      },
      close() {
        return Promise.resolve()
      },
      destroy() {
        return Promise.resolve()
      },
    }
    setGlobalDispatcher(state.dispatcher)
    routingDispatchers.set(state.dispatcher, state)
    this.state = state
  }

  isActive() {
    return this.state?.active === true && getGlobalDispatcher() === this.state.dispatcher
  }

  currentRule() {
    const route = requestRoute.getStore()
    return route?.state.owner === this ? route.rule : undefined
  }

  /**
   * Get or create the agent for one compiled rule.
   * @param {{ mode: 'proxy', proxyUrl: string } | { mode: 'direct' }} rule - compiled rule.
   * @returns {import('undici').Dispatcher} the agent serving this rule.
   */
  agentFor(rule) {
    const key = ruleKey(rule)
    let entry = this.agents.get(key)
    if (entry !== undefined) return entry.agent
    const route = rule.mode === 'direct' ? { mode: 'direct' } : { mode: 'proxy', proxyUrl: rule.proxyUrl }
    entry = this.#createEntry(key, route, true)
    this.agents.set(key, entry)
    return entry.agent
  }

  /** Retire cached agents that have no remaining compiled rule. */
  retainRules(compiled) {
    const retained = new Set(compiled.map(ruleKey))
    for (const [key, entry] of this.agents) {
      if (retained.has(key)) continue
      this.agents.delete(key)
      entry.cached = false
      this.#closeIdleEntry(entry)
    }
  }

  #createEntry(key, rule, cached) {
    const agent = rule.mode === 'direct' ? new Agent() : new ProxyAgent({ uri: rule.proxyUrl })
    const entry = { agent, key, rule, cached, users: 0, closing: false }
    this.entriesByAgent.set(agent, entry)
    this.ownedEntries.add(entry)
    return entry
  }

  #closeIdleEntry(entry) {
    if (entry.cached || entry.users !== 0 || entry.closing) return
    entry.closing = true
    const settled = () => this.ownedEntries.delete(entry)
    void entry.agent.close().then(settled, settled)
  }

  #acquire(agent) {
    let entry = this.entriesByAgent.get(agent)
    if (entry === undefined) return { agent, rule: undefined }
    if (entry.closing) {
      // A lazy stream may start after its original pool was retired.
      entry = this.agents.get(entry.key) ?? this.#createEntry(entry.key, entry.rule, false)
    }
    entry.users++
    return {
      agent: entry.agent,
      rule: entry.rule,
      release: () => {
        entry.users--
        this.#closeIdleEntry(entry)
      },
    }
  }

  #run(state, lease, callback, release) {
    const routed = lease.agent !== undefined
    const settle = () => {
      release?.()
      if (routed) {
        state.pending--
        restoreDispatcher(state)
      }
    }
    if (routed) state.pending++
    let deferred = false
    try {
      const result = requestRoute.run({ state, agent: lease.agent, rule: lease.rule }, callback)
      if (typeof result?.then === 'function') {
        void Promise.resolve(result).then(settle, settle)
        deferred = true
      }
      return result
    } finally {
      if (!deferred) settle()
    }
  }

  #runWithAgent(state, agent, callback) {
    if (!state?.active || (agent && getGlobalDispatcher() !== state.dispatcher)) throw inactiveError()
    const lease = this.#acquire(agent)
    return this.#run(state, lease, callback, lease.release)
  }

  /**
   * Run a callback with one agent bound to the current async context.
   * @template T
   * @param {import('undici').Dispatcher | undefined} agent - selected agent or inherited dispatcher.
   * @param {() => T} callback - work to run in context.
   * @returns {T} the callback's result.
   */
  runWithAgent(agent, callback) {
    return this.#runWithAgent(this.state, agent, callback)
  }

  /**
   * Re-enter the agent context around every iteration of a lazily executed
   * async iterable, so the model SDK performs its HTTP call under the store
   * even though the consumer drives iteration later.
   * @param {AsyncIterable<unknown>} iterable - the adapter stream returned by `next()`.
   * @param {import('undici').Dispatcher | undefined} agent - selected agent or inherited dispatcher.
   * @returns {AsyncIterable<unknown>} wrapped iterable.
   */
  wrapIterable(iterable, agent) {
    const router = this
    const state = this.state
    return {
      [Symbol.asyncIterator]() {
        const iterator = router.#runWithAgent(state, agent, () => iterable[Symbol.asyncIterator]())
        let lease
        let pending = 0
        let releaseWhenIdle = false
        const bind = name => {
          const method = iterator[name]
          if (typeof method !== 'function' && name !== 'return') return undefined
          return async (...args) => {
            pending++
            try {
              if (!state.active || (agent && getGlobalDispatcher() !== state.dispatcher)) {
                releaseWhenIdle = true
                if (name === 'return') return { done: true, value: args[0] }
                throw inactiveError()
              }
              lease ??= router.#acquire(agent)
              const result = await router.#run(state, lease, () => (
                typeof method === 'function' ? method.apply(iterator, args) : { done: true, value: args[0] }
              ))
              if (result.done) releaseWhenIdle = true
              return result
            } catch (error) {
              releaseWhenIdle = true
              throw error
            } finally {
              pending--
              if (pending === 0 && releaseWhenIdle) {
                lease?.release?.()
                lease = undefined
                releaseWhenIdle = false
              }
            }
          }
        }
        return { next: bind('next'), return: bind('return'), throw: bind('throw') }
      },
    }
  }

  /**
   * Stop accepting work and destroy all owned agents. A dispatcher with an
   * executing call stays in the chain until that call can no longer dispatch.
   * @param {() => void} [onIdle] release transport guards after pending work settles.
   * @returns {Promise<void>} settlement after agent cleanup.
   */
  async uninstall(onIdle) {
    const state = this.state
    if (!state?.active) return
    state.active = false
    state.onIdle = onIdle
    restoreDispatcher(state)
    const entries = [...this.ownedEntries]
    this.agents.clear()
    this.ownedEntries.clear()
    await Promise.allSettled(entries.map(entry => {
      entry.closing = true
      return entry.agent.destroy()
    }))
  }
}
