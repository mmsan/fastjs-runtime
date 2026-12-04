// xx ➞ xx [copy](@copy xx)
// @id 7VBLgyAusdnMyIYWDCT80q

export const getCmds = ({isForCode, text}) => {
  if(isForCode) return
  if(_.includes(text, '\n')) return
  if(_.size(text) > 200) return
  if(!/\.(md|js|cs)\b/g.test(f.fast.currentWindow.title)) return


  return {
    cmdsLow: [
      {name: `➞ md ${f.tLong({"zh-CN":"可复制","en":"Copyable","zh-TW":"可複製","ja":"コピー可能","es":"Copiable","de":"Kopierbar","fr":"Copiable", ko: "복사 가능"})}`, text, type:'copy'},
      {name: `➞ md ${f.tLong({"zh-CN":"命令链接","en":"Command link","zh-TW":"命令連結","ja":"コマンドリンク","es":"Enlace de comando","de":"Befehlslink","fr":"Lien de commande", ko: "명령 링크"})}`, text, type:'cmd'},
      {name: `➞ md ${f.tLong({"zh-CN":"超链接","en":"Hyperlink","zh-TW":"超連結","ja":"ハイパーリンク","es":"Hipervínculo","de":"Hyperlink","fr":"Lien hypertexte", ko: "하이퍼링크"})}`, text, type:'url'},
      {name: `➞ md ${f.tLong({"zh-CN":"图片","en":"Image","zh-TW":"圖片","ja":"画像","es":"Imagen","de":"Bild","fr":"Image", ko: "이미지"})}`, text, type:'image'},
    ]
  }
};

export const run = async ({text, type}) => {
  switch (type) {
    case 'copy':
      await f.paste(`${text} ${await f.copyUi(text)}`)
      break
    case 'cmd':
      await f.paste(`[${text}](@${text})`)
      break
    case 'url':
      await f.paste(`[${text}](${text})`)
      break
    case 'image':
      await f.paste(`![](${text}) `)
      break
    default:
      break
  }
};
