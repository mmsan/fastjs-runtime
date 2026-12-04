// @id 6YnSaZCizBLgq1s1CgiDzb
import * as keyToKeyModule from "../~key-to-key.js";

function match_(text, filter) {
  let regex = /(#?[a-fA-F0-9]{6}|#[a-fA-F0-9]{3})/g
  let matchArr
  let arr = []
  while ((matchArr = regex.exec(text)) != null) {
    let match = matchArr[0]
    match = _.trim(match)

    if (match) {
      if (filter && !_.includes(_.toLower(match), filter)) continue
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
  if (!(await f.matchPinyin('co color 颜色', search_))) return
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









