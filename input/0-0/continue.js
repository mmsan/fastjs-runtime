/// c
// @id 1UQecbhTKzDv1PSGsToWQQ
// <<< (^|[{)}])\s*$
// catch
// continue

export async function main({argStr, child}) {
  switch(child) {
    case 'py':
      if(/}\s*$/g.test(argStr)) {
        f.inputCode(`
          ${_.trimEnd(argStr)} catch {
            ${f.end}
          }
        `)
        return
      }

      if(/}\)\s*$/g.test(argStr)) {
        // language=HTML
        f.inputCode(`
          ${_.trimEnd(argStr)}.catch(e => {
          ${f.end}
          })
        `)
        return
      }

      // language=HTML
      f.inputCode(f.endTrimmedArgText + (_.isEmpty(_.trim(f.endTrimmedArgText)) ? '' : ' ') + `
        continue
      `)
      break
    default:
      if(/(?<!.*[\p{L}\d]+.*)[)}]\s*$/gu.test(f.trimmedArgText)) {
        // language=text
        await f.inputSync(f.trimmedArgText + `
          ${f.keepSpace}
          continue${f.endSemicolon}
        `)
        break
      }
      // language=HTML
      f.inputCode(f.endTrimmedArgText + ' ' + `
        continue${f.endSemicolon}
      `)
      break


  }
}





