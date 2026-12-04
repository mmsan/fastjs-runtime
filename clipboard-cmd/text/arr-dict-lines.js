// @id 12O0oZFQSWDjBO5C9xXCJX
export const getCmds = ({isForCode, text, textTrimEnd, lines}) => {
  if (isForCode) return
  if(_.size(lines) > 30) return
  if(!(f.isPy() || f.isJs())) return
  let isArr = _.endsWith(textTrimEnd, ']')
  let isDict = _.endsWith(textTrimEnd, '}')
  if(!(isArr || isDict)) return


  let start, end, content

  let index = text.indexOf(isDict ? '{' : '[')
  let indexEnd = text.lastIndexOf(isDict ? '}' : ']')
  if(!(index !== -1 && indexEnd !== -1)) return


  start = text.substring(0, index + 1)
  end = text.substring(indexEnd)
  content = text.substring(index + 1, indexEnd)

  let isOneLine = !_.includes(textTrimEnd, '\n')
  let t = f.encoderString(content)
  let ss = _.split(_.trimEnd(t, ', '), /(?<=,)/g)

  if(isOneLine) {
    let startSpace = text.match(/^\s*/g)
    if(_.size(ss) < 4) return
    f.addRun({
      name: ` ➞ ${f.tLong({"zh-CN":"多行","en":"Multiple lines","zh-TW":"多行","ja":"複数行","es":"Varias líneas","de":"Mehrere Zeilen","fr":"Plusieurs lignes", ko: "여러 줄"})}`,
      isDefault: true,
      run: async () => {

        ss[_.size(ss) - 1] += ',' + f.end
        let sep = '\n' + startSpace + f.indentSpace
        t = f.decoderString(_.join([start, ...ss, end], sep))
        await f.paste(t)

      }
    })


  } else if(_.includes(content, '\n')) {
    ss = _.map(ss, (v, k) => _.trim(v))
    ss = _.compact(ss)
    f.addRun({
      name: ` ➞ ${f.tLong({"zh-CN":"一行","en":"One line","zh-TW":"一行","ja":"1 行","es":"Una línea","de":"Eine Zeile","fr":"Une ligne", ko: "한 줄"})}`,
      isDefault: true,
      run: async () => {
        t = start + _.join(ss, ' ') + end
        await f.paste(t)

      }
    })

  }


};
