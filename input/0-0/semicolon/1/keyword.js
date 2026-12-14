
// @id 4EjnXPBDhTigOrNq8qne1k
import {pathToFileURL} from 'node:url'
import * as path from "path";




export async function main({argStr, child, search}) {
  let {argStrTrim, lastExpression, surplusNoLastExpression} = f.parseArgs(
    argStr)
  // ;a ➞ 字母跳转
  if (/^[A-Za-z]$/g.test(_.trim(search))) {
    if (f.endsWithSpace) {
      search=_.trim(search)
    } else {
      return
    }
  }
  let names = []
  let mPaths = f.jsPaths.map(v => path.join(v, 'input', '0-0', 'semicolon', '1', 'keyword')).filter(v => f.fs.existsSync(v))
  for(const mPath of mPaths) await f.util.readDirAsync(mPath, {
    deepness: 3,
    fileCallback: async ({filePath}) => {
      if(!f.fs.existsSync(filePath)) return
      let basename = f.path.basename(filePath)
      if(_.endsWith(basename, '.js')) {
        basename = _.replace(basename, /^\d+-/g, '')
        names.push(basename.substring(0, _.size(basename)-3))
      }
    },
  })
  d`;xx ➞ 跳转指定关键字:`
  let ns = _.chunk(names, 9)
  _.forEach(ns, (n, i) => {
    d `    　   \`${_.join(n, '` `')}\``
  })
  
  d`;xx yyy ➞ 跳转指定关键字 yyy:过滤`
  d`;xx yyy c|copy ➞ 跳转指定关键字 yyy:过滤 复制匹配内容并回到原点`
  let has
  let ss = _.split(search, /\s+/g)
  let isLines = await f.matchPinyin('l h 行', ss[0])
  let isCopy = (_.size(ss) > 1 || isLines) && ['c'].includes(_.last(ss))
  let isCut = (_.size(ss) > 1 || isLines) && ['x'].includes(_.last(ss))
  isCut=isCut||['h', 'l'].includes(search)
  if ((_.size(ss)<=2 || isCopy || isLines) && !_.endsWith(search, ' ')) {
    if (isCopy) {
      ss.pop()
      search=_.join(ss, ' ')
      _.set(arguments, `[0].isCopy`, true)
    } else if (isCut) {
      _.size(ss)>1 && ss.pop()
      search=_.join(ss, ' ')
      _.set(arguments, `[0].isCut`, true)
    }
    _.set(arguments, `[0].search`, search)
    
    for(const mPath of mPaths) await f.util.readDirAsync(mPath, {
      deepness: 3,
      fileCallback: async ({filePath}) => {
        if(!['.js', '.cjs'].includes(path.extname(filePath))) return
        if(!f.fs.existsSync(filePath)) return
        let {main} = await import(pathToFileURL(filePath).href)
        if (!main) return
        let result = await main(...arguments)
        if (result === true ||
          (_.isUndefined(result) && new Date() - f.lastInputTime < 500)) {
          f.showDoc(true)

          has = true
          return true
        }
      },
    })
  }
  if (has) return true

  
}








