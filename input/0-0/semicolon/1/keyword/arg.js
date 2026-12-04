// @id 7DgtuMdHpaYuVMabOrcSNZ
import * as keyToKeyModule from "../~key-to-key.js";

function match_(text, filter) {
  let regex = /(?<=(?<prefix>[a-zA-Z$_][a-zA-Z$\d_]*\(|,\s*|\(\(|,\s*\())[^\(\)]+?(\([^\(\)]*?\)[^\(\)]*?)?(?=[,)])/g

  if (!filter) {
    regex = /(?<=(?<prefix>[a-zA-Z$_][a-zA-Z$\d_]*))\(\)/g
  }
  let matchArr
  let arr = []
  while ((matchArr = regex.exec(text)) != null) {
    let match = matchArr[0]

    if (filter && !_.includes(_.toLower(match), filter)) continue

    let prefix = matchArr.groups.prefix
    if (_.startsWith(match, ' ') && _.endsWith(prefix, ',')) {
      match = _.replace(match, /^\s+/g, v => {
        prefix += v
        return ''
      })
    }
    arr.push(`${prefix + match} ❄ ${match}`)
  }

  if (_.size(arr) > 0) {
    return arr
  }
}


export async function main({argStr, search}) {
  const {selectAndCopy, getMatch} = keyToKeyModule

  let [search_, filter] = _.split(search, /\s+/g)
  if (!(await f.matchPinyin('a c arg 参数', search_))) return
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









