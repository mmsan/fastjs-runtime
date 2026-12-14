/// r
// @id 2Cn1IgIG9eQq0cqqEZgyXj
export async function main({argStr, child, search}) {
  let {argStrTrim, beginSpaceStr, lastExpression, surplusNoLastExpression, args, surplusNoArgs} = f.parseArgs(argStr)


  switch(child) {
    case 'r':
      if(!_.isEmpty(_.trim(f.argStrEnd))) f.endSemicolon = ''
      let result = argStrTrim

      if(f.argStrEncode.includes('{')) {
        result = f.lastExpression
        beginSpaceStr = f.beforeLastExpression
      }


      if(/^\s*(t|f)$/g.test(result)) {
        result = f.boolStr2FBool(result)
      } else if(/^\s*n$/g.test(result)) {
        result = f.nullStr2Null(result)
      }
      if(_.endsWith(f.trimmedArgText, ';')) {
        f.endSemicolon = ''
      }
      result = `${result}${f.endSemicolon}`

      if(/^\s*if\b/g.test(result)) {
        // language=HTML
        f.inputCode(beginSpaceStr + `
          ${_.replace(result, /;$/g, '')} return${f.endSemicolon}
        `)
        return
      }

      if(_.trim(result, ' ;')) {
        result = ' ' + result
      }
      if(_.isEmpty(result) && !_.startsWith(f.argStrEnd, ' ')) {
        result = ' '
      }


      // v = b.r ➞ return b
      let r = f.encodeString(result)
      let has
      r = _.replace(r, /.*(?<![!=><])=(?![=>])\s*/g, v => {
        has = true
        return ''
      })
      if(has) {
        // language=HTML
        f.inputCode(beginSpaceStr + `
          return ${f.decodeString(r)}${f.keepSpace}
        `)
        break
      }


      // language=HTML
      f.inputCode(beginSpaceStr + `
        return${result}${f.keepSpace}
      `)
      return
  }
}




