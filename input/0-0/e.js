/// e - null9 if10 .相等
// @id 4igBSJdLEibFgqA44IbVaQ
// a.e b ➞ a == b
// a.e b ] ➞ a != b
// a.e  b ➞ a == 'b'
export async function main({argStr, child}) {
  let isNotEq = f.isEndSpace
  let hasIf = f.has10 || /\bif\b/g.test(f.searchArgStr)
  let hasIfEl = /\bifel\b/g.test(f.searchArgStr)
  let other = _.trim(_.replace(f.searchArgStr, /\s*\bif(el)?\b/g, ''))

  if(other) {
    if(/[\u4e00-\u9fa5]+/g.test(other) || other.includes(' ') || _.startsWith(f.searchArgStr, ' ')) {
      other = f.quoteChar + other + f.quoteChar
    }
  } else {
    other = f.n1
  }

  let searchTrim = _.trim(f.searchArgStr)

  if(f.isJs() && searchTrim === 'u') {
    other = 'undefined'
  }
  if(f.has9 || searchTrim === 'n') {
    other = f.isPy() ? 'None' : 'null'

    if(f.isC()) other = 'NULL'
  } else if(searchTrim === 't' || searchTrim === 'true') {
    other = f.isPy() ? 'True' : 'true'
  } else if(searchTrim === 'f' || searchTrim === 'false') {
    other = f.isPy() ? 'False' : 'false'
  }


  let isEndBlock = /^\s*}\s*$/g.test(argStr)
  switch(child) {
    case 'py':
      if(hasIf) {
        f.inputCode(f.surplusNoLastExpression + `
          if ${f.lastExpression} ${isNotEq ? '!=' : '=='} ${other || f.n1}:
              ${f.end}
        `)
        return
      }

      if(hasIfEl) {
        f.inputCode(f.surplusNoLastExpression + `
          if ${f.lastExpression} ${isNotEq ? '!=' : '=='} ${other || f.n1}:
              ${f.n2}
          else:
              ${f.end}
        `)
        return
      }


      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${f.lastExpression} ${isNotEq ? '!=' : '=='} ${other || f.end}
      `)
      break

    case 'js':
      if(!isEndBlock) {
        if(hasIf) {
          f.inputCode(f.surplusNoLastExpression + `
            if (${f.lastExpression} ${isNotEq ? '!==' : '==='} ${other || f.n1}) {
              ${f.end}
            }
          `)
          return
        }

        if(hasIfEl) {
          f.inputCode(f.surplusNoLastExpression + `
          if (${f.lastExpression} ${isNotEq ? '!==' : '==='} ${other || f.n1}) {
            ${f.n2}
          } else {
            ${f.end}
          }
        `)
          return
        }

        // language=HTML
        f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression} ${isNotEq ? '!==' : '==='} ${other || '_'}
        `)
        if(!other) {
          await f.back()
        }
        break
      }
    default:

      // }.e ➞ } else {
      if(isEndBlock) {
        // }`.e ` **\n** if //...// ➞ } else if //...//
        if(f.isEndSpace) {
          // language=text
          await f.inputSync(f.surplusNoLastExpression + `
            else
          `)
          await f.sleep(200)
          // language=HTML
          await f.scriptSync(`
            esc
          `)
          break
        }


        let countLinesIn = _.first(f.search.match(/\d+$/g))
        if(!_.isNil(countLinesIn)) {
          countLinesIn = parseInt(countLinesIn)
          f.afterPosition = async () => {
            await f.moveLinesIntoBlock(countLinesIn, 2)
          }
        }


        f.inputCode(f.argStrTrimEnd + ' ' + `
          else {
            ${f.end}
          }
        `)

        return
      }


      this.condition = `${f.lastExpression} ${isNotEq ? '!=' : '=='} ${other || f.n1}`

      // java str
      if(other && f.isJava() && !f.has9 && !['null'].includes(other)) {
        this.condition = `${f.isEndSpace && '!'}Objects.equals(${f.lastExpression}, ${other})`
      }


      if(hasIf) {
        f.inputCode(f.surplusNoLastExpression + `
          if (${this.condition}){
            ${f.end}
          }
        `)
        return
      }

      if(hasIfEl) {
        f.inputCode(f.surplusNoLastExpression + `
          if (${this.condition}) {
            ${f.n2}
          } else {
            ${f.end}
          }
        `)
        return
      }

      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${this.condition}
      `)
      break
  }

}



