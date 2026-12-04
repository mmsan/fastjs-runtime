/// js base
// @id 0vbvHqcyTsvItuFGdVveIK
// >>> js
import {fileURLToPath} from 'node:url'
import {matchesCommandOption} from '../../../utils/command-option-i18n.js'

const commandSourceFile = fileURLToPath(import.meta.url)
const hasLocalizedCommandOption = option => matchesCommandOption(commandSourceFile, option, f.search, f.locale)

import * as foriJsModule from "../base/fori.js";

export async function main({argStr, child}) {


  let {lastExpression, surplusNoLastExpression, argStrTrim} = f.getArg(argStr)
  let isFast = f.isEditFast()
  switch(child) {
    // region snippets
    case 'sqrt 开平方':
      // @tip 开平方
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        Math.sqrt(${lastExpression || '[[1]]'})
      `)
      break
    case 'MAX_VALUE':
    case 'MIN_VALUE':
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        Number.${f.funName}
      `)
      break
    case 'random 随机数':
      // @tip [min, max] 包含 min 和 max
      {
        let {args, surplusNoArgs} = f.getArg(argStr)
        // language=JavaScript
        f.inputCode(surplusNoArgs+`
          parseInt(Math.random()*(${args[1] || '[[max]]'}-${args[0] || '[[min]]'}+1) + ${args[0] || '[[min]]'})
      `)
      }
      break
    case 'todo':
      {
        let {beginSpaceStr} = f.getArg(argStr)
        // language=JavaScript
        f.inputCode(beginSpaceStr+`
        // TODO
      `)
      }
      break
    case 'let 变量':
      f.inputPostfix(argStr, '.let')
      break
    // endregion
    // region common
    case 're require 引入':
      if(f.__pathForImportTime && new Date() - f.__pathForImportTime < 15_000 &&
        _.startsWith(f.__pathForImport, '~/')) {
        // language=HTML
        await f.inputSync(f.surplusNoLastExpression + `
          const {${f.lastExpression || f.end}} = require('${f.__pathForImport}')
        `)
        f.__pathForImport = null
        return
      }
      if(_.endsWith(f.fast.clipboard.text, `.js`) &&
        isFast &&
        f.isJs()) {
        // language=HTML
        f.inputCode(f.surplusNoLastExpression + `
          const {${f.lastExpression || f.end}} = require('~/${f.fast.clipboard.text}')
        `)
        break
      }
      f.inputPostfix(argStr, 're')
      break
    case 'import 引入子':
      // @i18n importNamedExports
      f.inputPostfix(argStr, 'importitems')
      break
    case 'import default 引入默认':
      // @i18n importDefaultExport
      f.inputPostfix(argStr, 'importdefault')
      break
    case 'import as':
      // @i18n importNamespace
      f.inputPostfix(argStr, 'importns')
      break
    case '$ jquery':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        $(${f.lastExpression})
      `)
      break
    case 'jquery import 引入':
      if(f.isEditFast()) {
        // language=HTML
        await f.inputSync(f.surplusNoLastExpression + `
          const $ = requier('jquery')
        `)
        return
      }
      f.inputHome(`import $ from 'jquery'`)
      break
    case 'lodash import 引入':
      f.inputHome(`import _ from 'lodash'`)
      break
    case 'ex export':
      if(_.includes(f.encoderString(argStr), 'export ')) {
        argStr = _.replace(argStr, 'export ', ' ')
      } else {
        argStr = 'export ' + _.trimStart(argStr)
      }
      // language=HTML
      f.inputCode(`
        ${argStr}
      `)
      break
    case 'aw await':
      if(/^\d+$/g.test(lastExpression)) {
        let lastExpression2 = parseInt(lastExpression)
        if(lastExpression2 < 20) {
          lastExpression2 *= 1000
        }
        lastExpression = `f.sleep(${lastExpression2})`
      }
      
      if(/^[a-zA-Z$_][a-zA-Z$0-9._]*$/g.test(lastExpression)) {
        lastExpression += '()'
      }
      
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        await ${lastExpression}
      `)
      return
    case 'instanceof 实例 属于':
      // language=HTML
      f.inputCode(f.argStrTrimEnd + ' ' + `
        ${f.funName} ${f.end}
      `)
      break
    case 'as async':
      if(/^\s*export\s+/g.test(f.argStrTrim)) {
        f.argStrTrim = _.replace(f.argStrTrim, /(?<=^\s*export) /g, ' async ')
      } else {
        f.argStrTrim = 'async ' + f.argStrTrim
        
      }
      // language=HTML
      f.inputCode(f.beginSpaceStr + `
        ${f.argStrTrim}
      `)
      break
    case 'sleep 定义 函数':
      await f.inputSync(`
        function sleep(delay) {
          return new Promise((resolve, reject) => {
            setTimeout(() => {
              resolve()
            }, delay)
          })
        }
      `)
      break
    case '调用过程 追踪 - 简单':
      let i = await f.getLogId()
      let vLine = ':' + '|'
      let msg = `${isFast ? 'f.show' : 'console.log'}(${isFast ? '[' : ''}\'${(i++ + '').padStart(3,
        '   ')} ${vLine}e \'${true
        ? '+\'\\n     |\', _e.stack.toString()'
        : ''}${isFast ? '], true' : ''})`
      
      
      if(isFast && (!((await f.matchPinyinInSearch('简单') || hasLocalizedCommandOption('simple'))) || f.isEndSpace)) {
        // language=JavaScript
        f.inputCode(f.surplusNoLastExpression + `
          let _e = new Error()
          let fromFile = _.find(f.getFilesFromException(_e), (file, k) => {
            return f.isValidFileRowCol(file)
          })
          ${msg}${f.end}
        `)
        
        break
      }
      // language=JavaScript
      f.inputCode(f.surplusNoLastExpression + `
        let _e = new Error()
        let fromFile = _e.stack.toString().match(/(((?<=\\().+?(?=\\)))|((?<=at )[^\\(\\)]+?(?=\\n)))/g)[1]
        ${msg}${f.end}
      `)
      break
    case 'promise 先知 - return1 all2 .promiseAll2 any3 .promiseAny3':
      // language=Text
      f.info(`
        **race** ${f.t("最先\"落定\"(解决或拒绝)的胜出")}
        **all** ${f.t("所有都必须解决;遇到第一个拒绝就短路")}
        **allSettled** ${f.t("所有都必须\"落定\"(解决或拒绝);总是返回所有结果")}
        **any** ${f.t("最先\"解决\"的胜出;只有当所有都拒绝时才拒绝")}
      `)
      if(f.has2 || f.has3) {
        // language=text
        await f.inputSync(f.surplusNoLastExpression + `
          let r = await Promise.${f.has2 ? 'all' : 'any'}(${f.lastExpression||'[[promises]]'})
        `)
        break
      }
      f.inputCode(`
        ${f.has1 || f.isEndSpace || !f.argStrTrim ? 'return ' : argStr}new Promise((resolve, reject) => {
          ${f.end}
        })
      `)
      break
    
    case 'promisify':
      // callback ➞ await
      // language=text
      await f.inputSync(f.surplusNoLastExpression + `
        await f.util.promisify(${f.argStrTrim})(${f.end})
      `)
      break
    case 'date':
      // @i18n dateConstructor
    case 'date 0':
      // @i18n dateEpochConstructor
      if(/^([a-zA-Z]+\s+)?[a-zA-Z$_][a-zA-Z$\d_\.]*$/g.test(f.argStrTrim)) {
        f.argStrTrimEnd = f.beginSpaceStr + (/(let |\.)/g.test(f.argStrTrimEnd) ? '' : 'let ') + f.argStrTrim + ' = '
        // language=JavaScript
        f.inputCode(_.trimEnd(f.argStrTrimEnd) + ' ' + `
          new Date(${(f.hasChildWord('0')||f.isEndSpace) ? '0' : ''})
        `)
        break
      }
      // language=JavaScript
      f.inputCode(f.surplusNoLastExpression + `
        new Date(${(f.hasChildWord('0') || f.isEndSpace) ? '0' : f.lastExpression})
      `)
      break
    case 't':
      // <<< \)\s*$
      
      f.argStrTrimEnd = _.replace(f.argStrTrimEnd, /\bawait\b\s*/g, '')
      // language=HTML
      await f.inputSync(f.argStrTrimEnd + `
        .then()
      `)
      
      break
    case 'call 调用':
    case 'apply 调用':
      if(_.endsWith(argStr, ')')) {
        argStr = argStr.substring(0, _.size(argStr) - 1)
        argStr = _.replace(argStr, /\([^(]+$/g, v => {
          this.args = v.substring(1)
          return ''
        })
      }
      
      if(f.funName === 'call') {
        f.inputCode(argStr + `
          .call([[(this)]], ${this.args || '[[...args]]'})
        `)
      } else {
        f.inputCode(argStr + `
          .apply([[(this)]], [${this.args || f.t("[[args数组]]")}])
        `)
      }
      break
    case '有效-位数 - /d':
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        parseFloat(${lastExpression}.toFixed(${f.dStr || '[[(2)]]'}))
      `)
      break
    case 'throw 抛出异常':
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        throw new Error(${lastExpression || '\`' + f.end + '\`'})
      `)
      break
    case 'then':
      if(f.isEndSpace) {
        // language=HTML
        await f.inputSync(f.surplusNoLastExpression + `
          ${f.lastExpression}.then(() => ${f.end})
        `)
        return
      }
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${f.lastExpression}.then()
      `)
      break
    case '环境变量':
      // language=text
      await f.inputSync(f.surplusNoLastExpression + `
        process.env.[[name]]
      `)
      break
    case 'rename 从命名':
      // language=text
      await f.inputSync(f.surplusNoLastExpression + `
         f.fs.renameSync(${f.lastExpression}, ${f.end})
      `)
      break
    case 'joinPath - 路径':
      if(isFast) {
        // language=JavaScript
        f.inputCode(f.surplusNoLastExpression + `
          f.path.join(${f.lastExpression || f.n1}, ${f.end})
        `)
        return
      }
      f.currentImport = 'const path = require(\'path\')'
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        path.join(${f.lastExpression}, ${f.end})
      `)
      break
    case 'getSet getter setter':
      f.inputCode(f.surplusNoLastExpression + `
        _${f.lastExpression}: null,
        get ${f.lastExpression}(){
          return this._${f.lastExpression}
        },
        set ${f.lastExpression}(v) {
          this._${f.lastExpression} = v
        },
      `)
      break
    case '异常信息':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.lastExpression}.message + '\\n' + ${f.lastExpression}.stack.toString()
      `)
      break
    case '多行-注释':
      // <<< ^\s*$
      await f.inputSync(`
        /*
        
        ${f.end}
        
        */
      `)
      break
    case '注释 方法注释':
      // <<< function [a-zA-Z$_][a-zA-Z$0-9_]*
      await f.inputSync(`
        /**
         * ${f.end}
         */
        ${f.argStr + f.argStrEnd}
      `)
      break
    case 'resolve 解决':
    case 'reject 拒绝':
      // language=HTML
      await f.inputSync(`
        ${f.funName}(${f.argStrTrim})
      `)
      break
    case '问号 - 访问符':
      // a.b.c[1].wh ➞ a**?.**b**?.**c**?.**[1]
      while (true) {
        let has
        f.lastExpression = _.replace(f.lastExpression, /(?<=\().*?\)/g, v => {
          has = true
          return f.replaceEncode(v)
        })
        if(!has) break
      }
      while (true) {
        let has
        f.lastExpression = _.replace(f.lastExpression, /(?<=\[).*?\]/g, v => {
          has = true
          return f.replaceEncode(v)
        })
        if(!has) break
      }
      f.lastExpression = _.replace(f.lastExpression, /(?<!(\b(this|f)|\?|\.))(\.|\[|\()/g, v => {
        return '?' + (/[\[\(]/g.test(v) ? '.' + v : v);
      })
      while (true) {
        let lastExpression = f.decoderString(f.lastExpression)
        
        if(lastExpression === f.lastExpression) break
        f.lastExpression = lastExpression
      }
      // language=text
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.lastExpression}
      `)
      break
    case '平方':
      // language=text
      await f.inputSync(f.surplusNoLastExpression + `
        Math.pow(${f.lastExpression}, 2)
      `)
      break
      
    // endregion
    // region to
    case 'int - 二进制1 十六进制2':
      let radix = ''
      if(f.has1) {
        radix = ', 2'
      } else if(f.has2) {
        radix = ', 16'
      }
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        parseInt(${f.lastExpression}${radix})
      `)
      break
    
    case 'BigInt long':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        BigInt(${f.lastExpression || `'${f.end}'`})
      `)
      // language=HTML
      f.info(`
        'js
        const i = 1n // BigInt
        const i2 = BigInt(1) // BigInt
        const i3 = BigInt('1') // BigInt
        '
      `)
      break
    case '十六进制':
      this.n = 16
      this.hasCase = true
    case '二进制':
      if(!this.hasCase) {
        this.hasCase = true
        this.n = 2
      }
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${f.lastExpression || f.end}.toString(${this.n})
      `)
      break
    // endregion
    // region string
    case 'symbol 唯一标识':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        Symbol()
      `)
      break
    case 'char':
      // @i18n characterCode
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.lastExpression}.charCodeAt()
      `)
      break
    case 'char to string':
      // @i18n characterCodeToString
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        String.fromCharCode(${f.lastExpression})
      `)
      break
    case 'replace 替换':
      f.inputCode(argStr + `
        .replace([[str|reg]], \`${f.end}\`)
      `)
      break
    case '大写 string':
      f.inputCode(argStr + `
        .toUpperCase()
      `)
      break
    case '小写 string':
      f.inputCode(argStr + `
        .toLowerCase()
      `)
      break
    case 'indexOf 查找字符串':
      // <<< .*
      f.inputCode(argStr + `
        .${f.funName}('${f.end}')
      `)
      break
    case '补全 开头':
      // @i18n padStringStart
      // language=JavaScript
      f.inputCode(f.surplusNoLastExpression + `
        ${lastExpression || '[[09-12]]'}.padStart(10, '[[YYYY-MM-DD]]')
      `)
      return
    case '补全 结尾':
      // @i18n padStringEnd
      // language=JavaScript
      f.inputCode(f.surplusNoLastExpression + `
        ${lastExpression || '[[2018-12]]'}.padEnd(10, '[[YYYY-MM-DD]]')
      `)
      return
    case 'encodeURIComponent 转义 url':
      // @i18n encodeUrlComponent
    case 'encodeURI 转义 url - 轻度':
      // language=JavaScript
      f.inputCode(f.surplusNoLastExpression + `
        ${f.funName}(${f.lastExpression||f.end})
      `)
      return
    case 'encodeURIComponent 解码 url':
      // @i18n encodeUrlComponentLegacy
    case 'decodeURI 解码 url - 轻度':
      // language=JavaScript
      f.inputCode(f.surplusNoLastExpression + `
        ${f.funName}(${f.lastExpression||f.end})
      `)
      return
    case 'ASCII Unicode 编码值 - 十六进制1':
      // 'a'.asc ➞ 'a'.codePointAt(0) // 97//
      // 97.asc ] ➞ String.fromCharCode(97) //a//
      if(f.isEndSpace) {
        // language=HTML
        f.inputCode(f.surplusNoLastExpression + `
          String.fromCharCode(${f.lastExpression || '[[codeInt]]'})
        `)
        break
      }
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${f.has1 && '\'0x\' + '}${f.lastExpression}.codePointAt(0)${f.has1 && '.toString(16)'}
      `)
      break
    case '后缀':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        _.last(${f.lastExpression}.match(/\\.[a-z]+$/g))
      `)
      break
    case 'charCodeAt 字符值':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${f.lastExpression}.charCodeAt(0)
      `)
      break
    
    
    case 'fromCharCode 字符 解析':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        String.fromCharCode(${f.lastExpression})
      `)
      break
    case 'Proxy 代理 - set1':
      if(f.has1) {
        // language=JavaScript
        f.inputCode(f.surplusNoLastExpression + `
          const [[name]] = new Proxy(${f.lastExpression}, {
            get(target, k) {
              if(!_.has(target, k)) {
                ${f.n1}
              }
              return _.get(target, k)
            }
            set(target, k, v) {
              if(!_.has(target, k)) {
                ${f.n2}
              }
              return true
            }
          })
        `)
        return
      }
      
      // language=JavaScript
      f.inputCode(f.surplusNoLastExpression + `
        const [[name]] = new Proxy(${f.lastExpression}, {
          get(target, k) {
            if(!_.has(target, k)) {
              ${f.n1}
            }
            return _.get(target, k)
          }
        })
      `)
      break
    case '在里 在后 在什么里 在什么后 - 小括号1 中括号2 大括号3':
      let ss = [f.t("[[首]]"), f.t("[[尾]]")]
      if(f.has1) {
        ss = '()'
      } else if(f.has2) {
        ss = '[]'
      } else if(f.has3) {
        ss = '{}'
      }
      this.start = ss[0]
      this.end = ss[1]
      await f.inputSync(f.surplusNoLastExpression + `
        if(${f.lastExpression}.indexOf('${this.start}') > ${f.lastExpression}.indexOf('${this.end}')){
          ${f.end}
        }
      `)
      break
    case 'md5':
      f.currentImport = 'const md5 = require(\'md5\')'
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.fDot}md5(${f.lastExpression})
      `)
      break
    case 'yml':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.fDot}yml.parse(${f.lastExpression})
      `)
      break
    case 'ymlStr':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.fDot}yml.stringify(${f.lastExpression})
      `)
      break
    // endregion
    // region browser
    case '阻止 .停止 默认事件':
      // @i18n preventDefaultEvent
      f.input.inputString(argStr + `e.preventDefault()`)
      break
    case '阻止 .停止 事件传播 冒泡':
      // @i18n stopEventPropagation
      f.input.inputString(argStr + `e.stopPropagation()`)
      break
    case 'offsetWidth 实际-宽度':
    case 'offsetHeight 实际-高度':
      // 原生属性
      if(/\$\(.+\)$/g.test(f.argStrTrimEnd)) {
        this.isJquery = true
      }
      // language=HTML
      f.inputCode(f.argStrTrimEnd + `
        ${this.isJquery && f.t("[[➞ 普通元素]]")}.${f.funName}
      `)
      break
    case 'add js load':
      f.inputCode(f.surplusNoLastExpression + `
        $.getScript('[[url]]',()=>{
          ${f.end}
        })
      `)
      break
    case '绝对位置 offset':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        let offset = $(${lastExpression || '[[el]]'}).offset();
        ${f.end}
      `)
      return
    case 'url 当前地址':
      // @i18n currentPageUrl
      // language=HTML
      f.inputCode(argStr + `
        window.location.href
      `)
      break
    
    case 'url 参数':
      // @i18n urlParameters
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        let params = new URLSearchParams(_.last(${f.lastExpression || '[[url (window.location.href)]]'}.split('?')))
        params.get('[[key]]')
      `)
      break
    
    case '观察者 监听属性':
      // language=JavaScript
      f.inputCode(f.surplusNoLastExpression + `
        const observer = new MutationObserver(mutations => {
          _.forEach(mutations, (mutation, i) => {
            let el = mutation.target${f.end}
          })
        })
        
        observer.observe(${f.lastExpression || '[[el]]'}, {
          attributes: true,
          childList: true,
          subtree: true,
          characterData: true,
          attributeFilter: ["[[(class) ${f.t("属性 可以不设置")} 0]]"]
        })
        this.observer = observer
        this.observer?.disconnect() // ${f.t("停")}[[end 2]]
      `)
      break
    
    
    case 'onload':
      if(f.isEndSpace){
        // .onload ] ➞ DOMContentLoaded **不等图片 css**
        // language=text
        await f.inputSync(f.surplusNoLastExpression + `
          document.addEventListener('DOMContentLoaded', () => {
            ${f.end}
          })
        `)
        break
      }
      // language=text
      await f.inputSync(f.surplusNoLastExpression + `
        window.addEventListener('load', () => {
          ${f.end}
        })
      `)
      break
    // endregion
    // region nodeJs
    case '修改时间 .修改日期 - 文件':
      // language=JavaScript
      f.inputCode(f.surplusNoLastExpression + `
        ${f.fDot}fs.statSync(${lastExpression}).mtime
      `)
      return
    case 'isFile 文件':
    case 'isDirectory 目录':
      // language=JavaScript
      f.inputCode(f.surplusNoLastExpression + `
        ${f.fDot}fs.${f.funName}(${lastExpression})
      `)
      return
    
    case 'exists 存在(文件|目录) ':
      let path = f.fast.clipboard.text
      if(!f.lastExpression && f.fs.existsSync(path)) {
        f.lastExpression=`'${_.replace(path, /\\/g, '\\\\')}'`
      }
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        f.fs.existsSync(${f.lastExpression})
      `)
      break
    case 'remove 删除(文件|目录) ':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        f.fs.removeSync(${f.lastExpression})
      `)
      break
    case 'mkdirs 创建目录 ':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        if(!f.fs.existsSync(${f.lastExpression})) f.fs.mkdirsSync(${f.lastExpression})
      `)
      break
    // endregion
    // region arr obj
    case 'for':
      // @i18n arrayIteration
      // jQuery
      if(_.startsWith(argStrTrim, '$(')) {
        // language=text
        await f.inputSync(f.surplusNoLastExpression + `
          ${argStrTrim}.find('[[(*)]]').each((i, el) => {
            ${f.end}
          })
        `)
        break
      }
      
      if(/^(\d+|n)$/g.test(argStrTrim)) {
        let {main} = foriJsModule
        arguments[0].child = 'js'
        await main.call(this, ...arguments)
        return
      }
      
      // language=JavaScript
      f.inputCode(`
        for(let ${f.getSingular() || 'e'} of ${argStrTrim} || []) {
          ${f.end}
        }
      `)
      break
    case 'forRight':
      this.i = 'i'
      if(argStrTrim === 'i') this.i = 'j'
      this.count = '[[(.length)]]'
      if(/^(i|n|count|length|j)$/g.test(argStrTrim)) this.count = ''
      let isCount = /^\d+$/g.test(argStrTrim) ||
        /count$/gi.test(argStrTrim) ||
        /size$/gi.test(argStrTrim) ||
        /length$/gi.test(argStrTrim)
      // language=JavaScript
      f.inputCode(f.beginSpaceStr + `
        for(let ${this.i} = ${isCount ? argStrTrim : argStrTrim + this.count || f.n1} - 1; ${this.i} >= 0; ${this.i}--) {
          let ${f.getSingular(argStrTrim)} = ${argStrTrim}[${this.i}]
          ${f.end}
        }
      `)
      break
    case 'forkv':
      // >>> js
      // language=JavaScript
      f.inputCode(`
        for(let [k, v] of Object.entries(${argStrTrim || '[[obj]]'} || {})) {
          ${f.end}
        }
      `)
      break
    case 'fork':
      // >>> js
      // language=JavaScript
      f.inputCode(`
        for(let k of Object.keys(${argStrTrim || '[[obj]]'})) {
          ${f.end}
        }
      `)
      break
    case 'forv':
      // >>> js
      // language=JavaScript
      f.inputCode(`
        for(let v of Object.values(${argStrTrim || '[[obj]]'})) {
          ${f.end}
        }
      `)
      break
    case 'for *jquery':
      // @i18n jqueryIteration
      // >>> js
      f.inputCode(`
        ${argStrTrim}.each((i, e) => {
          ${f.end}
        })
      `)
      break
    case 'for await promise':
      // @i18n awaitPromiseIteration
      if(argStrTrim) {
        // language=JavaScript
        f.inputCode(f.surplusNoLastExpression + `
          for await (let r of ${argStrTrim}) {
            ${f.end}
          }
        `)
      } else {
        // language=JavaScript
        f.inputCode(f.surplusNoLastExpression + `
          for await (let e of [
            ${f.n1}
          ]) {
            ${f.end}
          }
        `)
      }
      break
    case 'race any *promise':
      // language=text
      await f.inputSync(f.surplusNoLastExpression + `
        let r = await Promise.any(
          ${f.lastExpression||f.n1}.map(async e => {
            [[${f.t("提前返回")}]]
            
            throw new Error()
          })
        ).catch(() => undefined)
      `)
      break
    case 'splice 裁剪 .抠出 .挖出 拼接数组 .↑↑↑':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.lastExpression}.${f.funName}([[index]], [[deleteLen, ...adds]])
      `)
      
      // language=HTML
      f.info(`
        'js
        let arr = [10, 100]
        arr.splice(1, 1, 20, 30) // [10, 20, 30]
        arr.splice(-1, 1) // -1 ${f.t("倒数第1个")}
        '
      `)
      break
    case 'sort 排序 - 倒序1 .逆序1':
      // @i18n sortArrayNumbers
      // language=HTML
      f.info(`
        .sort((a, b) => ${f.t("返回1为 交换")})
      `)
      this.ex = '[[(a - b)]]'
      if(f.has1) this.ex = '[[(b - a)]]'
      if(f.isEndSpace) {
        f.inputCode(argStr + `
          .sort((a, b) => {
            return ${this.ex}
          })
        `)
        break
      }
      f.inputCode(argStr + `
        .sort((a, b) => ${this.ex})
      `)
      break
    case 'sort 中文排序':
      // @i18n sortArrayChinese
      f.inputCode(_.trimEnd(argStr) + `
        .sort((a, b) => a.localeCompare(b, 'zh'))
      `)
      break
    case '模块 导出':
      // language=JavaScript
      f.inputCode(f.surplusNoLastExpression + `
        module.exports = {
          ${f.end}
        }
      `)
      break
    case '当前-文件 当前-路径':
      f.input.inputString(argStr + `__filename`)
      break
    case '当前-目录':
      f.input.inputString(argStr + `__dirname`)
      break
    case 'stat 文件属性':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        fs.statSync(${lastExpression || f.n1})[[(.ctimeMs)]]
      `)
      break
    
    case 'flat 扁平化 .降维':
      // language=JavaScript
      f.inputCode(f.surplusNoLastExpression + `
        ${argStrTrim}.flat()
      `)
      break
    case '反转 逆序 数组':
      f.inputCode(argStr + `
        .reverse()
      `)
      break
    case '截取 *数组':
      f.inputCode(argStr + `
        .slice([[startIndex ${f.t("包含")}]], [[endIndex ${f.t("不包含")}]])
      `)
      break
    case 'push 添加':
    case 'ad add':
      // .ad ] ➞ .push(...end)
      if(!f.isEndSpace) {
        if(_.isEmpty(_.trim(f.lastExpression)) && isFast) {
          f.inputCode(f.argStrTrimEnd + `
            this.arr.push(\`${f.end}\`)
          `)
          break
        }
        if(!f.isEndSpace) {
          // language=HTML
          f.inputCode(argStr + `
            .push(${f.end})
          `)
          break
        }
      }
    case 'adds':
      if(_.isEmpty(_.trim(f.lastExpression)) && isFast) {
        f.inputCode(f.argStrTrimEnd + `
          this.arr.push(...${f.end})
        `)
        break
      }
      f.inputCode(argStr + `
        .push(...${f.end})
      `)
      break
    case 'clear':
      if(_.isEmpty(_.trim(f.lastExpression)) && isFast) {
        f.inputCode(f.argStrTrimEnd + `
          this.arr.length = 0
        `)
        break
      }
      f.inputCode(argStr + `
        .length=0
      `)
      break
    case 'unshift 开头 添加':
      f.inputCode(argStr + `
        .${f.funName}(${f.end})
      `)
      break
    case 'shift 取出 开头 数组':
    case 'pop  取出 结尾 数组':
      f.inputCode(argStr + `
        .${f.funName}()
      `)
      break
    case 'in':
      f.inputCode(surplusNoLastExpression + `
        ${f.isEndSpace && '!'}[${f.end}].includes(${lastExpression})
      `)
      break
    // endregion
    default:
      break
  }
  
  
}








