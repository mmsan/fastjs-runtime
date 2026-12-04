
// @id 0FesQagjssAVqg35rJ7L8v
export const getCmds = ({isForCode, text}) => {
  if (isForCode) return
  let size = _.size(text)
  if (size>100) return
  if (size<3) return
  if (/[,.;:\[\](){}]/g.test(text)) {
    return
  }
  text = _.trim(text)
  let to = _.chain(_.toArray(text)).reverse().join('').value()

  return {
    cmds: [{
      name: `${f.tLong({"zh-CN":"反转","en":"Reverse","zh-TW":"反轉","ja":"逆順にする","es":"Invertir","de":"Umkehren","fr":"Inverser", ko: "순서 뒤집기"})} ➞ ${_.truncate(to, {length: 13})}`,
      to,
    }],
    cmdsLow: []
  }

};

export const run = async ({to}) => {
  // language=HTML
  f.input.inputString(to)
};


