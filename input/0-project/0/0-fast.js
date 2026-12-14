/// .↑↑↑
// @id 0cXajjGHt4HrTXgrtJ1dik
// >> idea64
// >>> ^fastjs(-runtime|-private)?\b.*\.[cm]?js\b
import {newFeatureId} from '../../../utils/feature-id.js'

import {matchesCommandOption} from '../../../utils/command-option-i18n.js'
import {fileURLToPath} from 'node:url'
const commandSourceFile = fileURLToPath(import.meta.url)

export async function main({child, argStr}) {
  let {argStrTrim, lastExpression, surplusNoLastExpression, args, surplusNoArgs} = f.parseArgs(argStr)
  argStrTrim = argStrTrim || f.end
  const clipboardText = f.fast.clipboard.text || ''
  const clipboardRange = /^\s*\d{1,2}(?:\s*,\s*\d{1,2})?\s*$/.test(clipboardText) ? clipboardText.trim() : ''

  let re
  switch(child) {
    case 'isJs js ↑↑↑↑↑↑':
    case 'isCs cs':
    case 'isSh sh':
    case 'isRs rs':
    case 'isC ':
    case 'isJava java':
    case 'isPy py':
    case 'isGo go':
      // <<< (?<=(^|[(&|{!=])|\})\s*$
      // language=HTML
      let lang = f.funName.replace('is', '')
      lang = _.toLower(lang)
      if(lang === 'cs') lang = 'c#'
      if(lang === 'py') lang = 'python'
      if(lang === 'js') lang = 'javaScript'
      f.info(`
        ${f.tLong({"zh-CN": "当前是否编辑 {language} 语言", "en": "Whether the current editor language is {language}", "zh-TW": "目前是否編輯 {language} 語言", "ja": "現在の編集言語が {language} であるか", "es": "Si el lenguaje actual del editor es {language}", "de": "Ob die aktuelle Editorsprache {language} ist", "fr": "Si le langage actuel de l’éditeur est {language}", ko: "현재 편집기 언어가 {language}인지 여부"}).replace("{language}", () => lang)}
      `)

      if(argStrTrim === '}') {
        f.inputCode(f.argText + `
          else if(${f.endsWithSpace ? '!' : ''}f.${f.funName}()${f.n1}){
            ${f.end}
          }
        `)
        return
      } else if(_.isEmpty(f.trimmedArgText)) {
        f.inputCode(f.argText + `
          if(${f.endsWithSpace ? '!' : ''}f.${f.funName}()${f.n1}){
            ${f.end}
          }
        `)
        break
      }

      // language=HTML
      f.inputCode(f.argText + `
        f.${f.funName}()
      `)
      break
    case 'has0 0':
    case 'has1 1':
    case 'has2 2':
    case 'has3 3':
    case 'has4 4':
    case 'has5 5' :
    case 'has6 6':
    case 'has7 7':
    case 'has8 8':
    case 'has9 9':
    // <<< (^\s*|.*[(&|{}!=])\s*$
    case 'has10 10':
    case 'has11 11':
    case 'has12 12':
    case 'has13 13':
    case 'has14 14':
    case 'has15 15':
    case 'has16 16':
    case 'has17 17':
    case 'has18 18':
    case 'has19 19':
    case 'has20 20':
    case 'has21 21':
    case 'has22 22':
    case 'has23 23':
    case 'has24 24':
    case 'has25 25':
    case 'has26 26':
    case 'has27 27':
    case 'has28 28':
    case 'has29 29':
      // .1 ➞ if(f.has1){}
      // .1 ] ➞ if(**!**f.has1){}
      f.info(`
        ${f.tLong({"zh-CN": "{name}: 是否pip含有编号为 {number} 的关键字", "en": "{name}: whether pip contains a keyword numbered {number}", "zh-TW": "{name}：pip 是否含有編號為 {number} 的關鍵字", "ja": "{name}: pip に番号 {number} のキーワードがあるか", "es": "{name}: si pip contiene una palabra clave con número {number}", "de": "{name}: ob pip ein Schlüsselwort mit der Nummer {number} enthält", "fr": "{name} : si pip contient un mot-clé portant le numéro {number}", ko: "{name}: pip에 번호가 {number}인 키워드가 있는지 여부"}).replace("{name}", () => f.funName).replace("{number}", () => f.funName.replace("has", ""))}
      `)
      if(/}\s*$/g.test(f.argText)) {
        f.inputCode(f.endTrimmedArgText + ' ' + `
          else if(${f.endsWithSpace && '!'}f.${f.funName}){
            ${f.end}
          }
        `)
        break
      }
      if(_.isEmpty(f.trimmedArgText)) {
        // .1] xxx ➞ if(f.has1) xxx
        if(f.argStrEnd) {
          // language=HTML
          await f.inputSync(`
            if(${f.endsWithSpace && '!'}f.${f.funName}) ${f.keepSpace}
          `)
          break
        }
        f.inputCode(f.argText + `
          if(${f.endsWithSpace && '!'}f.${f.funName}){
            ${f.end}
          }
        `)
        break
      }
      // language=HTML
      f.inputCode(f.argText + `
        ${f.endsWithSpace && '!'}f.${f.funName}
      `)
      break
    case 'p position 位置':
      if(!f.searchArgStr) {
        this.position = f.trimmedArgText.match(/[a-zA-Z$_\d\u4e00-\u9fa5.][a-zA-Z$0-9_\d\u4e00-\u9fa5 .|]*$/g)
        this.surplus = _.replace(f.trimmedArgText, new RegExp(`${_.escapeRegExp(this.position)}`, 'g'), '')
      }
      // language=HTML
      await f.inputSync((this.surplus || f.argText) + `
        [[${_.trim(f.searchArgStr) || this.position || f.end}]_]
      `)
      break
    case 'click':
      // language=text
      await f.inputSync(f.beforeLastExpression + `
        // language=HTML
        await f.scriptSync(\`
          click[[((\${x}, \${y}))]]
        \`)
        await f.sleep(300)
      `)
      break
    // region input
    case 'd d2':
      // .d ➞ f.dStr
      // .d ] ➞ f.d2Str
      if(f.endsWithSpace || f.search === 'd2') {
        // language=HTML
        await f.inputSync(f.argText + `
          f.d2Str
        `)
        break
      }
      // language=HTML
      await f.inputSync(f.argText + `
        f.dStr
      `)
      break
    case 'd':
      // <<< ^\s*//
      f.trimmedArgText = _.replace(f.trimmedArgText, /^\/\/\s*/g, '')
      f.trimmedArgText = _.replace(f.trimmedArgText, /\\/g, '\\\\')
      f.trimmedArgText = _.replace(f.trimmedArgText, /`/g, '\\`')
      // language=text
      await f.inputSync(`
        d\`${f.trimmedArgText||f.end}\`
      `)
      break
    case 'id':
      // <<< ^\s*(//)?
      // language=text
      await f.inputSync(`
        // @id ${newFeatureId()}
      `)
      break
    case 'n0 位置':
    case 'n1 位置':
    case 'n2 位置':
    case 'n3 位置':
    case 'end 位置':
      // yyy
      let isInJoin = /(?<!\\)\$\{/g.test(_.replace(argStr, /\$\{.*?}/g, ''))
      if(f.endsWithSpace) {
        isInJoin = true
      }
      let start = isInJoin ? '' : '${'
      let end = isInJoin ? '' : '}'
      f.input.inputString(`${argStr}${start}f.${f.funName}${end}`)
      break
    case 'input 输入代码块 - 空参数1 全参数2 .完整参数2 .全部参数2 多个参数3 js4 java5 sql6 python7 vue8':
      this.lang = 'text'

      if(f.has4) this.lang = 'JavaScript'
      if(f.has5) this.lang = 'JAVA'
      if(f.has6) this.lang = 'SQL noinspection SqlNoDataSourceInspection'
      if(f.has7) this.lang = 'Python'
      if(f.has8) this.lang = 'Vue'
      // .input ➞ input(**f.beforeLastExpression** + ...
      this.surplus = 'f.beforeLastExpression'
      if(f.has1 || f.endsWithDoubleSpace) {
        // [.input  ] ➞ input("...
        this.surplus = ''
      } else if(f.has2 || f.endsWithSpace) {
        // [.input ] ➞ input(**f.argText** + ...
        this.surplus = 'f.endTrimmedArgText'
      } else if(f.has3) {
        this.surplus = 'f.beforeArgs'
      }

      if(/\bshell\.js\b/g.test(f.fast.currentWindow.title)) {
        this.surplus = 'surplus'
      }

      if(this.surplus) {
        this.surplus += ' + '
      }

      this.lang = `// language=${this.lang}`
      if(/\brust\.js\b/g.test(f.fast.currentWindow.title)) {
        this.lang = f.emptyRemove
      }

      // language=JavaScript
      f.inputCode(argStr + `
        ${this.lang}
        await f.inputSync(${this.surplus}\`
          ${f.end}
        \`)
        ${_.size(f.leadingWhitespace) > 7 ? 'break' : ''}__emptyRemove__
      `)
      break
    case 'afterPosition after position 等待自动输入定位后执行':
      // language=JavaScript
      f.inputCode(f.leadingWhitespace + `
        f.afterPosition = async () => {
          ${f.trimmedArgText || f.end}
        }
      `)
      break
    case 'emit - 请求 ➞ fast.exe':
      // language=JavaScript
      f.inputCode(f.leadingWhitespace + `
        await f.emit('${f.lastExpression||f.n1}', {${f.end}})
      `)
      break
    case 'inputStr 输入字符串':
      // language=JavaScript
      f.inputCode(`
        f.input.inputString(\`${argStrTrim}\`)
      `)
      break
    case '>> 终端窗口 .匹配终端 terminal':
      // language=JavaScript
      f.inputCode(argStr + `
        // >> Xshell|wezterm-gui|Termius
      `)
      break
    case 'info 显示信息 ➞ fast 窗口 - js1 python2 yaml3':
    case 'infoSync 显示信息 ➞ fast 窗口 - js1 python2 yaml3':
      this.lang = 'HTML'
      if(f.has1) this.lang = 'JavaScript'
      if(f.has2) this.lang = 'Python'
      if(f.has3) this.lang = 'yaml'
      // .info ] ➞ 无语法
      if(f.endsWithSpace) {
        f.inputCode(`
          f.info(\`
            ${f.trimmedArgText || f.end}
          \`)
        `)
        break
      }
      if(f.trimmedArgText) {
        f.trimmedArgText = `\${${f.trimmedArgText}}`
      }
      f.inputCode(`
        // language=Text
        f.info(\`
          ${f.trimmedArgText || f.end}
        \`)
      `)
      break
    case 'show 消息弹窗':
      f.inputCode(`
        // language=HTML
        f.show(\`
          ${f.trimmedArgText || f.end}
        \`)
      `)
      break
    case 'msg':
      // language=text
      await f.inputSync(`
        f.showToast(${f.trimmedArgText || `'${f.end}'`}, true)
      `)
      break
    case 'script 按键脚本':
      // .script ] ➞ 绕过 fast 热键
      if(f.endsWithSpace) {
        f.inputCode(`
          // language=HTML
          f.scriptWithoutHotkey(\`
            ${f.trimmedArgText || f.end}
          \`)
        `)
        return
      }
      f.inputCode(`
        // language=HTML
        await f.scriptSync(\`
          ${f.trimmedArgText || f.end}
        \`)
      `)
      break
    case 'clip - 剪切板':
      // language=HTML
      await f.inputSync(f.argText + `
        f.fast.clipboard.text
      `)
      break
    case 'title - 当前窗口名':
    case 'hwnd - 当前窗句柄':
    case 'process - 当前进程名':
      // language=HTML
      await f.inputSync(f.argText + `
        f.fast.currentWindow.${f.funName}
      `)
      break
    case 'url - 当前访问的网址':
      // language=HTML
      await f.inputSync(f.argText + `
        f.fast.currentUrl
      `)
      break
    case '重置位置 ➞ 调用处 .调用者':
      await f.inputSync(f.beforeLastExpression + `
        f.setCallPosition()
      `)
      break
    case 'encoderString .encode 编码':
    case 'decoderString .decode .↑↑↑ 解码':
      // language=HTML
      await f.inputSync(f.beforeLastExpression + `
        f.${f.funName}(${f.lastExpression})
      `)
      break
    case '加密':
      // language=HTML
      await f.inputSync(f.beforeLastExpression + `
        f.encoder.encode(${f.lastExpression ? f.lastExpression : `'${f.end}'`})
      `)
      break
    case '解密':
      // language=HTML
      await f.inputSync(f.beforeLastExpression + `
        f.encoder.decode(${f.lastExpression ? f.lastExpression : `'${f.end}'`})
      `)
      break
    case 'getTypesForIn .type 基本类型':
      // .type ➞ let type = _.first(f.getTypesForIn())
      // .type ] ➞ let types = f.getTypesForIn()
      if(f.endsWithSpace) {
        // language=HTML
        await f.inputSync(f.beforeLastExpression + `
          this.[[(type)]] = f.${f.funName}(${f.lastExpression})
        `)
        break
      }
      // language=HTML
      await f.inputSync(f.beforeLastExpression + `
        this.[[(type)]] = _.first(f.${f.funName}(${f.lastExpression}))
      `)
      break
    case 'editCodeType 编辑语言 当前语言 - switch1':
      if(f.has1) {
        await f.inputSync(`
          switch (f.editCodeType) {
            case '${f.n1}':
                ${f.end}
              break
            default:
              break
          }
        `)
        return
      }

      if(f.endsWithSpace) {
        // language=HTML
        await f.inputSync(f.argText + `
          [${f.end}].includes(f.editCodeType)
        `)
        return
      }
      // language=HTML
      await f.inputSync(f.argText + `
        f.editCodeType
      `)
      break
    case 'isEndSpace 空格结尾':
    case 'isEndDoubleSpace 双空格结尾':
    case 'isStartSpace 空格开头':
    case 'isStartDoubleSpace 双空格开头':
      // isXx ] ➞ if(isXx){...}

      if(f.argStrEnd && _.isEmpty(f.trimmedArgText)) {
        await f.inputSync(f.beforeLastExpression + `
          if(f.${f.funName}) ${f.keepSpace}
        `)
        return
      }

      if(f.endsWithSpace || _.isEmpty(_.trim(f.beforeLastExpression))) {
        await f.inputSync(f.beforeLastExpression + `
          if(${f.endsWithSpace && '!'}f.${f.funName}){
            ${f.end}
          }
        `)
        return
      }

      // language=HTML
      await f.inputSync(f.argText + `
        f.${f.funName}
      `)
      break
    case 'lastExpression le':
      // .le ] ➞ f.beforeLastExpression
      if(f.endsWithSpace) {
        // language=HTML
        await f.inputSync(f.argText + `
          f.beforeLastExpression
        `)
        return
      }
    case 'argStr arg - 命令参数':
    case 'argStrTrim argTrim - 命令参数':
      // @i18n trimmedCommandArguments
    case 'argStrEnd argEnd - 命令后的参数':
    case 'funName fn - 子命令名第一个单词':
      // @i18n funName
    case 'searchArgStr - 查询参数':
    case 'beginSpaceStr - 起始空格':
    case 'argStrEncode':
    case 'argStrEndEncode':
    case 'argStrTrim':
      this.hasCase = true
    case 'endSemicolon 分号':
      if(!this.hasCase) {
        f.funName = 'endSemicolon'
        this.hasCase = true
      }
    case 'endSemicolonSure 分号 - sure':
      if(!this.hasCase) {
        f.funName = 'endSemicolonSure'
        this.hasCase = true
      }
      // language=JavaScript
      f.inputCode(f.argText + `
        f.${f.funName}
      `)

      break
    case 'dataToday .obj .dt .td - 今天数据':
    case 'dataWeek .dw .week - 这周数据':
      // language=JavaScript
      f.inputCode(f.argText + `
        f.${f.funName}.
      `)
      break
    case 'canArgOld 复用参数(命令属性)':
      // language=HTML
      await f.inputSync(f.argText + `
        // @canArgOld
      `)
      // language=HTML
      f.info(`
        ls.ad ➞ ls.add()
        ad ➞ ls.add()
      `)
      break
    case 'ctrlWUntil 选择块':
      if(f.endsWithSpace){
        // language=text
        await f.inputSync(f.beforeLastExpression + `
          await f.ctrlShiftW(${f.end})
        `)
        break
      }
      await f.inputSync(`
        let {t, n} = await f.ctrlWUntil(t => {
          ${f.end}
        })
      `)
      break
    case 'clickText':
      // language=text
      await f.inputSync(f.beforeLastExpression + `
        await f.${f.funName}('${f.end}', '${clipboardRange || f.n1}')
      `)
      break
    case 'clickImage':
      // language=text
      await f.inputSync(f.beforeLastExpression + `
        await f.${f.funName}(
        // region file
        ${clipboardText.startsWith('data:image/png;base64,') ? JSON.stringify(clipboardText) : `'${f.end}'`},
        // endregion
        '${clipboardRange || f.n1}')
      `)
      break
    case 'findImage':
      // language=text
      await f.inputSync(f.beforeLastExpression + `
        let {x, y} = await f.${f.funName}(
        // region file
        ${clipboardText.startsWith('data:image/png;base64,') ? JSON.stringify(clipboardText) : `'${f.end}'`},
        // endregion
        '${clipboardRange || f.n1}')
      `)
      break
    case 'findText':
      // language=text
      await f.inputSync(f.beforeLastExpression + `
        let {x, y} = await f.${f.funName}('${f.end}', '${clipboardRange || f.n1}')
      `)
      break
    case 'getText':
      // .gett ] ➞ getTexts
      if(f.endsWithSpace){
        // language=text
        await f.inputSync(f.beforeLastExpression + `
          let ts = await f.${f.funName}s('${clipboardRange || '[[range]]'}')
        `)
        return
      }
      // language=text
      await f.inputSync(f.beforeLastExpression + `
        let text = await f.${f.funName}('${clipboardRange || '[[range]]'}')
      `)
      break
    case 'clickChrome 点击 选择器':
      // language=text
      await f.inputSync(f.beforeLastExpression + `
        await f.${f.funName}('${f.n1}')
      `)
      break
    case 'sendToChrome - send chrome':
    case 'sendToChromeBackground':
      if(f.endsWithSpace){
        this.def='let {value:r} = '
      }
      // language=text
      await f.inputSync(f.beforeLastExpression + `
        ${this.def}await f.${f.funName}({
          type: '${f.n1}'
        })
      `)
      break
    case 'nn 保留前后空格 .保留空格':
    case 'keepSpace 保留前后空格 .保留空格':
      f.info(`
        'js
        // language=JavaScript
        await f.inputSync(f.beforeLastExpression + \`
          \${f.keepSpace}  ${f.tLong({"zh-CN": "保留前面空格", "en": "Keep leading spaces", "zh-TW": "保留前方空白", "ja": "前の空白を保持", "es": "Conservar espacios iniciales", "de": "Führende Leerzeichen beibehalten", "fr": "Conserver les espaces initiaux", ko: "앞쪽 공백 유지"})}
          ${f.tLong({"zh-CN": "保留后面空格", "en": "Keep trailing spaces", "zh-TW": "保留後方空白", "ja": "後ろの空白を保持", "es": "Conservar espacios finales", "de": "Nachgestellte Leerzeichen beibehalten", "fr": "Conserver les espaces finaux", ko: "뒤쪽 공백 유지"})}  \${f.keepSpace}
        \`)
        '
      `)
      // language=HTML
      await f.inputSync(f.argText + `
        \${f.keepSpace}
      `)
      break
    case 'ctrlShiftW':
      await f.inputSync(f.beforeLastExpression + `
        await f.ctrlShiftW(${f.lastExpression || f.end})
      `)
      break
    case 'ctrlC 复制':
      await f.inputSync(f.argText + `
        let t = await f.ctrlC()
      `)
      break
    case 'paste':
      // language=HTML
      await f.inputSync(`
        await f.pasteWithoutPosition(${f.trimmedArgText || f.end})
      `)
      break
    case 'markLastRun':
      // language=HTML
      await f.inputSync(f.leadingWhitespace + `
        await f.markLastRun(__filename + ': ${f.trimmedArgText}')
        await f.markLastRun('')
      `)
      break
    // endregion
    // region common
    case '编号 - 关键字编号':
      // <<< \bcase\b
      let ds = (f.argText + f.argStrEnd).match(/\d+/g) || [0]
      ds = _.map(ds, (d, k) => parseInt(d))
      // language=HTML
      await f.inputSync(f.argText + `
        ${_.max(ds) + 1}
      `)
      break
    case 'hide':
      // <<< ^\s*$
      // language=text
      await f.inputSync(f.beforeLastExpression + `
        await f.emit('hide')
      `)
      break
    case 'isInputable':
      // <<< ^\s*$
      // language=text
      await f.inputSync(f.beforeLastExpression + `
        if(await f.isInputable()) {
          ${f.end}
        }
      `)
      break
    case 'setTopWindow':
      // <<< ^\s*$
      if(f.endsWithSpace){
        // language=text
        await f.inputSync(f.beforeLastExpression + `
          let {ok} = await f.setTopWindow({
            data: JSON.stringify({
              process,
              title
            })
          })
        `)
      }


      // language=text
      await f.inputSync(f.beforeLastExpression + `
        let {ok} = await f.setTopWindow({
          data: hwnd
        })
      `)

      break
    case '定时任务':
      // <<< ^\s*$
      // language=JavaScript
      f.input.inputString(`// @cron 30 12 * * *`)
      break
    case 'id':
      // <<< ^\s*$
      // language=JavaScript
      f.input.inputString(`// @id ${newFeatureId()}`)
      break
    case 'cmd .cmd 执行系统命令':
      if(f.endsWithSpace) f.funName = 'cmdShow'
      if(f.endsWithDoubleSpace) f.funName = 'cmdAdminShow'
    case 'cmdShow .cmd 执行系统命令 - 显示窗口':
      if(f.lastExpression) {
        f.inputCode(`
          f.${f.funName}(${f.lastExpression})
        `)
        return
      }
      f.inputCode(`
        // language=HTML
        f.${f.funName}(\`
          ${f.end}
        \`)
      `)
      break
    case 'readLine 逐行读取文件':
      f.inputCode(surplusNoLastExpression + `
        await f.readLine(${f.lastExpression || '\'[[filePath]]\''}, (line, i, rl) => {
          ${f.end}
        })
      `)
      break
    case 'hasCase 非当前case 从之前case执行':
      if(f.endsWithSpace) {
        f.inputCode(f.leadingWhitespace + `
          if(!this.hasCase) {
            this.hasCase = true
            ${f.end}
          }
        `)
        break
      }

      f.inputCode(f.leadingWhitespace + `
        this.hasCase = true
      `)
      break
    case 'ifHasCase 是从之前case执行':
    case 'ifNoCase 不是从之前case执行':
      // language=JavaScript
      f.inputCode(f.leadingWhitespace + `
        if(${child === 'ifNoCase' ? '!' : ''}this.hasCase) {
          ${f.end}
        }
        this.hasCase = true
      `)
      break
    case 'hasPerfectMatch 有完美命令匹配 完美匹配':
      // language=JavaScript
      re = 'f.fast.hasPerfectMatch = true'
      f.input.inputString(argStr + re.trim())
      break
    case 'isEditFast 在编辑fast':
      re = 'f.isEditFast()'
      f.input.inputString(argStr + re.trim())
      break
    case '返回 命令(剪切板) returnCmd':
      f.inputCode(`
        return {
        cmdsHigh: [{
          name: '${f.end}',
        }],
        cmds: [],
        cmdsLow: []
        }
      `)
      break
    case 'once 一次':
      // language=JavaScript
      f.inputCode(`
        f.once(\`${f.util.getTimeId()}\`, () => {
          ${f.end}
        })
      `)
      break
    case '防抖 节流1 - 开始':
      // @i18n debounceWithId
      this.hasCase = true
    case '防抖 简单 节流1 - 开始':
      // @i18n simpleDebounce
      this.arr.push(`delay: ${f.dStr || '150'}`)
      if((await f.matchPinyinInSearch('开始')) || matchesCommandOption(commandSourceFile, 'leading', f.search, f.locale)) {
        this.arr.push(`leading: true`)
      }
      if(this.hasCase) {


        let timeId = f.util.getTimeId()
        f.inputCode(`
          f.${f.has1 ? 'throttle' : 'debounce'}('${timeId}', () => {
            ${f.trimmedArgText||f.end}
          }, {${_.join(this.arr, ', ')}})
        `)

        _.delay(() => {
          // language=HTML
          f.input.script(`
            ctrl shift d
            ctrl shift d
            ctrl shift d
          `)
        }, 1500)
        break
      }

      // language=JavaScript
      f.inputCode(`
        f.debounce('${f.util.getTimeId()}', () => {
          ${f.end}
        }, {${_.join(this.arr, ', ')}})
      `)

      break


    case '修改 文件修改时间':
      // language=JavaScript
      re = `f.fs.utimesSync([[path]], new Date(), new Date())`
      f.input.inputString(argStr + re.trim())
      break

    case '代码块 yml config':
      // <<< ^\s*%
      re = ymlConfig
      f.input.inputString(argStr + re.trim())
      break
    case 'position 定位':
      this.pos = _.first(argStr.match(/[a-zA-Z$\d_]+([\s\[\]()]*[a-zA-Z$\d_]*)*$/g))
      argStr = _.replace(argStr, this.pos, (v, i, all) => all.lastIndexOf(v) == i ? '' : v)
      // language=JavaScript
      f.inputCode(argStr + `
        [[${this.pos}]
      `)
      _.delay(() => {
        f.input.inputString(']')
      }, 100)
      break
    case 'addRun addCmd 添加命令 ➞ fast.exe':
      // language=JavaScript
      f.inputCode(f.beforeLastExpression + `
        f.addRun({
          name: '${f.n1}',
          isDefault: true,
          isShowLater: true,
          run: () => {
            ${f.end}
          }
        })
      `)
      break
    case 'addFocusRuns 添加焦点命令 ➞ fast.exe':
      // language=JavaScript
      f.inputCode(f.beforeLastExpression + `
        f.addFocusRuns({
          name: '${f.n1}',
          isDefault: true,
          isShowLater: true,
          run: () => {
            ${f.end}
          }
        })
      `)
      break
    // endregion
    // region base
    case 'basename':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        f.path.basename(${lastExpression})
      `)
      break
    case 'exists':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        f.fs.existsSync(${lastExpression})
      `)
      break
    case 'stat 文件属性 修改时间1':
      this.prop = '[[(.ctimeMs)]]'
      if(f.has1) {
        this.prop = `.ctimeMs`
      }
      // language=HTML
      f.inputCode(f.beforeLastExpression + `
        f.fs.statSync(${lastExpression || f.n1})${this.prop}
      `)
      break

    // endregion
    // region demo
    case 'onInput':
      await f.inputSync(`
        async function onInput({argStr, child, cmdStr, isFromClick}) {[[(.ex)]]
          switch(f.funName) {
            case '${f.end}':

              break
            default:
              break
          }
        }
      `)
      break
    case 'onChanged':
      await f.inputSync(`
        async function ${f.funName}() {[[(.ex)]]
          await f.inputCmd('[[r note demodd]]')
        }
      `)
      break
    case '文档 提示':
      // language=HTML
      await f.inputSync(f.beforeLastExpression + `
        // .${f.n1} ➞ ${f.end}
      `)
      break
    case 'demo': {
      const filePath = await f.editorBridge.getCurrentFilePathFresh()
      const directory = filePath && f.jsPaths
        .map(root => f.path.relative(root, filePath))
        .filter(relative => relative && !f.path.isAbsolute(relative) && !/^\.\.(?:[\\/]|$)/.test(relative))
        .sort((a, b) => a.length - b.length)[0]?.split(/[\\/]/)[0]
      const template = scriptDemo(directory, filePath, f.endsWithSpace)
      if(!template) {
        f.info(f.tLong({"zh-CN": "无法识别当前脚本目录, 未插入模板", "en": "Cannot identify the current script directory; no template inserted", "zh-TW": "無法識別目前腳本目錄, 未插入範本", "ja": "現在のスクリプトのディレクトリを識別できないため、テンプレートを挿入しませんでした", "es": "No se pudo identificar el directorio del script; no se insertó ninguna plantilla", "de": "Skriptverzeichnis nicht erkannt; keine Vorlage eingefügt", "fr": "Répertoire du script non reconnu ; aucun modèle inséré", ko: "현재 스크립트 폴더를 확인할 수 없어 템플릿을 삽입하지 않았습니다"}), true)
        break
      }
      f.inputCode(template)
      break
    }

    // endregion
    // region symbol
    case '__emptyRemove__ 空行-删除 空删除':
    case '__indent__ 缩进':
      await f.pasteWithoutPosition(argStr + f.funName)
      break
    // endregion
    default:
      break
  }
}



