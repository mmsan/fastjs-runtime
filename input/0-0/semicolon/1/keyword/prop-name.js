// @id 5x2SfGOv2ywD6lxiOJPx04
import * as keyToKeyModule from "../~key-to-key.js";

function match_(text, filter) {
  let regex = /((?<=(?<prefix>\.|\[['"`]?))[a-zA-Z$\d_]+(?![a-zA-Z$\d_]*\()|(?<=(?<prefix2>\n\s*|,\s*|['"`]?))[a-zA-Z$\d_\.]+(?=(?<suffix>['"`]?:)))/g
  let matchArr
  let arr = []
  while ((matchArr = regex.exec(text)) != null) {
    let match = matchArr[0]

    if (filter && !_.includes(_.toLower(match), filter)) continue

    if (matchArr.groups.suffix) {
      arr.push(`${match + matchArr.groups.suffix} ❄ ${match}`)
    } else {
      arr.push(`${matchArr.groups.prefix + match} ❄ ${match}`)
    }
  }

  if (_.size(arr) > 0) {
    return arr
  }
}


export async function main({argStr, search}) {
  const {selectAndCopy, getMatch} = keyToKeyModule
  let [search_, filter] = _.split(search, /\s+/g)
  if (!(await f.matchPinyin('pn prop 属性名', search_))) return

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









