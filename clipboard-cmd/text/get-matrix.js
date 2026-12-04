// 数组 ➞ mathJax 矩阵
// @id 3b2Yyk17hFACmVBjNXo6Bo

export const getCmds = ({isForCode, text}) => {
  if (isForCode) return
  if (!(_.includes(text, '[') && _.includes(text, ']'))) return
  let arrStr


  if (!arrStr && _.includes(text, '[[')) {
    arrStr = text.substring(text.indexOf('[['), text.lastIndexOf(']]') + 2)
    arrStr = _.replace(arrStr, /[\[\]]/g, '')
    arrStr = _.replace(arrStr, /\s*\r?\n\s*/g, '\n')
    arrStr = _.replace(arrStr, / {2,}/g, ' ')
    arrStr = _.replace(arrStr, /,/g, '')
    arrStr = _.replace(arrStr, /\.(?!\d)/g, '')
  }


  if (arrStr) {
    return {
      cmdsHigh: [{
        name: `${f.tLong({"zh-CN":"获取矩阵","en":"Get matrix","zh-TW":"取得矩陣","ja":"行列を取得","es":"Obtener matriz","de":"Matrix abrufen","fr":"Obtenir une matrice", ko: "행렬 가져오기"})} mathJax`,
        arrStr: _.replace(_.replace(arrStr, / /g, ' & '), /\n/g, ' \\\\\n'),
      },{
        name: f.tLong({"zh-CN":"获取矩阵","en":"Get matrix","zh-TW":"取得矩陣","ja":"行列を取得","es":"Obtener matriz","de":"Matrix abrufen","fr":"Obtenir une matrice", ko: "행렬 가져오기"}),
        arrStr,
      }],
      cmds: [],
      cmdsLow: []
    }
  }


};

export const run = async ({arrStr}) => {
  f.copyText(arrStr)
};


