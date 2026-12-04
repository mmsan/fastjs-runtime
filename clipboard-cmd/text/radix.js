// 进制转换
// @id 5MZWz76U6NhhVlO7JC5sqn

export const getCmds = ({isForCode, text}) => {
  if (isForCode) return
  text = _.toLower(_.trim(text))
  if (!/^(0b[01]+|0x[0-9a-f]+|[0-9a-f]+)$/.test(text)) return

  let isBin = /^(0b)?[01]{4,}$/g.test(text)
  if(!isBin && (text.length > 20 || _.size(text) < 2)) return

  let radix = 10
  if(_.startsWith(text, '0x') || /[a-e]/g.test(text)) {
    radix = 16
  } else if(isBin || _.startsWith(text, '0b')) {
    radix = 2
  }


  const digits = _.replace(text, /^0[bx]/, '')
  let value = parseInt(digits, radix)
  let cmdsHigh = []
  switch(radix) {
    case 2:
      cmdsHigh.push({name: `0b${digits} ➞ ${value}`, value})
      if(_.startsWith(text, '0b') || text.length > 8) {
        break
      }
    case 10:
      value = parseInt(text, 10)
      let v2 = value.toString(2)
      let v16 = value.toString(16)
      cmdsHigh.push({name: `${text} ➞ 0b${v2}`, v2},
        {name: `${text} ➞ 0x${v16}`, v16},)
      break
    case 16:
      cmdsHigh.push({name: `0x${digits} ➞ ${value}`, value})
      break
    default:
      break
  }


  return {
    cmdsHigh
  }


};

export const run = ({value}) => {
  f.input.inputString(value)
};

