// @id 0oMUdVR5dzBERbG5tBg8AA
import * as formatMarkdownTableJsModule from "../../../../clipboard-cmd/text/0/format-markdown-table.js";
const {rebackVerticalBar} = formatMarkdownTableJsModule

async function toOut(isUp, last = '', startSpace = '') {
  let t = null
  let endSpace
  let isEnd = false
  let isEndBlock
  while (true) {
    await f.ctrlW()
    let t_ = await f.ctrlC()
    
    if(t === t_) return
    t = t_
    let isLines = _.includes(_.trimEnd(t), '\n')
    isEndBlock = /[\]\}\)`]+\s*,?$/g.test(t)
    if(isLines) {
      if(!startSpace && !_.isEmpty(_.trim(t))) {
        startSpace = _.first(t.match(/^\s*/g))
      }
    } else if(isEndBlock) {
      isEnd = true
    }
    if(isLines && t !== last &&
      (_.size(_.split(t, /\r?\n/g)) != _.size(_.split(last, /\r?\n/g)) || !_.endsWith(t, last))) {
      if(last && _.endsWith(t, last)) continue
      break
    }
  }
  
  if(isEndBlock) {
    endSpace = _.first(t.match(/(?<=\r?\n) *(?=[\]\}\)`]+\s*,?$)/g))
  }
  
  let left = _.size(_.replace(_.first(t.match(/\r?\n$/g)), /\r/g, ''))
  if(isEnd ||
    (startSpace && startSpace === endSpace) ||
    (left === 0 && !_.endsWith(t, ',')) ||
    !/\r?\n\s*[\]\}\)`]+\s*(,|\r?\n)$/g.test(t)) {
    
    return await toOut(isUp, t, startSpace)
  }
  
  if(isUp) {
    // language=HTML
    await f.scriptSync(`
      left
      end
    `)
    return
  }
  
  // language=HTML
  await f.scriptSync(`
    right
    left (${left})
  `)
}


async function selectFromArgstr(argStr, ls) {
  await f.pasteWithoutPosition(argStr)
  f.setCallPosition()
  await f.shiftHomeFromEnd()
  let t = await f.ctrlC()
  
  let dest = ls[_.size(ls) - 1 - _.size(_.first(f.search.match(/^\s*/) || []))] || _.first(ls)
  if(ls) {
    let lll = []
    let ll = []
    let has = false
    _.forEach(ls, (l, i) => {
      if(l === dest) {
        has = true
      }
      if(has) {
        ll.push(l)
      } else {
        lll.push(l)
      }
    })
    
    ls = [...ll, ...lll]
  }
  
  if(ls) {
    await f.selectTextFromKeyword(ls, t)
  } else {
    await f.selectTextInSelection(dest, t)
  }
}

export async function main({argStr, search, argStrEnd}) {
  d`; ➞ [[xx]] | 行尾 | 代码块尾`
  d``
  d`'`
  d`**从行尾开始算** //与命令位置无关//`
  d`'`
  d`; ] ➞ 选中 最后一个短语`
  d`;  ] ➞ 选中 倒数第二个短语`
  d`;   ] ➞ 选中 倒数第三个短语`
  d``
  d`;' ➞ 选中 最后一个引号`
  d`;' ] ➞ 选中 最后一个引号(**不含引号**)`
  d`; ' ➞ 选中 倒数第二个引号`
  d``
  d`;) ➞ 选中 最后一个括号`
  d`;) ] ➞ 选中 最后一个括号(**不含括号**)`
  d`; ) ➞ 选中 倒数第二个括号`
  d``
  d`\`;/\` ➞ 选中 最后一列 //markdown table//`
  d`\`; /\` ➞ 选中 倒数第二列 //markdown table//`
  
  
  let curentLine = argStr + f.argStrEnd
  
  // 列
  if(/[|/]/g.test(_.trim(search))) {
    const {rebackVerticalBar, replaceVerticalBar} = formatMarkdownTableJsModule
    let regex = /(?<=[|│]).+?(?=([|│]|$))/g
    let matchArr
    let ls = []
    let argStr_ = replaceVerticalBar(curentLine)
    while ((matchArr = regex.exec(argStr_)) != null) {
      let all = matchArr[0]
      if(/^\s.+\s$/g.test(all)) {
        all = all.substring(1, _.size(all) - 1)
      } else if(/^\s/g.test(all)) {
        all = all.substring(1)
      }
      ls.push(rebackVerticalBar(all))
    }
    
    
    await selectFromArgstr(argStr, ls)
    return true
  }
  
  
  // 引号
  if(/^['"`]$/g.test(_.trim(search))) {
    let regex = /(?<r>['"`]).*?(\\\k<r>.*?)*?\k<r>/g
    let matchArr
    let ls = []
    while ((matchArr = regex.exec(curentLine)) != null) {
      let all = matchArr[0]
      if(f.endsWithSpace) {
        ls.push(all.substring(1, _.size(all) - 1))
      } else {
        ls.push(all)
      }
    }
    
    await selectFromArgstr(argStr, ls)
    return true
  }
  
  // 括号
  if(/^[()]$/g.test(_.trim(search))) {
    let regex = /(?<r>\().*?(\(.*?\))*?\)/g
    let matchArr
    let ls = []
    while ((matchArr = regex.exec(curentLine)) != null) {
      let all = matchArr[0]
      if(f.endsWithSpace) {
        ls.push(all.substring(1, _.size(all) - 1))
      } else {
        ls.push(all)
      }
    }
    
    await selectFromArgstr(argStr, ls)
    return true
  }
  if(_.isEmpty(_.trim(search))) {
    // 位置
    if(/\[\[.*\]\]/g.test(argStr) || /\[\[.*\]\]/g.test(argStrEnd)) {
      await f.shiftHomeFromEnd()
      let text = argStr + argStrEnd
      text = _.replace(text, /(?<=\[\[(.*?(\[.*?\]))*.*?)\]\]/g, '__]]')
      text = _.replace(text, /\r?\n$/g, '')
      await f.paste(text)
      return true
    }
    
    // 短语
    if(f.endsWithSpace) {
      let spaces = _.first(search.match(/\s*$/) || [])
      let n = _.size(spaces)
      // language=Regexp
      // let phraseReg = `[\\u4E00-\\u9FA5A-Za-z0-9_.-]+(( |\\s?([-+/*\\\\])\\s?)[\\u4E00-\\u9FA5A-Za-z0-9_.-]+)*`
      // let s = _.first(curentLine.match(new RegExp(`(${phraseReg}[^\\u4E00-\\u9FA5A-Za-z0-9_.-]*?){${_.escapeRegExp(n)}}$`, 'g'))||[])
      //
      //
      let regex = /`[\u4E00-\u9FA5A-Za-z0-9_.-]+(( |\s?([-+/*\\])\s?)[\u4E00-\u9FA5A-Za-z0-9_.-]+)*/g
      let matchArr
      let ls
      while ((matchArr = regex.exec(curentLine)) != null) {
        let all = matchArr[0]
        ls = ls || []
        ls.push(all)
      }
      
      await selectFromArgstr(argStr, ls)
      return true
    }
    
    // ➞ end
    if(f.argStrEnd) {
      await f.pasteWithoutPosition(argStr)
      // language=HTML
      await f.scriptSync(`
        end (5)
      `)
      return true
    }
    
    _.delay(async () => {
      await f.pasteWithoutPosition(argStr)
      
      await toOut(f.endsWithSpace)
    })
    
    return true
  }
}








