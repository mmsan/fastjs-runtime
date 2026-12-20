import {loadFeatureModule, assertFeatureEnabled, assertFeatureCandidate, featureConfigurationCandidate, assertFeatureContinuation, withFeatureInvocation, featureInvocationSourceHash, currentFeatureInvocationFile, openFeatureConfiguration} from '../utils/feature-runtime.js'
import {fileURLToPath} from 'node:url'
import {AsyncLocalStorage} from 'node:async_hooks'
import path from 'node:path'
import _ from 'lodash'
import {publishToFast} from '../utils/f-message.js'
import {To} from '../utils/channel.js'

const handleException = error => f.error(error, true)
const projectPaths = relativePath => f.jsPaths.map(root => f.path.join(root, relativePath)).filter(f.fs.existsSync)
const isModuleFile = filePath => ['.js', '.cjs'].includes(f.path.extname(filePath))

const handlerState = globalThis[Symbol.for('fast.handlers.state')] ??= {clipboardRunsMap: {}, focusRunsMap: new Map(), clipboardIdIndex: 0, focusCmdIndex: 0}
const clipboardRunsMap = handlerState.clipboardRunsMap
const commandCandidates = new AsyncLocalStorage()
const candidateWindowMs = 500
const windowReadyMs = 1500
let latestCommand = 0

/** Start the deadline at dispatch, including module loading time. */
export function beginCommandCandidates() {
  return {generation: ++latestCommand, deadline: performance.now() + candidateWindowMs, items: [], closed: false}
}

/** A newer manual command supersedes all pending candidates from older commands. */
function isCurrentCommand(batch) {
  return batch.generation === latestCommand && !f.fast.hasPerfectMatch
}

/** Only the script, not the window opening on its behalf, consumes the candidate budget. */
function acceptsCandidates(batch) {
  return isCurrentCommand(batch) && performance.now() < batch.deadline
}

/** Keep synchronous addRun calls together and publish only while the original command is live. */
export async function withCommandCandidates(batch, file, invocation, execute) {
  return commandCandidates.run(batch, async () => {
    if (!batch) return execute()
    try {
      const result = await execute()
      batch.closed = true
      if (!batch.items.length || !acceptsCandidates(batch)) return result
      assertFeatureContinuation(file, invocation)
      const readyBy = performance.now() + windowReadyMs
      await f.openFastCmd()
      // Leave room for the Host's own delayed open if visibility notifications are unavailable.
      const pollUntil = readyBy - 200
      while (!f.isFastVisible && isCurrentCommand(batch) && performance.now() < pollUntil) {
        await f.sleep(20)
      }
      if (!isCurrentCommand(batch) || performance.now() >= readyBy) return result
      assertFeatureContinuation(file, invocation)
      const visible = f.isFastVisible
      const commands = batch.items.map(({cmd, filePath}) => {
        cmd.isShowLater = visible
        return addRun_({cmd, run: cmd.run, filePath})
      })
      if (isCurrentCommand(batch)) publishToFast(To.ListenClipboardReturnCmd, JSON.stringify(commands))
      return result
    } finally {
      batch.closed = true
      batch.items.length = 0
    }
  })
}

/** A stored closure stays bound to its registered bytes; every use gets a fresh admission. */
async function invokeRegisteredCommand(filePath, featureSnapshot, sourceHash, run, args) {
  return withFeatureInvocation(filePath, async invocation => {
    assertFeatureContinuation(filePath, invocation)
    if(featureInvocationSourceHash(filePath) !== sourceHash) {
      const error = new Error('Command source changed; refresh commands before running')
      error.code = 'FAST_SCRIPT_STALE_COMMAND'
      throw error
    }
    await loadFeatureModule(filePath)
    assertFeatureContinuation(filePath, invocation)

    assertFeatureContinuation(filePath, invocation)
    return await run(args)
  }, featureSnapshot)
}

let clipboardGeneration = 0
let clipboardExpiryTimer

/** Releases payloads and command closures from one clipboard generation. */
function releaseClipboard(content) {
  if(!content) return
  for(const key of Object.keys(clipboardRunsMap)) {
    if(clipboardRunsMap[key]?.cmd?.__clipGeneration === content.__clipGeneration) {
      delete clipboardRunsMap[key]
    }
  }
  delete content.imagePngBuffer
  delete content.imagePngBase64
  delete content.imageName
  delete content.files
  delete content.text
  delete content.html
}

