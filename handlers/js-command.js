import {loadFeatureModule, assertFeatureEnabled, assertFeatureContinuation, withFeatureInvocation, openFeatureConfiguration} from '../utils/feature-runtime.js'
import path from 'node:path'
import _ from 'lodash'
import {sendToFast, withInputTiming, inputTimingPoint, withAutoDotExecution, drainAutoDotWork} from '../utils/f-message.js'
import runtimeDb from '../utils/db.js'
import {beginCommandCandidates, withCommandCandidates} from './clipboard.js'

const __dirname = f.runtimePath
const handleException = error => {
  if(error?.isShow === false) return
  f.error(error, true)
}
const projectPaths = relativePath => f.jsPaths.map(root => f.path.join(root, relativePath)).filter(f.fs.existsSync)

async function handleClipboard(clipBoardContent) {
  if(clipBoardContent?.type === 'image' && clipBoardContent.imagePngBase64) {
    if(clipBoardContent.imagePngBase64.length > 24 * 1024 * 1024 ||
      clipBoardContent.imagePngBase64.length % 4 !== 0 ||
      !/^[A-Za-z0-9+/]*={0,2}$/.test(clipBoardContent.imagePngBase64))
      throw new Error(f.tLong({en: "Clipboard image exceeds the limit", "zh-CN": "剪贴板图像超出大小限制", "zh-TW": "剪貼簿圖像超出大小限制", es: "La imagen del portapapeles supera el límite", ja: "クリップボードの画像が上限を超えています", de: "Das Zwischenablagebild überschreitet das Limit", fr: "L’image du presse-papiers dépasse la limite", ko: "클립보드 이미지가 제한을 초과했습니다"}))
    clipBoardContent.imagePngBuffer = Buffer.from(clipBoardContent.imagePngBase64, 'base64')
    if(clipBoardContent.imagePngBuffer.length > 16 * 1024 * 1024 ||
      clipBoardContent.imagePngBuffer.toString('base64') !== clipBoardContent.imagePngBase64)
      throw new Error(f.tLong({en: "Clipboard PNG exceeds 16 MiB", "zh-CN": "剪贴板 PNG 超出 16 MiB", "zh-TW": "剪貼簿 PNG 超出 16 MiB", es: "El PNG del portapapeles supera los 16 MiB", ja: "クリップボードの PNG が 16 MiB を超えています", de: "Das Zwischenablage-PNG überschreitet 16 MiB", fr: "Le PNG du presse-papiers dépasse 16 MiB", ko: "클립보드 PNG가 16 MiB를 초과했습니다"}))
    delete clipBoardContent.imagePngBase64
  }
}

let argStrOld = {} // jsPath-child: argOld
/**
 * 执行 js | in 命令
 * @param msg
 */

async function runJsCmd(msg, isForCopy) {
  const command = typeof msg === 'string' ? JSON.parse(msg) : msg
  return withAutoDotExecution(command.autoDotToken, () => withInputTiming(command.inputTimingId, () => runJsCmdTimed(command, isForCopy)))
}

