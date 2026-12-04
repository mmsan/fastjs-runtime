/**
 * 监听 fastJs 文件变更
 */

import {environmentDefaults} from '../utils/environment-defaults.js'
import {fileURLToPath as __fileURLToPath} from 'node:url'
import {dirname as __pathDirname} from 'node:path'
import f from '../utils/f.js'
import _ from 'lodash'
import {withFeatureInvocation, assertFeatureContinuation, loadFeatureModule} from '../utils/feature-runtime.js'

const __filename = __fileURLToPath(import.meta.url)
const __dirname = __pathDirname(__filename)

const sharedWatchPath = f.runtimePath
const runningRuntimeVersion = getRuntimeVersion()
const sourceReloads = new Map()

export {sharedWatchPath as watchPath}
export const run = async ({eventType, fileName, watchPath = sharedWatchPath}) => {
  const packageEpoch=f.packageInstallVersion
  if(/^\..+?[/\\]/g.test(fileName)) return // .git
  if(/(^|[\\/])node_modules([\\/]|$)/.test(fileName)) return
  let path = f.path.join(watchPath, fileName)
  if(process.env.FASTJS_RUNTIME_EDITABLE !== '1' && isRuntimePath(path)) {
    const installedVersion = getRuntimeVersion()
    if(installedVersion && installedVersion !== runningRuntimeVersion) waitForRuntimeUpdate()
    return
  }

  const relative = fileName.split(/[\\/]/).join('/')
  if(relative.startsWith('test/')) return
  const project = f.path.normalize(watchPath) === f.path.normalize(sharedWatchPath) ? 'runtime' : 'application'
  if(relative.endsWith('.i18n.yml')) {
    // Resource edits update localized inventory and Host bindings without importing the command.
    const refreshed = await f.refreshFeatureConfiguration?.()
    if(refreshed?.warnings?.length) f.show(refreshed.warnings, true)
    await new Promise((resolve, reject) => {
      exe.onJsCmdChanged({data: `${project}|${fileName}`}, {deadline: Date.now() + 10000}, (error, reply) => {
        if(error) reject(error)
        else if(reply?.ok !== true) reject(new Error('Translation change notification failed.'))
        else resolve()
      })
    })
    return
  }
  
  const scriptFile = /\.(?:[cm]?js|proto)$/i.test(relative)
  const utilityChange = (relative.startsWith('utils/') && scriptFile) || f.affectsUtilityFacade?.(path)
  if(!scriptFile && !utilityChange) return
  // Atomic editor replacement also emits rename. Wait until the replacement exists.
  const infrastructure = relative === 'fast.js' || f.isRuntimeInfrastructure?.(path)
  if(infrastructure) {
    if((eventType === 'change' || eventType === 'rename') && f.fs.existsSync(path)) f.requestRuntimeRestart(fileName)
    return
  }
  
  // Ordinary edits update one registered source; identity/schema changes use protected refresh.
  const refreshed = await f.refreshFeatureConfiguration?.(path)
  if(refreshed?.warnings?.length) f.show(refreshed.warnings, true)
  if(utilityChange && (eventType === 'change' || eventType === 'rename') && f.packageInstallVersion === packageEpoch) {
    f.reloadUtilities(path)
    f.debounce('_refreshTopWindow', () => f.emit('refreshTopWindow', {}).then(), {delay: 300, leading: true})
  }
  let dir = _.first(fileName.split(/[\\/]/g))
  switch(dir) {
    case 'test':
    case 'node-init':
    case 'host-init':
    case 'system-init':
      // 不用响应
      break
    case 'socket-browser':
      // Source refresh already rebuilt this registration.
      break
    case 'hotkey':
      exe.onJsCmdChanged({data: `${project}|${fileName}`}, () => {
      })
      break
    case 'cmd':
    case 'input':
    case 'copy':
    case 'request':
    case 'code':
    case 'clipboard-cmd':
    case 'api':
    case 'on-input':
    case 'timer':
      if(['input', 'cmd', 'copy'].includes(dir)) {
        try {
          if(eventType == 'change') {
            // f.info(`//${f.icon.refresh} ${fileName}//`, false, {tag: 'cmdChangedInfo'})
            onChangeJsFile(fileName, watchPath)
            const reload = {}
            sourceReloads.set(path, reload)
            exe.onJsCmdChanged({data: `${project}|${fileName}`}, {deadline: Date.now() + 10000}, async (error, reply) => {
              if(sourceReloads.get(path) !== reload || f.packageInstallVersion !== packageEpoch) return
              if(error || reply?.ok !== true) {
                sourceReloads.delete(path)
                f.error(['Script change notification failed.', fileName], true)
                return
              }
              try {
                await withFeatureInvocation(path, async invocation => {
                  const {onChanged} = await waitForReload(loadFeatureModule(path))
                  if(sourceReloads.get(path) !== reload || f.packageInstallVersion !== packageEpoch) return
                  assertFeatureContinuation(path, invocation)
                  if(_.includes(dir, 'cmd')) {
                    await waitForReload(Promise.resolve().then(() => onChanged?.()))
                    if(_.endsWith(path, f.path.join('cmd', 'demo.js'))) {
                      let filePath = f.path.join(watchPath, fileName)
                      if(eventType === 'change' && f.fs.existsSync(filePath)) {
                        await f.sleep(200)
                        if(sourceReloads.get(path) !== reload || f.packageInstallVersion !== packageEpoch) return
                        assertFeatureContinuation(path, invocation)
                        const {main} = await loadFeatureModule(filePath)
                        assertFeatureContinuation(path, invocation)
                        await main.call({}, {isAuto: true})
                      }
                    }
                  }
                  })
              } catch(error) {
                if(error?.isShow === false || error?.code === 'FAST_SCRIPT_NOT_AUTHORIZED') return
                if(sourceReloads.get(path) === reload) f.error(error?.code === 'SCRIPT_RELOAD_TIMEOUT' ? ['Script reload timed out; pending script work may still complete.', fileName] : error, true)
              } finally {
                if(sourceReloads.get(path) === reload) sourceReloads.delete(path)
              }
            })
          } else if(eventType === 'rename') {
            if(f.fs.existsSync(path)) {
              f.info('[cmd add] ' + fileName, false, {tag: 'cmdAddInfo'})
              onChangeJsFile(fileName, watchPath)
            }
            exe.onJsCmdChanged({data: `${project}|${fileName}`}, () => {
            })
          }
        } catch (e) {
          f.show(['Script change notification failed.', fileName], true)
        }
      }
      break
    case 'focus-cmd':
      f.debounce('_refreshFocusSource' + path, () => f.emit('refreshTopWindow', {}).catch(() => {
        f.show(['Could not refresh the changed focus command.', fileName], true)
      }), {delay: 150})
      break
    case 'proto':
      if(process.env.FASTJS_RUNTIME_EDITABLE === '1') onProto(eventType, fileName, watchPath)
      break
    case 'watch':
      // Source refresh already closed and replaced the old watcher.
      break
    default:
      
      break
  }
}

