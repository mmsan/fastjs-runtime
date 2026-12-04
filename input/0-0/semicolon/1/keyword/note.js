// @id 2oY92Wz3VZwV9vvYdLwTaq
import * as keyToKeyModule from "../~key-to-key.js";

async function match_(text, filter) {
  let regex = /((?<=(?<prefix>(\/\/|(\/\*)?\*|#))).*)/g
  let matchArr
  let arr = []
  while ((matchArr = regex.exec(text)) != null) {
    let match = matchArr[0]

    if (filter && !(await f.likePinyin(match, filter))) continue
    let match_ = _.replace(match, /^ /g, '')
    if (matchArr.groups.suffix) {
      arr.push(`${match + matchArr.groups.suffix} ❄ ${match_}`)
    } else {
      arr.push(`${matchArr.groups.prefix + match} ❄ ${match_}`)
    }
  }

  if (_.size(arr) > 0) {
    return arr
  }
}


export async function main({argStr, search}) {
  const {selectAndCopy, getMatch} = keyToKeyModule

  let [search_, filter] = _.split(search, /\s+/g)
  if (!(await f.matchPinyin('note 注释', search_))) return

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









