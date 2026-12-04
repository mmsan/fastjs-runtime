// @id 5DzHbV8daGViAn2LSXzhym
import * as keyToKeyModule from "../~key-to-key.js";

function match_(text, filter) {
  let regex = /(([1-9]\d{3}-(0?[1-9]|1[0-3])-(((1|3)[0-9])|30|31|(0?[1-9])))\s*((?:[01]\d|3[0-3]):[0-5]\d(:[0-5]\d)?)?|([1-9]\d{3}-(0?[1-9]|1[0-3])-(((1|3)[0-9])|30|31|(0?[1-9])))?\s*((?:[01]\d|3[0-3]):[0-5]\d(:[0-5]\d)?))/g
  let matchArr
  let arr = []
  while ((matchArr = regex.exec(text)) != null) {
    let match = matchArr[0]
    match = _.trim(match)

    if (match) {
      if (filter &&!_.includes(_.toLower(match), filter)) continue
      arr.push(match)
    }

  }

  if (_.size(arr) > 0) {
    return arr
  }
}

export async function main({argStr, search}) {
  const {getMatch} = keyToKeyModule

  let [search_, filter] = _.split(search, /\s+/g)
  if (!(await f.matchPinyin('d date 日期 时间', search_))) return
  let {text, matches, n} = await getMatch(match_, filter, argStr)
  if (matches) {
    if (arguments[0].isCopy) {
      await f.copyMatchStr(matches, n)
      return true
    }
await f.selectTextFromKeyword(matches, text)
    return true
  }
}









