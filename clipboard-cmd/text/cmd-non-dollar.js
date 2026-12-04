// @id 6TOIfW26ATB5mq8yOAzjgQ
export const getCmds = ({isForCode, text}) => {

  let isCmdstr = true
  let lines = text.split('\n')
  for (let e of lines) {
    if (!(e.match(/^\s*\$\s+/) || e.match(/^\s*$/))) {
      isCmdstr = false
    }
  }

  if (!isCmdstr) { return }

  let value = ''

  for (let e of lines) {
    value += e.replace(/^\s*\$\s+/, '') + '\n'
  }

  return {
    cmdsHigh:[{name: f.tLong({"zh-CN":"删除开头的 $ ➞ 剪切板","en":"Remove leading $ ➞ Clipboard","zh-TW":"移除開頭的 $ ➞ 剪貼簿","ja":"先頭の $ を削除 ➞ クリップボード","es":"Quitar $ inicial ➞ Portapapeles","de":"Führendes $ entfernen ➞ Zwischenablage","fr":"Supprimer le $ initial ➞ Presse-papiers", ko: "앞의 $ 제거 ➞ 클립보드"}), value, isDefault: true,}],
    cmds:[],
    cmdsLow:[]
  }


};

export const run = ({value}) => {
  f.input.copy(value)
};