// region 监听 剪切板
/** Replaces the current payload, keeping only its text/HTML, files, or image group. */
function updateClipboard(content) {
  if(content.type === 'image') {
    if(typeof content.imagePngBase64 !== 'string' || content.imagePngBase64.length > 24 * 1024 * 1024 ||
      content.imagePngBase64.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(content.imagePngBase64))
      throw new Error(f.tLong({en: "Clipboard image exceeds the limit", "zh-CN": "剪贴板图像超出大小限制", "zh-TW": "剪貼簿圖像超出大小限制", es: "La imagen del portapapeles supera el límite", ja: "クリップボードの画像が上限を超えています", de: "Das Zwischenablagebild überschreitet das Limit", fr: "L’image du presse-papiers dépasse la limite", ko: "클립보드 이미지가 제한을 초과했습니다"}))
    content.imagePngBuffer = Buffer.from(content.imagePngBase64, 'base64')
    if(content.imagePngBuffer.length > 16 * 1024 * 1024 ||
      content.imagePngBuffer.toString('base64') !== content.imagePngBase64)
      throw new Error(f.tLong({en: "Clipboard PNG exceeds 16 MiB", "zh-CN": "剪贴板 PNG 超出 16 MiB", "zh-TW": "剪貼簿 PNG 超出 16 MiB", es: "El PNG del portapapeles supera los 16 MiB", ja: "クリップボードの PNG が 16 MiB を超えています", de: "Das Zwischenablage-PNG überschreitet 16 MiB", fr: "Le PNG du presse-papiers dépasse 16 MiB", ko: "클립보드 PNG가 16 MiB를 초과했습니다"}))
    delete content.imagePngBase64
  }
  if(content.type !== 'text' && content.type !== 'html') {
    delete content.text
    delete content.html
  }
  if(content.type !== 'files') delete content.files
  if(content.type !== 'image') {
    delete content.imagePngBuffer
    delete content.imagePngBase64
    delete content.imageName
  }
  if(clipboardExpiryTimer) clearTimeout(clipboardExpiryTimer)
  releaseClipboard(f.fast.clipboard)
  content.__clipGeneration = ++clipboardGeneration
  content.fromFile = f.editorBridge?.invokeCurrent?.('getCurrentFilePath') || ''
  f.fast.clipboard = content
  clipboardExpiryTimer = setTimeout(() => {
    if(f.fast.clipboard === content) f.fast.clipboard = {}
    releaseClipboard(content)
    clipboardExpiryTimer = undefined
  }, 300_000).unref()
}

async function onClipBoardChange(content) {
  updateClipboard(content)
  if(content.time) {
    content.time = new Date(content.time)
  }
}

// endregion

// region 剪切板 命令
let lastTimeClipFiles = 0
const disabledInput = () => {}

/**
 * 剪切板内容 ➞ cmds
 * 参数属性:
 *  - type: text | html | file
 *  - text
 *  - html
 *  - files
 * @param {object} clipBoardContent 剪切板内容
 */
async function createClipboardCmd(clipBoardContent) {
  clipBoardContent = {...clipBoardContent}
  // Clipboard restoration events do not replace the query owning delayed results.
  clipBoardContent.__clipQuery = f.fast.clipboardQuery = {}
  if(clipBoardContent.type === 'text') {
    await f.isRunningF13({data: 'true'})
  }
  
  f.fast.editable = !clipBoardContent.disable
  f.fast._perfectMatchSent = null
  
  const input = f.input
  const {inputCode, inputString} = input
  if(clipBoardContent.disable) {
    input.inputCode = disabledInput
    input.inputString = disabledInput
  }
  try {
    await createClipboardCmd_(clipBoardContent)
  } catch (e) {
    handleException(e)
  }
  
  f.fast.editable = true
  if(clipBoardContent.disable) {
    if(input.inputCode === disabledInput) input.inputCode = inputCode
    if(input.inputString === disabledInput) input.inputString = inputString
  }
  
  if(clipBoardContent.type === 'text') {
    await f.fast._perfectMatchSent
    await f.isRunningF13({data: 'false'})
  }
}

/**
 * 剪切板内容 ➞ 命令s
 * 参数属性:
 *  - type: text | html | file
 *  - text
 *  - html
 *  - files
 *  - fromWindow 起源窗口句柄
 * @param {object} clipBoardContent 剪切板内容
 */
