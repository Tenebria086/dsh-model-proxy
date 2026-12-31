import { describeRoute } from './rules.js'

const CAPACITY = 100

// Only keep a bounded, in-memory projection. Never retain a request, signal,
// response chunk, failure string or session identifier in the history.
export class RouteHistory {
  #entries = []
  #serial = 0
  #watchers = new Map()

  snapshot() {
    return { entries: this.#entries.map(row => ({ ...row })), capacity: CAPACITY }
  }

  clear() {
    for (const row of this.#watchers.keys()) this.#unwatch(row)
    this.#entries.length = 0
  }

  #unwatch(row) {
    const watcher = this.#watchers.get(row)
    if (!watcher) return
    watcher.signal.deref()?.removeEventListener('abort', watcher.cancel)
    this.#watchers.delete(row)
  }

  #finish(row, started, status) {
    if (row.status !== 'pending') return
    this.#unwatch(row)
    row.status = status
    row.durationMs = Math.round(performance.now() - started)
  }

  #watch(row, started, signal) {
    // The caller can stop pulling after cancellation. Do not depend on
    // another next() to mark the row, or pin the caller's AbortSignal.
    const cancel = () => this.#finish(row, started, 'aborted')
    if (signal.aborted) return cancel()
    this.#watchers.set(row, { signal: new WeakRef(signal), cancel })
    signal.addEventListener('abort', cancel, { once: true })
  }

  #start({ provider, model }, rule) {
    const row = {
      id: ++this.#serial,
      time: Date.now(),
      provider: label(provider),
      model: label(model),
      ...describeRoute(rule),
      status: 'pending',
      durationMs: null,
    }
    if (row.match) row.match = label(row.match)
    this.#entries.unshift(row)
    if (this.#entries.length > CAPACITY) this.#unwatch(this.#entries.pop())
    return row
  }

  blocked(options, rule) {
    const row = this.#start(options, rule)
    row.mode = 'blocked'
    row.status = 'blocked'
    row.durationMs = 0
  }

  /** Observe terminal chunks as well as synchronous and lazy adapter errors.
   * A cleared/evicted row can still finish but is never inserted a second time.
   */
  track(options, rule, open) {
    const row = this.#start(options, rule)
    const started = performance.now()
    const { signal } = options
    if (signal) this.#watch(row, started, signal)
    const finish = status => this.#finish(row, started, status)
    function fail(error) {
      finish(signal?.aborted || error?.name === 'AbortError' ? 'aborted' : 'error')
      throw error
    }
    let stream
    try {
      stream = open()
    } catch (error) {
      fail(error)
    }
    return {
      [Symbol.asyncIterator]() {
        let iterator
        try {
          iterator = stream[Symbol.asyncIterator]()
        } catch (error) {
          fail(error)
        }
        const forward = name => async (...args) => {
          try {
            const result = await iterator[name](...args)
            if (result.done) finish(name === 'return' || signal?.aborted ? 'aborted' : 'success')
            else if (result.value?.type === 'finish') {
              const kind = result.value.reason?.kind
              finish(kind === 'error' || kind === 'aborted' ? kind : 'success')
            }
            return result
          } catch (error) {
            fail(error)
          }
        }
        return {
          next: forward('next'),
          throw: typeof iterator.throw === 'function' ? forward('throw') : undefined,
          return: typeof iterator.return === 'function' ? forward('return') : async value => {
            finish('aborted')
            return { done: true, value }
          },
        }
      },
    }
  }
}

function label(value) {
  if (typeof value !== 'string') return ''
  return value.replace(/[\x00-\x1f\x7f]/g, ' ').slice(0, 512)
}
