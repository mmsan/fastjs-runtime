// >>> .*\.(vue|js|scss)
// @id 5ZL6mu0ffFBVVyQJp9k8lQ
export function main ({child, argStr}) {
  let {argStrTrim} = f.parseArgs(argStr)

  let funName = f.getFunName(child)
  switch (child) {
     case 'ifapp':
      // language=HTML
      f.inputCode(`
        /* #ifdef APP-PLUS */
        /* #endif */
      `)
      break
     case 'ifnotapp':
      // language=HTML
      f.inputCode(`
        /* #ifndef APP-PLUS */
        /* #endif */
      `)
      break

     case 'ifapp xml':
      // language=HTML
      f.inputCode(`
        <!-- #ifdef APP-PLUS -->
        <!-- #endif -->
      `)
      break
     case 'ifnotapp xml':
      // language=HTML
      f.inputCode(`
        <!-- #ifndef APP-PLUS -->
        <!-- #endif -->
      `)
      break

    case 'ifwx':
      // language=HTML
      f.inputCode(`
        // #ifdef MP-WEIXIN
        // #endif
      `)
      break
     case 'ifnotwx':
      // language=HTML
      f.inputCode(`
        // #ifndef MP-WEIXIN
        // #endif
      `)
      break

     case 'ifwx xml':
      // language=HTML
      f.inputCode(`
        <!--#ifdef MP-WEIXIN-->
        <!-- #endif -->
      `)
      break
     case 'ifnotwx xml':
      // language=HTML
      f.inputCode(`
        <!--#ifndef MP-WEIXIN-->
        <!-- #endif -->
      `)
      break
    default:
      break
  }

}


