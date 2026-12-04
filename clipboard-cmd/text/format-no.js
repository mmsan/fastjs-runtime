// 序号整理
// 1.xxx            1. xxx
// 1.xxx  　 ➞　　　2. xxx
// 1.xxx            3. xxx
// @id 2BII6Qe1kwppnr3iwa7vjR

export const getCmds = async ({isForCode, text, textTrimEnd}) => {
  if (isForCode) return
  let old = text
  if (!_.includes(textTrimEnd, '\n')) return
  if (!/^\s*(\/+|#+)?\s*\d+(\.|\s+)\S/g.test(_.replace(text, /^\s*\r?\n/g, ''))) return
  let regex = /(?<=(\r?\n|^))(?<spaces>\s*(\/+|#+)?\s*)(?<no>\d+)(?<sep>(\. *| +))(?=\S)/g
  let matchArr
  let startSpaces = null
  let startNo = null
  let startSep = null
  let nos = []
  while ((matchArr = regex.exec(text)) != null) {
    let sep = matchArr.groups.sep
    if (_.isNil(startSep)) {
      startSep = sep
    }
    let spaces = matchArr.groups.spaces
    if (_.isNil(startSpaces)) {
      startSpaces = spaces
    }
    let no = matchArr.groups.no
    if (_.isNil(startNo)) {
      startNo = no
    }
    if (startSpaces === spaces && sep === startSep) {
      nos.push(no)
    }
  }
  if (_.size(nos)) {
    _.forEach(nos, (no, i) => {
      let regExp = new RegExp(`(?<=(\\r?\\n|^))${_.escapeRegExp(startSpaces)}${no}${_.escapeRegExp(startSep)}`)
      text = _.replace(text, regExp, v => {
        let no_ = (parseInt(startNo) + i) + '__9999__'
        return startSpaces + (no_) + _.trimEnd(startSep) + ' '
      })
    })

    text = _.replace(text, /__9999__/g, '')

    if(text !== old) {
      f.fast.hasPerfectMatch = true
      f.input.inputString(text)
    }
  }
};

export const run = async ({}) => {
};
