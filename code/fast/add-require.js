/*
  + require
  复制引用的方法(记录被引用的文件) ➞ 粘贴
  
  alignColumn ➞ const {alignColumn} = await import('#/clipboard-cmd/text/align-column-cn')
*/
// @id 4LrXuRi2EykVSWYi1ZXIP7

import {fileURLToPath as __fileURLToPath} from 'node:url'
import {dirname as __pathDirname} from 'node:path'

const __filename = __fileURLToPath(import.meta.url)
const __dirname = __pathDirname(__filename)

const jss = {} // name|path: path

/**
 * 根据剪贴板文件路径生成相对导入路径，兼容 application 和 runtime 项目根目录
 */
export function main({text, ins, to, filesDone, isFirst}) {
  if(!isFirst || f.editCodeType !== 'js' || !f.isEditFast()) return
  if(!/^\s*[a-zA-Z$_][a-zA-Z$0-9_]*(\r?\n|$)/g.test(text)) return
  filesDone.push(__filename)
  
  let t = _.trim(text)
  if(t !== f.fast.clipboard.text) return
  let file = f.fast.clipboard.fromFile
  if(!_.isString(file) || !file) {
    let fileName = _.first((f.fast.clipboard.fromWindowTitle || '').match(/\S+\.js/g) || [])
    if(!fileName) return
    
    if(true || _.isEmpty(jss)) {
      for(const jsPath of f.jsPaths) f.util.readDir(jsPath, {
        deepness: 13,
        ignoreDirectoryRegexps: f.ignoreDirectoryRegexps,
        fileCallback: async ({filePath, fileName}) => {
          if(!_.endsWith(fileName, '.js')) return
          jss[fileName] = filePath
          
          let p = _.replace(f.path.normalize(filePath), f.path.normalize(jsPath) + f.path.sep, '')
          let ss = _.split(p, new RegExp(`${_.escapeRegExp(f.path.sep)}`, 'g'))
          ss = _.takeRight(ss, 2)
          jss[_.join(ss, f.path.sep)] = filePath
        },
      })
    }
    
    file = jss[f.path.normalize(fileName)]
  }
  
  if(_.isString(file)) {
    let normalizedFile = f.path.normalize(file)
    let projectPaths = f.jsPaths.map(f.path.normalize)
    let inProject = (filePath, projectPath) => {
      let filePathLower = filePath.toLowerCase()
      let projectPathLower = projectPath.toLowerCase()
      return filePathLower === projectPathLower || filePathLower.startsWith(projectPathLower + f.path.sep)
    }
    let projectPath = projectPaths.find(v => inProject(normalizedFile, v)) || f.path.normalize(f.jsPath)
    let targetPath = f.path.normalize(f.fast.currentWindow.filePath || f.fast.currentWindow.dir || '')
    let runtimePath = f.path.normalize(f.runtimePath)
    let targetProjectPath = projectPaths.find(v => inProject(targetPath, v))
    let importPrefix = projectPath.toLowerCase() === runtimePath.toLowerCase() &&
    targetProjectPath && targetProjectPath.toLowerCase() !== runtimePath.toLowerCase()
      ? 'fastjs-runtime'
      : '#'
    let p_ = _.replace(normalizedFile, new RegExp(`^${_.escapeRegExp(projectPath)}(?=${_.escapeRegExp(f.path.sep)}|$)`, 'i'), '').replaceAll('\\', '/')
    let source = f.fs.readFileSync(normalizedFile, 'utf8')
    let await_ = new RegExp(`\\b(?:export\\s+)?async\\s+function\\s+${_.escapeRegExp(t)}\\b|\\bexport\\s+(?:const|let|var)\\s+${_.escapeRegExp(t)}\\s*=\\s*async\\b`).test(source) ? 'await ' : ''
    text = _.replace(text, new RegExp(`(?<=(\\r?\\n|^) *)${_.escapeRegExp(t)}(?= *(\\r?\\n|$))`, 'g'),
      `const {${t}} = await import('${importPrefix}${p_}')\n${await_}${t}(${f.end})`)
  }
  
  return text
}