async function createClipboardCmd_(clipBoardContent) {
  let idIndex = 0
  let cmds = []
  let cmdsHigh = []
  let cmdsLow = []
  const pendingRuns = []
  
  f.__endReturnOfText = ''
  f.fast._perfectMatchTime = new Date(0)
  switch(clipBoardContent.type) {
    case 'text':
      clipBoardContent.text = clipBoardContent.text || ''
      f.__endReturnOfText = _.first(clipBoardContent.text?.match(/\r?\n\s*$/g))
      f.isEndWrap = /\r?\n$/g.test(clipBoardContent.text)
      
      // 空字符串 退出
      if(!clipBoardContent.text || clipBoardContent.text.match(/^\s*$/)) {
        return
      }
      
      clipBoardContent.text = _.replace(clipBoardContent.text, /\r?\n/g, '\n')
      _.unset(clipBoardContent, 'lines')
      _.unset(clipBoardContent, 'textTrimEnd')
      _.unset(clipBoardContent, 'textTrim')
      let clipBoardContent_ = clipBoardContent
      clipBoardContent = new Proxy(clipBoardContent_, {
        get(target, k) {
          if(!_.has(target, k)) {
            if(k === 'textTrimEnd') {
              clipBoardContent_.textTrimEnd = _.trimEnd(clipBoardContent_.text)
            } else if(k === 'textTrim') {
              clipBoardContent_.textTrim = _.trim(clipBoardContent_.text)
            } else if(k === 'lines') {
              clipBoardContent_.lines = _.split(clipBoardContent_.text, /\r?\n/g)
            } else if(k === 'texts') {
              clipBoardContent_.texts = []
            }
          }
          
          if(k === 'lines') {
            return [..._.get(target, k)]
          }
          return _.get(target, k)
        }
      })
      
      break
    case 'html':
      clipBoardContent.html = clipBoardContent.html || ''
      // 空字符串 退出
      if(!clipBoardContent.html || clipBoardContent.html.match(/^\s*$/)) {
        return
      }
      break
    default:
      break
  }
  
  if(!clipBoardContent.text && !clipBoardContent.html &&
    !clipBoardContent.files && !clipBoardContent.imagePngBuffer) {
    return
  }
  
  _.unset(clipBoardContent, 'id')
  clipBoardContent.text ||= ''
  clipBoardContent.html ||= ''
  
  // 文件优先
  if(_.size(clipBoardContent.files) > 0) {
    lastTimeClipFiles = _.now()
  } else {
    if(new Date() - lastTimeClipFiles < 300) {
      return
    }
  }
  
  let mPaths = projectPaths(path.join('clipboard-cmd', clipBoardContent.type))
  const isSearch = clipBoardContent.isSearch && !await f.isInputable()
  
  function addRun(cmd, run, filePath, featureSnapshot, sourceHash) {

    if(f.fast.hasPerfectMatch) return
    
    if(clipBoardContent.lastId) {
      let last = clipboardRunsMap[clipBoardContent.lastId]
      if(last && cmd.id === clipBoardContent.lastId) {
        const {run, filePath, featureSnapshot, sourceHash} = last
        last.__createTime = new Date()
        f.lastRunnedJs = filePath
        cmd = {...clipBoardContent, ...cmd}
        assertFeatureEnabled(filePath, featureSnapshot)
        pendingRuns.push(invokeRegisteredCommand(filePath, featureSnapshot, sourceHash, run, cmd))
        f.fast.hasPerfectMatch = true
        return
      }
      
      return
    }
    cmd = {...clipBoardContent, ...cmd}
    let c = addRun_({
      run,
      cmd,
      filePath,
      featureSnapshot,
      sourceHash,
      __createTime: new Date(),
    })
    cmd.id = c.id
    return cmd
  }
  
  
  async function fileCallback({filePath}) {
    if(!isModuleFile(filePath)) return
    if(isSearch && !/-search\.(js|cjs)$/.test(filePath)) return
    
    if(f.fast.hasPerfectMatch) {
      // f.lastRunnedJs = filePath
      return true
    }
    
    let lang = _.first(f.path.join(filePath).match(/(?<=[\/\\](\d+-)?lang[\/\\])[A-Za-z0-9]+\b/) || [])
    if(lang && f.editCodeType !== lang) return
    
    this.type = _.first(f.getTypesForIn())
    let featureSnapshot
    try {
      featureSnapshot = assertFeatureCandidate(filePath)
      const configuration = featureConfigurationCandidate(filePath)
      if(configuration) { cmds.push(addRun(configuration,configuration.run,filePath,featureSnapshot)); return }
      assertFeatureEnabled(filePath)
    } catch { return }
    let getCmdsStarted = new Date()
    let timeoutId
    try {
      // Timing out stops waiting only. The underlying invocation keeps its lease until completion.
      const result = await Promise.race([
        withFeatureInvocation(filePath, async invocation => {
          const {getCmds, run, isInvalid} = await loadFeatureModule(filePath)
          assertFeatureContinuation(filePath, invocation)

          assertFeatureContinuation(filePath, invocation)
          if(isInvalid || !getCmds) return
          const cmdsTemp = await getCmds(clipBoardContent)
          assertFeatureContinuation(filePath, invocation)
          return {cmdsTemp, run, sourceHash: featureInvocationSourceHash(filePath)}
        }, featureSnapshot),
        new Promise(resolve => { timeoutId = setTimeout(resolve, candidateWindowMs) }),
      ])
      if(!result) return
      const {cmdsTemp, run, sourceHash} = result
        if(clipBoardContent.isForCode) return
        assertFeatureEnabled(filePath, featureSnapshot)
        add()
        
        /*
        getCmds() 结果有 3 种情况
        情况1: []
        情况2:
        {
          cmdsHigh:[],
          cmds:[],
          cmdsLow:[]
        }
         */
        function add() {
          //  ↑↑↑
          if(cmdsTemp && cmdsTemp.cmdsHigh && cmdsTemp.cmdsHigh.forEach) {
            cmdsTemp.cmdsHigh.forEach((cmd) => {
              if(cmd.isDefault === undefined) cmd.isDefault = true
              cmdsHigh.push(addRun(cmd, run, filePath, featureSnapshot, sourceHash))
            })
          }
          
          // ↑↑
          if(cmdsTemp && cmdsTemp.cmds && cmdsTemp.cmds.forEach) {
            cmdsTemp.cmds.forEach((cmd) => {
              // 上限 20
              if(idIndex > 20) return
              cmds.push(addRun(cmd, run, filePath, featureSnapshot, sourceHash))
            })
          }
          
          // ↑
          if(cmdsTemp && cmdsTemp.cmdsLow && cmdsTemp.cmdsLow.forEach) {
            cmdsTemp.cmdsLow.forEach((cmd) => {
              // 上限 20
              if(idIndex > 20) return
              cmdsLow.push(addRun(cmd, run, filePath, featureSnapshot, sourceHash))
            })
          }
          
          // getCmds ➞ []
          if(cmdsTemp && cmdsTemp.forEach) {
            cmdsTemp.forEach((cmd) => {
              // 上限 20
              if(idIndex > 20) return
              cmds.push(addRun(cmd, run, filePath, featureSnapshot, sourceHash))
            })
          }
        }
      } catch (e) {
        handleException(e)
      } finally {
        clearTimeout(timeoutId)
        if(!f.fast.hasPerfectMatch) {
          let duration = new Date() - getCmdsStarted
          if(duration > 25) f.info(`\`${f.icon.scissors}\` \`[**${duration} ms**](${f.tLong({"zh-CN": "耗时", "en": "Elapsed time", "zh-TW": "耗時", "ja": "経過時間", "es": "Tiempo transcurrido", "de": "Dauer", "fr": "Durée", ko: "소요 시간"})})\` [//${filePath}//](@goto ${filePath})`, false)
        }
      }
  }
  
  
  await f.util.readOrderedDirsAsync(mPaths, {
    deepness: 5,
    fileCallback,
  })
  f.timeFindChildName = new Date(0)
  
  await Promise.all(pendingRuns)
  if(clipBoardContent.isForCode) return
  await f.sleep(200)
  if(f.fast.hasPerfectMatch) return
  
  cmds = [...cmdsHigh, ...cmds, ...cmdsLow]
  if(cmds.length > 0) {
    let resultObjs = cmds.map(({name, tip, tips, id, icon, isShowLater, canArgs, isDefault, needsEncryptionPassword}) =>
      ({name, tip, tips, id, icon, isShowLater, canArgs, isDefault,
        needsEncryptionPassword: needsEncryptionPassword === true || undefined,
        filePath: clipboardRunsMap[id]?.filePath}))
    
    publishToFast(To.ListenClipboardReturnCmd, JSON.stringify(resultObjs))
  }
}