/** Runs the existing command with temporary, content-free timing checkpoints. */
async function runJsCmdTimed(msg, isForCopy) {
  let inputTimingPhase = inputTimingPoint('node-command-received')
  let cmd = msg
  f.docs.length = 0
  f.docFiles.length = 0
  
  if(_.isString(msg)) cmd = JSON.parse(msg)
  const manualCommand = cmd.isJsCmd && !cmd.isAuto && !cmd.typeEvent && !cmd.systemInitRunId && !isForCopy
  const candidates = manualCommand ? beginCommandCandidates() : undefined
  let featureSnapshot
  let autoDotSucceeded = false
  try {
    try { featureSnapshot = assertFeatureEnabled(cmd.file) } catch(error) {
      if(error.code !== 'FAST_SCRIPT_NOT_AUTHORIZED') throw error
      if(!cmd.isAuto) await openFeatureConfiguration(cmd.file)
      return
    }
    inputTimingPhase = inputTimingPoint('node-feature-enabled', inputTimingPhase)
    return await withFeatureInvocation(cmd.file, async invocation => {
    inputTimingPhase = inputTimingPoint('node-feature-invocation-ready', inputTimingPhase)
    await handleClipboard(cmd.clipboard)
    inputTimingPhase = inputTimingPoint('node-clipboard-ready', inputTimingPhase)
    let mo = await loadFeatureModule(cmd.file)
    inputTimingPhase = inputTimingPoint('node-command-imported', inputTimingPhase)
    assertFeatureContinuation(cmd.file, invocation)

    let {main} = mo
    if(cmd.typeEvent) {
      main = mo[cmd.typeEvent]
      cmd.search = cmd.arguments
    }
    if(!main) return
    
    if(!cmd.isAuto) f.lastRunnedJs = cmd.file
    inputTimingPhase = inputTimingPoint('node-history-ready', inputTimingPhase)
    f.inputBeginSpaces = ''
    if(cmd.arguments) {
      let matchs = cmd.arguments.match(/^\s*/)
      f.inputBeginSpaces = matchs[0]
    }
    f.isNullArgStr = _.isNil(cmd.arguments)
    let argStr = cmd.arguments || ''
    let keyOld = `${cmd.file}.${cmd.child || '___'}`
    if(!isForCopy && cmd.canArgOld) {
      let argOld = argStrOld[keyOld] || (await runtimeDb.hget('__tempKv', keyOld))
      if(argOld && _.isEmpty(_.trim(argStr))) {
        argStr = argOld
      }
    }
    f.context = f.fast.currentWindow
    f.child = cmd.child
    f.timeRunJsCmd = new Date()
    f.search = cmd.search
    f.argStrEnd = _.trimEnd(cmd.argStrEnd)
    // region has ds
    f.d = cmd.d
    f.isJsCmd = cmd.isJsCmd
    f.dStr = _.isNil(cmd.d) ? '' : cmd.d.toString()
    f.d2Str = _.isNil(cmd.d2) ? '' : cmd.d2.toString()
    f.d2 = cmd.d2
    f.ds = cmd.ds || {}
    
    
    f.has0 = cmd.has0 || ''
    f.has1 = cmd.has1 || ''
    f.has2 = cmd.has2 || ''
    f.has3 = cmd.has3 || ''
    f.has4 = cmd.has4 || ''
    f.has5 = cmd.has5 || ''
    f.has6 = cmd.has6 || ''
    f.has7 = cmd.has7 || ''
    f.has8 = cmd.has8 || ''
    f.has9 = cmd.has9 || ''
    f.has10 = cmd.has10 || ''
    f.has11 = cmd.has11 || ''
    f.has12 = cmd.has12 || ''
    f.has13 = cmd.has13 || ''
    f.has14 = cmd.has14 || ''
    f.has15 = cmd.has15 || ''
    f.has16 = cmd.has16 || ''
    f.has17 = cmd.has17 || ''
    f.has18 = cmd.has18 || ''
    f.has19 = cmd.has19 || ''
    f.has20 = cmd.has20 || ''
    f.has21 = cmd.has21 || ''
    f.has22 = cmd.has22 || ''
    f.has23 = cmd.has23 || ''
    f.has24 = cmd.has24 || ''
    f.has25 = cmd.has25 || ''
    f.has26 = cmd.has26 || ''
    f.has27 = cmd.has27 || ''
    f.has28 = cmd.has28 || ''
    f.has29 = cmd.has29 || ''
    f.ds0 = f.ds['0'] || ''
    f.ds1 = f.ds['1'] || ''
    f.ds2 = f.ds['2'] || ''
    f.ds3 = f.ds['3'] || ''
    f.ds4 = f.ds['4'] || ''
    f.ds5 = f.ds['5'] || ''
    f.ds6 = f.ds['6'] || ''
    f.ds7 = f.ds['7'] || ''
    f.ds8 = f.ds['8'] || ''
    f.ds9 = f.ds['9'] || ''
    f.ds10 = f.ds['10'] || ''
    f.ds11 = f.ds['11'] || ''
    f.ds12 = f.ds['12'] || ''
    f.ds13 = f.ds['13'] || ''
    f.ds14 = f.ds['14'] || ''
    f.ds15 = f.ds['15'] || ''
    f.ds16 = f.ds['16'] || ''
    f.ds17 = f.ds['17'] || ''
    f.ds18 = f.ds['18'] || ''
    f.ds19 = f.ds['19'] || ''
    f.ds20 = f.ds['20'] || ''
    f.ds21 = f.ds['21'] || ''
    f.ds22 = f.ds['22'] || ''
    f.ds23 = f.ds['23'] || ''
    f.ds24 = f.ds['24'] || ''
    f.ds25 = f.ds['25'] || ''
    f.ds26 = f.ds['26'] || ''
    f.ds27 = f.ds['27'] || ''
    f.ds28 = f.ds['28'] || ''
    f.ds29 = f.ds['29'] || ''
    f.hasx = f.has0 || f.has1 || f.has2 || f.has3 || f.has4 || f.has5 || f.has6 || f.has7 || f.has8 || f.has9 || f.has10 || f.has11 || f.has12 || f.has13 || f.has14 || f.has15 || f.has16 || f.has17 || f.has18 || f.has19 || f.has20 || f.has21 || f.has22 || f.has23 || f.has24 || f.has25 || f.has26 || f.has27 || f.has28 || f.has29
    
    f.hasIndex = cmd.hasIndex
    f.hass = []
    let hass = []
    _.forEach(f.hasIndex, (v, i) => {
      if(v !== -1) {
        hass.push({
          name: 'has' + i,
          v,
        })
      }
    })
    
    hass = _.sortBy(hass, 'v')
    f.hass = _.map(hass, 'name')
    
    // endregion
    f.argText = argStr
    inputTimingPhase = inputTimingPoint('node-command-context-ready', inputTimingPhase)
    if(!isForCopy) f.initArgStr?.()
    inputTimingPhase = inputTimingPoint('node-arguments-ready', inputTimingPhase)
    
    let that = {
      ...cmd,
      context: f.fast.currentWindow,
      child: cmd.child,
      argStr,
    }
    that = f.getProxyInThis(that)
    assertFeatureContinuation(cmd.file, invocation)
    inputTimingPhase = inputTimingPoint('node-command-main-begin', inputTimingPhase)
    let result = await withCommandCandidates(candidates, cmd.file, invocation, () => main.call(that, that))
    inputTimingPoint('node-command-main-end', inputTimingPhase)
    if(cmd.systemInitRunId) await f.trackStartupFeature?.(cmd.file, mo, result, invocation)
    assertFeatureContinuation(cmd.file, invocation)
    if(!isForCopy && cmd.canArgOld && !_.isEmpty(_.trim(argStr))) {
      argStrOld[keyOld] = argStr
      await runtimeDb.hset('__tempKv', keyOld, argStr)
    }
    if(isForCopy) return result
    // Commands may return a successful Host receipt directly, e.g. from openExplorer.
    const isReceipt = result?.result === true && !result.type && result.tag !== '__temp'
    if(result && !isReceipt) await sendToFast(result)
    autoDotSucceeded = true
    }, featureSnapshot)
  } catch (e) {
    if(e?.code !== 'FAST_SCRIPT_NOT_AUTHORIZED' || !e.staleInvocation) handleException(e)
    else if(!cmd.isAuto && !cmd.systemInitRunId) {
      f.info(f.tLong({en: 'Session changed. Please run the command again.', 'zh-CN': '会话已切换，请重新执行命令。', 'zh-TW': '工作階段已切換，請重新執行命令。', es: 'La sesión ha cambiado. Vuelve a ejecutar el comando.', ja: 'セッションが変わりました。コマンドを再実行してください。', de: 'Sitzung gewechselt. Bitte den Befehl erneut ausführen.', fr: 'La session a changé. Relancez la commande.', ko: '세션이 변경되었습니다. 명령을 다시 실행하세요.'}), false)
    }
  } finally {
    try { await drainAutoDotWork() } catch { autoDotSucceeded = false }
    if(cmd.autoDotResponseId) await sendToFast({type: 'autoDotComplete', autoDotResponseId: cmd.autoDotResponseId, success: autoDotSucceeded})
    inputTimingPoint('node-command-complete')
    if(cmd.systemInitRunId) await f.emit('systemInitDone', {runId: cmd.systemInitRunId, file: cmd.file})
  }
}

