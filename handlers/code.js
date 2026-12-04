import {loadFeatureModule, assertFeatureEnabled, assertFeatureContinuation, withFeatureInvocation} from '../utils/feature-runtime.js'
import _ from 'lodash'

const handleException = error => f.error(error, true)
const projectPaths = relativePath => f.jsPaths.map(root => f.path.join(root, relativePath)).filter(f.fs.existsSync)
const isModuleFile = filePath => ['.js', '.cjs'].includes(f.path.extname(filePath))

const createClipboardCmd = (...args) => import('./clipboard.js').then(module => module.createClipboardCmd(...args))

// region code
async function code(context) {
  await f.isRunningF13({data: 'true'})
  context.text = context.text || ''
  let word = context.text
  if(/^(true|false|break|continue|return)$/gi.test(word)) return await createClipboardCmd(context)
  
  let i = 0
  let t = word
  let isEnd
  while (true) {
    await f.ctrlW()
    let t_ = await f.ctrlC()
    if(t_ === t) break
    i++
    t = t_
    isEnd = new RegExp(`${_.escapeRegExp(word)}(\\(.*\\))?\\s*(\\r?\\n|$)`, 'g').test(t)
    if(!isEnd) break
    if(_.includes(t, '\n')) break
  }
  if(/^\(.*?\)$/g.test(t)) {
    isEnd = true
    let {t: t_, n} = await f.ctrlWUntil(t => {
      return _.includes(t, '\n')
    })
    i += n
    t = t_
  }
  
  
  // code
  if(context.isForCode || isEnd || _.isEmpty(_.trim(t))) {
    await f.ctrlShiftW(i)
    let {t, n} = await f.ctrlWUntil(t => {
      if(/^\(.+\)$/g.test(t)) return false
      
      return /[a-zA-Z$_][a-zA-Z$0-9_]*/g.test(t)
    })
    i = n
    context.text = t
    context.lastText = ''
    context.__nCtrlW = i
    context.source = context.text
    context.hwnd = f.fast.currentWindow.hwnd
    if(await code_(context)) {
      await f.isRunningF13({data: 'false'})
      return
    }
    i = context.__nCtrlW
  }
  
  // clipboard
  if(!context.isForCodeOnly) {
    await f.ctrlShiftW(i+2)
    if(/^[\(\)\{\}\[\]]$/g.test(word)) {
      await f.isRunningF13({data: 'false'})
    }
    context.text = await f.ctrlC()
    if(_.includes(context.text, '\n')) {
      await f.ctrlW()
      context.text = await f.ctrlC()
    }
    context.isForCode = true
    await createClipboardCmd(context)
    i = 1
    if(f.fast.hasPerfectMatch) return
    context.texts = [context.text]
    let {n} = await f.ctrlWUntil(async t => {
      context.text = t
      if(isFunStr(t)) return true
      await createClipboardCmd(context)
      context.texts.push(t)
      if(f.fast.hasPerfectMatch) return true
    })
    
    if(f.fast.hasPerfectMatch) return true
    
    i += n
  }
 
  await f.ctrlShiftW(i+2)
}


function isFunStr(text) {
  return /^(?<indent>\s*)(await\s+)?([a-zA-Z$_][a-zA-Z$0-9_]*\b\s*){2,}.*\{[\s\S]*\r?\n\k<indent>}\s*$/g.test(text)
}

