/// 打开idea项目 .idea .i
// @tip 项目关键字

// @id 2HmBAm01ns4oJisKwVfcbx
import f from '../utils/f.js'
import _ from 'lodash'
import {createApplicationExecutableResolver} from '../utils/application-executable.js'
// @config objectPaths list<dir>
// @label Project folders
// @desc Root folders searched for projects.
const objectPaths = []


// @config ideaExePath file
// @label IDEA 可执行文件
// @desc 优先使用指定文件；留空或文件不存在时自动查找已安装的 IDEA。
const ideaExePath = ''
const resolveIdeaExecutable = createApplicationExecutableResolver('idea')


// Android project routing remains intentionally disabled.
const androidStudioExePath = null
// @config clionExePath file
// @label CLion executable
// @desc Optional executable override; otherwise discover the installed version.
let clionExePath = ''

const resolveClionExecutable = createApplicationExecutableResolver('clion')

export async function openProject(dir) {
  const clionExecutable = f.fs.existsSync(f.path.join(dir, 'CMakeLists.txt'))
    ? await resolveClionExecutable(clionExePath) : null
  if (androidStudioExePath && f.fs.existsSync(f.path.join(dir, 'build.gradle'))) { // android 项目
    f.cmd(`start "" "${androidStudioExePath}" "${dir}"`, err => err && f.error(err, true))
  } else if (clionExecutable) { // c 项目
    f.cmd(`start "" "${clionExecutable}" "${dir}"`, err => err && f.error(err, true))
  } else { // idea 项目
    if (/[%!]/.test(ideaExePath)) f.log('IDEA 路径包含命令展开字符（% 或 !），将尝试自动查找。', true)
    const executable = await resolveIdeaExecutable(ideaExePath)
    if (!executable) {
      f.error(f.tLong({"zh-CN": "未找到 idea 路径", "en": "IDEA path not found", "zh-TW": "找不到 IDEA 路徑", "ja": "IDEA のパスが見つかりません", "es": "No se encontró la ruta de IDEA", "de": "IDEA-Pfad nicht gefunden", "fr": "Chemin IDEA introuvable", ko: "IDEA 경로를 찾을 수 없습니다"}), true)
      return
    }
    let isExeRunning = await f.isRunningProcess('idea64')
    f.cmd(`start "" "${executable}" "${dir}"`, err => err && f.error(err, true))
    let viewObject = dir + '-view' // 同时打开 map + map-view
    if (_.endsWith(viewObject, 'fast-view')) return
    if (f.fs.isDirectory(viewObject)) {
      if (!isExeRunning) {
        await f.sleep(12000)
      } else {
        await f.sleep(2000)
      }
      f.cmd(`start "" "${executable}" "${viewObject}"`, err => err && f.error(err, true))
    }
  }
}




export async function main({argStr, child, context}) {
  switch(child) {
    case '打开当前目录':
      // >> explorer
      await openProject(context.dir)
      break
    default:
      if (_.isEmpty(_.trim(argStr))) return
      let {ls, colors} = findProjectNames(argStr)
      let first = _.first(ls)
      if(colors[first]) {
        await openProject(allProjectsPath[first])
      }
      break
  }

}

export function getProjectPath(basename) {
  return allProjectsPath[basename]
}

export async function onChanged() {
  // await f.inputCmd('i ima')
}

let allProjects
let allProjectsPath
let matchProject

export function findProjectNames(argStr) {
  if(!allProjects) {
    allProjects = []
    for(let e of objectPaths) {
      f.util.readDir(e, {
        dirCallback: (dir) => {
          let basename = f.path.posix.basename(dir)
          basename = _.toLower(basename)
          allProjects.push(basename)
          allProjectsPath = allProjectsPath || {}
          allProjectsPath[basename] = dir
        },
      })
    }
  }
  
  let {colors, list} = f.find(allProjects, argStr)
  return {ls:list, colors}
}



