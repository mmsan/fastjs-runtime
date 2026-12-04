// html 转义
// @id 6vrzZusQEoJfl5WAeTlPFD
const htmlCode={
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '\'': '&#39;',
  '"': '&quot;'
}

export const getCmds = ({isForCode, text}) => {
  if (isForCode) return
  if (_.keys(htmlCode).includes(text)) {
    let text_=_.escape(text)
      return {
        cmdsHigh: [{name: ` ➞ html ${f.tLong({"zh-CN":"转义","en":"Escape","zh-TW":"跳脫","ja":"エスケープ","es":"Escapar","de":"Maskieren","fr":"Échapper", ko: "이스케이프"})} ➞ ${text_}`, text_}],
        cmds: [],
        cmdsLow: []
      }
  }else if(_.values(htmlCode).includes(text)){
    let text_=_.unescape(text)
      return {
        cmdsHigh: [{name: ` ➞ html ${f.tLong({"zh-CN":"转义","en":"Escape","zh-TW":"跳脫","ja":"エスケープ","es":"Escapar","de":"Maskieren","fr":"Échapper", ko: "이스케이프"})} ➞ ${text_}`, text_}],
        cmds: [],
        cmdsLow: []
      }
  }
};

export const run = ({text_}) => {
  f.input.inputString(text_)
};
