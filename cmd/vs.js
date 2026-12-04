/// vs 打开VS项目

// @id 4wl51839BGGwYf56NorLqA
import {resolveApplicationExecutable} from '../utils/application-executable.js'
// @config objectsPath dir
// @label Project folder
// @desc Root folder searched for Visual Studio projects.
const objectsPath = ''

export async function main({argStr}) {
  if(_.isEmpty(_.trim(argStr))) return


  let {ls, colors} = findProjectNames(argStr)
  let first = _.first(ls)
  if(colors[first]) {
    let vs = f.visualStudioBridge.findByProjectName(first)
    if(vs) {
      f.setTopWindow({data:vs.client.source.nativeWindows.activeWindowHandle})
      return
    }
    f.__timeOpenVs = _.now()
    const solution = f.path.join(objectsPath, first, first + '.sln')
    const executable = await resolveApplicationExecutable('visualStudio')
    // Preserve the existing file association as a fallback for unmanaged installations.
    f.cmd(executable ? `start "" "${executable}" "${solution}"` : `start "" "${solution}"`, err => err && f.error(err, true))
  }
}



let allProjects

function findProjectNames(argStr) {
  if(!allProjects) {
    allProjects = []
    for(let e of [objectsPath].filter(Boolean)) {
      f.util.readDir(e, {
        dirCallback: (dir) => {
          let basename = f.path.posix.basename(dir)
          basename = _.toLower(basename)
          allProjects.push(basename)
        },
      })
    }
  }

  let {colors, list} = f.find(allProjects, argStr)
  return {ls:list, colors}
}

export function onInput({argStr}) {
  if(_.isEmpty(_.trim(argStr))) return
  let {ls, colors} = findProjectNames(argStr)
  ls = _.take(ls, 10)
  ls = _.filter(ls, e => colors[e])

  if(_.size(ls)) {
    f.info(`
      ${f.tLong({"zh-CN": "匹配项目", "en": "Matching projects", "zh-TW": "符合的專案", "ja": "一致するプロジェクト", "es": "Proyectos coincidentes", "de": "Passende Projekte", "fr": "Projets correspondants", ko: "일치하는 프로젝트"})}:
        ${_.chain(ls).map((l, k) => colors[l]).join('\n__indent__  ').value()}
    `, false, {tag: '_iuuz9'})
  }
}
