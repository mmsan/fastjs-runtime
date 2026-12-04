// xml: 多行 ⇌ 单行
// @id 6A5ypQ7kM2BnzyFMgX92wp

export const getCmds = ({isForCode, text}) => {
  if (isForCode) return
  return f.mergeCmds(
    getCmdToMultiple(text),
    getCmdToOne(text)
  )
};

export const run = ({result,name}) => {
  if (name === f.tLong({"zh-CN":"整理","en":"Format","zh-TW":"整理","ja":"整形","es":"Formatear","de":"Formatieren","fr":"Mettre en forme", ko: "서식 지정"})) {

    result = _.get(getCmdToMultiple(result), `cmdsHigh.[0].result`)

  }
  f.input.inputString(result)
};

function getCmdToOne(text) {
  let isXml = _.startsWith(_.trimStart(text), '<')
  if (!isXml) return
  if (/[\u4e00-\u9fa5]/g.test(f.encoderString(text))) return

  let lines = text.split(/\n/g).filter(e => e !== '')
  lines.sort()
  if (lines && lines.length > 1) {
    let result = text.replace(/[\n\r]\s*/g, ' ')
    if (lines.length < 12) {
      return [
        {
          name: f.tLong({"zh-CN":"合并成一行","en":"Merge into one line","zh-TW":"合併成一行","ja":"1 行に結合","es":"Combinar en una línea","de":"In einer Zeile zusammenführen","fr":"Fusionner en une ligne", ko: "한 줄로 합치기"}),
          isDefault: true,
          result,
        },
        {
          name: f.tLong({"zh-CN":"整理","en":"Format","zh-TW":"整理","ja":"整形","es":"Formatear","de":"Formatieren","fr":"Mettre en forme", ko: "서식 지정"}),
          isDefault: true,
          result,
        }]
    } else {
      return [
        {
          name: f.tLong({"zh-CN":"整理","en":"Format","zh-TW":"整理","ja":"整形","es":"Formatear","de":"Formatieren","fr":"Mettre en forme", ko: "서식 지정"}),
          isDefault: true,
          result,
        }]
    }

  }
}

function getCmdToMultiple(text) {
  if (!/.*<.+( +.+=.+){2,}>.*/.test(text)) {
    return
  }

  // 引号处理
  text = text.replace(/(?<a>["']).+?\k<a>/g, (e) => {
    return `\uffff${f.encoder.encodeToken(e)}\uffff`
  })


  text = text.replace(/ *<[^ ]+?( +[^ ]+?(=[^ ]+?)?){2,}\/?\s*>/g, (e) => {
    let startSpace = ''
    let regex = / *(?=<)/g
    let matchArr
    while ((matchArr = regex.exec(e)) != null) {
      startSpace = matchArr[0]
      break
    }

    let r = e.replace(/\s+/g, ' ')
    if (startSpace.length > 0) {
      r = r.replace(' ', startSpace)
    }
    let end=_.first(e.match(/\/?\s*>/g))

    let lines = _.split(r.substr(0, r.length - end.length), /\s+/g)
    lines = _.compact(lines)
    let first = _.chain(lines).pullAt(0).first().value()

    lines.sort()
    r = first + ' ' + _.join(lines, ' ') + end

    return r.replace(/(?<! ) (?! )/g, '\n  ' + startSpace)
  })

  // 引号恢复
  text = text.replace(/\uffff.+?\uffff/g, (e) => {
    e = e.replace(/\uffff/g, '')
    return f.encoder.decodeToken(e) || e
  })

  let tip = ''
  let startSpace = text.match(/^ */g)[0]
  let hints = text.split('\n')
  for (let i = 0; i < hints.length; i++) {
    if (i < 3) {
      tip = tip + '\n' + hints[i]
    } else {
      tip = tip + `\n${startSpace}...`
      break
    }
  }
  return {
    cmds: [],
    cmdsHigh: [{
      name: ` ➞ ${f.tLong({"zh-CN":"多行","en":"Multiple lines","zh-TW":"多行","ja":"複数行","es":"Varias líneas","de":"Mehrere Zeilen","fr":"Plusieurs lignes", ko: "여러 줄"})}`,
      tip,
      result: text
    }],
    cmdsLow: [],
  }
}
