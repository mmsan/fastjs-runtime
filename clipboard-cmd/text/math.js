// @id 1EcXXDmEPQwtCuEDuKrPN0
export const getCmds = ({isForCode, text}) => {
  let regex = /(\-)?\d+(\.\d+)?/g
  let arr = []
  let matchArr
  let accuracy = 0
  while ((matchArr = regex.exec(text)) != null) {

    let n = matchArr[0]
    let ss = _.split(n, /\./g)
    if (_.size(ss)===2) {
      let size = _.size(_.last(ss))
      if (size>accuracy) {
        accuracy = size
      }
    }

    arr.push(n)
  }

  if (_.size(arr)>=2) {
    return {
      cmds:[{
        name: f.tLong({"zh-CN":"批量 计算","en":"Calculate in batch","zh-TW":"批次計算","ja":"一括計算","es":"Calcular por lotes","de":"Stapelberechnung","fr":"Calculer par lots", ko: "일괄 계산"}),
        text,
        accuracy,
        canArgs:true,
        isDefault:_.size(arr)>2,
        tip:'+10'
      }]
    }
  }

};

export const run = async function ({text, args, accuracy}) {
  text = _.replace(text, /(\-)?\d+(\.\d+)?/g, (v) => {
    let n = eval(v + args)
    if (_.includes(n.toString(), '.')) {
      n = _.round(n, accuracy)
    }
    return n
  })

  await f.pasteWithoutPosition(text)
};