export function onInput({argStr}) {
  if (_.isEmpty(_.trim(argStr))) return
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

export async function findChangedFilesText() {
  // 最近更改的文件
  return (await f.findImage(`data:image/png;base64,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`, '14,15,24,25', {
    isShow: false
  })) || (await f.findImage(`data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAG4AAAAWCAMAAAAW9FllAAAA21BMVEU8P0Fpa2w6PleTlJRTPkCTa0ClpqZ+prpplLq7u7tpPkA6a5Q6Pmy6poC6lGylf1dTVVc6VYCTupR+VUClurqTpqZTf6alf2yluqa6upRTVUC6uqalupSlppQ6VWylprppa4BpVVeTurq6ppR+lJSlpoB+a2xTa2xTVWxpa1c6VVeTprq6pqZ+pqZTf5SllICTa1d+lKZpf6allJR+a0BpVUCTlKZplKZpf5STmodTa4CTf1eTuqZea5Rpf4BpVYCllGyTf2x+a1eTf5R+lIBTf4BTVYBTPmxpPlcRTwsSAAACpUlEQVRIx+2UaVviMBSFu6TQlH3aspUCpYggDDsjijqjs/7/XzTnpmki6nybb3oepU1zkzf33NsaH3qPYvnNlRrqJ1oWU0+UGmFBysGoWcPP1DTHYZB6hjW2tW6YUYe6MohkffazNUrlkaMHpQq7YlbROcNdZIfDY/FbZYYb25NZl0aXJjRsT+gyY3SyQcczXCdf2/PkQo3AfC63htCXuEAmx53swHu9HRJVuEQe/5NXHnGo41nHcIGcG+0dcn9kZWHTgC/oEnviMOU7/1V2SZ00VY+f49zUtr/QfmFV4eAReYK0Wuaw5zVXOMy2wmBFEbfQpgIrMF0zSjwTVkj1VX18xeBCsAV+CAJM0jgXt0CSixh+haFiLH+Vu01ew/Jzry3zuRh8ErVRGbqR9CcgXAOp9u4XcKqJocSdDAVC66j7RntQQyFf4uAI/iVOnB6LNE5nJzZCx/zaN6kFCBeD7vVHjkTopOnWcWvWQeaq5RJufZRu0t7407iVbJWtwFVluX/fIVbWjppRcEgwupkXCjhqtDnl0j3DOcvUHIa+agWFW+IUYWRDJ4XDZKEqa0RHI0COK492bV+9B6IvgpgyOcfBQDSbwP3BLgpXDtdUJ1KO61JdfI2jijDMyJCgKsCyEG+aiSeleO5kb27ywDTO6M/jwNE46xi0kEKhwmijdX1KOJ23tY0mxfTwb9xlsfVgD7jTn3d80U/fYxE9zd2+DfjiUQ6uefStiydoFdETkfjIQNKB+8GKoQABgt7G4as4MRN3vW2fboMVo7nGPCpk8vvjkKdPRn8T8MLO3hs/E6zYRGsiR3sKtn4wnPEm5A6ieJpkm17zi8MrnNbSn5I5M3y+GUXUM6EoSR5Sp9cEkiGwBRc1OWOigjoLml0+ZYFd40P/WX8BWWc5S7SnZxAAAAAASUVORK5CYII=`, '14,15,24,25', {
    isShow: false
  }));
}

export async function turnOnChangedFiles() {
  let {rate} = await findChangedFilesText()
  if (!rate) {
    // language=text
    await f.scriptSync(`
      alt d
      alt s
      sleep 100
    `)

    {
      let {rate} = await findChangedFilesText()
      if (rate) return
    }

    // language=text
    await f.scriptSync(`
      PageUp
      PageUp
    `)

    let t_ = new Date()
    while (true) {
      if (new Date() - t_ > 5000) break
      // language=HTML
      await f.scriptSync(`
        down (2)
        enter
      `)
      let {rate, x, y} = await findChangedFilesText()
      if (rate) {
        return
      }
    }
  }
}

export async function findRegexpOnButton(withColor = true) {
  // 开启正则
  let {rate} = await f.findImage(`data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACIAAAAeCAYAAABJ/8wUAAAAAXNSR0IArs4c6QAAAARnQU1BAACxjwv8YQUAAAAJcEhZcwAADsMAAA7DAcdvqGQAAAHZSURBVFhH3ZdfS8JQGId/09lfmja1pMyLyhTqrsKEILowiCKIVLoN+mJB94XiZ6ju7SOYZkE6sSyntjMPsU2piWdmPTfnnHew38N5DzuM297ZbWEIsNHx1+nYkbGxcXhmvOB5B62wRZbreC4+oVZ7o5U2uh3hHTxmfT7LJAjk3WqGkqVFJyJMOcHZrO8WySBZWnSpjpFROrMeY5ZOhLN+M74wZg0w+nv+n4jdbocgCLBxHK30BjMRcVrE+dk5JiYnaaU3mIk0mo32KLfHXulLJLgcRDKexMb6ptoWgiiKiGxGcJo8RcAfUGtm6EtEkiooKp/rcCiE46NjtZY4SWBxaQn5fB7V16paM4PurvHNzal3Ta/wPK8IxOFxe5HL5XCdukKz9f2lTu6awsMDXTE4I5zyZTrYP8SIYxQXlxcQ3SJisT361Dx9i6ysBOH3zyOVSSmtkpDOpBEOhhBYMH8+CExa4xScKEtluupcd4N5awjG0J8kusFEhAV/T2Ta5UJ0K4q11TVaYYtpERcRiQyBSKlUws3dDbL3WVphi2mRFyJyOyCRVpNOBoAxSydS/3inM+sxZulEpEpZMbV+W0gGydKiE5HrMh4LBfVvzCrIu9UMJUvLkPyEA5/fl5MJ2bo/NgAAAABJRU5ErkJggg==`, '18,29', {
    isShow: false,
    withColor,
  })

  return rate
}


export async function turnOnRegexp() {
  let rate = await findRegexpOnButton()
  if (!rate) {
    // language=HTML
    await f.scriptSync(`
      alt x
    `)
  }
}

export async function turnOffRegexp() {
  let rate = await findRegexpOnButton()
  if(rate) {
    // language=HTML
    await f.scriptSync(`
      alt x
    `)
  }
}


