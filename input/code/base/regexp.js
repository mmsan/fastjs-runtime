/// 正则
// << ((?<![\\\/])\/|Regex\b|RegExp\b|r['"])
// >>>js|java|cs|py
// @id 13YjmnogYfYEqx3nMXNI4r
import {fileURLToPath} from 'node:url'
import {matchesCommandOption} from '../../../utils/command-option-i18n.js'
import * as module1RegexJsModule from "../../0-0/comma/1/1/1-regex.js";


const commandSourceFile = fileURLToPath(import.meta.url)
const hasLocalizedCommandOption = option => matchesCommandOption(commandSourceFile, option, f.search, f.locale)

const end = '[' + '[end]]'
const punchuationEn = ` .?!,:;\\-_–—()\\[\\]{}<>"'\`+\\*=@#$%^&|\\\\\\/~`
const punctuationCn = '。？！，、；：“”‘’（）《》〈〉【】〖〗『』「」﹃﹄〔〕…—～﹏￥'


export async function main({argStr, child}) {

  let re
  
  let regex = ''
  let {argStrTrim, lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)
  const {isIn} = module1RegexJsModule
  let {isSimple, isInRegex} = isIn(argStr)
  let isInMidBrace = /(?<!\\)\[[^\]]*$/g.test(f.beforeLastExpression)
  
  function inputString(str) {
    if(!isSimple) {
      str = _.replace(str, /\\/g, '\\\\')
    }
    
    
    let position
    let _e = new Error()
      let file, row, col
      let regex = /(?<=\()(?<file>.+?):(?<row>\d+):(?<col>\d+)/g
      let matchArr
      let isFirst = true
    let stack = _e.stack.toString()
    while ((matchArr = regex.exec(stack)) != null) {
        if(isFirst) {
          isFirst = false
          continue
        }
        file = matchArr.groups.file
        row = matchArr.groups.row
        col = matchArr.groups.col
        break
      }
      position = `${file}:${row}:${col}`
    
    f.input.inputString(argStr + str)
    
    if(position) {
      setTimeout(() => {
        f.lastRunnedJs = position
      }, 2000)
    }
    return str
  }
  
  async function paste(str) {
    if(!isSimple) {
      str = _.replace(str, /\\/g, '\\\\')
    }
    
    
    let position
    let _e = new Error()
      let file, row, col
      let regex = /(?<=\()(?<file>.+?):(?<row>\d+):(?<col>\d+)/g
      let matchArr
      let isFirst = true
    let stack = _e.stack.toString()
    while ((matchArr = regex.exec(stack)) != null) {
        if(isFirst) {
          isFirst = false
          continue
        }
        file = matchArr.groups.file
        row = matchArr.groups.row
        col = matchArr.groups.col
        break
      }
      position = `${file}:${row}:${col}`
    
    await f.paste(argStr + str)
    
    
    if(position) {
      setTimeout(() => {
        f.lastRunnedJs = position
      }, 2000)
    }
    
    return str
  }
  
  async function getExpStr() {
    if((await f.matchPinyinInSearch('变量') || hasLocalizedCommandOption('variable'))) {
      return '^[a-zA-Z$_][a-zA-Z$0-9_]*$'
    }
    if((await f.matchPinyinInSearch('数值') || hasLocalizedCommandOption('numeric'))) {
      return '^\\d+$'
    }
    return f.n1
  }
  
  switch(child) {
    // region demo
    
    case '小写字母':
      // language=RegExp
      re = 'a-z'
      if(!isInMidBrace) {
        re = `[${re}]+`
      }
      inputString(re)
      break
    case '大写字母':
      // language=RegExp
      re = 'A-Z'
      if(!isInMidBrace) {
        re = `[${re}]+`
      }
      inputString(re)
      break
    case '字母':
      // .zf ] ➞ 所有语言字母+数字
      if(!f.endsWithSpace){
        // language=RegExp
        re = 'A-Za-z'
        if(!isInMidBrace) {
          re = `[${re}]+`
        }
        inputString(re)
        break
      }
    case '任意-字符':
      // language=RegExp
      re = `[\\s\\S]`
      inputString(re)
      break
    case '通用-字母 .任意-字母 - 所有语言字母':
      re = '\\p{L}\\d'
      if(!isInMidBrace) {
        re = `[${re}]+`
      }
      re = await paste(re)
      await addUMode(argStr + re)
      break
    case "英文 字母数字":
      // @i18n latinLettersDigits
      // language=RegExp
      re = 'A-Za-z0-9'
      if(!isInMidBrace) {
        re = `[${re}]+`
      }
      inputString(re)
      break
    case '斜杠':
      // language=RegExp
      re = '\\/\\\\'
      if(!isInMidBrace) {
        re = `[${re}]`
      }
      inputString(re)
      break
    case "中文 汉字":
      // @i18n chineseCharacters
      // language=RegExp
      re = '\\u4e00-\\u9fa5'
      if(!isInMidBrace) {
        re = `[${re}]+`
      }
      inputString(re)
      break
    case '引号':
      // language=RegExp
      re = '\'"`'
      if(!isInMidBrace) {
        re = `[${re}]+`
      }
      inputString(re)
      break
    case '希腊':
      // language=RegExp
      re = 'α-ω'
      if(!isInMidBrace) {
        re = `[${re}]+`
      }
      inputString(re)
      break

    case '通用-标点':
      re = '\\p{P}'
      if(f.isPy()) {
        re = punchuationEn + punctuationCn
        if(!isInMidBrace) {
          re = `[${re}]+`
        }
      }
      
      re = await paste(re)
      await addUMode(argStr + re)
      break
    case '通用-空白':
      re = '\\p{Zs}'
      if(f.isPy()) {
        re = ' \t　'
        if(!isInMidBrace) {
          re = `[${re}]+`
        }
      }
      re = await paste(re)
      await addUMode(argStr + re)
      break
    case '通用-货币':
      re = '\\p{S}'
      re = await paste(re)
      await addUMode(argStr + re)
      break
    case '数字 数值':
      // language=RegExp
      re = '-?\\d+(\\.\\d+)?'
      // .xs ] ➞ -?(0|[1-9]\d*)(\.\d+) **012 0非法**
      if(f.endsWithSpace){
        re = '-?(0|[1-9]\\d*)(\\.\\d+)?'
      }
      inputString(re)
      break
    case '小数':
      // language=RegExp
      re = '-?\\d+(\\.\\d+)'
      // .xs ] ➞ -?(0|[1-9]\d*)(\.\d+) **012 0非法**
      if(f.endsWithSpace){
        re = '-?(0|[1-9]\\d*)(\\.\\d+)'
      }
      inputString(re)
      break
    case '整数':
      // language=RegExp
      re = '-?(0|[1-9]\\d*)'
      inputString(re)
      break
    case '通用-数字':
      re = '\\p{N}'
      re = await paste(re)
      await addUMode(argStr + re)
      break
    case '通用-不可见':
      re = '\\p{Z}'
      if(f.isPy()) {
        re = ' \t\r\n　'
        if(!isInMidBrace) {
          re = `[${re}]+`
        }
      }
      re = await paste(re)
      await addUMode(argStr + re)
      break
    case "中文 标点":
      // @i18n chinesePunctuation
      // language=RegExp
      re = punctuationCn
      if(!isInMidBrace) {
        re = `[${re}]+`
      }
      inputString(re)
      break
    case "英文 标点":
      // @i18n englishPunctuation
      re = punchuationEn
      if(!isInMidBrace) {
        re = `[${re}]+`
      }
      inputString(re)
      break
    case '中英':
      // language=RegExp
      re = `\\u4E00-\\u9FA5A-Za-z0-9_`
      if(!isInMidBrace) {
        re = `[${re}]+`
      }
      inputString(re)
      break
    
    case '双字节':
      // language=RegExp
      re = '^\\x00-\\xff'
      if(!isInMidBrace) {
        re = `[${re}]`
      }
      inputString(re)
      break
    case 'emoji':
      // language=RegExp
      re = '^\\u0000-\\uffff'
      if(!isInMidBrace) {
        re = `[${re}]`
      }
      inputString(re)
      break
    case '正向预测':
      // language=RegExp
      f.inputCode(argStr + `
        (?=${end})
      `)
      break
    case '反向预测':
      // language=RegExp
      f.inputCode(argStr + `
        (?<=${end})
      `)
      break
    case '正向否定预测':
      // language=RegExp
      f.inputCode(argStr + `
        (?!${end})
      `)
      break
    case '反向否定预测':
      // language=RegExp
      f.inputCode(argStr + `
        (?<!${end})
      `)
      break
    case '首尾':
      // language=RegExp
      re = `^${f.end}$`
      if(f.isJs()) {
        if(/(?<!\/)\/[^\/]/g.test(argStr)) {
          await f.paste(argStr)
          let has = false
          let {t, n} = await f.ctrlWUntil(t => {
            let b = /^\/.+?\/[guim]*$/g.test(t)
            if(b) {
              has = true
            }
            return _.includes(t, '\n') || b
          })
          
          if(has) {
            t = _.replace(t, /(?<pre>^\/)(?<body>.+?)(?<suf>\/[guim]*$)/g, '$<pre>^$<body>$$$<suf>')
            f.input.inputString(t)
            return
          }
          
          await f.ctrlShiftW(n)
          await f.paste(re)
          return
        }
      }
      inputString(re)
      break
    case '多行':
      // language=RegExp
      re = `\\S(.*\\r?\\n.*)+\\S`
      inputString(re)
      break
    case '逗号':
      // language=RegExp
      re = '[,，]'
      inputString(re)
      break
    case '等号':
      // language=RegExp
      re = '(?<![!=><])=(?![=>])'
      inputString(re)
      break
    case '后缀':
      // language=RegExp
      re = '\\.[A-Za-z0-9]+$'
      inputString(re)
      break
    case '分号':
      // language=RegExp
      re = '\\s*[；;]\\s*'
      inputString(re)
      break
    case '空格':
      // language=RegExp
      re = '[　 ]'
      if(f.endsWithSpace) {
        re = '[ 　]+'
      }
      inputString(re)
      break

    case '日期1 时间2 .日期时间1 .日期时间2 .正则':
      // << (\/[^\/]*$|\/\/ <<)
      // language=RegExp
      let dateReg = '[1-9]\\d{3}-(0?[1-9]|1[0-2])-(((1|2)[0-9])|30|31|(0?[1-9]))'
      // language=RegExp
      let timeReg = '([01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d'
      if(!f.has2){
        re = dateReg
      } else if(!f.has1){
        re = timeReg
      } else {
        re = dateReg+' '+timeReg
      }
      inputString(re)
      break
    case '域名':
      // language=RegExp
      re = '[a-zA-Z0-9][-a-zA-Z0-9]{0,62}(/.[a-zA-Z0-9][-a-zA-Z0-9]{0,62})+/.?'
      inputString(re)
      break
    case 'email':
      // language=RegExp
      re = '\\w+([-+.]\\w+)*@\\w+([-.]\\w+)*\\.\\w+([-.]\\w+)*'
      inputString(re)
      break
    case '身份证':
      // language=RegExp
      re = '\\d{15}|\\d{18}'
      inputString(re)
      break
    case 'ip ↓↓↓':
      // language=RegExp
      re = '((\\d|[1-9]\\d|1\\d\\d|2[0-4]\\d|25[0-5])\\.){3}(1\\d\\d|2[0-4]\\d|25[0-5]|[1-9]\\d|\\d)'
      inputString(re)
      break
    case '钱':
      // language=RegExp
      re = '([0-9]+|[0-9]{1,3}(,[0-9]{3})*)(.[0-9]{1,3})?'
      inputString(re)
      break
    case '手机号':
      // language=RegExp
      re = '(13[0-9]|14[5|7]|15[0|1|3|3|5|6|7|8|9]|18[0|1|3|3|5|6|7|8|9])\\d{8}'
      inputString(re)
      break
    case '电话号码 座机':
      // language=RegExp
      re = '\\d{3}-\\d{8}|\\d{4}-\\d{7}'
      inputString(re)
      break
    case '十六进制 ↓':
      // language=RegExp
      re = '#?([a-f0-9]{6}|[a-f0-9]{3})'
      inputString(re)
      break
    case 'url ↓↓↓':
      // language=RegExp
      re = '(https?|ftp|file):\\/\\/[-A-Za-z0-9+&@#/%?=~_|!:,.;]+[-A-Za-z0-9+&@#/%=~_|]'
      inputString(re)
      break
    case 'url细节 ↓↓↓':
      // language=RegExp
      re = '^(?:([A-Za-z]+):)?(\\/{0,3})([0-9.\\-A-Za-z]+)(?::(\\d+))?(?:\\/([^?#]*))?(?:\\?([^#]*))?(?:#(.*))?$'
      inputString(re)
      break
    case '变量':
      // language=HTML
      
      // .bl ➞ [a-zA-Z$_][a-zA-Z$0-9_]*
      // .bl ] ➞ [a-zA-Z$_**\u4e00-\u9fa5**][a-zA-Z$0-9_**\u4e00-\u9fa5**]*
      // .bl  ] ➞ [a-zA-Z$_][a-zA-Z$0-9_**.\[\]**]*
      // language=RegExp
      re = '[a-zA-Z$_][a-zA-Z$0-9_]*'
      if(f.endsWithDoubleSpace){
        re = '[a-zA-Z$_][a-zA-Z$0-9_.\\[\\]]*'
      }else if(f.endsWithSpace){
        re = '[a-zA-Z$_\\u4e00-\\u9fa5][a-zA-Z$0-9_\\u4e00-\\u9fa5]*'
      }
      inputString(re)
      break
    case '颜色':
      // language=RegExp
      re = '(#?[a-fA-F0-9]{6}|#[a-fA-F0-9]{3})'
      inputString(re)
      break
    case '路径 - window':
      // language=RegExp
      re = '[a-zA-Z]:\\\\(?:\\w+\\\\)*\\w+\\.\\w+'
      inputString(re)
      break
    case '注释':
      // language=RegExp
      inputString('\\s*(\\/\\/|(\\/\\*)?\\*|#)\\s*')
      break
    case '换行 回车':
      // language=RegExp
      re = '\\r?\\n'
      inputString(re)
      break
    // endregion
    
    // region py
    case '多行模式':
      this.mode = 'm'
    case '单行模式':
      this.mode = this.mode || 's'
    case '不区分大小写模式':
      this.mode = this.mode || 'i'
      // >>> py
      regex = argStrTrim.replace(new RegExp(`(r['"])(?!\\(\\?${this.mode}\\))`), `$1(?${this.mode})`)
      // language=Python
      f.inputCode(`
          ${regex}
      `)
      break
    case "new 定义 不区分大小写":
      // @i18n pyCompileRegex
      // >>> py
      this.flag = ``
      if((await f.matchPinyinInSearch('不区分 大小写') || hasLocalizedCommandOption('ignoreCase'))) {
        this.flag = `, flags=re.IGNORECASE`
      }
      // language=Python
      f.inputCode(argStr + `
          re.compile(r'${f.end}'
          ${this.flag})
      `)
      break
    case "包含 includes ":
      // @i18n pyContainsText
      // >>> py
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          '${f.end}' in ${lastExpression || '[[str]]'}
      `)
      break
    case "match 匹配":
      // @i18n pyTestRegex
      // >>> py
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.fDot || f.fDotMini}re.search(r'${f.n1}', ${lastExpression || '[[str]]'}) != None
      `)
      break
    case "match 匹配 if ":
      // @i18n pyIfRegexMatches
      // >>> py
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          if ${f.fDot || f.fDotMini}re.search(r'${f.n1}', ${lastExpression || '[[str]]'}) != None:
              ${f.end}
      `)
      break
    case "match 匹配 else  ":
      // @i18n pyIfRegexDoesNotMatch
      // >>> py
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          if ${f.fDot || f.fDotMini}re.search(r'${f.n1}', ${lastExpression || '[[str]]'}) == None:
              ${f.end}
      `)
      break
    case "match 匹配 ifelse  ":
      // @i18n pyIfElseRegexMatches
      // >>> py
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          if ${f.fDot || f.fDotMini}re.search(r'${f.n1}', ${lastExpression || '[[str]]'}) != None:
              ${f.n1}
          else
              ${f.n2}
      `)
      break
    case 'findall 提取 查找 - 一个1 .第一个1':
      // >>> py
      if(f.has1) {
        // language=HTML
        await f.inputSync(f.beforeLastExpression + `
          ${f.fDot}re.search(r'${f.n1}', ${lastExpression || '[[str]]'}).group(0)
        `)
        return
      }
      
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.fDot}re.findall(r'${f.n1}', ${lastExpression || '[[str]]'})
      `)
      break
    case 'finditer 迭代 提取 查找':
      // >>> py
      // language=Python
      f.inputCode(`
          for e in ${f.fDot}re.finditer(r'${f.n1}', ${argStrTrim || '[[str]]'}):
              e.group()
      `)
      break
    case "replace 替换 ":
      // @i18n pyReplaceRegexMatches
      // >>> py
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.fDot || f.fDotMini}re.sub(r'${f.n1}', '${f.end}', ${lastExpression || '[[str]]'})
      `)
      break
    case "split 分割 切分 ":
      // @i18n pySplitByRegex
      // >>> py
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.fDot}re.split(r'${f.n1}', ${lastExpression || '[[str]]'})
      `)
      break
    case "split 空格 space":
      // @i18n pySplitWhitespace
      // >>> py
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.fDot}re.split(r'\\s+', ${lastExpression || '[[str]]'})
      `)
      break
    
    case "分组 引用":
      // @i18n pyGroupReference
    // >>> py
    case "分组 替换":
      // @i18n pyGroupReplacement
      // >>> py
      let hasR = /r['"]/g.test(_.replace(argStr, /r(['"]).*?\1/g, ''))
      re = hasR ? '\\1' : '\\\\1'
      inputString(re)
      break
    case "分组 *命名 定义":
      // @i18n pyNamedGroupDefinition
      // >>> py
      // language=Python
      f.inputCode(`
          ${nameGroup(argStrTrim)}
      `)
      break
    case "分组 *命名 引用":
      // @i18n pyNamedGroupReference
      // >>> py
      inputString(refName())
      break
    case "分组 *命名 替换":
      // @i18n pyNamedGroupReplacement
      // >>> py
      // language=HTML
      inputString(replaceName())
      break
    case '整个字符串开始':
      // >>> py
      // language=RegExp
      re = '\\A'
      inputString(re)
      break
    case '整个字符串结尾':
      // >>> py
      // language=RegExp
      re = '\\Z'
      inputString(re)
      break
    // endregion
    // region js
    case "new 定义":
      // @i18n jsNewRegex
      // >>> js
      // language=HTML
      f.inputCode(argStr + `
        new RegExp(\`${f.end}\`, 'g')
      `)
      break
    case 'zz':
      // >>> js
      // language=HTML
      f.inputCode(argStrTrim+' ' + `
        /${f.end}/g
      `)
      break
    case '重置':
      // >>> js
      // language=HTML
      f.inputCode(argStr + `
        .lastIndex = 0
      `)
      break
    
    case 'p':
    // >>> js
    case "match 匹配 ddd - 数值 变量":
      // @i18n jsTestRegex
      // >>> js
      // xx.pp ] ➞ !///./.test(xx)//
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${f.endsWithSpace&&'!'}/${await getExpStr()}/g.test(${lastExpression})
      `)
      break
    case "match 匹配 if - 数值":
      // @i18n jsIfRegexMatches
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        if(/${await getExpStr()}/g.test(${lastExpression})) {
          ${f.end}
        }
      `)
      break
    case "match 匹配 else - 数值":
      // @i18n jsIfRegexDoesNotMatch
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        if(!/${await getExpStr()}/g.test(${lastExpression})) {
          ${f.end}
        }
      `)
      break
    case "match 匹配 ifelse - 数值":
      // @i18n jsIfElseRegexMatches
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        if(/${await getExpStr()}/g.test(${lastExpression})) {
          ${f.n2}
        } else {
          ${f.n3}
        }
      `)
      break
    case "match 提取 查找 - 一个 分组1 全部2":
      // @i18n jsExtractRegexMatches
      // >>> js
      
      if(f.has1) {
        await f.inputSync(f.beforeLastExpression + `
          for (let match of ${f.lastExpression}.matchAll(/${f.n1}/g)||[]) {
            match.groups.${f.end}
          }
        `)
        break
      }
      
      
      // .tq ➞ 提取一个
      // .tq ] ➞ 提取全部
      if(f.endsWithSpace || f.has2) {
        f.inputCode(f.beforeLastExpression + `
          ${f.lastExpression}.match(/${f.end}/g)||['']
        `)
        return
      }
      
      f.inputCode(f.beforeLastExpression + `
        _.first(${f.lastExpression}.match(/${f.end}/)||[''])
      `)
      // language=HTML
      f.info(`
        ${f.t("需要捕获分组(2选一):")}
        1. matchAll
        ${f.t("2. 逐步提取")}
      `)
      break
    case 'exec 逐步 迭代 提取 查找':
      // >>> js
      // <<
      
      f.inputCode(`
        let regex = /${f.n1}/g
        let match
        while ((match = regex.exec(${argStrTrim || '[[str]]'})) != null) {
          let all = match[0]
          [[xx.fz]]
        }
      `)
      // language=HTML
      f.info(`
        ${f.t("匹配内容")}: matchArr[0]
        ${f.t("分组[1]")}: matchArr[1]
        ${f.t("分组[2]")}: matchArr[2]

        ${f.t("分组 命名")}
        matchArr.groups.xxx
        ...
      `)
      break
    case "分组":
      // @i18n jsExtractNamedGroup
      // >>> js
      // <<< ^\s*[a-zA-Z$_][a-zA-Z$0-9_]*$
      // language=HTML
      await f.inputSync(`
        let ${f.lastExpression} = match.groups.${f.lastExpression}
      `)
      break
    case "replace 替换":
      // @i18n jsReplaceRegexMatches
      // >>> js
      // <<
      // language=JavaScript
      f.inputCode(f.beforeLastExpression + `
        ${lastExpression}.replace(/${f.n1}/g, '${f.end}')
      `)
      break
    case "split 分割 切分":
      // @i18n jsSplitByRegex
      // <<
      // >>> js
      f.inputCode(argStr + `
        .split(/${f.end}/g)
      `)
      break
    case "分组 引用 ":
      // @i18n jsGroupReference
      // >>> js
      re = '\\1'
      inputString(re)
      break
    case "分组 - 替换 ":
      // @i18n jsGroupReplacement
      // >>> js
      // language=RegExp
      re = '$1'
      inputString(re)
      break
    case "分组 *命名 定义 ":
      // @i18n jsNamedGroupDefinition
      // >>> js
      // language=JavaScript
      f.inputCode(`
        ${nameGroup(argStrTrim)}
      `)
      
      break
    case "分组 *命名 引用 ":
      // @i18n jsNamedGroupReference
      // >>> js
      // language=HTML
      f.info(`
        ${f.t("分组 编号:")}
        \\1
      `)
      inputString(refName())
      break
    case "分组 *命名 替换 ":
      // @i18n jsNamedGroupReplacement
      // >>> js
      // language=RegExp
      inputString(replaceName())
      break
    case 'clone 复制-正则':
      // << reg
      // >>> js
      // language=HTML
      f.inputCode(f.beforeLastExpression + `
        let reg = new RegExp(${f.lastExpression}.source, ${f.lastExpression}.flags)
      `)
      break
    case "包含 includes - 空格1 换行2 .回车2":
      // @i18n jsContainsText
      // >>> js
      this.str = f.end
      if(f.has1) {
        this.str = ' '
      } else if(f.has2) {
        this.str = '\\n'
      }
      if(f.endsWithSpace) {
        // language=HTML
        await f.inputSync(f.beforeLastExpression + `
          !${f.lastExpression}.includes('${this.str}')
        `)
        return
      }
      f.inputCode(argStr + `
        .includes('${this.str}')
      `)
      break
    // endregion
    // region cs
    case "new 定义   ":
      // @i18n csNewRegex
      // >>> cs
      // language=JavaScript
      f.inputCode(argStr + `
        new Regex("${f.end}");
      `)
      break
    case "包含 includes - 空格1 换行2":
      // @i18n csContainsText
      // >>> cs
      this.values = {
        空格: ' ',
        换行: '\\n',
      }
      f.inputCode(f.beforeLastExpression + `
        ${f.endsWithSpace && '!'}${f.lastExpression}.Contains("${this.values[f.hasx] || f.end}")
      `)
      break
    case "是否 匹配  ":
      // @i18n csTestRegex
      // >>> cs
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        Regex.IsMatch(${lastExpression}, @"${f.end}")
      `)
      break
    case "是否 匹配 if  ":
      // @i18n csIfRegexMatches
      // >>> cs
      f.inputCode(surplusNoLastExpression + `
        if (Regex.IsMatch(${lastExpression}, @"${f.n1}")) {
          ${f.end}
        }
      `)
      break
    case "是否 匹配 else  ":
      // @i18n csIfRegexDoesNotMatch
      // >>> cs
      f.inputCode(surplusNoLastExpression + `
        if (!Regex.IsMatch(${lastExpression}, @"${f.n1}")) {
          ${f.end}
        }
      `)
      break
    case "是否 匹配 ifelse  ":
      // @i18n csIfElseRegexMatches
      // >>> cs
      f.inputCode(surplusNoLastExpression + `
        if (Regex.IsMatch(${lastExpression}, @"${f.n1}")) {
          ${f.n1}
        } else {
          ${f.n2}
        }
      `)
      break
    case "提取 查找 - 一个1 .首个1":
      // @i18n csExtractRegexMatches
      // >>> cs
      if(f.has1 || f.endsWithSpace) {
        await f.inputSync(f.beforeLastExpression + `
          ${_.isEmpty(_.trim(f.beforeLastExpression)) ? 'var match = ' : ''}Regex.Match(${f.lastExpression}, @"[[re]]").Value;
        `)
        return
      }
      
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        Regex.Matches(${lastExpression}, @"[[e.Value ${f.t("获取结果")}]]")
      `)
      break
    case '逐步 迭代 提取 查找 - 替换1':
      // >>> cs
      f.inputCode(`
        ${f.has1 && `var offset${f.dStr} = 0;`}__emptyRemove__
        var regex${f.dStr} = new Regex(@"${f.n1}");
        var match${f.dStr} = regex${f.dStr}.Match(${argStrTrim});
        while (match${f.dStr}.Success) {
          [[match${f.dStr}.Value xx.fz]]
          ${f.has1 && `var from${f.dStr} = match${f.dStr}.Value;`}__emptyRemove__
          ${f.has1 && `var to${f.dStr} = [[to${f.dStr}]];`}__emptyRemove__
          ${f.has1 && `var index${f.dStr} = match${f.dStr}.Index + offset${f.dStr};`}__emptyRemove__
          ${f.has1 && `${argStrTrim} = ${argStrTrim}.Sub(0, index${f.dStr}) + ${argStrTrim}.Substring(index${f.dStr}).ReplaceFirst(from${f.dStr}, to${f.dStr});`}__emptyRemove__
          ${f.has1 && `offset${f.dStr} += to${f.dStr}.Length - from${f.dStr}.Length;`}__emptyRemove__
          
          match${f.dStr} = match${f.dStr}.NextMatch();
        }
      `)
      
      // language=HTML
      f.info(`
        ${f.t("数字编号")}: match.Groups[0].Value (${f.t("整个")})
        match.Groups[1].Value (${f.t("第一个分组")})

        ${f.t("分组命名")}: match.Groups['0'].Value (${f.t("整个")})
        match.Groups['name'].Value (${f.t("命名为 name 的分组")})
      `)
      break
    
    case "replace 替换 - 一次1 .单个1 .一个1":
      // @i18n csReplaceRegexMatches
      // >>> cs
      if(f.has1) {
        // language=HTML
        await f.inputSync(f.beforeLastExpression + `
          ${f.assignmentPrefix}new Regex(@"${f.n1}").Replace(${f.lastExpression}, "[[to]]", 1)${f.endSemicolon}
        `)
        return
      }
      
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        ${f.assignmentPrefix}Regex.Replace(${lastExpression}, @"${f.n1}", "${f.end}")${f.endSemicolon}
      `)
      break
    case "split 分割 切分 - 逗号1 空格2 换行3":
      // @i18n csSplitByRegex
      // >>> cs
      this.sep = f.end
      if(f.has1) {
        this.sep = '\\s*,\\s*'
      } else if(f.has2) {
        this.sep = '[ 　]+'
      } else if(f.has3) {
        this.sep = '\\r?\\n'
      }
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        Regex.Split(${lastExpression}, @"${this.sep}")
      `)
      break
    case "分组 引用  ":
      // @i18n csGroupReference
      // >>> cs
      re = '\\1'
      inputString(re)
      break
    case "分组 替换  ":
      // @i18n csGroupReplacement
      // >>> cs
      // language=RegExp
      re = '$1'
      inputString(re)
      break
    case "分组 *命名 定义  ":
      // @i18n csNamedGroupDefinition
      // >>> cs
      // language=JavaScript
      f.inputCode(`
        ${nameGroup(argStrTrim)}
      `)
      break
    case "分组 *命名 引用  ":
      // @i18n csNamedGroupReference
      // >>> cs
      inputString(refName())
      break
    case "分组 *命名 替换  ":
      // @i18n csNamedGroupReplacement
      // >>> cs
      inputString(replaceName())
      break
    case '双引号':
      // >>> cs
      if(argStr.includes('@"')) {
        // language=RegExp
        re = '""'
      } else {
        // language=RegExp
        re = '\\"\\"'
      }
      
      inputString(re)
      break
    // endregion
    // region java
    case "new 定义  ":
      // @i18n javaNewRegex
      // >>> java
      // language=HTML
      f.inputCode(argStr + `
        Pattern reg = Pattern.compile("${f.end}");
      `)
      break
    case '开始':
      // >>> java
      // language=HTML
      f.inputCode(argStr + `
        \\A
      `)
      break
    case '结束':
      // >>> java
      // language=HTML
      f.inputCode(argStr + `
        \\z
      `)
      break
    case "是否 匹配 ":
      // @i18n javaTestRegex
      // >>> java
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression}.matches("[[regexp]]")
      `)
      break
    case "是否 匹配 if ":
      // @i18n javaIfRegexMatches
      // >>> java
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        if(${lastExpression}.matches("[[regexp]]")) {
          ${f.end}
        }
      `)
      break
    case "是否 匹配 else ":
      // @i18n javaIfRegexDoesNotMatch
      // >>> java
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        if(!${lastExpression}.matches("[[regexp]]")) {
          ${f.end}
        }
      `)
      break
    case "是否 匹配 ifelse ":
      // @i18n javaIfElseRegexMatches
      // >>> java
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        if(${lastExpression}.matches("[[regexp]]")) {
          ${f.n1}
        } else {
          ${f.n2}
        }
      `)
      break
    case '不区分大小写':
      // >>> java
      // language=HTML
      f.inputCode(argStr + `
        (?i)
      `)
      // language=HTML
      f.info(`
        "Bb".matches("(?i)b(?-i)b") // true
        (?-i) ${f.t("停用模式")}
      `)
      break
    case '替换 - 字符串1 .str1':
      // >>> java
      let prefix = ''
      if(_.isEmpty(surplusNoLastExpression.trim())) {
        prefix = `${_.includes(lastExpression, ')') ? '[[(String )]]' : lastExpression} = `
      }
      
      this.fun = 'replaceAll'
      this.from = '[[regexp]]'
      if(f.has1) {
        this.fun = 'replace'
        this.from = '[[from]]'
      }
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        ${prefix}${lastExpression}.${this.fun}("${this.from}", "${f.end}")
      `)
      break
    case "提取 查找   ":
      // @i18n javaExtractRegexMatches
      // >>> java
      // language=HTML
      f.inputCode(`
        Pattern pattern = Pattern.compile("${f.n1}");
        Matcher matcher = pattern.matcher(${argStrTrim});
        while (matcher.find()) {
        [[(matcher.group(0))]]
        }
      `)
      
      // language=HTML
      f.info(`
        matcher.group(0) ${f.t("整个匹配内容")}
        matcher.group(1) ${f.t("第一个分组")}
      `)
      break
    // endregion
    // region other
    case "分组 替换   ":
      // @i18n shellGroupReplacement
      // >>> \.sh\b
      re = '\\1'
      inputString(re)
      break
    // endregion
    default:
      inputString(re)
      break
  }
}


async function addUMode(left) {
  if(!f.isJs()) return
  
  let regExp = /((?<=\/.+\/)[guim]*\b|(?<=')[guim]*(?='\s*\)))/g
  await f.shiftHomeFromEnd()
  let reg = new RegExp(regExp.source, regExp.flags)
  let t = await f.ctrlC()
  let t_ = _.replace(t, reg, v => {
    if(!_.includes(v, 'u')) {
      v += 'u'
    }
    return v
  })
  if(t !== t_) {
    await f.paste(t_)
  }
  await f.shiftHomeFromEnd()
  await f.selectTextInSelection(left)
  // language=HTML
  await f.scriptSync(`
    right
  `)
}


const namePosition = '[[name]' + ']'
const numPosition = '[[1...]' + ']'

export function refName(name = namePosition) {
  switch(f.editCodeType) {
    case 'js':
    case 'cs':
      return `${getBackslash()}k<${name}>`
    case 'py':
      return `(?P=${name})`
      break
    default:
      break
  }
}

export function replaceName(name = namePosition) {
  if(/^\d+$/g.test(name)) {
    return replaceNum(name)
  }
  switch(f.editCodeType) {
    case 'js':
      return `$<${name}>`
    case 'cs':
      return `\${${name}}`
    case 'py':
      return `\\g<${name}>`
      break
    default:
      break
  }
}

function replaceNum(num = numPosition) {
  switch(f.editCodeType) {
    case 'js':
    case 'cs':
      return `\$${num}`
    case 'py':
      return `\\g<${num}>`
      break
    default:
      break
  }
}

function getBackslash() {
  let backslash = '\\\\'
  const {isIn} = module1RegexJsModule
  let {isSimple} = isIn(f.argText)
  if(isSimple) {
    backslash = '\\'
  }
  return backslash
}

export function nameGroup(argStrTrim, name = namePosition) {
  let replace = `$1?<${name}>$2`
  let isInBrace = true
  let re = /(?<!\\)(\()(?!\?<)([^\(\)]*)$/
  argStrTrim = f.encodeString(argStrTrim)
  let ss
  let sep
  switch(f.editCodeType) {
    case 'js':
      argStrTrim = _.replace(argStrTrim, /\\\//g, f.replaceEncode)
      ss = _.split(argStrTrim, /(\/|`)/g)
      break
    case 'cs':
      ss = _.split(argStrTrim, /"/g)
      sep = '"'
      break
    case 'py':
      replace = `$1?P<${name}>$2`
      ss = _.split(argStrTrim, /'/g)
      re = /(\()(?!\?P<)([^\(\)]*)$/
      sep = '\''
      break
    default:
      break
  }
  
  if(!re.test(_.last(ss))) {
    ss[_.size(ss) - 1] += '('
    isInBrace = false
  }
  ss[_.size(ss) - 1] = _.last(ss).replace(re, replace)
  return f.decodeString(_.join(ss, sep || '')) + (isInBrace ? '' : f.end + ')')
}

















