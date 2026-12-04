// if 语句整理  多行 ⇌ 单行
/*

if(has) {
  return      ➞     if(has) return
}


if(f.has1 && f.has2 && f.has3) return
   └────────────────────────┴──  ➞ 多行    if(f.has1 &&
                                              f.has2 &&
                                              f.has3) return

 */
// @id 6Qw6jMXNigjDZPfd4z3iLO

export const getCmds = ({isForCode, text,lines}) => {
  if (_.size(lines)>20) return
  
  // if  ➞ a line
  let text_ = toALine(text)
  if (text_) {
    f.fast.hasPerfectMatch = true

    f.pasteWithoutPosition(text_)
    return
  }
  if (isForCode) return
  
  if (_.includes(text, `\n`)) return
  // xx && yy && zz ➞ 多行
  // xx || yy || zz ➞ 多行
  let t = f.encoderString(text)

  let ands = _.split(t, /(?<=\S)\s*&&\s*(?=\S)/g)
  if (_.size(ands) > 1 && !(_.some(ands, (and, k) => _.includes(and, `||`)))) {
    f.addRun({
      name: f.tLong({"zh-CN":"&& ➞ 多行","en":"&& ➞ Multiple lines","zh-TW":"&& ➞ 多行","ja":"&& ➞ 複数行","es":"&& ➞ Varias líneas","de":"&& ➞ Mehrere Zeilen","fr":"&& ➞ Plusieurs lignes", ko: "&& ➞ 여러 줄"}),
      isDefault: true,
      run: () => {
        f.input.inputString(f.decoderString(_.join(ands, ' &&\n')))
      }
    })
    return
  }


  let ors = _.split(t, /(?<=\S)\s*\|\|\s*(?=\S)/g)
  if (_.size(ors) > 1 && !(_.some(ors, (and, k) => _.includes(and, `&&`)))) {
    if(_.size(ors)>2) {
      f.addRun({
        name: f.tLong({"zh-CN":"|| ➞ 多行","en":"|| ➞ Multiple lines","zh-TW":"|| ➞ 多行","ja":"|| ➞ 複数行","es":"|| ➞ Varias líneas","de":"|| ➞ Mehrere Zeilen","fr":"|| ➞ Plusieurs lignes", ko: "|| ➞ 여러 줄"}),
        isDefault: true,
        run: () => {
          f.input.inputString(f.decoderString(_.join(ors, ' ||\n')))
        }
      })
      return
    }
  }
};

export const run = async ({}) => {
};


export function toALine(text) {
  let canALine = /(?<=(\r?\n|^))(?<spaces> *)if\b.+?(?<body>\s*\{\s*(?<r>(return\b.*|\S.*))\r?\n\k<spaces>})\s*(\r?\n|$)/g
  if (canALine.test(text)) {
    text = _.replace(text, canALine, (v, ...o) => {
      if (_.size(v)>150) return v
      
      return _.replace(v, _.last(o).body, ' '+_.trimStart(_.last(o).r))
    })
    text = _.replace(text, /(\r?\n){2,}$/g, '$1')
    return text
  }
}
