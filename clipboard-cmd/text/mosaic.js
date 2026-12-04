// 马赛克
// @id 5fwMaeceH4qDLc0bdeZBQc

export const getCmds = ({isForCode,lines, text}) => {
  if(isForCode || _.size(lines)>1) return


  if(text.match(/\d+.*\d+/g)) {

    let value = text.replace(/\d/g, '1')
    return {
      cmdsHigh: [],
      cmds: [],
      cmdsLow: [{name: `${f.tLong({"zh-CN":"马赛克","en":"Mosaic","zh-TW":"馬賽克","ja":"モザイク","es":"Mosaico","de":"Mosaik","fr":"Mosaïque", ko: "모자이크"})} ${text} ➞ ${value}`, value}]
    }
  }

  if(text.match(/[a-z]+.*[a-z]+/g)) {

    let value = text.replace(/[a-z]/g, 'x')
    return {
      cmdsHigh: [],
      cmds: [],
      cmdsLow: [{name: `${f.tLong({"zh-CN":"马赛克","en":"Mosaic","zh-TW":"馬賽克","ja":"モザイク","es":"Mosaico","de":"Mosaik","fr":"Mosaïque", ko: "모자이크"})} ${text} ➞ ${value}`, value}]
    }
  }
};

export const run = ({value}) => {
  f.input.inputString(value)
};
