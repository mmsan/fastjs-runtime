const defaultInitialTimeoutMs = 4_000
const defaultRetryTimeoutMs = 800
const defaultRetryIntervalMs = 1_000
const defaultRetryDurationMs = 60_000
const slowRetryIntervalMs = 2_000
const defaultLiveCacheMs = 5_000

/**
 * Create an editor bridge liveness checker with caching, shared in-flight checks, and background retries
 * @param {object} options - Liveness-check configuration
 * @param {Function} options.getTarget - Gets the current target to check
 * @param {Function} options.check - Performs a single liveness check
 * @param {Function} [options.getKey] - Reserved option; currently unused
 * @param {number} [options.initialTimeoutMs=4000] - Initial-check timeout in milliseconds
 * @param {number} [options.retryTimeoutMs=800] - Retry-check timeout in milliseconds
 * @param {number} [options.retryIntervalMs=1000] - Background retry interval in milliseconds
 * @param {number} [options.retryDurationMs=60000] - Fast retry period before continuing at a slower interval
 * @param {number} [options.liveCacheMs=5000] - Positive liveness-result cache duration in milliseconds
 * @returns {object} Methods for liveness checks, invalidation, and state queries
 */
export function createBridgeLiveChecker(options = {}) {
  if (typeof options.getTarget !== 'function') {
    throw new TypeError('createBridgeLiveChecker: getTarget must be a function')
  }
  if (typeof options.check !== 'function') {
    throw new TypeError('createBridgeLiveChecker: check must be a function')
  }

  const initialTimeoutMs = options.initialTimeoutMs ?? defaultInitialTimeoutMs
  const retryTimeoutMs = options.retryTimeoutMs ?? defaultRetryTimeoutMs
  const retryIntervalMs = options.retryIntervalMs ?? defaultRetryIntervalMs
  const retryDurationMs = options.retryDurationMs ?? defaultRetryDurationMs
  const liveCacheMs = options.liveCacheMs ?? defaultLiveCacheMs

  const state = {
    live: false,
    key: null,
    expiresAt: 0,
    initialTask: null,
    retryTask: null,
  }

  function getTarget() {
    try {
      return options.getTarget() || null
    } catch (error) {
      return null
    }
  }

  function getKey(target) {
    if (!target) return null
    if (target.key !== undefined) return target.key
    return target.ws || target.client?.ws || target.connectionId || target.instanceId || null
  }

  function getCurrentKey() {
    return getKey(getTarget())
  }

  function stopRetryTask(task = state.retryTask) {
    if (!task || state.retryTask !== task) return
    if (task.timer) clearTimeout(task.timer)
    state.retryTask = null
  }

  function setLive(live, key) {
    state.live = live
    state.key = key
    state.expiresAt = live ? Date.now() + liveCacheMs : 0
  }

  function applyResult(result) {
    const currentKey = getCurrentKey()
    if (result.key !== currentKey) return null

    if (!result.live) {
      setLive(false, result.key)
      return false
    }

    if (result.key === null) {
      setLive(false, currentKey)
      return false
    }

    setLive(true, result.key)
    return true
  }

  async function check(timeoutMs) {
    const target = getTarget()
    const key = getKey(target)
    if (!target || key === null) return {live: false, key: null}

    try {
      const live = await options.check(target, timeoutMs)
      return {live: live === true, key}
    } catch (error) {
      return {live: false, key}
    }
  }

  function scheduleRetry(key) {
    if (key !== getCurrentKey()) return
    if (state.retryTask?.key === key) return
    stopRetryTask()
    const task = {key, slowAfter: Date.now() + retryDurationMs, timer: null, promise: null}
    state.retryTask = task
    const retry = () => {
      if (state.retryTask !== task) return
      if (task.key !== getCurrentKey()) {
        stopRetryTask(task)
        return isLive()
      }
      task.timer = null

      task.promise = check(retryTimeoutMs)
        .then(result => {
          if (state.retryTask !== task) return false
          const applied = applyResult(result)
          if (applied === null) {
            stopRetryTask(task)
            return isLive()
          }
          if (applied) {
            stopRetryTask(task)
            return true
          }

          task.timer = setTimeout(retry, Date.now() >= task.slowAfter ? slowRetryIntervalMs : retryIntervalMs)
          task.timer.unref?.()
          return false
        })
        .catch(() => {
          if (state.retryTask === task) {
            task.timer = setTimeout(retry, Date.now() >= task.slowAfter ? slowRetryIntervalMs : retryIntervalMs)
            task.timer.unref?.()
          } else {
            stopRetryTask(task)
          }
          return false
        })
        .finally(() => {
          if (state.retryTask === task) task.promise = null
        })
    }

    task.timer = setTimeout(retry, retryIntervalMs)
    task.timer.unref?.()
  }

  function isLive() {
    const currentKey = getCurrentKey()
    if (state.live && state.key === currentKey && state.expiresAt > Date.now()) {
      return Promise.resolve(true)
    }

    if (state.initialTask?.key === currentKey) return state.initialTask.promise
    if (state.retryTask?.key === currentKey) {
      return state.retryTask.promise || Promise.resolve(false)
    }
    stopRetryTask()

    const task = {key: currentKey, promise: null}
    task.promise = check(initialTimeoutMs)
      .then(result => {
        if (state.initialTask !== task) return false
        const applied = applyResult(result)
        if (applied === null) return isLive()
        if (applied) {
          stopRetryTask(state.retryTask?.key === currentKey ? state.retryTask : null)
          return true
        }

        scheduleRetry(currentKey)
        return false
      })
      .catch(() => {
        if (state.initialTask === task) scheduleRetry(currentKey)
        return false
      })
      .finally(() => {
        if (state.initialTask === task) state.initialTask = null
      })

    state.initialTask = task
    return task.promise
  }

  function invalidate(key) {
    if (key !== undefined && key !== null && state.key !== key) return
    setLive(false, key === undefined || key === null ? null : key)
    const currentKey = getCurrentKey()
    if (state.initialTask?.key !== currentKey) scheduleRetry(currentKey)
  }

  function getState() {
    return {
      live: state.live && state.expiresAt > Date.now(),
      checkedAt: state.expiresAt ? state.expiresAt - liveCacheMs : 0,
      retrying: !!state.retryTask && (!!state.retryTask.timer || !!state.retryTask.promise),
    }
  }

  return {isLive, invalidate, getState}
}







