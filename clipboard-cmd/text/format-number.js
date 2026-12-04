// @id 3EwrOlLAbFmhwVBJzxrBhm
export const getCmds = ({isForCode, text, lines}) => {
  if (isForCode) return
  if (_.size(lines) !== 1 || isForCode) return

  // 100_000 ➞ 100000
  if(_.includes(text, '_') && /^-?(0|[1-9][0-9_]*)(\.\d+)?$/g.test(text)) {
    let r = _.replace(text, /_/g, '')
    f.addRun({
      name: ` ➞ ${r}`,
      isDefault: true,
      run: () => {
        f.paste(r)
      }
    })
    return
  }

  if(/^-?(0|[1-9]\d*)(\.\d+)?$/g.test(text)) {
    let result = formatNumber(text)
    if(result) {
      f.info(`\n${result}\n`, true)
      f.info(`\n${formatNumber3(text)}\n`, true)

      // 100000 ➞ 100_000
      f.runPy({
        pyName: 'ueval',
        pyMethod: 'eval_',
        args: `f'{${text}:_}'`,
      }, ({result}) => {
        if(result) {
          f.addRun({
              name: ` ➞ ${result}`,
              isDefault: true,
            run: () => {
              f.paste(result)
            }
          })
        }
      })


      // xxxxxxxxx ➞ xxx xxx xxx
      if(/^\s*\d{8,}\s*$/g.test(text)) {
        return {
          cmdsHigh: [{
          name: `${result} ${f.tLong({"zh-CN":"去空格","en":"Remove spaces","zh-TW":"移除空格","ja":"スペースを削除","es":"Quitar espacios","de":"Leerzeichen entfernen","fr":"Supprimer les espaces", ko: "공백 제거"})} ➞ ${f.tLong({"zh-CN":"剪切板","en":"Clipboard","zh-TW":"剪貼簿","ja":"クリップボード","es":"Portapapeles","de":"Zwischenablage","fr":"Presse-papiers", ko: "클립보드"})}`,
            what: 'copy',
            text2: result
          }],
          cmds: [],
          cmdsLow: []
        }
      }
    }
  }


  // xxx xxx xxx ➞ xxxxxxxxx
  if(/^[\d ]*(\d{4} ){2,}[\d ]*$/g.test(text)) {
    let nonSpace = text.replace(/ /g, '')
    return {
      cmdsHigh: [{
        name: `${nonSpace} ${f.tLong({"zh-CN":"去空格","en":"Remove spaces","zh-TW":"移除空格","ja":"スペースを削除","es":"Quitar espacios","de":"Leerzeichen entfernen","fr":"Supprimer les espaces", ko: "공백 제거"})} ➞ ${f.tLong({"zh-CN":"剪切板","en":"Clipboard","zh-TW":"剪貼簿","ja":"クリップボード","es":"Portapapeles","de":"Zwischenablage","fr":"Presse-papiers", ko: "클립보드"})}`,
        what: 'copy',
        text2: nonSpace
      }],
      cmds: [],
      cmdsLow: []
    }
  }
};

export const run = ({what, text2}) => {
  switch (what) {
    case 'copy':
      f.input.copy(text2)
      break;
    default:
      break;
  }
};



/**
 * 1231234 ➞ 123 1234
 * @param num
 * @returns {string}
 */
function formatNumber (val) {
  let v=val
  if (!v) { return '' }
  v=v.toString()

  if (v.match(/[^\d.]/g) || v.length<5) { return '' }
  let intV=v
  let floatV=''

  if (v.includes('.')) {
    intV=v.substr(0,v.indexOf('.'))
    floatV=v.substr(v.indexOf('.'))
  }

  let intVReverse=intV.split('').reverse().join('')
  intVReverse =intVReverse
  .replace(/(\s)/g,'')
  .replace(/(\d{4})/g,'$1 ')
  .replace(/\s*$/,'')
  if (!(intVReverse.includes(' '))) {
    return ''
  }
  intV=intVReverse.split('').reverse().join('')

  return intV+floatV
}

/**
 * 1231234 ➞ 1 231 234
 * @param num
 * @returns {string}
 */
function formatNumber3 (val) {
  let v=val
  if (!v) { return '' }
  v=v.toString()

  if (v.match(/[^\d.]/g) || v.length<5) { return '' }
  let intV=v
  let floatV=''

  if (v.includes('.')) {
    intV=v.substr(0,v.indexOf('.'))
    floatV=v.substr(v.indexOf('.'))
  }

  let intVReverse=intV.split('').reverse().join('')
  intVReverse =intVReverse
  .replace(/(\s)/g,'')
  .replace(/(\d{3})/g,'$1 ')
  .replace(/\s*$/,'')
  if (!(intVReverse.includes(' '))) {
    return ''
  }
  intV=intVReverse.split('').reverse().join('')

  return intV+floatV
}
