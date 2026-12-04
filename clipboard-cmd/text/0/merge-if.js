// 合并 if
// @id 4413IrTQeWJ9JFbcrFSyuP

export const getCmds = ({isForCode, text,lines}) => {
  if (!(/\s*(else\s+)?if\s*\(/g.test(text))) {
    return
  }

  let startSpaces = ''
  _.forEach(lines, (line, i) => {
    if (!_.isEmpty(_.trim(line))) {
      startSpaces = _.first(line.match(/^\s*/g))
      return false
    }
  })
  let regex = getRegex(startSpaces)

  let bodies = []
  let conditions = []
  let matchArr
  regex.lastIndex = 0
  while ((matchArr = regex.exec(text)) != null) {
    conditions.push(matchArr.groups.condition)
    bodies.push(matchArr.groups.body)
  }
  if (_.size(conditions) > 1) {
    let other = {conditions, bodies, text, regex, startSpaces}
    return {
      cmdsHigh: [{
        name: f.t("|| 合并 if"),
        ...other,
      }, {
        name: f.t("&& 合并 if"),
        ...other,
      }, , {
        name: f.t("|| 合并 if - 保留 body"),
        ...other,
      }, , {
        name: f.t("&& 合并 if - 保留 body"),
        ...other,
      },],
      cmds: [],
      cmdsLow: []
    }
  } else if (_.size(conditions) === 1 && /^\s*if\s+/g.test(bodies[0])) {
    return {
      cmdsHigh: [{
        name: f.t("嵌套 if ➞ && 合并 if"),
        name_: 'mergeFromNesting', startSpaces, bodies, conditions
      }],
      cmds: [],
      cmdsLow: []
    }
  }
};

export const run = async ({name, conditions, bodies, text, regex, startSpaces, name_}) => {
  switch (name_) {
    case 'mergeFromNesting':
      mergeFromNesting(startSpaces, bodies, conditions)
      return
    default:
      break
  }

  let sep = ` &&\n${startSpaces}  `
  let isOr = false
  if (_.includes(name, `||`)) {
    sep = ` ||\n${startSpaces}  `
    isOr = true
  }

  let conditions_ = []
  _.forEach(conditions, (condition, i) => {
    condition = f.encoderString(condition)
    if (/(\|\||&&)/g.test(condition)) {
      let ss = _.split(condition, new RegExp(`\\s*${_.escapeRegExp(isOr ? '||' : '&&')}\\s*`, 'g'))
      if (_.size(ss) === 1) {
        conditions_.push(`(${f.decoderString(condition)})`)
      } else {
        _.forEach(ss, (v, i) => {
          conditions_.push(f.decoderString(v))
        })
      }

    } else {
      conditions_.push(f.decoderString(condition))
    }
  })

  conditions = conditions_

  let has = false
  text = _.replace(text, regex, v => {
    if (has) {
      return ''
    }
    has = true
    v = _.replace(v, _.first(conditions), _.join(conditions, sep))
    if (_.includes(name, `body`)) {
      v = _.replace(v, _.first(bodies), _.join(bodies, ''))
    }
    return v
  })
  f.input.inputString(text)
};

function getRegex(startSpaces) {
  return new RegExp(`(?<=(^|\\r?\\n))${startSpaces}(}\\s*else\\s+)?if\\s*\\((?<condition>[\\s\\S]*?)\\)\\s*\\{(?<body>[\\s\\S]*?\\r?\\n)(?=${startSpaces}\\})`, 'g')
}

function mergeFromNesting(startSpaces, bodies, conditions) {
  let conditions_ = []
  let bodies_ = []
  let matchArr
  let regex = getRegex('  ' + startSpaces)
  while ((matchArr = regex.exec(bodies[0])) != null) {
    conditions_.push(matchArr.groups.condition)
    bodies_.push(matchArr.groups.body)
  }
  body = bodies[0]
  _.forEach(conditions_, (cond, i) => {
    cond = f.encoderString(cond)
    body = _.replace(body, conditions_[0], `${conditions[0]} && ${_.includes(cond, `||`) ? ('(' + cond + ')') : cond}`)
  })
  f.fast.hasPerfectMatch = true
  f.input.inputString(f.decoderString(body))
}
