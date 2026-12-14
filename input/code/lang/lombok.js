// >> idea64
// >>> .*\.java.*
// @id 3FtuBn6sCIwlqUfZFuNgGB
export function main ({child, argStr}) {
  let {lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)

  let annotation = _.split(child, /\s+/g, 1)

  function input () {
    // language=JavaScript
    f.inputCode(`
      ${argStr.trimEnd()} ${annotation}
    `)
  }

  switch (child) {
    case '@Data':
    // >>> .*Entity\.java.*
    case '@Setter':
    // >>> .*Entity\.java.*
    case '@Getter':
    // >>> .*Entity\.java.*
    case '@NoArgsConstructor':
    // >>> .*Entity\.java.*
    case '@AllArgsConstructor':
    // >>> .*Entity\.java.*
    case '@Builder':
      // >>> .*Entity\.java.*
      input()
      break
    case 'gs':
      // >>> .*Entity\.java.*
      // language=JavaScript
      f.inputCode(`
        ${argStr.trimEnd()} @Getter @Setter
      `)
      break
    case '@Slf4j 日志':
    case '@SneakyThrows 显示抛出':
    case '@Cleanup 释放':

    case '@Synchronized 同步':
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        synchronized (${lastExpression}) {
          ${f.end}
        }
      `)
      break
    case '@NonNull':
    case '@NotNull':
      // language=JavaScript
      f.inputCode(`
        ${_.includes(argStr, '(') ? argStr : (argStr.trimEnd() + ' ')}@NonNull
      `)
      // language=HTML
      f.input.script(`
        space
      `)
      break

    case '@Accessors':
      // language=HTML
      f.inputCode(`
        @Accessors(fluent = true, chain = true)
      `)
      break

    default:
      break

  }

}