/** Dispatches authorized request scripts and replies to failures without prompting background callers. */
async function requestCommon(msg) {
  return withAutoDotExecution(msg.autoDotToken, () => withInputTiming(msg.inputTimingId, () => requestCommonTimed(msg)))
}

/** Times request preparation and the input-position completion callback without recording payloads. */
async function requestCommonTimed(msg) {
  let inputTimingPhase = inputTimingPoint('node-request-received')
  let {type, data} = msg
  if(type === 'gotoRecentScript') {
    const reply = {id: msg.id}
    try {
      const navigate = {ctrl3, ctrl4, ctrl5, ctrl6}
      if(!Object.hasOwn(navigate, data)) throw new TypeError('Invalid recent script shortcut')
      await navigate[data]()
    } catch(error) {
      reply.msg = error.message
      handleException(error)
    }
    await f.responseCommon(reply)
    return
  }
  try {
    if(_.startsWith(data, '{')) {
      msg.data = JSON.parse(data)
    }
  } catch (e) {
  }
  
  let file
  for(const requestPath of projectPaths('request')) {
    file = path.join(requestPath, _.kebabCase(type) + '.js')
    if(f.fs.existsSync(file)) break
    file = path.join(requestPath, type + '.js')
    if(f.fs.existsSync(file)) break
    file = null
  }
  if(!file) return
  
  try {
    const featureSnapshot = assertFeatureEnabled(file)
    return await withFeatureInvocation(file, async invocation => {
    inputTimingPhase = inputTimingPoint('node-request-invocation-ready', inputTimingPhase)
    let {main} = await loadFeatureModule(file)
    inputTimingPhase = inputTimingPoint('node-request-imported', inputTimingPhase)
    assertFeatureContinuation(file, invocation)

    if(!main) {
      return
    }
    assertFeatureContinuation(file, invocation)
    let r = await main({
      context: f.fast.currentWindow,
      ...msg
    })
    await drainAutoDotWork()
    inputTimingPoint('node-request-main-end', inputTimingPhase)
    assertFeatureContinuation(file, invocation)
    
    if(type === 'afterPosition' && msg.autoDotToken && msg.autoDotToken !== '0') {
      await sendToFast({type: 'autoDotAfterPositionComplete', autoDotResponseId: msg.id, success: r === true})
    } else if(r === true) {
      await f.responseCommon({
        id: msg.id,
      })
    } else if(_.isObject(r) && !_.isArray(r)) {
      await f.responseCommon({
        ...r,
        id: msg.id,
      })
    }
    }, featureSnapshot)
  } catch (e) {
    if(e.code !== 'FAST_SCRIPT_NOT_AUTHORIZED') handleException(e)
    if(type === 'afterPosition' && msg.autoDotToken && msg.autoDotToken !== '0') {
      await sendToFast({type: 'autoDotAfterPositionComplete', autoDotResponseId: msg.id, success: false})
      return
    }
    await f.responseCommon({
      id: msg.id,
      msg: e.message
    })
  }
}

