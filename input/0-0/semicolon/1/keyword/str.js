// @id 2dmgfZKC0mQ2JEKy686weN
import * as keyToKeyModule from "../~key-to-key.js";

function match_(text, filter) {
  let regex = /(?<prefix>['"`]).*?\1/g
  let matchArr
  let arr = []
  while ((matchArr = regex.exec(text)) != null) {
    let match = matchArr[0]
    if (filter && !_.includes(_.toLower(match), filter)) continue

    arr.push(match)
  }


  if (!filter) {
    let emptes = _.map(arr, (v, k) => {
      if (_.size(v) === 2) {
        return v
      }
    })
    emptes = _.compact(emptes)
    arr = [...emptes, ..._.difference(arr, emptes)]
  }

  if (_.size(arr) > 0) {
    return arr
  }
}


export async function main({argStr, search}) {
  const {selectAndCopy, getMatch} = keyToKeyModule
  let [search_, filter] = _.split(search, /\s+/g)
  if (!(await f.matchPinyin('s str 字符串', search_))) return
  let {text, matches, n} = await getMatch(match_, filter, argStr)
  if (_.size(matches) > 0) {
    matches = _.map(matches, (match, k) => {
      match = _.trim(match)
      if (_.size(match) > 2) {
        match = `${match} ❄ ${match.substring(1, _.size(match) - 1)}`
      }
      return match
    })

    if (arguments[0].isCopy) {
      await f.copyMatchStr(matches, n)
      return true
    }
    await f.selectTextFromKeyword(matches, text)
    return true
  }
}









