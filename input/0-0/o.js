/// o ||
// @id 3PIMGaldYUR1kkHznUs6aE
// [xx.o] ➞ xx || //end//
// [a==b.o ] ➞ a==b || a==b //复制修改//
// a.o b ➞ a = a || b
// a.o  ] ➞ a = a || //defaultValue//
// xx) {.o ➞ xx ++|| end++){
import * as aJsModule from './a.js'

export async function main({argStr, child}) {
  let {argStrTrim} = f.parseArgs(argStr)
  
  const {getExpressionBefore} = aJsModule
  getExpressionBefore.call(this)
  
  switch(child) {
    case 'py':
      f.input.inputString(_.trimEnd(argStr) + ` or ` + this.last)
      break
    case 'o':
      // <<< ^\s*[a-zA-Z$_][a-zA-Z$0-9_.]*(\[[a-zA-Z$_][a-zA-Z$0-9_.]*\])?\s*$
      if(!_.isEmpty(_.trim(f.searchArgStr)) || f.endsWithDoubleSpace) {
        if(f.isJs()) {
          // language=text
          await f.inputSync(`
            ${f.lastExpression} ??= ${_.trim(f.searchArgStr)}
          `)
          break
        }else if(f.isPy()) {
          // language=text
          await f.inputSync(`
            ${f.lastExpression} = ${f.lastExpression} if ${f.lastExpression} is not None else ${_.trim(f.searchArgStr)}
          `)
          break
        }
        this.nul = f.nullStr2Null('null')
        this.braceLeft = '{ '
        this.braceRight = ' }'
        if(!f.isRs()) {
          this.braceLeft = ''
          this.braceRight = ''
        }
        // language=text
        await f.inputSync(`
          if(${f.lastExpression} == ${this.nul}) ${this.braceLeft}${f.lastExpression} = ${f.end}${f.keepSpace}${this.braceRight}${f.endSemicolon}
        `)
        break
      }
    default:
      if(!f.lastExpression) {
        // language=text
        await f.inputSync(f.endTrimmedArgText + `
          ${f.end} || ${f.keepSpace}
        `)
        break
      }
      
      if(/\)\s*\{\s*$/g.test(argStrTrim)) {
        f.argStrEnd = _.first(f.argText.match(/\)\s*\{\s*$/) || [])
        f.argText = _.replace(f.argText, /\)\s*\{\s*$/g, '')
        await f.paste(f.argText)
        await f.shiftHome()
        f.initArgStr()
        await main.call(this, {argStr: f.argText, child})
        break
      }
      this.last__ = _.replace(this.last_, /(?<q>['"`])(?<text>(?:\\[\s\S]|(?!\k<q>)[^\\])*)\k<q>/g, '$<q>[[($<text>)]]$<q>')
      
      if(_.size(this.last__.match(/\[\[\(/g)) === 1) {
        this.last_ = this.last__
      }
      
      f.input.inputString(f.endTrimmedArgText + ` || ` + this.last_)
      break
  }
  
}








