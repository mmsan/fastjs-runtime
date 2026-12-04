// >> idea64
// >>> .*\.java
// @id 73jTD2gSdKC62t2pcomqtK
export function main ({child, argStr}) {

  let re
  let te
  let end = '[' + '[end]]'
  let funName = _.first(_.split(child, /\s+/))
  switch (child) {
    case 'selectList':
    case 'selectOne':
      // language=HTML
      f.inputCode(argStr+`
        .${funName}(
          new EntityWrapper<${f.n1}>()
            .eq("${f.n2}",${f.end})
        );
      `)
      break
    case 'synchronized 同步':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression+`
        Subject subject = ThreadContext.getSubject();
        synchronized (${f.lastExpression}) {
          ThreadContext.bind(subject);
          ${f.end}
        }
      `)
      break
    case 'inputCode js':
      // language=JavaScript
      f.inputCode(argStr + `
        // language=JavaScript
        f.inputCode(\`
          ${end}
        \`)
      `)
      break
    default:
      break
  }

  re && f.input.inputString(argStr + re.trim())
  te && f.inputCode(te)
}