let ymlConfig = `
// language=yaml
let config = f.yml.parse(\`
${f.end}

\`)
`

/** Build the entrypoint template for a recognized functional directory. */
function scriptDemo(directory, filePath, expanded) {
  if(!expanded) {
    switch(directory) {
      case 'focus-cmd':
        return `
          export function getCmds({process, signal}) {
            if(signal.aborted || process !== '[[process]]') return []
            ${f.end}
          }
        `
      case 'clipboard-cmd':
        return `
          export function getCmds({text}) {
            ${f.end}
          }
        `
      case 'on-input':
        return `
          export function getCmds({input}) {
            ${f.end}
          }
        `
      case 'cmd':
      case 'system-init':
      case 'input':
        return `
          /// [[name]]

          export async function main({child, argStr}) {
            switch(child) {
              default:
                ${f.end}
                break
            }
          }
        `
      case 'copy':
        return `
          export async function main({child, argStr}) {
            switch(child) {
              default:
                ${f.end}
                break
            }
          }
        `
      case 'code':
        return `
          export async function main({text}) {
            ${f.end}
          }
        `
      case 'request':
        return `
          export async function main({data}) {
            ${f.end}
          }
        `
      case 'hotkey':
        return `
          export async function main({context}) {
            ${f.end}
          }
        `
    }
  }
  switch(directory) {
    case 'cmd':
    case 'system-init':
      return `
        /// [[name]]

        export async function main({argStr, child, cmdStr, isFromClick}) {
          switch(child) {
            case '${f.end}':

              break
            default:
              break
          }
        }
      `
    case 'copy':
      return `
        export async function main({argStr, child, index, lines, copies}) {
          switch(child) {
            case '${f.n1}':
              ${f.end}
              break
            default:
              break
          }
        }
      `
    case 'code':
      return `
        export async function main({text, lastText, ins, to, filesDone, source, isFirst}) {
          ${f.end}
        }
      `
    case 'request':
      return `
        export async function main({id, data, context}) {
          ${f.end}
          return true
        }
      `
    case 'hotkey':
      return `
        export async function main({context, child}) {
          let {title} = context
          switch(child) {
            case '${/[+]|mouse-right/.test(f.path.basename(filePath)) ? '[[process]]' : '[[ctrl+x]]'}':
              ${f.end}
              break
          }
        }
      `
    case 'input':
      return `
        export function main({child, argStr}) {
          switch(child) {
            case '${f.n1}':
              ${f.end}
              break
            default:
              break
          }
        }
      `
    case 'clipboard-cmd':
      return `
        export async function getCmds({isForCode, text}) {
          if(isForCode) return
          ${f.end}
          return {
            cmdsHigh: [],
            cmds: [],
            cmdsLow: []
          }
        }
        
        export async function run({}) {
        }
      `
    case 'focus-cmd':
      return `
        export function getCmds({process, signal}) {
          if(signal.aborted || process !== '[[process]]') return []
          return [{name: '[[name]]'}]
        }

        export async function run({hwnd, argStr}) {
          if(hwnd !== f.fast.currentWindow.hwnd) return
          ${f.end}
        }
      `
    case 'on-input':
      return `
        export function getCmds({input}) {
          if(input !== '[[query]]') return []
          return [{name: '[[name]]'}]
        }

        export async function run({input}) {
          ${f.end}
        }
      `
    case 'timer':
    case 'node-init':
    case 'host-init':
      return `
        export async function main() {
          ${f.end}
        }
      `
    case 'api':
      return `
        export async function main(body) {
          ${f.end}
        }
      `
    case 'socket-browser':
      return `
        export function onMessage(message, socket) {
          ${f.end}
        }
      `
    case 'watch':
      return `
        export const watchPath = '[[path]]'

        export async function run({eventType, fileName, watchPath}) {
          ${f.end}
        }
      `
    default:
      return null
  }
}
