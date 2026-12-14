// break
// @id 2OHErKoFON2sRyxpBsVWsw
export async function main({argStr, child}) {
  switch(child) {
    case 'b':
      if(/(?<!.*[\p{L}\d]+.*)[)}]\s*$/gu.test(f.trimmedArgText)) {
        // language=text
        await f.inputSync(f.trimmedArgText + `
          ${f.keepSpace}
          break${f.endSemicolon}
        `)
        break
      }
      // language=HTML
      f.inputCode(f.endTrimmedArgText + (_.endsWith(f.endTrimmedArgText, ' ') ? '' : ' ') + `
        break${f.endSemicolon}
      `)
      break
  }
}




