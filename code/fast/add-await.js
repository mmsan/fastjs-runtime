/*
  + await
  xx() ➞ await xx()
*/
// @id 5UFSSE04l98a2jQcz3EkyQ

import { fileURLToPath as __fileURLToPath } from 'node:url';
import { dirname as __pathDirname } from 'node:path';
import {getFunStr} from "./add-var.js";
const __filename = __fileURLToPath(import.meta.url);
const __dirname = __pathDirname(__filename);


function addAwait_(funStr, text, fun) {
  if(!_.isString(funStr)) {
    return text
  }
  if (/\b(new\s+Promise|async\s+function)\b/g.test(funStr)) {
    let t = _.replace(text, new RegExp(`(?<!\\bawait\\s+)(?<fn>\\b${fun}\\b.*)`, ''), 'await $<fn>')
    if (t !== text) {
      text=t
    }
  }
  return text
}


export async function addAwait(text) {

  let funs = text.match(/(?<!\bawait\s+)f\.[a-zA-Z$_][a-zA-Z$0-9_]*\b/g)
  if (_.size(funs) > 0) {
    await f.ctrlW()
    let t = await f.ctrlCUntilNotEmpty()
    await f.ctrlShiftW()
    if (/^\s*await /g.test(t)) return
    
    _.forEach(funs, (fun, i) => {
      let target = eval(fun)
      let funStr = target?.toString()
      text = addAwait_(funStr, text, fun)
    })
  } else {
    
    let {funStr, fun} = await getFunStr(text)
    if (funStr) {
      text = addAwait_(funStr, text, fun)
    }
  }
  
  return text
}

export function main({text, ins, to, filesDone}) {
  if (f.editCodeType !== 'js' || !f.isEditFast() || text.includes('\n')) return
  filesDone.push(__filename)
  text = addAwait(text)
  
  return text
}











