// @id 0ODlZX8OkdaxueJlKM1S3Q
import * as keyToKeyModule from "../~key-to-key.js";
function match_(text, filter) {
  let regex = /(?<=(?<prefix>if\s*\()).+(?=\))/g
  if(f.isPy()) {
    regex = /(?<=(?<prefix>if\s*)).+(?=:)/g
  }
  let matchArr
  let arr = []
  while ((matchArr = regex.exec(text)) != null) {
    let match = matchArr[0]
    match = _.trim(match)
    // if (!match) continue

    if(filter && !_.includes(_.toLower(match), filter)) continue
    arr.push(`${matchArr.groups.prefix + match} ❄ ${match}`)
  }
  if(_.size(arr) > 0) {
    return arr
  }
}


export async function main({argStr, search}) {
  const {selectAndCopy, getMatch} = keyToKeyModule


  let [search_, filter] = _.split(search, /\s+/g)
  if(!(await f.matchPinyin('if', search_))) return

  let {text, matches, n} = await getMatch(match_, filter, argStr)
  if(_.size(matches) > 0) {
    if(arguments[0].isCopy) {
      await f.copyMatchStr(matches, n)
      return true
    }
      await f.selectTextFromKeyword(matches, text)
    if(!f.endsWithSpace) {
      // language=HTML
      await f.scriptSync(`
        right
      `)
    }
    return true
  }

}









