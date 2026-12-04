/// j 字符串拼接 - 分号29
// @i18n stringInterpolation
// @id 7AmBLVgtQ43pjORYNHqQOq
export async function main({argStr, child}) {


  var {lastExpression, surplusNoLastExpression} = f.getArg(argStr)
  let re
  let argStr_ = argStr
  let searchArgStr = _.trimEnd(f.searchArgStr)

  switch(child) {
    case 'js':
      // '.j name]' ➞ !!`!!${name}`
      // '.j name ]' ➞ '${name}' //引号不变//
      if(!f.isEndSpace &&
        !_.replace(argStr, /((?<!\\)`).*?((?<!\\)`)/g, '').includes('`') &&
        /['"]/g.test(f.argStrEncode)) {
        f.show([' 37 :| '], true)
        f.argStrEncode = _.replace(f.argStrEncode, /(?<!\\)['"](?=[^'"]*$)/g, '`')
        argStr = f.decoderString(f.argStrEncode)

        this.end = (searchArgStr ? f.end : '' ) + _.replace(f.argStrEnd, /(?<!\\)['"]/, '`')
        await f.shiftHomeFromEnd()
      }


      if(f.isEditFast()) {
        switch(searchArgStr) {
          case 'l':
          case 'le':
            searchArgStr = 'f.lastExpression'
            break
          case 'fn':
            searchArgStr = 'f.funName'
            break
          case 'd':
            searchArgStr = 'f.dStr'
            break
          case 'd2':
            searchArgStr = 'f.d2Str'
            break
          default:
            if(f.has29) {
              searchArgStr = 'f.endSemicolon'
            } else if(_.startsWith(searchArgStr, 't ')){
              searchArgStr = searchArgStr.replace('t ', 'this.')
            }
            break
        }
      }

      if(!f.isEndSpace && /new RegExp\(/g.test(f.encoderString(argStr))) {
        re = `${argStr}\${_.escapeRegExp(${searchArgStr || f.end})}${this.end}`
      } else {
        re = `${argStr}\${${searchArgStr || f.end}}${this.end}`
      }

      await f.inputSync(re)
      break
    case 'cs': {
      argStr = f.encoderString(argStr)
      let ref = _.first(argStr.match(/\$?@?(?<!\\)"/)||[])
      // ➞ $""
      if(!ref?.includes('$')) {
        argStr_ = argStr.replace(/(?<![$\\])(?<ref>@?")(?=([^"]*(\\")*)*$)/, '$$$<ref>')
      }
    }

      re = `${f.decoderString(argStr_)}{${searchArgStr||f.end}}`

      f.input.inputString(re)

      break
    case 'j - 十六进制1 小数2 .有效2 格式化3 缩进4':
      // @i18n rustInterpolation
      // >>> rs

      if(f.has1){
        this.suffix=':x'
      } else if(f.has2){
        this.suffix = ':.2'
      } else if(f.has3 || f.has4){
        this.suffix = `:${f.has4&&'#'}?`
      }
      re = `${f.argStr}{${searchArgStr||f.end}${this.suffix}}`
      f.input.inputString(re)
      break
    case 'py': {
      // ➞ f''
      argStr = f.encoderString(argStr)
      let ms = argStr.match(/(?<![\\f])['"]/g)
      if(ms && ms.length && ms.length === 1) {
        argStr_ = argStr.replace(/(?<![\\f])['"](?=[^'"]*$)/, (s) => 'f' + s)
      }
    }
      re = `${f.decoderString(argStr_)}{${f.searchArgStr || f.end}}`

      f.input.inputString(re)
      break
    default:
      break
  }

}



