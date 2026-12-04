// a,b,c,d ➞ json|yml array
// @id 0QMe8WVD159vxRWOeyYmAE
const separator = /,|;|\||，|、|\n/

export const getCmds = ({isForCode, text}) => {
  if (isForCode) return

  if (text.includes(':') || text.includes('=')) return

  let json
  try {
    json = JSON.parse(text)
  } catch (e) {

  }

  if (!json && text) {

    // text = text.replace(/\r/g, '')
    let text_ = text.replace(/\s*\n\s*/g, '')
    let ss = text_.split(separator)

    if (ss.length === 1) {
      ss = text.split(separator)
    }

    if (ss.length >= 3) {

      let ss_ = []

      for (let e of ss) {
        if (e.length > 30) {
          return
        }
        let e_ = e
        for (let i = 0; i < 3; i++) {
          e_ = f.util.unQuotes(e_)
          e_ = e_.trim()
        }
        if (e_) { ss_.push(e_) }
      }

      if (ss_.length <= 0) { return }

      let results = []


      results.push({name: ` ➞  yaml array ➞ ${f.tLong({"zh-CN":"剪切板","en":"Clipboard","zh-TW":"剪貼簿","ja":"クリップボード","es":"Portapapeles","de":"Zwischenablage","fr":"Presse-papiers", ko: "클립보드"})}`, out: f.yml.stringify(ss_)})
      results.push({name: ` ➞  json array ➞ ${f.tLong({"zh-CN":"剪切板","en":"Clipboard","zh-TW":"剪貼簿","ja":"クリップボード","es":"Portapapeles","de":"Zwischenablage","fr":"Presse-papiers", ko: "클립보드"})}`, out: JSON.stringify(ss_)})
      results.push({name: ` ➞  array ➞ ${f.tLong({"zh-CN":"剪切板","en":"Clipboard","zh-TW":"剪貼簿","ja":"クリップボード","es":"Portapapeles","de":"Zwischenablage","fr":"Presse-papiers", ko: "클립보드"})}`, out: ss.toString()})
      return results
    }
  }

};

export const run = ({out}) => {
  let lines = out.split('\n')
  if (lines.every((e) => {
    return !e || e.startsWith('- ')
  })) {
    out = lines.map((ee) => {
      return '  ' + ee
    }).join('\n')
  }
  f.input.copy(out)
};




