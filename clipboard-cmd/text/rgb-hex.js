// rgb ⇄ bgr
// @id 2KGYAq3RPWiRN08U4yoBsI

export const getCmds = ({isForCode, text}) => {
  if (isForCode) return

  let rgb=text.match(/\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*/g)

  if (rgb && rgb[0]) {
    rgb=rgb[0].replace(/\s/g, '')
    let rgbs=_.split(rgb, ',')

    let hex=f.colorHex(`rgb(${rgb})`)

    if (hex && hex !== rgb && _.some(rgbs, (rgb, k) => _.size(rgb)>1)) {
      f.info(`
        rgb(${rgb}) ➞ ${hex}
      `)

      return {
        cmdsHigh: [{
          name: `rgb ⇄ bgr`,
          type: 'replace',
          text: _.chain(rgbs).reverse().join(', ').value(),
        }],
        cmds: [],
        cmdsLow: []
      }
    }
  }else{

    let hex=text.match(/^\s*#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})\s*$/g)

    if (hex && hex[0]) {
      hex=hex[0].replace('#','')
      let rgb = f.colorRgb('#' + hex)
      let rgbs = _.split(_.replace(rgb, /(rgb|\(|\))/gi, ''), /\s*,\s*/g)
      let [r, g, b] = rgbs
      let bgrs=[b, g, r]

      rgb = _.join(rgbs, ', ')
      bgr = _.join(bgrs, ', ')


      f.info(`
        #${hex} ➞ ${rgb}
      `)

      return {
        cmdsHigh: [{
          name: `rgb: ${rgb} ➞ ${f.tLong({"zh-CN":"剪切板","en":"Clipboard","zh-TW":"剪貼簿","ja":"クリップボード","es":"Portapapeles","de":"Zwischenablage","fr":"Presse-papiers", ko: "클립보드"})}`,
          text: rgb,
        }, {
          name: `bgr: ${bgr} ➞ ${f.tLong({"zh-CN":"剪切板","en":"Clipboard","zh-TW":"剪貼簿","ja":"クリップボード","es":"Portapapeles","de":"Zwischenablage","fr":"Presse-papiers", ko: "클립보드"})}`,
          text: bgr,
        }],
        cmds: [],
        cmdsLow: []
      }

    }
  }

};

export const run = ({text, type}) => {
  switch (type) {
    case 'replace':
      // language=HTML
      f.inputCode(`
        ${text}
      `)
      break;
    case 'copy':
    default:
      f.copyText(text)
      break;
  }
};

