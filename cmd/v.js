/// v vsCode 打开以参数开头的项目

// @id 7Jc0Aw1ayW1FA4P6jvkhID
import {findProjectNames, getProjectPath} from './idea.js'
import {openUrl} from '../utils/open-url.js'
import f from '../utils/f.js'
import _ from 'lodash'

// @config editorExecutable file
// @label VS Code executable
// @desc Leave empty to discover VS Code automatically.
const editorExecutable = ''

// @config previewProjectName string
// @label Preview project name
// @desc Project folder name, ignoring case and hyphens. Empty disables preview automation. Project roots use the IDEA command configuration.
const previewProjectName = ''

// @config previewUrl string
// @label Preview URL
// @desc HTTP(S) page opened when the preview server is available.
const previewUrl = ''

// @config previewCommand string
// @label Preview start command
// @desc Single-line terminal command used when the preview server is unavailable.
const previewCommand = ''

/** Open a matched project and optionally reuse or start its preview server. */
async function openProject(dir) {
  if (typeof dir !== 'string' || /[%!"\r\n]/.test(dir)) throw new Error('Project path contains unsupported command-shell characters.')
  let basename = f.path.basename(dir)
  basename = _.toLower(_.replace(basename, /-/g, ''))

  if(previewProjectName && basename === _.toLower(previewProjectName.replace(/-/g, ''))) {
    const url = new URL(previewUrl)
    if (!['http:', 'https:'].includes(url.protocol) || !previewCommand.trim() || /[\r\n]/.test(previewCommand)) {
      throw new Error('Preview requires an HTTP(S) URL and a single-line command.')
    }
    let previewAvailable = false
    f.axios.get(url.origin, {timeout: 3000}).then(() => {
      previewAvailable = true
      // language=HTML
      return openUrl(url.href)
    }).catch(e => {
    })

    setTimeout(async () => {
      if(previewAvailable) return
      const executable = await f.getCodeExecutable({executable: editorExecutable || undefined})
      if(previewAvailable) return
      if (!executable) { f.error(f.tLong({'zh-CN': '未找到 VS Code 程序, 请检查安装位置.', en: 'VS Code was not found. Check its installation.', 'zh-TW': '找不到 VS Code, 請檢查安裝位置.', ja: 'VS Code が見つかりません. インストール先を確認してください.', es: 'No se encontró VS Code. Compruebe su instalación.', de: 'VS Code wurde nicht gefunden. Installation prüfen.', fr: 'VS Code est introuvable. Vérifiez son installation.', ko: "VS Code를 찾을 수 없습니다. 설치 위치를 확인하세요."}), true); return }
      f.cmd(`start "" "${executable}" "${dir}"`, async err => {
        if(err) {
          f.error(err, true)
          return
        }
        await f.sleep(2000)
        let t_ = new Date()
        while (true) {
          if(new Date() - t_ > 3000) break
          let t = await f.ctrlC()
          if(t && _.includes(t, '\n')) {
            break
          }
          await f.sleep(150)
        }

        // language=HTML
        await f.scriptSync(`
          f11
          sleep 200
          ctrl shift ~
        `)

        await f.sleep(200)

        t_ = new Date()
        while (true) {
          if(new Date() - t_ > 3000) break
          let t = await f.ctrlC()
          if(!_.includes(t, '\n')) {
            break
          }
          await f.sleep(50)
        }
        // language=HTML
        await f.ctrlV(previewCommand)
        await f.scriptSync('return')
      })
    }, 500)
  } else {
    const executable = await f.getCodeExecutable({executable: editorExecutable || undefined})
    if (!executable) { f.error(f.tLong({'zh-CN': '未找到 VS Code 程序, 请检查安装位置.', en: 'VS Code was not found. Check its installation.', 'zh-TW': '找不到 VS Code, 請檢查安裝位置.', ja: 'VS Code が見つかりません. インストール先を確認してください.', es: 'No se encontró VS Code. Compruebe su instalación.', de: 'VS Code wurde nicht gefunden. Installation prüfen.', fr: 'VS Code est introuvable. Vérifiez son installation.', ko: "VS Code를 찾을 수 없습니다. 설치 위치를 확인하세요."}), true); return }
    f.cmd(`start "" "${executable}" "${dir}"`, err => err && f.error(err, true))
  }
}

/** Open the first matching project using the shared project index. */
export async function main({argStr, child}) {
  switch (child) {
    default: {
      if (_.isEmpty(_.trim(argStr))) return
      const {ls, colors} = findProjectNames(argStr)
      const first = _.first(ls)
      if (colors[first]) await openProject(getProjectPath(first))
      break
    }
  }
}

/** Show matching project names while entering a keyword. */
export function onInput({argStr}) {
  if (_.isEmpty(_.trim(argStr))) return
  let {ls, colors} = findProjectNames(argStr)
  ls = _.take(ls, 10)

  ls = _.filter(ls, e => colors[e])
  if(_.size(ls)) {
    f.info(`
      ${f.tLong({'zh-CN': '匹配项目', en: 'Matching projects', 'zh-TW': '符合的專案', ja: '一致するプロジェクト', es: 'Proyectos coincidentes', de: 'Passende Projekte', fr: 'Projets correspondants', ko: "일치하는 프로젝트"})}:
        ${_.chain(ls).map((l, k) => colors[l]).join('\n__indent__  ').value()}
    `, false, {tag: '_iuuz9'})
  }
}
