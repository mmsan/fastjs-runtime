import {loadFeatureModule, assertFeatureEnabled, assertFeatureCandidate, featureConfigurationCandidate, assertFeatureContinuation, withFeatureInvocation, featureInvocationSourceHash, openFeatureConfiguration} from '../utils/feature-runtime.js'
import _ from 'lodash'
import {publishToFast} from '../utils/f-message.js'
import {To} from '../utils/channel.js'

const projectPaths = relativePath => f.jsPaths.map(root => f.path.join(root, relativePath)).filter(f.fs.existsSync)
const isModuleFile = filePath => ['.js', '.cjs'].includes(f.path.extname(filePath))

const handlerState = globalThis[Symbol.for('fast.handlers.state')] ??= {clipboardRunsMap: {}, focusRunsMap: new Map(), clipboardIdIndex: 0, focusCmdIndex: 0}
const focusRunsMap = handlerState.focusRunsMap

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


// region 焦点 默认命令

/**
 * 添加焦点命令s
 * @param cmds [{name,run}]
 * @param focusContent 环境(窗口信息)
 */
f.addFocusRuns = function(cmds, focusContent) {
  cmds = _.castArray(cmds)
  let resultObjs = cmds.map((cmd) => {
    cmd.id = handlerState.focusCmdIndex++
    if(!cmd.filePath) {
      let fromFile = _.find(f.getFilesFromException(new Error()), (file, k) => {
        return f.isValidFileRowCol(file)
      })
      cmd.filePath = fromFile
    }
    
    let featureSnapshot
    if(cmd.filePath || cmd.featureSnapshot) {
      try { featureSnapshot = assertFeatureCandidate(cmd.filePath, cmd.featureSnapshot) } catch { return }
    }
    focusRunsMap[cmd.id] = {
      ...cmd,
      featureSnapshot,
      sourceHash: cmd.sourceHash ?? (cmd.filePath ? featureInvocationSourceHash(cmd.filePath) : undefined),
      cmd: {...focusContent, ...cmd},
    }
    return {
      name: cmd.name,
      type: cmd.type,
      id: cmd.id,
      tip: cmd.tip,
      filePath: cmd.filePath,
      isDefault: cmd.isDefault,
    }
  })
  resultObjs = resultObjs.filter(Boolean)
  publishToFast(To.ListenFocusReturnCmd, JSON.stringify(resultObjs))
}


/** Cancels the focus-command scan started for the previous foreground window. */
export function cancelFocusCommands() {
  handlerState.focusAbortController?.abort()
}

/**
 * focusWindow ➞ 命令s
 * @param {object} focusContent
 */
export async function createFocusCmd(focusContent) {
  let abortController = handlerState.focusAbortController
  if(handlerState.focusHwnd !== focusContent.hwnd || !abortController || abortController.signal.aborted) {
    cancelFocusCommands()
    abortController = new AbortController()
    handlerState.focusAbortController = abortController
    handlerState.focusHwnd = focusContent.hwnd
  }
  focusContent.signal = abortController.signal
  f.debounce('_hwfn3', async () => {
    if(abortController.signal.aborted) return
    focusContent.clipboard = f.fast.clipboard
    const commandGroups = []
    let isFocusRunsAdded = false
    await f.util.readOrderedDirsAsync(projectPaths('focus-cmd'), {
      deepness: 2,
      fileCallback: async ({filePath}) => {
        if(abortController.signal.aborted) return true
        if(!isModuleFile(filePath)) {
          return
        }
        const cmds = []
        commandGroups.push(cmds)
        try {
          let featureSnapshot
          try {
            featureSnapshot = assertFeatureCandidate(filePath)
            const configuration = featureConfigurationCandidate(filePath)
            if(configuration) { cmds.push(configuration); return }
            assertFeatureEnabled(filePath)
          } catch { return }
          void withFeatureInvocation(filePath, async invocation => {
          if(abortController.signal.aborted || isFocusRunsAdded) return
          const {getCmds, run} = await loadFeatureModule(filePath)
          assertFeatureContinuation(filePath, invocation)

          assertFeatureContinuation(filePath, invocation)
          if(abortController.signal.aborted) return true
          if(getCmds) {
            let isGetCmdsDone = false
            let isGetCmdsTimeout = false
            let timeoutId = setTimeout(() => {
              if(isGetCmdsDone) return
              isGetCmdsTimeout = true
              // f.log(`getCmds 方法超时:\n${filePath}`, false)
            }, 3000)
            return Promise.resolve()
              .then(() => {
                assertFeatureContinuation(filePath, invocation)
                return getCmds(focusContent)
              })
              .then(cmdsTemp => {
                isGetCmdsDone = true
                clearTimeout(timeoutId)
                if(abortController.signal.aborted || isGetCmdsTimeout || isFocusRunsAdded) return
                assertFeatureContinuation(filePath, invocation)
                cmdsTemp?.forEach?.((cmd) => {
                  if(!isFocusRunsAdded) {
                    cmds.push({filePath, run, ...cmd, featureSnapshot, sourceHash: featureInvocationSourceHash(filePath)})
                  }
                })
              })
              .catch(e => {
                isGetCmdsDone = true
                clearTimeout(timeoutId)
                if(isGetCmdsTimeout || e.code === 'FAST_SCRIPT_NOT_AUTHORIZED') return
                f.error(e, false)
              })
          }
          }, featureSnapshot).catch(e => {
            if(e.code !== 'FAST_SCRIPT_NOT_AUTHORIZED') f.error(e, false)
          })
        } catch (e) {
          f.error(e, false)
        }
        
      },
    })


    _.delay(() => {
      if(abortController.signal.aborted) return
      isFocusRunsAdded = true
      f.addFocusRuns(commandGroups.flat(), focusContent)
    }, 300)
  }, {delay: 150, leading: true})
}

// endregion

export async function runFocusCommand(runFocus) {
  const {run, cmd, featureSnapshot, sourceHash} = focusRunsMap[parseInt(runFocus.id)] || {}
  if(!run) f.error(f.tLong({en: "Command is no longer available", "zh-CN": "命令已失效", "zh-TW": "命令已失效", es: "El comando ya no está disponible", ja: "コマンドは利用できなくなりました", de: "Der Befehl ist nicht mehr verfügbar", fr: "La commande n’est plus disponible", ko: "명령을 더 이상 사용할 수 없습니다"}), true)
  if(cmd?.configurationOnly) { assertFeatureCandidate(cmd.filePath,featureSnapshot); return openFeatureConfiguration(cmd.filePath) }
  if(cmd?.filePath || featureSnapshot) assertFeatureEnabled(cmd?.filePath, featureSnapshot)
  if(run) return invokeRegisteredCommand(cmd?.filePath, featureSnapshot, sourceHash, run, {...cmd, argStr: runFocus.args})
}
