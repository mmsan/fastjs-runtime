/// l log. lo. - base29
// a.s ➞ log(a)
// a.s ] ➞ log(**json**(a))
// @id 3i3z1osEEwAn5M6HkFJFN1
import * as sleepJsModule from "../code/base/sleep.js";

export function infoFormat() {
  // language=HTML
  f.info(`
        ${f.t("字符串")}　　%s
        ${f.t("字符")}　　　%c
        ${f.t("整数")}　　　%d
        ${f.t("小数")}　　　%f
        ${f.t("十六进制")}　%x
        ${f.t("指针")}　　　%p
        long     %ld
        time     %lld
      `)
}

async function inputSleep(argStrTrim, argStr, child) {
  if(/^\d+$/g.test(argStrTrim)) {
    const {main} = sleepJsModule
    await main.call(this, {argStr, child})
    return true
  }
}

export async function main({argStr, child}) {
  
  let id = await f.getLogId()
  
  let {argStrTrim, beginSpaceStr, lastExpression} = f.parseArgs(argStr)
  
  
  if(f.argStrEncode.includes('{')) {
    let i = f.argStrEncode.lastIndexOf('{')
    beginSpaceStr = f.decodeString(f.argStrEncode.substring(0, i+1))
    argStrTrim = f.decodeString(f.argStrEncode.substring(i+1))
  }
  
  let argName = argStrTrim ? ' ' + argStrTrim.replace(/['"`]/g, '') : ''
  if(f.isPy()) {
    argName = argStrTrim ? ' ' + argStrTrim.replace(/f?['"`]/g, '') : ''
  }else if(f.isRs()){
    argName = argStrTrim ? ' ' + argStrTrim.replace(/\{/g, '{{') : ''
    argName = argName.replace(/\}/g, '}}')
    
  }
  argName = _.replace(argName, /\\/g, '')
  
  let vLine = ':' + '|'
  
  // xx, yy.log ➞ [xx, yy].log
  if(['js', 'py'].includes(f.editCodeType)) {
    if(_.includes(f.encodeString(argStrTrim), ',')) {
      argStrTrim = `[${argStrTrim}]`
    }
  }
  

  
  switch(child) {
    case 's - /d':
      // >>> \.scs\b
      // 100.s ➞ sleep
      const {main} = sleepJsModule
      await main.call(this, {argStr, child: 's - /d'})
      break
    case 's show ':
      // >>> js
      // 100.s ➞ sleep
      if (await inputSleep.call(this, argStrTrim, argStr, 'js')) return
      let varRegExp = /^\s*((var|let|count)\s+)?(?<var>[a-zA-Z$_][a-zA-Z$0-9_.]*)\s*=(?![>=<])/g
      if(varRegExp.test(f.argText)) {
        varRegExp.lastIndex = 0
        let regex = varRegExp
        let matchArr
        let varName
        while ((matchArr = regex.exec(f.argText)) != null) {
          varName = matchArr.groups.var
          break
        }
        
        argStrTrim = varName
        argName = argStrTrim ? ' ' + argStrTrim.replace(/['"`]/g, '') : ''
        beginSpaceStr = f.argText + '\n'
        f.argText = f.leadingWhitespace + varName
      }
      
      if(f.isEditFast()) {
        f.input.inputString(beginSpaceStr +
          `f.show(['${(id + '').padStart(3,
            '   ')} ${vLine}${argName} '${argStrTrim
            ? '+\'\\n     | \', ' + argStrTrim
            : ''}], true)`)
        
        return
      }
    
    case 'log':
    // >>> js
    case 'error':
      // >>> js
      if(f.funName === 's') {
        f.funName = 'log'
      }
      if(f.endsWithSpace) {
        argStrTrim=`JSON.stringify(${argStrTrim})`
      }
      if(f.isEditFast() && !f.has29) {
        if(!argName || f.endsWithSpace) {
          f.input.inputString(beginSpaceStr + `f.${f.funName}(\`${_.trim(argName)||f.end}\`, true)`)
          return
        }
        f.input.inputString(beginSpaceStr +
          `f.${f.funName}(['${(id + '').padStart(3,
            '   ')} ${vLine}${argName} '${argStrTrim
            ? '+\'\\n     | \', ' + argStrTrim
            : ''}], true)`)
        
        return
      }
      
      f.input.inputString(beginSpaceStr +
        `console.${f.funName}(\'${(id + '').padStart(3,
          '   ')} ${vLine}${argName} \'${argStrTrim
          ? '+\'\\n     |\', ' + argStrTrim
          : ''})`)
      
      break
    case 'base':
      // >>> js
      f.input.inputString(beginSpaceStr +
        `console.log(\'${(id + '').padStart(3,
          '   ')} ${vLine}${argName} \'${argStrTrim
          ? '+\'\\n     |\', ' + argStrTrim
          : ''})`)
      break
    case 's show   ':
    // >>> java
      if (await inputSleep.call(this, argStrTrim, argStr, 'java')) return
    case 'java':
      argStrTrim = _.replace(f.encodeString(argStrTrim), /,\s*/g, '+"\\n"+')
      argStrTrim = f.decodeString(argStrTrim)
      if(f.endsWithSpace) {
        argStrTrim = `JSON.toJSONString(${argStrTrim})`
      }
      f.input.inputString(beginSpaceStr +
        `System.out.println("${(id + '').padStart(3,
          '   ')} ${vLine}${argName} "${argStrTrim
          ? ' + \"\\n     | \" + ' + '( ' + argStrTrim + ' )'
          : ''});`)
      
      break
    case 's show - str1 .字符串1 float2 八进制3 十六进制4 无符号5 指数6 字符7 char7 指针8 long9 double10 time11 .时间11 int12':
      // >>> c
      if(!f.has12 && f.isIntVar(f.trimmedArgText)) f.has12 = 'has12'
      if(!f.has1 && f.isStrVar(f.trimmedArgText)) f.has1 = 'has1'
      if(!f.has11 && f.isTimeVar(f.trimmedArgText)) f.has11 = 'has11'
      let format = {
        has1: '%s',
        has2: '%f',
        has3: '%o',
        has4: '%x',
        has5: '%u',
        has6: '%e',
        has7: '%c',
        has8: '%p',
        has9: '%ld',
        has10: '%lf',
        has11: '%lld',
        has12: '%d',
      }
      
      
      this.format = format[f.hasx || f.has12 || f.has1 || f.has11]
      
      if(f.dStr) {
        this.format = `%.${f.dStr}f`
      }
      
      if(!/['"`]+/g.test(argStrTrim)) {
        let vars = _.split(argStrTrim, /\s*,\s*/g)
        if(_.size(vars) > 1) {
          let formats = []
          _.forEach(f.hass, (v, i) => {
            if(format[v]) {
              formats.push(format[v])
            }
          })
          
          if(_.size(vars) !== _.size(formats)) {
            formats.length = 0
            _.forEach(vars, (v, i) => {
              formats.push(this.format || '%d')
            })
          }
          this.format = _.join(formats, ', ')
        }
        argStrTrim = _.join(vars, ', ')
        
        vars = _.split(argName, /\s*,\s*/g)
        argName = _.join(vars, ', ')
      }
      
      if(!this.format) {
        if(/^&[a-zA-Z$_][a-zA-Z$0-9_]*$/g.test(argStrTrim)) {
          this.format = '%p'
        } else if(f.isStrVar(argStrTrim)) {
          this.format = '%s'
        }
      }
      
      this.format = this.format || '%[[(d)]]'
      infoFormat()
      
      f.input.inputString(beginSpaceStr +
        `printf("${(id + '').padStart(3,
          '   ')} ${vLine}${argName} ${argStrTrim
          ? `\\n     | ${this.format}\\n\", ` + argStrTrim
          : '\\n"'});`)
      
      break
    
    case 's show     ':
      // >>> rs
      // 100.s ➞ sleep
      if (await inputSleep.call(this, argStrTrim, argStr, 'rs')) return
      this.format=':?'
      f.input.inputString(beginSpaceStr +
        `println!("${(id + '').padStart(3,
          '   ')} ${vLine}${argName} ${argStrTrim
          ? `\\n     | {${this.format}}\", ` + argStrTrim
          : '\\n"'});`)
      
      break
    case 's show  ':
      // >>> py
      // 100.s ➞ sleep
      if (await inputSleep.call(this, argStrTrim, argStr, 'py')) return
      
      if(f.isEditFast()) {
        this.hasArg = argStrTrim && !(
          argStrTrim.match(/^['"]/g) &&
          argStrTrim.match(/['"]$/g)
        )
        
        f.inputCode(beginSpaceStr + `
        ${f.fDot}show(${argStrTrim.replace(/"/g, '\'') || '\'\''}, title=${this.hasArg ? '' : ''}\'${(id + '').padStart(3, '   ')} ${vLine}${argName}\')
      `)
        return
      }
    case 'py':
      let hasArg = argStrTrim && !(
        argStrTrim.match(/^['"]/g) &&
        argStrTrim.match(/['"]$/g)
      )
      
      if(f.fDot) {
        f.inputCode(beginSpaceStr + `
          f.log(${argStrTrim.replace(/'/g, '\"') || '\'\''}, title=${hasArg ? '' : ''}\'${(id + '').padStart(3, '   ')} ${vLine}${argName}\', isShow=True)
        `)
        break
      }
      
      argName = _.replace(argName, /([{}])/g, '$1$1')
      if(!argName) {
        f.inputCode(beginSpaceStr + `
            print(\'${(id + '').padStart(3,
          '   ')} ${vLine}${argName}\')
        `)
        break
      }
      f.currentImport = 'import re'
      f.inputCode(beginSpaceStr + `
        print(${f.fDot || f.fDotMini}re.sub(\'\\n\', \'\\n       \', \'${(id + '').padStart(3,
        '   ')} ${vLine}${argName} ${hasArg
        ? ('\\n{}\'.format(' + argStrTrim.replace(/'/g, '\"') + '))')
        : '\''})
      `)
      break
    case 's show    ':
    case 'golang':
      // >>> go
      // 100.s ➞ sleep
      if (await inputSleep.call(this, argStrTrim, argStr, 'go')) return
      // language=Go
      f.input.inputString(beginSpaceStr +
        `fmt.Println(\"${(id + '').padStart(3,
					'   ')} ${vLine}${argName} \"${argStrTrim
					? '+\"\\n     |\", ' + argStrTrim
					: ''})`)
      break
    
    
    case 'cs':
      this.hasCase = true
    case 's show':
      // >>> cs
      
      // 100.s ➞ sleep
      // [100.s ] ➞ thread sleep
      if (await inputSleep.call(this, argStrTrim, argStr, 'cs')) return
      if(argStrTrim && !/^[a-zA-Z$_][a-zA-Z$0-9_.]*$/g.test(argStrTrim)) {
        argStrTrim = `(${argStrTrim})`
      }
      argStrTrim = f.encodeString(argStrTrim)
      let ss = _.split(argStrTrim, /\s*,\s*/g)
      ss = _.map(ss, (v, k) => f.decodeString(v))
      
      let leftBrackets = ''
      let rightBrackets = ''
      if(f.isMultipleVar()) {
        leftBrackets = '('
        rightBrackets = ')'
      }
      
      // obj.s ] ➞ log(obj.toJson())
      if(_.size(ss) === 1 && f.endsWithSpace) {
        ss[0]=ss[0]+'.ToJson()'
      }
      
      if(!this.hasCase && !f.has29 && f.isEditFast()) {
        let str = beginSpaceStr + `
          Log.Show($"${(id + '').padStart(3,
          '   ')} ${vLine}${argName}${_.join(ss, ', ')
          ? '\\n     | " + ' + leftBrackets + _.join(ss, ' + " ┃ " + ') + rightBrackets
          : '"'});
        `
        str = _.replace(str, /\({2}/g, '(')
        str = _.replace(str, /\){3}/g, '))')
        f.inputCode(str)
        return
      }
      
      if(!f.has29 && f.isEditFast()) {
        f.inputCode(beginSpaceStr + `
          Log.${f.endsWithSpace ? 'ErrorOnlyLog' : 'Error'}($"${(id + '').padStart(3,
          '   ')} ${vLine}${argName}${_.join(ss, ', ')
          ? '\\n     | " + ' + leftBrackets + _.join(ss, ' + " ┃ " + ') + rightBrackets
          : '"'});
        `)
        
        return
      }
      
      
      f.input.inputString(
        `${beginSpaceStr}Console.WriteLine("\\n\\n${(id + '').padStart(3,
          '   ')} ${vLine} " ${_.join(ss, ', ')
          ? ' + ' + leftBrackets + _.join(ss, ' + " ┃ " + ') + rightBrackets + ' + "\\n\\n"'
          : ' + "\\n\\n"'});`)
      
      break
    default:
      break
  }
}