/** Bounds this file's asynchronous reload wait; synchronous script work cannot be preempted. */
function waitForReload(work) {
  let timer
  const timeout = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error('Script reload timed out'), {code: 'SCRIPT_RELOAD_TIMEOUT'})), 5000)
    timer.unref?.()
  })
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer))
}

let runtimeUpdateTimer
let runtimeUpdateState
let runtimeStableChecks = 0

function isRuntimePath(file) {
  const runtimePath = f.path.normalize(f.runtimePath).toLowerCase()
  const normalizedFile = f.path.normalize(file).toLowerCase()
  return normalizedFile === runtimePath || normalizedFile.startsWith(runtimePath + f.path.sep)
}

function waitForRuntimeUpdate() {
  clearTimeout(runtimeUpdateTimer)
  runtimeStableChecks = 0
  runtimeUpdateTimer = setTimeout(checkRuntimeUpdate, 1000)
}

function getRuntimeVersion() {
  try {
    return JSON.parse(f.fs.readFileSync(f.path.join(f.runtimePath, 'package.json'), 'utf8')).version || ''
  } catch {
    return ''
  }
}

function checkRuntimeUpdate() {
  if(getRuntimeVersion() === runningRuntimeVersion) {
    runtimeUpdateState = undefined
    runtimeStableChecks = 0
    return
  }
  
  const state = getRuntimeState()
  if(!state || state !== runtimeUpdateState) {
    runtimeUpdateState = state
    runtimeStableChecks = 0
    runtimeUpdateTimer = setTimeout(checkRuntimeUpdate, 1000)
    return
  }
  
  if(++runtimeStableChecks < 3) {
    runtimeUpdateTimer = setTimeout(checkRuntimeUpdate, 1000)
    return
  }
  
  runtimeUpdateState = undefined
  runtimeStableChecks = 0
  f.requestRuntimeRestart('runtime update', true)
}

function getRuntimeState() {
  try {
    const packageFile = f.path.join(f.runtimePath, 'package.json')
    JSON.parse(f.fs.readFileSync(packageFile, 'utf8'))
    const dirs = [f.runtimePath]
    let count = 0
    let size = 0
    let latestWrite = 0
    while (dirs.length) {
      const dir = dirs.pop()
      for(const entry of f.fs.readdirSync(dir, {withFileTypes: true})) {
        const file = f.path.join(dir, entry.name)
        if(entry.isDirectory()) {
          dirs.push(file)
        } else if(entry.isFile()) {
          const stat = f.fs.statSync(file)
          count++
          size += stat.size
          latestWrite = Math.max(latestWrite, stat.mtimeMs)
        }
      }
    }
    return `${count}:${size}:${latestWrite}`
  } catch {
    return ''
  }
}