async function code_(context) {
  if(context.hwnd !== f.fast.currentWindow.hwnd) return
  if(f.fast.hasPerfectMatch) {
    return true
  }
  
  let ctx = context
  if(!ctx.ins) {
    ctx.ins = {}
    ctx.filesDone = []
  }
  
  context.startLine = context.startLine || ctx.text
  
  
  ctx.lines = _.split(ctx.text, /\r?\n/g)
  if(_.size(ctx.lines) > 500) return
  
  ctx.isFirst = _.isNil(ctx.isFirst)
  
  let has = false
  ctx.cmds = _.replace(ctx.text, /`[^`]+`/g, '')
    .match(/(?<=(\r?\n\s*|^))\.?[A-Za-z0-9][A-Za-z0-9 ]+(?=(\r?\n|$))/g) || []
  _.remove(ctx.cmds, cmd => /\b(return|continue|break)\b/g.test(cmd))
  
  await f.util.readOrderedDirsAsync(projectPaths('code'), {
    deepness: 13,
    fileCallback: async ({filePath, parentPath}) => {
      let time = new Date()
      if(!isModuleFile(filePath) || _.includes(ctx.filesDone, filePath)) return
      
      let featureSnapshot
      try { featureSnapshot = assertFeatureEnabled(filePath) } catch { return }
      return withFeatureInvocation(filePath, async invocation => {
      let {main} = await loadFeatureModule(filePath)
      assertFeatureContinuation(filePath, invocation)

      try { assertFeatureContinuation(filePath, invocation) } catch { return }
      let to = await main.call(f.getProxyInThis({}), ctx)
      try { assertFeatureContinuation(filePath, invocation) } catch { return }
      let duration = new Date() - time
      if(duration > 200) {
        f.error(`code${filePath.replace(parentPath, '')} ${f.tLong({en: "Elapsed:", "zh-CN": "耗时:", "zh-TW": "耗時：", es: "Tiempo transcurrido:", ja: "経過時間:", de: "Verstrichene Zeit:", fr: "Durée écoulée :", ko: "소요 시간:"})} ${duration}ms`, false)
      }
      if(to && ctx.to !== to && to !== ctx.text) {
        f.info('code: ' + filePath, false, {tag: 'codeFile'})
        ctx.filesDone.push(filePath)
        ctx.to = to
        ctx.text = to
        has = true
        f.lastRunnedJs = filePath
        if(f.fast.hasPerfectMatch) {
          return true
        }
      }
      }, featureSnapshot)
    },
  })
  
  if(f.fast.hasPerfectMatch) {
    return true
  }
  
  if(has) {
    return await code_(ctx)
  } else {
    if(ctx.to) { // 执行
      f.fast.hasPerfectMatch = true
      ctx.to = f.removeEnd(ctx.to)
      if(_.endsWith(ctx.text, '\n')) {
        ctx.to = _.endsWith(ctx.to, '\n') ? ctx.to : (ctx.to + '\n')
      }
      let isSingleLine = false
      if(!/\[\[.*?\]\]/g.test(ctx.to) && _.endsWith(ctx.to, '\n')) {
        if(/\r?\n.*\r?\n/g.test(ctx.to)) {
          ctx.to = _.replace(ctx.to, new RegExp(`(${_.escapeRegExp(_.trimEnd(ctx.source))})(?= *\\r?\\n)`), `$1${f.end}`)
        } else {
          isSingleLine = true
        }
      }
      await f.paste(ctx.to)
      if(isSingleLine) {
        // language=HTML
        await f.scriptSync(`
          left
        `)
      }
      
      for(let [k, v] of Object.entries(ctx.ins || {})) {
        let {ok} = await f.ctrlF(k)
        if(!ok) return false
        
        // language=HTML
        await f.scriptSync(`
          back
          shift space
        `)
        let vs = _.castArray(v)
        let v_ = vs.shift()
        v_ && (await f.paste(v_))
        for(let v of vs || []) {
          // language=HTML
          await f.scriptSync(`
            tab
          `)
          v && (await f.paste(v))
        }
      }
      return true
    } else { // 扩大
      if(_.size(ctx.lines) > 200) return false
      if(isFunStr(ctx.text)) return false
      
      await f.ctrlW()
      let t = await f.ctrlC()

      if(!t || ctx.text === t) return false
      ctx.__nCtrlW++
      if(context.text) {
        context.lastText = context.text
      }
      ctx.text = t
      return await code_(ctx)
    }
  }
}

// endregion

export {code}
