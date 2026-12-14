/// ;
// @id 4BSgMsdMJbjKIx6IIxHYK6
// 分号命令: 跳转|选择|替换

import {pathToFileURL} from 'node:url'
import * as path from "path";

async function replace(search, argStr) {
  if (!/[^\p{P}\s]/gu.test(search)) return
  if(f.startsWithSpace && !_.isEmpty(_.trim(search))) {
    let source = ''
    let to = _.replace(search, /^\s*\S+\s*/g, v => {
      source = _.trim(v)
      return ''
    })
    
    let has = false
    await f.inputSync(argStr)
    await f.shiftHome()
    let t = await f.ctrlC()
    if(!_.isEmpty(_.trim(to))) {

      let tt = _.replace(t, new RegExp(`\\b${_.escapeRegExp(source)}\\b`, 'gu'), v => {
        has = true
        return to
      })
      if(!has) {
        tt = _.replace(t, new RegExp(`${_.escapeRegExp(source)}[^\\s\\p{P}]*`, 'gu'), v => {
          has = true
          return to
        })
      }
      if(has) {
        await f.pasteWithoutPosition(tt)
        return true
      }
      return has
    } else {
      d`aa[i]; j ➞ aa[j]`
      d`aa['i']; j ➞ aa['j']`
      to = source
      let _re = /(((?<rrr>['"`]).*?\k<rrr>|(?<r>['"`])(?:(?=(?<rr>\\?))\k<rr>.)*?\k<r>)|[\u4E00-\u9FA5A-Za-z0-9_'"`]+)/g
      let tt = _.replace(t, _re, (v, ...a) => {
        if(_.isObject(a)) a.pop()
        let reg = new RegExp(_re.source, _re.flags)
        if(reg.test(a[a.length-1].substring(a[a.length-2] + v.length))) return v
        has = true
        if(/`.*`/g.test(v)) {
          return `\`${to}\``
        }
        if(/".*"/g.test(v)) {
          return `"${to}"`
        }
        if(/'.*'/g.test(v)) {
          return `'${to}'`
        }
        return to
      })
    
      
      if(has) {
        await f.pasteWithoutPosition(tt)
        return true
      }
      return has
      
    }
    if(!has) {
      await f.ctrlShiftW(n)
    }
    return true
  }
}

export async function main({argStr, child, search}) {
  f.lastSelect.time = new Date()
  f.lastSelect.isUpNLine = undefined
  search = _.replace(search, /^;\s/g, '')
  f.search = search
  f.argText = argStr
  f.initArgStr()
  
  _.set(arguments, `[0].search`, search)
  
  d`aa['i']; j ➞ aa['j']`
  d`xx **ab**c xx; **ab** yyy ➞ xx yyy xx`
  if(await replace(search, argStr)) return
  
  
  const files = []
  for(const mPath of f.jsPaths.map(v => path.join(v, 'input', '0-0', 'semicolon')).filter(v => f.fs.existsSync(v))) {
    await f.util.readDirAsync(mPath, {
      deepness: 13,
      fileCallback: ({filePath, parentPath}) => {
        if(!['.js', '.cjs'].includes(path.extname(filePath))) return
        if(_.endsWith(parentPath, 'keyword')) return
        files.push({filePath, name: path.relative(mPath, filePath).split(path.sep).join('/')})
      },
    })
  }

  for(const {filePath} of _.sortBy(files, 'name')) {
    if(!f.fs.existsSync(filePath)) continue
    let {main} = await import(pathToFileURL(filePath).href)
    if(!main) continue
    let result = await main(...arguments)

    if(result === true ||
      (_.isUndefined(result) && new Date() - f.lastInputTime < 500)) {
      return
    }
  }
  
}









