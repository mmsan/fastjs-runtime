// @id 3EWPC9w2qgYaNeH01JwuuQ
export async function main({id, data, context}) {
  if(!data) return

  let t
  if(_.startsWith(data, '__cb')) {
    let ss = _.split(data, /\s+/g)
    let cb = ss.shift()
    t = await f.__copyCbs?.[cb]?.(...ss)
  }
  let text = t || (await f.db.hget('temp', data)) || data

  if(/^\*\*\S{20,}$/g.test(text)) {
    text = f.encoder.decode(text)
  }
  f.copyText(text)
  f.showToast(f.tLong({en: "Copied", "zh-CN": "已复制", "zh-TW": "已複製", es: "Copiado", ja: "コピーしました", de: "Kopiert", fr: "Copié", ko: "복사됨"}), false)
}


