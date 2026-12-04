// 命名方式转换
// @id 1cxSJt9R8VO73Pn8zsCeTl
import inputJsModule from "../../utils/input.js";

export const getCmds = ({isForCode, text}) => {
    if (isForCode) return

    let results = []

    if (text.includes('\n') || /[^\w-_ ]/.test(text)) { return results }

    if (/([a-z]*[A-Z]{1}[a-z0-9]+)+/.test(text)) {
      let underline = f.to.underlineName(text)
      let withSpace = f.to.spaceName(text)
      let withMiddleLine = f.to.middleLineName(text)

      results.push({name: ` ➞ ${f.tLong({"zh-CN":"下划线","en":"Underscore","zh-TW":"底線","ja":"アンダースコア","es":"Guion bajo","de":"Unterstrich","fr":"Tiret bas", ko: "밑줄"})} ➞ ${underline}`, text2: underline})
      results.push({name: ` ➞ ${f.tLong({"zh-CN":"中横线","en":"Hyphen","zh-TW":"連字號","ja":"ハイフン","es":"Guion","de":"Bindestrich","fr":"Trait d’union", ko: "하이픈"})} ➞ ${withMiddleLine}`, text2: withMiddleLine})
      results.push({name: ` ➞ ${f.tLong({"zh-CN":"空格","en":"Spaces","zh-TW":"空格","ja":"スペース","es":"Espacios","de":"Leerzeichen","fr":"Espaces", ko: "공백"})} ➞ ${withSpace}`, text2: withSpace})
    }

    if (/(\w+[-]{1}\w+)+/.test(text)) {
      let hump = f.to.humpName(text)
      results.push({name: ` ➞ ${f.tLong({"zh-CN":"驼峰","en":"Camel case","zh-TW":"駝峰式","ja":"キャメルケース","es":"Camel case","de":"CamelCase","fr":"Casse camel", ko: "카멜 표기법"})} ➞ ${hump}`, text2: hump})
    }

    if (/(\w+[_]{1}\w+)+/.test(text)) {
      let hump = f.to.humpName(text)
      results.push({name: ` ➞ ${f.tLong({"zh-CN":"驼峰","en":"Camel case","zh-TW":"駝峰式","ja":"キャメルケース","es":"Camel case","de":"CamelCase","fr":"Casse camel", ko: "카멜 표기법"})} ➞ ${hump}`, text2: hump})
    }

    if (/(\w+ \w+)+/.test(text)) {
      let hump = f.to.humpName(text)
      results.push({name: ` ➞ ${f.tLong({"zh-CN":"驼峰","en":"Camel case","zh-TW":"駝峰式","ja":"キャメルケース","es":"Camel case","de":"CamelCase","fr":"Casse camel", ko: "카멜 표기법"})} ➞ ${hump}`, text2: hump})
    }
    return results

  };
export const run = ({text2}) => {
    const input = inputJsModule
    input.inputString(text2)
  };








