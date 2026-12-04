// /.*/g ➞ new RegExp(`.*`, 'g')
// @id 1CtEvhsQF3QBxgn38QXySz

export const getCmds = async ({isForCode, text, lines}) => {
  if(_.size(lines) > 1) {
    return
  }
  if(!f.isJs()) return
  if(!/^\s*\//g.test(text) || /\r?\n.*\r?\n.*\r?\n/g.test(text)) {
    return
  }
  let has = false
  text = _.replace(text, /(?<=\s*)\/.*?(?<!\\)\/(?<mode>[guim]*)(?=(.*[)\.]|$))/g, (v, mode) => {
    has = true
    v = v.substring(1)
    v = _.replace(v, /\/[guim]*$/g, '')
    v = _.replace(v, /\\/g, '\\\\')
    return `new RegExp(\`${v}[[${f.tLong({"zh-CN": "拼接需正则转义", "en": "Escape concatenated text for regex", "zh-TW": "串接時需正則跳脫", "ja": "連結する文字列を正規表現用にエスケープ", "es": "Escape el texto concatenado para regex", "de": "Angehängten Text für Regex maskieren", "fr": "Échapper le texte concaténé pour regex", ko: "연결할 텍스트를 정규식용으로 이스케이프"})}]]\`, '${mode}')`
  })


  if(has) {
    f.fast.hasPerfectMatch = true
    f.input.inputString(text)
  }
};
