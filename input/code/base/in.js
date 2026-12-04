/// between in /d /d2
// @id 46R5v9qnvz9qeHMxgjeXBv
// x >= 1 && x < 3
export async function main({argStr, child, search = ''}) {
  switch(child) {
    case 'java':
    case 'cs':
    case 'js':
    case 'py':
      if(f.dStr && f.d2Str) {
        if(f.d > f.d2) {
          let temp = f.d
          f.d = f.d2
          f.d2 = temp
          temp = f.dStr
          f.dStr = f.d2Str
          f.d2Str = temp
        }


        this.gt = '<='
        this.lt = '<'
        this.and = '&&'
        if(f.isEndSpace) {
          this.gt = f.n1 + '<='
          this.lt = '<=' + f.n2
        }
        if(f.isPy()) {
          this.and = 'and'
        }
        // language=HTML
        f.inputCode(f.surplusNoLastExpression + `
          ${f.d} ${this.gt} ${f.lastExpression} ${this.and} ${f.lastExpression} ${this.lt} ${f.d2}
        `)
      }

      if(!f.dStr) {
        switch(f.editCodeType) {
          case 'js':
            // language=HTML
            f.inputCode(f.surplusNoLastExpression + `
              _.includes(${f.end}, ${f.lastExpression})
            `)
            break
          case 'java':
          case 'cs':
            // language=HTML
            f.inputCode(f.surplusNoLastExpression + `
              ${f.end}.${f.isCs() ? 'C' : 'c'}ontains(${f.lastExpression})
            `)
            break
          case 'py':
            // language=HTML
            f.inputCode(f.argStr + ' in ')
            break
          default:
            break
        }
      }
      break
  }
}




