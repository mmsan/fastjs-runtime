/// try - finally1 /d
// @id 3gx0RpDJRzFOJNIeMbiTP3

import _ from 'lodash';

export function main({argStr, child}) {

  let {beginSpaceStr, argStrTrim} = f.parseArgs(argStr)

  this.print = f.n2
  
  if(f.endsWithSpace){
    f.has1 = true
  }

  switch (child) {
    case 'java':
    case 'cs':
      if (!this.hasCase) {
        this.print = `e.printStackTrace();` + f.n2
        this.hasCase = true
      }

      if(f.isEditFast()) {
        this.print = `Log.Error(e);`
      }
      f.inputCode(beginSpaceStr + `
        try {
          ${f.trimmedArgText || f.n1}
        } catch (Exception e) {
          ${this.print}
        } ${f.has1 && 'finally {'}
          ${f.has1 && f.end}__emptyRemove__
        ${f.has1 && '}'}__emptyRemove__
      `)
      this.hasCase = true
    default:
      if (!this.hasCase) {
        f.inputCode(beginSpaceStr + `
          try {
            ${f.trimmedArgText || f.n1}
          } catch(e) {
            ${this.print}
          } ${f.has1 && 'finally {'}
            ${f.has1 && f.end}__emptyRemove__
          ${f.has1 && '}'}__emptyRemove__
        `)
      }

      let countLinesIn = f.searchArgStr || f.dStr

      if(/^\d+$/g.test(f.searchArgStr)) {
        countLinesIn = parseInt(countLinesIn)
      }

      if (countLinesIn || countLinesIn===0) {
        f.afterPosition = async () => {
          await f.moveLinesIntoBlock(countLinesIn, 4)
        }
      }
      break
  }


}


