// 主动发起的编辑器全屏确认流程。

const retryDelaysMs = [0, 100, 300, 700, 1_500, 3_000, 5_000]

export function createFullScreenEnsurer({client, identityProperty, subscribe, sendAndWait, debug = false}) {
  const requests = new Map()

  function log(message) {
    if (debug) f.show([`[全屏初始化][${client}] ${message}`], true)
  }

  function identity(ws) {
    return ws[identityProperty] || {}
  }

  function isBridgeHello(message) {
    return message?.type === 'bridge.hello' && message?.payload?.client === client
  }

  function projectTarget(message, ws, source) {
    const project = message.payload?.activeProject || message.payload?.activeEditor?.project
    const identityProjects = identity(ws).projects
    const fallback = Array.isArray(identityProjects) && identityProjects.length === 1 ? identityProjects[0] : null
    const name = project?.name || source?.projectName || fallback?.name
    if (!name) return null
    return {
      name,
      options: {
        instanceId: source?.instanceId,
        projectId: project?.projectId || source?.projectId || fallback?.projectId,
        projectBasePath: project?.basePath || source?.projectBasePath || fallback?.basePath,
      },
    }
  }

  function requestKey(ws, source) {
    return `${source?.instanceId || ''}:${identity(ws).connectionId || ''}`
  }

  function current(request) {
    return requests.get(request.key) === request
  }

  function finish(request) {
    if (!current(request)) return
    if (request.timer) clearTimeout(request.timer)
    requests.delete(request.key)
  }

  function stillEligible(request) {
    return Date.now() <= request.until
  }

  async function queryFullScreen(request) {
    log(`发送 command.isFullScreen；项目=${request.target.name}，第 ${request.attempt + 1} 次`)
    let result = await sendAndWait(request.target.name, {
      type: 'command.isFullScreen',
      payload: {},
    }, {...request.target.options, includeTarget: false, timeoutMs: 1_200})
    if (!result?.success && result.error?.code === 'UNKNOWN_COMMAND') {
      result = await sendAndWait(request.target.name, {
        type: 'command.getState',
        payload: {},
      }, {...request.target.options, includeTarget: false, timeoutMs: 1_200})
    }
    if (!result?.success) {
      log(`全屏状态查询失败；错误=${result?.error?.code || 'unknown'}；详情=${result?.error?.message || 'unknown'}`)
      return {value: null, unsupported: result?.error?.code === 'UNSUPPORTED'}
    }
    const value = result.data?.fullScreen
    log(`收到全屏状态；值=${typeof value === 'boolean' ? value : 'unknown'}`)
    return {value: typeof value === 'boolean' ? value : null, unsupported: false}
  }

  async function run(request) {
    if (!current(request) || !stillEligible(request)) return finish(request)
    request.running = true
    try {
      const state = await queryFullScreen(request)
      if (state.value === true) return finish(request)
      if (state.unsupported) return finish(request)
      if (state.value !== true) {
        log(`发送 command.fullScreen；项目=${request.target.name}`)
        const result = await sendAndWait(request.target.name, {
          type: 'command.fullScreen',
          payload: {},
        }, {...request.target.options, timeoutMs: 1_500})
        log(`command.fullScreen 已返回；成功=${result?.success === true}${result?.error ? `；错误=${result.error.code || 'unknown'}；详情=${result.error.message || 'unknown'}` : ''}`)
        if (result?.success === true) return finish(request)
      }
    } catch (error) {
      log(`全屏处理异常；${error?.message || error}`)
    } finally {
      request.running = false
    }

    if (!current(request) || !stillEligible(request)) return finish(request)
    const delay = retryDelaysMs[Math.min(request.attempt++, retryDelaysMs.length - 1)]
    log(`全屏尚未确认，${delay}ms 后重试`)
    request.timer = setTimeout(() => {
      request.timer = null
      run(request).catch(() => {})
    }, delay)
  }

  function ensureFullScreen(message, ws, source) {
    if (!isBridgeHello(message)) return
    const until = Number(message.payload?.startupFullScreenUntil)
    log(`收到 bridge.hello；fullScreen=${message.payload?.fullScreen ?? 'unknown'}，截至=${Number.isFinite(until) ? until - Date.now() : 'unknown'}ms`)
    if (!Number.isFinite(until) || until <= Date.now()) return log('不执行全屏：首次连接窗口已结束或不存在')
    if (message.payload?.fullScreen === true) return log('不执行全屏：握手已确认全屏')
    const target = projectTarget(message, ws, source)
    if (!target || !source?.instanceId) return log(`不执行全屏：${!target ? '未识别项目' : '缺少实例标识'}`)
    const request = {key: requestKey(ws, source), until, target, attempt: 0, timer: null, running: false}
    requests.set(request.key, request)
    log(`开始全屏确认；项目=${target.name}`)
    run(request).catch(() => finish(request))
  }

  const unsubscribe = subscribe('bridge.hello', ensureFullScreen)
  return {
    dispose() {
      unsubscribe()
      for (const request of requests.values()) if (request.timer) clearTimeout(request.timer)
      requests.clear()
    },
  }
}
