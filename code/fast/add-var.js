/*
  + 返回值

  f.ctrlWUntil() ➞ let {t, n} = f.ctrlWUntil()
*/
// @id 7NUCWuWBXLyP09uzU5aHeq

import { fileURLToPath as __fileURLToPath } from 'node:url';
import { dirname as __pathDirname } from 'node:path';
const __filename = __fileURLToPath(import.meta.url);
const __dirname = __pathDirname(__filename);

export async function getFunStr(text) {
  let funStr
  let fun = _.first(text.match(/(?<=^\s*(await\s+)?)[a-zA-Z$_][a-zA-Z$0-9_]*(?=(\(.*\)(\[\[end\]\])*)?\s*$)/g))
  if (fun) {
    try {
      let t = f.fs.readFileSync(f.fast.currentWindow.filePath).toString()
      let im = _.first(t.match(new RegExp(`const \\{.*?\\b${fun}\\b.*?\\}\\s*=\\s*.*\\r?\\n`, 'g')))
      if (im) {
        let fn
        eval(`
          ${im}
          fn = ${fun}
        `)
        funStr = _.toString(fn)
      }
    } catch(e) {
    
    }
  }

  return {funStr, fun}
}

export async function addVar(text) {
  if (!f.isEditFast()) return
  let line = await f.editorBridge.getCurrentLineContent()
  if (f.encoderString(line).includes('=')) return
  let fun = _.first(text.match(/\bf\.[a-zA-Z$_][a-zA-Z$0-9_]*\b/g))
  if (_.includes(fun, 'redis')) return text
  if (!_.startsWith(fun, 'f.')) return
  
  let funStr = fun && f[fun.slice(2)]
  if (!fun) {
    let o = await getFunStr(text)
    funStr = o.funStr
    fun = o.fun
  }
  if (!funStr) return text
  let regex = /(\breturn\s+|\bresolve\()(?<obj>\{.+?\})/g
  let matchArr
  while ((matchArr = regex.exec(funStr)) != null) {
    let obj = matchArr.groups.obj
    obj = _.replace(f.encoderString(obj.substring(1, _.size(obj) - 1)), /:.+?(?=(,|$))/g, '')
    obj = `{${f.decoderString(obj)}}`
    if(/^\s*await /g.test(line) && !_.startsWith(text, 'await ')) {
      return
    }
    text = _.replace(text, new RegExp(`^\\s*(?<line>(await\\s+)?${fun}.*)`, ''),
      `let ${obj} = $<line>`)
  }
  return text
}

export async function main({text, lastText, ins, to, filesDone, isFirst}) {
  if (!f.isJs() || !f.isEditFast()) return
  if (!/(await\s+)?[a-zA-Z$_][a-zA-Z$0-9_]*/g.test(text)) return
  if(text?.includes('\n')) filesDone.push(__filename)
  text = await addVar(text)
  if(text) filesDone.push(__filename)
  return text
}















