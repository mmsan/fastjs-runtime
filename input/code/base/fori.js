/// fori forj1 fork3 - right28 数组29 字符串29
// @id 1Hre4X5gJGtSnrGEKye1ZB
// << ^\s*\d+$
// 8.fori ➞ for(var i = 0; i < **8**; i++)
// ls.fori ➞ for(var i = 0, n = **len(ls)**; i < n; i++)
// n.forn ➞ for(var i = 0; i < **n**; i++)


export async function main({argStr, child}) {
  let {beginSpaceStr, argStrTrim, lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)
  
  let len
  this.i = 'i'
  this.n = 'n'
  if(f.has1) {
    this.i = 'j'
    this.n = 'm'
  } else if(f.has3) {
    this.i = 'k'
    this.n = 'l'
  }
  
  let isCount = /(^\d+$|\b(len(gth)?|count)\b)/g.test(argStrTrim) ||
    f.isIntVar(argStrTrim) ||
    f.funName === 'forn'
  
  let start = '0'
  let end = ''
  let gt = '<'
  let add = '++'
  
  if(f.has28) {
    gt = '>='
    add = '--'
  }
  let number = parseInt(argStrTrim)
  if(/[-+*\/]/g.test(f.argStrEncode)) {
    number = argStrTrim
  }
  if(isCount && !number) {
    number = argStrTrim
  }
  switch(child) {
    case 'java':
    case 'forn ':
      // >>> java
      end = `${argStrTrim}.size()`
      
      if(f.has28) {
        start = end + ' - 1'
        end = '0'
      }
      
      if(!isCount && !f.has28) {
        // language=text
        await f.inputSync(`
          for (int ${this.i} = ${start}, ${this.n} = ${end}; ${this.i} ${gt} ${this.n}; ${this.i}${add}) {
            ${f.end}
          }
        `)
        break
      }
      f.inputCode(beginSpaceStr + `
        for (int ${this.i} = ${start}; ${this.i} ${gt} ${end}; ${this.i}${add}) {
          ${f.end}
        }
      `)
      break

    case 'js':
      // << ^\d+$
    case 'forn':
      // >>> js
      if(argStrTrim === 'j') this.i = 'j'
      this.count = `_.size(${argStrTrim})`
      
      this.letStr = isCount ? '' : `let ${f.getSingular(argStrTrim)} = ${argStrTrim}[${this.i}]`
      // language=JavaScript
      end = `${isCount ? argStrTrim : this.count || f.n1}`
      if(f.has28) {
        start = end + ' - 1'
        end = '0'
      }
      
      if(!isCount && !f.has28) {
        f.inputCode(f.leadingWhitespace + `
          for (let ${this.i} = ${start}, ${this.n} = ${end}; ${this.i} ${gt} ${this.n}; ${this.i}${add}) {
            ${this.letStr}${f.end}
          }
        `)
        break
      }
      
      f.inputCode(f.leadingWhitespace + `
        for (let ${this.i} = ${start}; ${this.i} ${gt} ${end}; ${this.i}${add}) {
          ${this.letStr}${f.end}
        }
      `)
      break
    case 'cs':
    case 'forn  ':
      // >>> cs
      this.len = '.Count'
      if(f.has29) {
        this.len = '.Length'
      }
      
      
      len = number ? number : (argStrTrim ? `${argStrTrim}${isCount ? '' : this.len}` : '')
      end = `${len}`
      if(f.fDot && !number) {
        end = `F.size(${f.trimmedArgText})`
      }
      if(f.has28) {
        start = end + ' - 1'
        end = '0'
      }
      
      if(!isCount && !f.has28) {
        this.letStr = `var e = ${argStrTrim}[${this.i}];`
        if(!f.has28) {
          f.inputCode(f.leadingWhitespace + `
            for (int ${this.i} = ${start}, ${this.n} = ${end}; ${this.i} ${gt} ${this.n}; ${this.i}${add}) {
              ${this.letStr}${f.end}
            }
          `)
          break
        }
      }
      
      f.inputCode(f.leadingWhitespace + `
        for (int ${this.i} = ${start}, n = ${end}; ${this.i} ${gt} n; ${this.i}${add}) {
          ${this.letStr}${f.end}
        }
      `)
      break
    case 'for - forr2':
    // >>> c
    case 'forn    ':
    // >>> c
    case 'c':
      if(!isCount) {
        this.len = `len`
        if(/^[a-zA-Z$_][a-zA-Z$0-9_]*$/g.test(f.trimmedArgText)) {
          this.len += _.upperFirst(_.camelCase(f.trimmedArgText))
        }
        this.lenDefine = `int ${this.len} = sizeof(${f.trimmedArgText}) / sizeof(${f.trimmedArgText}[0]);`
        
        if(!f.has28){
          // language=text
          await f.inputSync(`
            for (int ${this.i} = ${start}, ${this.n} = sizeof(${f.trimmedArgText}) / sizeof(${f.trimmedArgText}[0]); ${this.i} ${gt} ${this.n}; ${this.i}${add}) {
              ${this.letStr}${f.end}
            }
          `)
          break
        }
        
      }
      len = number ? number : (argStrTrim ? `${isCount ? argStrTrim : this.len}` : '')
      end = len
      if(f.has28) {
        start = end + ' - 1'
        end = '0'
      }
      f.inputCode(f.leadingWhitespace + `
        ${this.lenDefine}__emptyRemove__
        for (int ${this.i} = ${start}; ${this.i} ${gt} ${end}; ${this.i}${add}) {
          ${this.letStr}${f.end}
        }
      `)
      break
    default:
      break
  }
  
}








