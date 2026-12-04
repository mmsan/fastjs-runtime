/*
去除开头空格(保持缩进)

  if(a) {
    xx
  }

↓

if(a) {
  xx
}

*/
// @id 3ET2Hluk7ZVDHn5adG0x51

export const getCmds = ({isForCode, text}) => {
  if (isForCode) return
  if (!_.startsWith(text, '  ')) return
  if (!_.includes(text, '\n')) return

  let t = f.trimStartLines(text)
  if (text===t) return


  return {
    cmdsHigh:[{name:`${f.tLong({"zh-CN":"去除开头空格","en":"Remove leading spaces","zh-TW":"移除開頭空格","ja":"先頭のスペースを削除","es":"Quitar espacios iniciales","de":"Führende Leerzeichen entfernen","fr":"Supprimer les espaces initiaux", ko: "앞쪽 공백 제거"})} ➞ ${f.tLong({"zh-CN":"剪切板","en":"Clipboard","zh-TW":"剪貼簿","ja":"クリップボード","es":"Portapapeles","de":"Zwischenablage","fr":"Presse-papiers", ko: "클립보드"})}`, t}],
    cmds:[],
    cmdsLow:[]
  }
};

export const run = ({t}) => {
  f.copyText(t)
};
