/// 索引
// @id 1u8qpPd91VCfPrQR7S9bzk

export function main({argStr, child, search}) {
  let {lastExpression, surplusNoLastExpression} = f.getArg(argStr)
  switch(child) {
    case '-1':
    case '-2':
    case '-3':
    case '-4':
    case '-5':
    case '0':
    case '1':
    case '2':
    case '3':
    case '4':
    case '5':
    case '6':
    case '7':
    case '8':
    case '9':
      // <<< [^\[\{\(\s]\s*$
      if(f.isCs() && _.startsWith(search, '-')) {
        f.input.inputString(`${argStr}[${f.lastExpression}.Count${f.end}${search}]`)
        return
      }
      if(_.size(search) === 1 ||
        (f.isPy() && _.size(search) === 2 && _.startsWith(search, '-'))) {
        if(/\|\|\s*\[\]$/g.test(argStr)) {
          let argStr_ = _.replace(argStr, /(?<before>[^=><]=\s*)(?<first>[^=>\s*])/, '$<before>($<first>')
          if(argStr_ != argStr) {
            argStr=argStr_
          } else {
            argStr = _.replace(argStr, /(?<=^\s*)(\S)/, '($1')
          }
          argStr += `)`
        }
        f.input.inputString(`${argStr}[${child}]`)
        return
      }
      let re = search.substring(2)

      argStr = _.replace(argStr, /\((?<args>[^()]*)\)/g, '_❄1$<args>1❄_')
      argStr = _.replace(argStr, /\((?<args>[^()]*)\)/g, '_❄3$<args>3❄_')
      argStr = _.replace(argStr, /\((?<args>[^()]*)\)/g, '_❄3$<args>3❄_')

      let lastIndex3 = argStr.lastIndexOf('3❄_')
      let lastIndex2 = argStr.lastIndexOf('3❄_')
      let lastIndex1 = argStr.lastIndexOf('1❄_')

      let start
      let arg
      let end
      if(lastIndex3 > lastIndex2 && lastIndex3 > lastIndex1) {
        let lastIndex3Start = argStr.lastIndexOf('_❄3')
        let lastIndex3End = argStr.lastIndexOf('3❄_')
        start = argStr.substring(0, lastIndex3Start + 3)
        arg = argStr.substring(lastIndex3Start = 3, lastIndex3End)
        arg = _.replace(arg, /_❄[12]/g, '(')
        arg = _.replace(arg, /[12]❄_/g, ')')
        arg = f.encoderString(arg)
        end = argStr.substring(lastIndex3End)
      } else if(lastIndex2 > lastIndex3 && lastIndex2 > lastIndex1) {
        let lastIndex2Start = argStr.lastIndexOf('_❄3')
        let lastIndex2End = argStr.lastIndexOf('3❄_')
        start = argStr.substring(0, lastIndex2Start + 3)
        arg = argStr.substring(lastIndex2Start + 3, lastIndex2End)
        arg = _.replace(arg, /_❄1/g, '(')
        arg = _.replace(arg, /1❄_/g, ')')
        arg = f.encoderString(arg)
        end = argStr.substring(lastIndex2End)
      } else if(lastIndex1 > lastIndex2 && lastIndex1 > lastIndex3) {
        let lastIndex1Start = argStr.lastIndexOf('_❄1')
        let lastIndex1End = argStr.lastIndexOf('1❄_')
        start = argStr.substring(0, lastIndex1Start + 3)
        arg = argStr.substring(lastIndex1Start + 3, lastIndex1End)
        end = argStr.substring(lastIndex1End)
      }


      if(lastIndex1 > -1 || lastIndex2 > -1 || lastIndex3 > -1) {
        let ss = _.split(arg, ',')
        let index = parseInt(child)
        if(index > 0) {
          index--
        } else if(index < 0) {
          index = _.size(ss) + index
        }
        if(index >= _.size(ss)) {
          index = _.size(ss) - 1
        }

        let old = ss[index]
        let hasPosition
        if(_.isEmpty(re.trim())) {
          hasPosition = true
          re = `[[(${old})]]`
        }

        if(/^[+\-*\/]/g.test(re.trim())) {
          old = _.replace(old, /_❄[123]/g, '')
          old = _.replace(old, /[123]❄_/g, '')
          if(/(\-)?\d+(\.\d+)?/g.test(old)) {
            re = eval(`${old}${re}`)
          }
        }

        let endPosition = hasPosition ? '' : f.end
        re += endPosition
        ss[index] = re
        ss = _.map(ss, (v, k) => _.trim(v))
        arg = _.join(ss, ', ')
        arg = f.decoderString(arg)
        argStr = start + arg + end

        argStr = _.replace(argStr, /_❄[123]/g, '(')
        argStr = _.replace(argStr, /[123]❄_/g, ')')

        // language=HTML
        f.inputCode(`
          ${argStr}
        `)
      }

      if(f.isJs()){
        // language=HTML
        f.inputCode(`
          ${argStr}[_.size(${f.lastExpression})${child}]
        `)
      }


      break

    case 'last':
      // >>> java
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        ${argStr}.get(${lastExpression}.size()-1)
      `)
      break
    default:
      break
  }
}




