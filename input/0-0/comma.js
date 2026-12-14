/// ,
// @id 0nh2jelz7pdOqeXgIXWNOK
// 逗号命令: 辅助输入

import {pathToFileURL} from 'node:url'
import * as path from "path";




export async function main({argStr, child, search}) {
  search = _.replace(search, /^,\s/g, '')
  f.search = search
  _.set(arguments, `[0].search`, search)

  let isDouble = _.endsWith(argStr, ',')
  _.set(arguments, `isDouble`, isDouble)
  f.isDouble = isDouble
  // , ,s ➞ ,\s (保留之前的,)
  let argStr_ = _.replace(argStr, /,\s+$/g, ',')
  let isKeepEnd = argStr_ !== argStr
  if(isKeepEnd) argStr = argStr_
  if(isDouble || isKeepEnd) {
    if(!isKeepEnd) {
      argStr = _.replace(argStr, /,$/g, '')
    }
    _.set(arguments, `[0].argStr`, argStr)
    f.argText = argStr
  }
  f.initArgStr()

  const files = []
  for(const mPath of f.jsPaths.map(v => path.join(v, 'input', '0-0', 'comma')).filter(v => f.fs.existsSync(v))) {
    await f.util.readDirAsync(mPath, {
      deepness: 3,
      fileCallback: ({filePath, parentPath}) => {
        files.push({filePath, name: path.relative(mPath, filePath).split(path.sep).join('/')})
      },
    })
  }

  for(const {filePath} of _.sortBy(files, 'name')) {
    if(!f.fs.existsSync(filePath)) continue
    let {main} = await import(pathToFileURL(filePath).href)
    if(!main) continue

    let that = f.getProxyInThis({...arguments})
    let result = await main.call(that, ...arguments)

    if(result === true ||
      (_.isUndefined(result) && new Date() - f.lastInputTime < 1300)) {
      return
    }
  }
}

/**
 *
 * @param argStr
 * @returns {{isDefine: boolean, commaStr}}
 */
export function readArgStr(argStr) {
  let isDefine = true
  let isAddComma = false
  let isAddSpace = false
  if(/[=\[{('"`,:)\]}]/g.test(argStr) || _.isEmpty(_.trim(argStr))) {
    isDefine = false
    isAddComma = true
    if(/:\s*$/g.test(argStr)) {
      isAddSpace = true
      isAddComma = false
    } else if(/=\s*$/g.test(argStr)) {
      isAddSpace = true
      isAddComma = false
    } else if(/[=\[{(]\s*$/g.test(argStr)) {
      isAddComma = false
    }
  }
  let argStrTrim = f.trimmedArgText
  let commaStr = argStrTrim
  if(isAddSpace) {
    commaStr += ' '
  }
  if(isAddComma) {
    commaStr += ', '
  }
  return {isDefine, commaStr}
}











