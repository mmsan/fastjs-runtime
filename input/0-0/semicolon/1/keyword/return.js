// @id 4jj1RkoUiwOsMhiKKSI5Fa
import * as keyToKeyModule from "../~key-to-key.js";

function match_(text, filter) {
  let arr = []

  if (!filter) {
    arr.push(...(match2(text) || []))
  }

  let regex = /(?<=(?<prefix>\s+return)).+/g
  let matchArr
  while ((matchArr = regex.exec(text)) != null) {
    let match_ = matchArr[0]
    match = _.trim(match_)
    if (!match) continue
    if (filter && !_.includes(_.toLower(match), filter)) continue

    arr.push(`${matchArr.groups.prefix + match_} ❄ ${match}`)

  }

  if (_.size(arr) > 0) {
    return arr
  }
}

// 空返回
function match2(text) {
  let regex = /(?<=(?<prefix>.*))return(?=\s*(\n|$))/g
  let matchArr
  let arr = []
  while ((matchArr = regex.exec(text)) != null) {
    let match = matchArr[0]
    arr.push(`${matchArr.groups.prefix + match} ❄ ${match}`)
  }

  if (_.size(arr) > 0) {
    return arr
  }
}


export async function main({argStr, search}) {
  const {selectAndCopy, getMatch} = keyToKeyModule
  let [search_, filter] = _.split(search, /\s+/g)
  if (!(await f.matchPinyin('r return 返回', search_))) return

  let {text, matches, n} = await getMatch(match_, filter, argStr)

  if (_.size(matches) > 0) {
    if (arguments[0].isCopy) {
      await f.copyMatchStr(matches, n)
      return true
    }
    await f.selectTextFromKeyword(matches, text)
    return true
  }

}









