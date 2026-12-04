// py terminal: 去除前缀 >>>|....
// @id 3XqxQFAmCBFNndX3YsvDHg

export const getCmds = ({isForCode, text}) => {
  if (isForCode) return

  if (/(In \[\d+]:|>>>\s)/g.test(text)) {
    return {
      cmdsHigh: [{name: `copy ${f.tLong({"zh-CN":"去除前缀","en":"Remove prefix","zh-TW":"移除前綴","ja":"接頭辞を削除","es":"Quitar prefijo","de":"Präfix entfernen","fr":"Supprimer le préfixe", ko: "접두사 제거"})} >>>|....`, text}],
      cmds: [],
      cmdsLow: []
    }
  }


};

export const run = ({text, lines}) => {
  let isJupyter = /In \[\d+]/g.test(text)
  if (isJupyter) {
    lines = _.map(lines, (line, k) => {
      let has
      line = _.replace(line, /(In \[\d+]:\s| *\.{3,}:\s)/g, e => {
        has = true
        return ''
      })

      if (/^[a-zA-Z$_][a-zA-Z$\d_]*$/g.test(line)) {
        return
      }
      if (has) {
        return line
      }
    })

    lines = _.compact(lines)
    text = _.join(lines, '\n')
  } else {
    text = _.replace(text, />>>\s/g, '')
    text = _.replace(text, /\.\.\.\s/g, '')
  }

  f.copyText(text, true)
};

