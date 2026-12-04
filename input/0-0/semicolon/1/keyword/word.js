// @id 0u6q1Qw0hjCO5oEoRp3hle
import * as keyToKeyModule from "../~key-to-key.js";

async function match_(text, filter) {
  let regex = new RegExp(`\\b[A-Za-z]*?${_.escapeRegExp(filter)}[A-Za-z0-9]*?\\b`, 'gi')

  let matchArr
  let arr = []
  while ((matchArr = regex.exec(text)) != null) {
    let match = matchArr[0]
    arr.push(match)
  }

  if (_.size(arr) > 0) {
    return arr
  }
}


export async function main({argStr, search}) {
  const {selectAndCopy, getMatch} = keyToKeyModule
  let [search_, filter] = _.split(search, /\s+/g)
  if (!(await f.matchPinyin('w word 单词', search_))) return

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









