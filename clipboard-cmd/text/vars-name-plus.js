// let xx1          let xx1
// let xx1 　　➞　　let xx2
// let xx1          let xx3
// @id 5hNNwxeKxEBZyau6QXBZ27

export const getCmds = ({isForCode, text, lines}) => {
  if (isForCode) return
  if (_.size(lines) < 2 || _.size(lines) > 99) return

  // 1 1 1 ➞ 1 2 3
  let lines_ = [...lines]
  if(_.size(lines)>2 && _.last(lines_) === '') {
    lines_.pop()
  }
  if(/^\d+$/g.test(lines_[0]) && _.every(lines_, (line, k) => line===lines_[0])) {
    for (let i = 0; i < _.size(lines_); i++) {
      lines_[i]=parseInt(lines_[0])+i
    }
    f.fast.hasPerfectMatch = true
    f.input.inputString(_.join(lines_, '\n'))
    return
  }


  // xx xx xx ➞ xx1 xx1 xx1
  if(_.every(lines, (line, k) => line===lines[0] && !/\d+$/g.test(line))) {
    lines = _.map(lines, (line, k) => {
      return line+'1'
    })
  }


  let sameIndexs = []
  _.forEach(lines, (line, i) => {
    if (i > 0) {
      if (_.isEmpty(_.trim(line))) return

      let last = lines[i - 1]
      if (line === last) {
        sameIndexs.push(i)
      }
    }
  })

  if (_.size(sameIndexs) === 0) return




  let vars = []
  _.forEach(sameIndexs, (sameIndex, i) => {
    if (_.includes(sameIndexs, sameIndex - 1)) return

    let line = lines[sameIndex - 1]

    let regex = /^\s*([A-Za-z]+\s+)?(?<varName>[a-zA-Z$_][a-zA-Z$\d_]*)/g

    if (f.isPy()) {
      regex = /\b(?<varName>[a-zA-Z$_][a-zA-Z$\d_]*)\b/g
    }
    let matchArr
    let end = line.indexOf('=')
    if(end === -1) {
      end=undefined
      regex = /(?<![a-zA-Z$\d_])(?<varName>[a-zA-Z$_][a-zA-Z$\d_]*\d+)\b/g
    }

    while ((matchArr = regex.exec(line.substring(0, end))) != null) {
      vars.push(matchArr.groups.varName)
    }
  })


  _.forEach(sameIndexs, (sameIndex, i) => {
    let line = lines[sameIndex]
    i = sameIndex
    let index = 0
    while (true) {
      sameIndex--
      index++
      if (!sameIndexs.includes(sameIndex)) {
        break
      }
    }

    _.forEach(vars, (v) => {
      let name = v
      let num
      let regex = /^(?<num>\d+)(?<name>.*)/g
      let matchArr
      while ((matchArr = regex.exec(_.chain(_.toArray(v)).reverse().join('').value())) != null) {
        num = _.chain(_.toArray(matchArr.groups.num)).reverse().join('').value()
        name = _.chain(_.toArray(matchArr.groups.name)).reverse().join('').value()
      }
      let name_ = v + index
      if (num) {
        name_ = name + (parseInt(num) + index)
      }

      let re = new RegExp(`\\b${v}\\b`, 'g')
      line = _.replace(line, re, name_)
    })

    lines[i] = line
  })
  f.fast.hasPerfectMatch = true
  f.input.inputString(_.join(lines, '\n'))
};

export const run = ({text, lines, isXml}) => {

};
