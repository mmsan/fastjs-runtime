/// g global 全局化 - if1 for2 while3 fun4 var5 switch6 try7 ↓↓↓
// @id 4svn9ptVuTux9FtRRgB2Oy
// <<< =
// 局部变量 ➞ 全局
export async function main({argStr, child, search = ''}) {
  let define = _.first(argStr.match(/^\s*this\.[a-zA-Z$_][a-zA-Z$0-9_]*/g))

  let regex = /^\s*((?<type>[a-zA-Z$_][^=]+)\s+)?(?<name>[a-zA-Z$_][a-zA-Z$0-9_]*)\s*=/g
  let matchArr
  let type
  let name
  while ((matchArr = regex.exec(argStr)) != null) {
    type = matchArr.groups.type
    name = matchArr.groups.name
    break
  }


  if(!type && f.isJs()) type = 'let'
  if(type) {
    define = type + ' ' + name
  }

  let replace = type ? _.replace(argStr, new RegExp(`${_.escapeRegExp(type)}\\s*`, ''), '') : argStr
  switch(child) {
    case 'java':
    case 'cs':
      let defaultValue = 'null'
      if(['bool', 'boolean'].includes(type)) {
        defaultValue = 'false'
      } else if(['int', 'long', 'type', 'uint', 'ulong', 'short'].includes(type)) {
        defaultValue = '0'
      }
      define += ` = [[(${defaultValue})]];`
      if(f.isCs() && type === 'var') {
        define = _.replace(define, /^var/g, 'var')
      } else if(_.includes(define, 'this')) {
        define += ' = null;'
      }
    case 'js':
      if(f.isJs()) {
        define += _.includes(define, 'this') ? ' = undefined' : f.end
      }
      // language=HTML
      f.inputCode(f.leadingWhitespace + `
        ${replace}
      `)
      await f.sleep(300)

      const blocks = []
      const forStr = 'for|_\\.for'
      const whileStr = 'while'
      const funStr = '([a-zA-Z$_][a-zA-Z$0-9_]*\\s+)*function'
      const varStr = '(\\{?[a-zA-Z$_][a-zA-Z$0-9_]*\\s*,?\\s*\\}?)*\\s*=[^>].*\\{\\s*\\r?\\n'
      const ifStr = 'if'
      const switchStr = 'switch'
      const tryStr = 'try'

      let isFilter = false
      if(f.has1) {
        blocks.push(ifStr)
      } else if(f.has2) {
        blocks.push(forStr)
      } else if(f.has3) {
        blocks.push(whileStr)
      } else if(f.has4) {
        blocks.push(funStr)
      } else if(f.has5) {
        blocks.push(varStr)
      } else if(f.has7) {
        blocks.push(tryStr)
      } else if(f.has6) {
        blocks.push(switchStr)
      } else if(f.searchArgStr) {
        isFilter = true
        blocks.push('.*' + _.escapeRegExp(f.searchArgStr) + '.*')
      } else {
        blocks.push(forStr, whileStr, funStr, ifStr, varStr, switchStr,tryStr,'  .*\\{\\s*\\r?\\n')
      }
      let isWillMatchByIndent = false
      let isMatchByIndent = false
      let countLinesLast = 0
      let last

      let isMaxLines = false
      let {t, n} = await f.ctrlWUntil(async t => {
        let countLines = _.size(_.split(t, /\r?\n/g))
        if(isWillMatchByIndent) {
          if(countLinesLast !== countLines) {
            isMatchByIndent = true
            return true
          }
        }

        if(countLines > 200) {
          isMaxLines = true
          return true
        }
        if(isFilter) {
          if(!new RegExp(`^\\s*(${_.join(blocks, '|')})`, 'g').test(t)) return
          blocks.length = 0
          blocks.push(forStr, whileStr, funStr, ifStr, varStr)
          if(!new RegExp(`^\\s*(${_.join(blocks, '|')})`, 'g').test(t)) return
        } else {
          if(!new RegExp(`^\\s*(${_.join(blocks, '|')})`, 'g').test(t)) return
        }


        let indent = _.first(_.trimEnd(t).match(/ *(?=\}$)/g))
        isWillMatchByIndent = _.size(indent) < _.size(f.leadingWhitespace)
        if(isWillMatchByIndent && !countLinesLast) {
          countLines = countLines || _.size(_.split(t, /\r?\n/g))
          countLinesLast = countLines
        }


        last = t
      })
      if(isMaxLines) {
        // language=HTML
        f.info(`
          ${f.tLong({"zh-CN": "超出最大行数", "en": "Maximum line count exceeded", "zh-TW": "超出最大行數", "ja": "最大行数を超えています", "es": "Se superó el número máximo de líneas", "de": "Maximale Zeilenanzahl überschritten", "fr": "Nombre maximal de lignes dépassé", ko: "최대 줄 수를 초과했습니다"})}
        `)

        await f.ctrlShiftW(n)
        return
      }
      if(isMatchByIndent) {
        await f.ctrlShiftW(1)
        t = last
      }
      let isStatic = /(\r?\n|^).*\bstatic\s+.*\(/g.test(t)
      if(isStatic) define = 'static ' + define

      if(f.isCs() || f.isJava()) {
        let isFun = /^.*(@|[a-zA-Z$_][a-zA-Z$0-9_]*$\s*\()/g.test(t)
        if(isFun) {
          // language=HTML
          f.inputCode(f.leadingWhitespace + `
            ${t}
            ${define}
          `)
          return
        }
      }


      // language=HTML
      f.inputCode(f.leadingWhitespace + `
        ${define}
        ${t}${f.keepSpace}
      `)
      break
  }
}




