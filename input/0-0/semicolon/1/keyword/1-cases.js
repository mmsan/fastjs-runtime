// @id 5GEZtW8bK5h3bNBh6xwm3e
import * as keyToKeyModule from "../~key-to-key.js";

function match_(text, filter) {
  let regex = /\s*case ['"`].+?['"`][\s\S]+?break;?\s*\r*\n/g
  if(filter && !_.includes(filter, ' ')) {
    regex = new RegExp(`\\s*case ['"\`].*?${_.escapeRegExp(filter)}.*?['"\`][\\s\\S]+?break;?\\s*\\r*\\n`, 'gi')
  }


  let matchArr
  let arr = []
  while ((matchArr = regex.exec(text)) != null) {
    let match = matchArr[0]
    arr.push(match)
  }

  if(_.size(arr) > 0) {
    return arr
  }
}


export async function main({argStr, search}) {
  const {selectAndCopy, getMatch} = keyToKeyModule

  let [search_, filter] = _.split(search, /\s+/g)
  if(!(await f.matchPinyin('cs cases 代码块', search_))) return
  let {text, matches, n} = await getMatch(match_, filter, argStr)
  if(_.size(matches) > 0) {
    if(filter) {
      let starts = []
      let reg = new RegExp(`^\\s*case ['"\`]${_.escapeRegExp(filter)}`, 'gi')
      _.forEach(matches, (match, i) => {
        reg.lastIndex = 0
        if(reg.test(match)) {
          starts.push(match)
        }
      })

      matches = [...starts, ..._.difference(matches, starts)]
    }
    if(arguments[0].isCopy) {
      await f.copyMatchStr(matches, n)
      return true
    }
    await f.selectTextFromKeyword(matches, text)

    return true
  }

  await f.ctrlShiftW(n)
}









