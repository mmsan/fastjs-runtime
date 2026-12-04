// 拆分 if
// @id 5rraQ7avn3xx0og8JO4U7v

export const getCmds = ({isForCode, text, lines}) => {
  if (isForCode) return

  if (!(/\s*(else\s+)?if\s*\(/g.test(text) && /\s*(else\s+)?if\s*\(/g.test(text))) {
    return
  }

  let startSpaces = ''
  _.forEach(lines, (line, i) => {
    if (!_.isEmpty(_.trim(line))) {
      startSpaces = _.first(line.match(/^\s*/g))
      return false
    }
  })

  let regex = new RegExp(`(?<=(^|\\r?\\n))${startSpaces}(}\\s*else\\s+)?if\\s*\\((?<condition>[\\s\\S]*?)\\)\\s*\\{(?<body>[\\s\\S]*?\\r?\\n)(?=${startSpaces}\\})`, 'g')

  let bodies = []
  let conditions = []
  let matchArr
  regex.lastIndex = 0
  let all = []
  let all_ = []
  while ((matchArr = regex.exec(text)) != null) {
    let condition = matchArr.groups.condition
    let condition_ = f.encoderString(condition)
    conditions.push(condition_)
    bodies.push(matchArr.groups.body)
    all.push(matchArr[0])
    all_.push(_.replace(matchArr[0], condition, condition_))
  }
  _.forEach(all, (v, i) => {
    text = _.replace(text, v, all_[i])
  })

  if (_.size(conditions) !== 1) {
    return
  }

  let cond = conditions[0]

  let ands = _.split(cond, /\s*&&\s*/g)
  if (_.size(ands) > 1) {
    if (!(_.some(ands, (and, k) => _.includes(and, `||`)))) {

      if (_.size(ands)===2) {
        return {
          cmdsHigh: [{
            name: f.tLong({"zh-CN":"&& 拆分 if","en":"&& Split if","zh-TW":"&& 拆分 if","ja":"&& if を分割","es":"&& Dividir if","de":"&& if aufteilen","fr":"&& Diviser les if", ko: "&& if 분리"}),
            _name: 'splitAnds', ands, text, cond, startSpaces, conditions, bodies
          }],
        }
      }

      return {
        cmdsHigh: [{
          name: f.tLong({"zh-CN":"&&(first) 拆分 if","en":"&&(first) Split if","zh-TW":"&&(first) 拆分 if","ja":"&&(first) if を分割","es":"&&(first) Dividir if","de":"&&(first) if aufteilen","fr":"&&(first) Diviser les if", ko: "&&(첫 번째) if 분리"}),
          _name: 'splitAnds', ands, text, cond, startSpaces, conditions, bodies
        },{
          name: f.tLong({"zh-CN":"&&(last) 拆分 if","en":"&&(last) Split if","zh-TW":"&&(last) 拆分 if","ja":"&&(last) if を分割","es":"&&(last) Dividir if","de":"&&(last) if aufteilen","fr":"&&(last) Diviser les if", ko: "&&(마지막) if 분리"}),
          _name: 'splitLastAnd', ands, text, cond, startSpaces, conditions, bodies
        }],
      }
    }
    return
  }


  let ors = _.split(cond, /\s*\|\|\s*/g)
  if (_.size(ors) > 1) {
    if (!(_.some(ors, (or, k) => _.includes(or, `&&`)))) {
      return {
        cmdsHigh: [{
          name: f.tLong({"zh-CN":"|| 拆分 if","en":"|| Split if","zh-TW":"|| 拆分 if","ja":"|| if を分割","es":"|| Dividir if","de":"|| if aufteilen","fr":"|| Diviser les if", ko: "|| if 분리"}),
          _name: 'splitOrs', ors, all_, cond, text,startSpaces
        }],
      }
    }
  }
};

export const run = async ({_name, ors, all_, cond, text, ands, startSpaces, conditions, bodies}) => {
  switch (_name) {
    case 'splitOrs':
      splitOrs({ors, all_, cond, text,startSpaces})
      break
    case 'splitAnds':
    case 'splitLastAnd':
      splitAnds({ands, text, cond, startSpaces, conditions, bodies, _name})
      break
    default:
      break
  }
};

function splitOrs({ors, all_, cond, text,startSpaces}) {
  let orCodes = []
  _.forEach(ors, (or, i) => {
    or = f.decoderString(or)
    if (/^\(.+\)$/g.test(or)) {
      or = or.substring(1, _.size(or)-1)
    }
    let item = _.replace(all_[0], cond, or)
    item = _.trimEnd(item)
    if (i > 0) {
      item = _.trimStart(item)
    }
    orCodes.push(item)
  })

  text = _.replace(text, all_[0], _.join(orCodes, `\n${startSpaces}} else `))
  text = f.decoderString(text)
  text = _.replace(text, /(?<=[^\s\n]\s*)}(?=\r?\n?$)/g, `\n${startSpaces}}`)
  f.input.inputString(text)
}

function splitAnds({ands, text, cond, startSpaces, conditions, bodies, _name}) {
  let andsPre
  if (_name === 'splitLastAnd') {
    let and = ands.pop()
    andsPre=ands
    ands=[and]
  } else {
    andsPre = [ands.shift()]
  }

  let textIn = _.replace(text, cond, _.join(ands, ' && '))
  textIn = _.replace(textIn, /(?<=\s*)}\s*else\s*/g, '')
  textIn = `\n${startSpaces}  ` + _.replace(textIn, /\n/g, '\n  ')
  text = _.replace(text, conditions[0], _.join(andsPre, ' && '))
  text = _.replace(text, bodies[0], textIn)
  text = f.decoderString(text)
  f.input.inputString(text)
}
