// break
// @id 2OHErKoFON2sRyxpBsVWsw
export async function main({argStr, child}) {
  switch(child) {
    case 'b':
      if(/(?<!.*[\p{L}\d]+.*)[)}]\s*$/gu.test(f.argStrTrim)) {
        // language=text
        await f.inputSync(f.argStrTrim + `
          ${f.keepSpace}
          break${f.endSemicolon}
        `)
        break
      }
      // language=HTML
      f.inputCode(f.argStrTrimEnd + (_.endsWith(f.argStrTrimEnd, ' ') ? '' : ' ') + `
        break${f.endSemicolon}
      `)
      break
  }
}




