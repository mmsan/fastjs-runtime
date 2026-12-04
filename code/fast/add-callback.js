/*
  + callback
  
  f.ctrlWUntil()
  
  ↓
  
  f.ctrlWUntil(t => {
  
  })
*/
// @id 0iYPXwa9T7o2wPQboR2hTz

import { fileURLToPath as __fileURLToPath } from 'node:url';
import { dirname as __pathDirname } from 'node:path';
const __filename = __fileURLToPath(import.meta.url);
const __dirname = __pathDirname(__filename);

export function addCallback(text) {
  let fun = _.first(text.match(/(?<=^\s*(await\s+)?)f\.[a-zA-Z$_][a-zA-Z$0-9_]*\b(?=\(\))/g))
  if(!fun) return text
  
  let startsSpaces = _.first(text.match(/^\s*/g))
  let funStr = _.toString(eval(fun))
  let regex = /(?<=^.+)\((?<args>.+?)\)/g
  let matchArr
  while ((matchArr = regex.exec(funStr)) != null) {
    let args = _.split(matchArr.groups.args, /\s*,\s*/g)
    _.forEach(args, (arg, i) => {
      let argstr = _.first(funStr.match(new RegExp(`(?<=\\b${_.escapeRegExp(arg)}\\().*?(?=\\))`, 'g')))
      if(!_.isNil(argstr)) {
        args = _.map(args, (arg, k) => {
          if(k === i) {
            let body = `{\n${startsSpaces}  ${f.end}\n${startsSpaces}}`
            if(_.isEmpty(_.trim(argstr))) {
              return `() => ${body}`
            } else if(_.includes(argstr, ',')) {
              return `(${argstr}) => ${body}`
            } else {
              return `${argstr} => ${body}`
            }
          }
          
          return `[[${arg}]]`
        })
        
        text = _.replace(text, /\(\)/, `(${_.join(args, ', ')})`)
        return text
      }
    })
  }
  
  return text
}

export function main({text, ins, to, filesDone, isFirst}) {
  if (!isFirst || f.editCodeType !== 'js' || !f.isEditFast()) return
  filesDone.push(__filename)
  text = addCallback(text)
  
  return text
}











