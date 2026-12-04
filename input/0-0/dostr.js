/// - 处理字符串
// @id 6ypEAf0pm9hBpUHBLVQxpE

export async function main({argStr, child, search}) {
  let ss = _.words(_.replace(argStr, /^.*=/g, ''), /[a-zA-Z$\d_.\\\u4e00-\u9fa5]+/g)
  let lastWord = _.last(ss)

  let s1 = _.first(f.searchArgs)
  if(s1) {
    lastWord = _.find(ss, (v, k) => _.startsWith(v, s1)) || lastWord
  }

  if(_.includes(search, ' ')) {
    let filter = _.last(_.split(search, /\s+/g))
    lastWord = _.find(ss, (v, k) => _.includes(v, filter)) || lastWord
  }

  switch(child) {
    case 'y 引号':
      // 1. 最后一个单词(默认)
      // 2. 关键字过滤
      this.re = new RegExp(`(['"\`])${lastWord}\\1`, 'g')
      if(this.re.test(argStr)) {
        argStr = _.replace(argStr, this.re, lastWord)
      } else {
        let argStr2 = _.chain(_.toArray(argStr)).reverse().join('').value()
        let word2 = _.chain(_.toArray(lastWord)).reverse().join('').value()
        let qStr = '"'

        if(['js', 'py'].includes(f.editCodeType)) {
          qStr = '\''
        }

        argStr2 = argStr2.replace(word2, qStr + word2 + qStr)
        argStr = _.chain(_.toArray(argStr2)).reverse().join('').value()
      }

      f.inputCode(argStr)
      break
    case '双引-号':
      // <<< '.*?'\s*$
      argStr = _.replace(_.trimEnd(argStr), /'(.*?)'$/g, '"$1"')
      f.inputCode(argStr)
      break
    case 'd - 大写':
      // @i18n upperCase
      // <<< [a-zA-Z$_][a-zA-Z$0-9_]*$
      argStr = _.replace(argStr, /[a-zA-Z$_][a-zA-Z$0-9_]*(?=[^a-zA-Z$0-9_]*$)/g, v => _.toUpper(_.snakeCase(v)))
      f.inputCode(argStr)
      break
    case 'd 单引号':
      // @i18n singleQuotes
      // <<< ".*?"$
      argStr = _.replace(_.trimEnd(argStr), /"(.*?)"$/g, '\'$1\'')
      f.inputCode(argStr)
      break
    case '交换':
      // a | b.jh ➞ b | a
      let ceil = '([\\p{L}\\d]+[._-]*)+'
      this.argStrEncode = _.replace(f.argStrEncode, new RegExp(`(?<a>${ceil})(?<mid>(\\s*(,|&&|\\|\\|=|\\||&|➞|->|/|\\|-|_||←|→|>|<|>=|<=|=>|:)\\s*|\\s+))(?<b>${ceil})(?=\\s*$)`, 'gu'), '$<b>$<mid>$<a>')

      if(this.argStrEncode === f.argStrEncode) {

      }

      await f.pasteWithoutPosition(f.decoderString(this.argStrEncode))
      break

    default:
      break
  }


}