/**
 * 手动 JS 命令在 500 ms 内返回时自动打开候选窗口。只有 isDefault 为 true 才直接列出。
 * @param cmd {run, name, id, fileNameCmd, isShowLater:不弹窗, isDefault:默认显示命令}
 */
f.addRun = function({run, name}) {
  if(f.fast.hasPerfectMatch) return
  const batch = commandCandidates.getStore()
  if(batch && (batch.closed || !acceptsCandidates(batch))) return
  
  if(!name) return
  
  let cmd = arguments[0]
  if(!cmd.filePath) {
    cmd.filePath = currentFeatureInvocationFile()
    if(!cmd.filePath) {
      const callers = f.getFilesFromException(new Error()).slice(1)
      cmd.filePath = callers.find(file => f.isValidFileRowCol(file)) || callers[0]
    }
  }
  if(cmd.filePath) cmd.filePath = commandSourcePath(cmd.filePath)
  let cmd_ = {...cmd, filePath: cmd.fileNameCmd || cmd.filePath}
  if(f.fast.clipboard?.type === 'image') cmd_.__clipGeneration = f.fast.clipboard.__clipGeneration
  if(batch && !cmd_.isShowLater) {
    batch.items.push({cmd: cmd_, filePath: cmd.filePath})
    return
  }
  let cc = addRun_({cmd: cmd_, run, filePath: cmd.filePath})
  
  cmd_.id = cc.id
  
  let resultObjs = [cmd_].map((cmd) => {
    return cmd_
  })
  
  publishToFast(To.ListenClipboardReturnCmd, JSON.stringify(resultObjs))
}