function onChangeJsFile(fileName, watchPath) {
  let filePath = f.path.join(watchPath, fileName)
  let text = f.fs.readFileSync(filePath).toString()
  let has
  text = _.replace(text, /(?<=f\.input\.inputCode\s*\(\s*)(argStr\+\s*)?`[\S\s]*?`(?=\s*\))/g, v => {
    if(_.includes(v, 'lastExpression')) {
      has = true
      return 'f.surplusNoLastExpression + ' + _.replace(v, /^\s*argStr\+\s*/g, '')
    }
    return v
  })
  
  if(has) {
    f.fs.writeFileSync(filePath, text)
  }
}


function onProto(eventType, fileName, watchPath) {
  if(eventType === 'change' && _.endsWith(fileName, '.proto')) {
    const protoPath = f.join(watchPath, fileName)
    const currentFilePath = f.editorBridge.getCurrentEditor?.()?.file?.path
    if(!currentFilePath || !f.pathIn(currentFilePath, [protoPath])) return
    f.debounce('_datjs' + fileName, () => {
      
      const hostRoot = process.env.FAST_CSHARP_PROJECT_ROOT || environmentDefaults().csharpProjectRoot || ''
      if(!hostRoot || !f.path.isAbsolute(hostRoot)) {
        f.error('Configure FAST_CSHARP_PROJECT_ROOT before regenerating host protobuf sources.', true)
        return
      }
      const packages = f.path.join(hostRoot, 'packages')
      const output = f.path.join(hostRoot, 'fast', 'proto')
      if(!f.fs.existsSync(packages) || !f.fs.existsSync(output)) {
        f.error('Host protobuf project/package directories are unavailable.', true)
        return
      }
      const lastProtoc = f.getPathLastVersion(packages, 'Grpc.Tools.')
      const protoc = lastProtoc && f.path.join(lastProtoc, 'tools', 'windows_x64', 'protoc.exe')
      const plugin = lastProtoc && f.path.join(lastProtoc, 'tools', 'windows_x64', 'grpc_csharp_plugin.exe')
      if(!protoc || !f.fs.existsSync(protoc) || !f.fs.existsSync(plugin)) {
        f.error('Restore the existing Grpc.Tools package before regenerating protobuf sources.', true)
        return
      }
      const cmd = `
            cd /d "${output}"
            "${protoc}" "-I=${f.path.join(watchPath, 'proto')}" --csharp_out . --grpc_out . "--plugin=protoc-gen-grpc=${plugin}" "${protoPath}"`
      f.cmdShow(cmd, `[autoClose]`).then()
      
      
      // proto: funName ➞ xxx-auto.js / f.js
      let autoPath = f.join(watchPath, _.replace(fileName, '.proto', '-auto.js'))
      if(!f.fs.existsSync(autoPath)) return
      let protoText = f.fs.readFileSync(protoPath).toString()
      let autoText = f.fs.readFileSync(autoPath).toString()
      let fmjsPath = f.join(f.runtimePath, 'utils/f.js')
      let fmjsText = f.fs.readFileSync(fmjsPath).toString()
      let regex = /rpc\s+(?<funName>[a-zA-Z$_][a-zA-Z$\d_]*)\s*\(/g
      let matchArr
      let isChanged = false
      let isChangedFmjs = false
      while ((matchArr = regex.exec(protoText)) != null) {
        let funName = matchArr.groups.funName
        funName = _.lowerFirst(funName)
        if(!new RegExp(`${funName}\\s*\\(`, 'g').test(autoText)) {
          isChanged = true
          autoText = _.replace(autoText, /[\s\r\n]*}[\s\r\n]*$/g, `\n  ${funName}({data}, cb){},\n}`)
        }
        if(!_.has(f, funName) && !new RegExp(`${funName}\\s*\\(`, 'g').test(fmjsText)) {
          isChangedFmjs = true
          // language=JavaScript
          let funStr = `
            export function ${funName}({data} = {}) {
              return new Promise((resolve, reject) => {
                exe.${funName}(arguments[0] || {}, (err, response) => {
                  err ? f.error('grpc: ${funName}' + '\\n' + err, true) : resolve(response)
                })
              })
            }
            
            // grpc auto add
          `
          
          let startSpaceCount = _.size(funStr.match(/(?<=\n)\s*(?=export)/g)[0])
          funStr = _.replace(funStr, new RegExp(`\\n\\s{${startSpaceCount}}`, 'g'), '\n')
          fmjsText = _.replace(fmjsText, /\/\/\s*grpc auto add/g, _.trim(funStr))
        }
      }
      
      
      if(isChanged) {
        f.fs.writeFileSync(autoPath, autoText)
      }
      if(isChangedFmjs) {
        f.fs.writeFileSync(fmjsPath, fmjsText)
      }
      
      
    }, {delay: 1150})
  }
}