function infoPosition() {
  let ls = [f.lastRunnedJs, f.lastRunnedJs2, f.lastRunnedJs3, f.lastRunnedJs4]
  ls = _.map(ls, (l, k) => {
    if(l) {
      let ll = l
      let jsPaths = _.map(f.jsPaths, (jsPath, k) => _.escapeRegExp(f.path.join(jsPath, '/')))
      l = _.replace(l,new RegExp(`(?<base>(${_.join(jsPaths, '|')}))`, 'g'), '//!!$<base>!!//')
      l = _.replace(l, /(?<row>:\d+(:\d+)?)/g, '//$<row>//')
      l = `[${l}](@goto ${ll})`
    }
    l = '//Ctrl+' + (k + 3) + `  ➞//  ` + l
    return l
  })
  
  f.info(`## //${f.icon.js} ${f.tLong({en: "Recent execution location", "zh-CN": "最近执行位置", "zh-TW": "最近執行位置", es: "Ubicación de ejecución reciente", ja: "最近の実行場所", de: "Letzter Ausführungsort", fr: "Emplacement de la dernière exécution", ko: "최근 실행 위치"})}//\n` + _.join(ls, '\n'), false, {tag: 'infoPosition'})
}

async function ctrl3() {
  if(f.lastRunnedJs) {
    await f.gotoJs(f.lastRunnedJs)
  }
  infoPosition()
}

async function ctrl4() {
  if(f.lastRunnedJs2) {
    await f.gotoJs(f.lastRunnedJs2)
  }
  infoPosition()
}

async function ctrl5() {
  if(f.lastRunnedJs3) {
    await f.gotoJs(f.lastRunnedJs3)
  }
  infoPosition()
}

async function ctrl6() {
  if(f.lastRunnedJs4) {
    await f.gotoJs(f.lastRunnedJs4)
  }
  infoPosition()
}

// endregion

export {ctrl3, ctrl4, ctrl5, ctrl6, requestCommon, runJsCmd}
