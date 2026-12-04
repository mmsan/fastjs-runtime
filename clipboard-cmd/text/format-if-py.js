// if 语句整理  多行 ⇌ 单行
/*

if(has) :
    return      ➞     if(has) return


if(f.has1 and f.has2 and f.has3): return
   └────────────────────────┴──  ➞ 多行    if(f.has1 and \
                                              f.has2 and \
                                              f.has3): return

 */
// @id 5MkWt5ZFQ5GOypFFyu2rzD



export const getCmds = ({isForCode, text, lines}) => {
  if(!f.isPy()) return
  if(_.size(lines) > 20) return

  // if  ➞ a line
  let text_ = toALine(text)
  if(text_) {
    f.fast.hasPerfectMatch = true
    f.input.inputString(text_)
    return
  }
  if(isForCode) return

  if(_.includes(text, `\n`)) return
  // xx && yy && zz ➞ 多行
  // xx || yy || zz ➞ 多行
  let t = f.encoderString(text)
  let ands = _.split(t, /(?<=\S)\s* and \s*(?=\S)/g)
  if(_.size(ands) > 1 && !(_.some(ands, (and, k) => _.includes(and, ` or `)))) {
    f.fast.hasPerfectMatch = true
    f.input.inputString(f.decoderString(_.join(ands, ' and \\\n')))
    return
  }


  let ors = _.split(t, /(?<=\S)\s* or \s*(?=\S)/g)
  if(_.size(ors) > 1 && !(_.some(ors, (and, k) => _.includes(and, ` and `)))) {
    if(_.size(ors) > 2) {
      f.fast.hasPerfectMatch = true
      f.input.inputString(f.decoderString(_.join(ors, ' or \\\n')))
      return
    }
  }
};

export const run = async ({}) => {
};

export function toALine(text) {
  let canALine = /(?<=(\r?\n|^))(?<spaces> *)(if|elif|else|for)\b.*?:(?<body>(\r?\n)+\k<spaces> {4}(?<r>(return\b.*|\S.*)))\s*(\r?\n(?!\k<spaces> {4}.*\S)|$)/g
  if(canALine.test(text)) {
    let has = false
    text = _.replace(text, canALine, (v, ...o) => {
      if(_.size(v) > 150) return v

      let r = ' ' + _.last(o).r.replaceAll('$', '_-_dollar__')
      has = _.includes(f.encoderStringQuotation(r), ':')
      return v.replace(_.last(o).body, r)
    })

    if(has) return

    text = _.replace(text, /(\r?\n){2,}$/g, '$1')
    text = _.replace(text, /_-_dollar__/g, '$')
    return text
  }
}
