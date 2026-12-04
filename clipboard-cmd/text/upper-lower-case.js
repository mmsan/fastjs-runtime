// @id 4wlHIzEeJqfXPNGun6EGRq
import * as __cjsModule0 from '../../utils/regexp.js';
const {hasChinese} = __cjsModule0

export const getCmds = ({isForCode, text}) => {
  if (isForCode) return

  let results = []

  let result = {
    cmds: [],
    cmdsHigh: [],
    cmdsLow: [],
  }
  // low
  if (hasChinese(text) || text.includes('\n') ||
    text.length > 30) {

    let matchs = text.match(/\n/g)

    // 排除 3 行以上
    if (matchs && matchs.length > 3) { return }

    let lower = text.toLowerCase()
    if (lower !== text) {

      result.cmdsLow.push(f.Cmd({name: ` ➞ ${f.tLong({"zh-CN":"小写","en":"Lowercase","zh-TW":"小寫","ja":"小文字","es":"Minúsculas","de":"Kleinbuchstaben","fr":"Minuscules", ko: "소문자"})}: ${lower}`, text2: lower}))
    }

    let upper = text.toUpperCase()
    if (upper !== text) {
      if (/^[A-Za-z]+$/g.test(text)) {
        upper = _.toUpper(_.snakeCase(text))
      }
      result.cmdsLow.push(f.Cmd({name: ` ➞ ${f.tLong({"zh-CN":"大写","en":"Uppercase","zh-TW":"大寫","ja":"大文字","es":"Mayúsculas","de":"Großbuchstaben","fr":"Majuscules", ko: "대문자"})}: ${upper}`, text2: upper}))
    }

  } else {

    let lower = text.toLowerCase()
    if (lower !== text) {
      if (text.match(/^[A-Z \-_0-9]+$/)) {
        result.cmdsHigh.push(f.Cmd({name: ` ➞ ${f.tLong({"zh-CN":"小写","en":"Lowercase","zh-TW":"小寫","ja":"小文字","es":"Minúsculas","de":"Kleinbuchstaben","fr":"Minuscules", ko: "소문자"})} ➞ ${lower}`, text2: lower}))
      } else {
        result.cmds.push(f.Cmd({name: ` ➞ ${f.tLong({"zh-CN":"小写","en":"Lowercase","zh-TW":"小寫","ja":"小文字","es":"Minúsculas","de":"Kleinbuchstaben","fr":"Minuscules", ko: "소문자"})} ➞ ${lower}`, text2: lower}))
      }
    }

    let upper = text.toUpperCase()
    if (upper !== text) {
      if (/^[A-Za-z]+$/g.test(text)) {
        upper = _.toUpper(_.snakeCase(text))
      }
      result.cmds.push(f.Cmd({name: ` ➞ ${f.tLong({"zh-CN":"大写","en":"Uppercase","zh-TW":"大寫","ja":"大文字","es":"Mayúsculas","de":"Großbuchstaben","fr":"Majuscules", ko: "대문자"})} ➞ ${upper}`, text2: upper}))
    }

  }

  return result
};

export const run = ({text2}) => {
  f.input.inputString(text2)
};