/** Converts a stack location or module URL to the physical registration source. */
function commandSourcePath(value) {
  const location = String(value).replace(/:\d+:\d+$/, '')
  return location.startsWith('file:') ? fileURLToPath(new URL(location)) : path.resolve(location)
}

function addRun_({run, cmd, filePath, featureSnapshot, sourceHash}) {
  if(!cmd) return
  
  f.__lastAddCmdTime = new Date()
  
  cmd.id = cmd.id || handlerState.clipboardIdIndex++ + '__'
  run = run || cmd.run
  filePath = filePath || cmd.filePath
  if(filePath) filePath = commandSourcePath(filePath)
  if(filePath || featureSnapshot) featureSnapshot = assertFeatureCandidate(filePath, featureSnapshot)
  clipboardRunsMap[cmd.id] = {
    run,
    cmd,
    filePath,
    featureSnapshot,
    sourceHash: sourceHash ?? (filePath ? featureInvocationSourceHash(filePath) : undefined),
    __createTime: new Date(),
  }
  
  
  // clear
  let delay = 300_000
  f.debounce('_s4i2k', () => {
    let removes = []
    _.forOwn(clipboardRunsMap, (v, k) => {
      if(new Date() - v.__createTime >= delay) {
        removes.push(k)
      }
    })
    _.forEach(removes, (remove, i) => {
      _.unset(clipboardRunsMap, remove)
    })
  }, {delay})
  
  
  return cmd
}


// endregion

// region onInput 命令

/**
 * onInput ➞ 命令s
 * @param {object} clipBoardContent 剪切板内容
 */
async function onInput(msg) {
  let idIndex = 0
  let cmds = []
  await f.util.readOrderedDirsAsync(projectPaths('on-input'), {
    fileCallback: async ({filePath}) => {
      if(!isModuleFile(filePath)) {
        return
      }
      
      let featureSnapshot
      try { featureSnapshot = assertFeatureEnabled(filePath) } catch { return }
      return withFeatureInvocation(filePath, async invocation => {
      const {getCmds, run} = await loadFeatureModule(filePath)
      assertFeatureContinuation(filePath, invocation)

      assertFeatureContinuation(filePath, invocation)
      f.lastRunnedJs = filePath
      if(getCmds) {
        assertFeatureContinuation(filePath, invocation)
        let cmdsTemp = await getCmds({input: msg})
        assertFeatureContinuation(filePath, invocation)
        cmdsTemp && cmdsTemp.forEach && cmdsTemp.forEach((cmd) => {
          // 上限 20
          if(idIndex > 20) {
            return
          }
          
          cmds.push(addRun_({
            run,
            cmd: {input: msg, ...cmd},
            filePath,
            featureSnapshot,
            sourceHash: featureInvocationSourceHash(filePath),
          }))
          
        })
      }
      }, featureSnapshot)
    },
  })
  
  if(cmds.length > 0) {
    let resultObjs = cmds.map(({name, id}) => {
      return {name, id, filePath: clipboardRunsMap[id].filePath}
    })
    publishToFast(To.ListenClipboardReturnCmd, JSON.stringify(resultObjs))
  }
}

// endregion

export {createClipboardCmd, onClipBoardChange, onInput, updateClipboard}

export async function runClipboardCommand(runObj) {
  const item = clipboardRunsMap[runObj.id]
  if(!item) return
  const {run, cmd, filePath, featureSnapshot, sourceHash} = item
  if(cmd?.configurationOnly) { assertFeatureCandidate(filePath,featureSnapshot); return openFeatureConfiguration(filePath) }
  assertFeatureEnabled(filePath, featureSnapshot)
  f.lastRunnedJs = filePath
  return invokeRegisteredCommand(filePath, featureSnapshot, sourceHash, run, {...cmd, ...runObj})
}
