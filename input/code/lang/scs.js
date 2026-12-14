///  ↑↑↑↑
// @id 5RuPcSeH9EBAd30v9dc83Z
// >>> .*\.scs\b.*
export function main ({argStr, child}) {

  let re

  switch (child) {
    case '0':
    case '1':
    case '2':
    case '3':
    case '4':
    case '5':
    case '6':
    case '7':
    case '8':
    case '9':
    case '10':
    case '11':
    case '12':
    case '13':
    case '14':
    case '15':
    case '16':
    case '17':
    case '18':
    case '19':
    case '20':
    case '21':
    case '22':
    case '23':
    case '24':
    case '25':
    case '26':
    case '27':
    case '28':
    case '29':
      // language=HTML
      f.inputCode(f.argText + `
        {${f.funName}?${f.searchArgStr||f.end}}
      `)
      break
    case '参数':
      f.inputCode(f.argText + `
        <>
      `)
      break
    case '有参数':
      f.inputCode(f.argText + `
        {?${f.end}}
      `)
      break
    case '无参数':
      f.inputCode(f.argText + `
        {!?${f.end}}
      `)
      break
    case 'e else':
      f.inputCode(f.argText + `
        {!${f.searchArgStr||f.end}}
      `)
      break
    case 'r return':
      f.inputCode(f.argText + `
        return
      `)
      break

    default:
      break
  }

  re && f.input.inputString(argStr + re)
}



