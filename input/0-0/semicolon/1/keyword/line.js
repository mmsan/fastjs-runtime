// @id 5bn73FDhRg3a99n4pQXtVu
import * as keyToKeyModule from "../~key-to-key.js";

function match_(text, filter) {
  let ss = _.split(filter, /\s+/g)
  ss=[ss[0],_.last(ss)]
  ss = _.uniq(ss)
  ss = _.map(ss, (v, k) => `.*?${_.escapeRegExp(v)}.*?`)
  let regex = new RegExp(`${_.join(ss, '(.*?\\r?\\n.*?)+')}`, 'gi')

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

  let [search_, ...filter] = _.split(search, /\s+/g)

  filter = _.join(filter, ' ')
  if (!(await f.matchPinyin('l h 行', search_))) return

  let position='[[__2]]'
  let isCut = arguments[0].isCut
  if (isCut || !filter) {
    await f.clearCmdstr(argStr)
    f.inputBeginSpaces = ''
    // language=HTML
    f.inputCode(`[[_1]]${position}`)
    await f.sleep(1500)
  }

  // ;h ➞ 外层代码移到当前位置
  if (!filter) {
    let innerBlock
    let outerBlock
    for (let i = 0; i < 10; i++) {
      await f.ctrlW()
      let t = await f.ctrlC()

      if (!innerBlock && /\}(\r?\n)?/g.test(t) &&
        (!_.startsWith(t, '{') || /^\s*case\s/g.test(t))
      ) {
        innerBlock = t
        continue
      }
      if (innerBlock && /\}(\r?\n)?/g.test(t) &&
        (_.startsWith(t, '{') || /break;?(\r?\n)?$/g.test(t))
      ) {
        outerBlock = t
        break
      }
    }

    if (isCut && /^\s*case\s[\S\s]+?\sbreak;?(\r?\n)?$/g.test(outerBlock)) {
      let caseStr
      let breakStr

      let t = _.replace(outerBlock, /(^.*\r?\n|.*\r?\n$)/g, v => {
        if (/^\s*case\s/g.test(v)) {
          caseStr = v
        } else {
          breakStr = v
        }

        return ''
      })
      t = _.replace(t, innerBlock, '')

      let newBlock = _.replace(innerBlock, /(\[\[__[\d_]+\]\])/g, `$1\n${t}`)
      // language=HTML
      f.inputCode(' ' + `
        ${caseStr}
        ${newBlock}
        ${breakStr}
      `)


      // language=HTML
      f.input.script(`
        return
        sleep 200
        tab
        sleep 200
        tab
        sleep 200
        tab
      `)
      return true
    }
    if (!outerBlock) return

    let inOutBlock = _.first(outerBlock.match(/(?<=^\{\r?\n)[\S\s]+?(?= *\}(\r?\n)?$)/g))
    let inin = _.replace(inOutBlock, innerBlock, '')
    innerBlock = _.replace(innerBlock, /(\[\[[\d_]+\]\])/g, `$1\n${inin}`.trimEnd())
    outerBlock = _.replace(outerBlock, inOutBlock, innerBlock)
    f.inputCode(' ' + `
      ${outerBlock}
    `)
    // language=HTML
    f.input.script(`
      sleep 200
      tab
      sleep 200
      tab
    `)
    return true
  }

  let {text, matches, n} = await getMatch(match_, filter, argStr)
  let lines = _.split(text, /\r?\n/g)
  let keys = _.split(filter, /\s+/g)
  let ms = []




    _.forEach(lines, (line, i) => {
      let re = new RegExp(`${_.escapeRegExp(keys[0])}`, 'gi')
      if (re.test(line)) {
        ms.push({start: i})
      }
    })

    _.forEach(ms, (m, i) => {
      _.forEach(lines, (line, i) => {
        if (i<=m.start) return
        let lastKey = _.last(keys)
        let re = new RegExp(`${_.escapeRegExp(lastKey)}`, 'gi')
        if (re.test(line)) {
          m.ends=m.ends||[]
          m.ends.push(i)
        }
      })
    })


  if (_.size(keys)>2) {
    let ks = _.cloneDeep(keys)
    _.pullAt(ks, _.size(keys) - 1, 0)
    ms = _.filter(ms, (m, i) => {
      m.ends = _.filter(m.ends, (end, i) => {
        let ls = []
        _.forEach(lines, (line, i) => {
          if (i<=m.start ||i>end) return
          ls.push(line)
        })

        let re=new RegExp(`${_.join(ks, '(.*?\\n.*?)+')}`, 'gi')
        if (re.test(_.join(ls, '\n'))) {
          return false
        }
      })

      return _.size(m.ends)>0
    })
  }

  matches = []
  _.forEach(ms, (m, i) => {
    _.forEach(m.ends||[m.start], (end, i) => {
      let ls = []
      _.forEach(lines, (line, i) => {
        if (i<m.start || i>end) return
        ls.push(line)
      })

      let s = _.join(ls, '\n')
      if (!_.includes(s, position)) {
        matches.push(s)
      }
    })
  })

  if (_.size(matches)===0) return true

  let isCopy = arguments[0].isCopy


  if (!(isCopy ||isCut)) {
    await f.selectTextFromKeyword(matches, text)
    return true
  }

  async function copyOrCut(matches) {
    if (isCopy) {
      await f.copyMatchStr(matches, n)
    } else if (isCut) {
      await f.selectTextFromKeyword(matches, text)
      // language=HTML
      await f.scriptSync(`
        ctrl x
        tab
      `)
      await f.sleep(500)
      f.inputCode(`
        ${matches[0]}
      `)
    }
  }
  if (_.size(matches) === 1) {
    await copyOrCut(matches)
  } else{
    _.forEach(_.take(matches, 6), (match, i) => {
      let name=match
      if (_.size(match.match(/\n/g))>6) {
        let lines = _.split(match, /\r?\n/g)
        name = _.chain(lines).take(3).join('\n').value()
        name+=`\n${_.first(lines[3].match(/^\s+/g))}... (共 ${_.size(lines)} 行)\n`
        name+=_.chain(lines).takeRight(3).join('\n').value()
      }
      name = f.trimStartLines(name)
      f.addRun({
          name,
          isShowLater: false,
          isDefault: true,
        run: async () => {
          await copyOrCut([match])
        }
      })
    })
  }

  return true
}









