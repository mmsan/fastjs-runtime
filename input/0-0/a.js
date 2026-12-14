/// a &&
// @id 2vKrfBXY96i6Qk8MVFzz60
// [xx.a] ➞ xx **&&** //end//
// [xx.a ] ➞ xx **&&** xx //复制修改//
// x.a  ] ➞ x **+=** //end//
// x.a y ➞ x **+=** y

async function fromEnd(argStrTrim, child) {
  if(/\)\s*\{\s*$/g.test(argStrTrim)) {
    f.argStrEnd = _.first(f.argText.match(/\)\s*\{\s*$/) || [])
    f.argText = _.replace(f.argText, /\)\s*\{\s*$/g, '')
    
    await f.paste(f.argText)
    await f.shiftHome()
    f.initArgStr()
    this.isOutIf = true
    await main.call(this, {argStr: f.argText, child})
    return true
  }
}

export async function main({argStr, child}) {
  let {argStrTrim} = f.parseArgs(argStr)
  getExpressionBefore.call(this)
  
  switch(child) {
    case 'js':
      // <<< ^\s*$
      // .a ➞ arguments
      f.input.inputString(f.endTrimmedArgText + `arguments`)
      break
    case 'py':
      f.input.inputString(_.trimEnd(argStr) + ` and ` + this.last)
      break
    case 'a':
      // >>> .*(\.md).*
      f.input.inputString(_.trimEnd(argStr) + ` & ` + this.last)
      break
    case 'a ':
      // <<< ^\s*[a-zA-Z$_][a-zA-Z$0-9_.\[\]]*\s*$
      
      this.addition = _.trim(f.searchArgStr)
      if(!_.isEmpty(this.addition) || f.endsWithDoubleSpace) {
        // x.a1 ➞ x++
        // x.a1 ] ➞ x--
        if(this.addition === '1' && !(f.isRs() || f.isPy())) {
          // language=text
          await f.inputSync(`
            ${f.lastExpression}${f.endsWithSpace ? '--' :'++'}
          `)
          break
        }
        
        // x.a   ] ➞ x = //end// **+** x //(字符串)//
        // x.a y ] ➞ x = y **+** x //(字符串)//
        if(_.endsWith(f.search, '   ') || (this.addition && f.endsWithSpace)) {
          // language=text
          await f.inputSync(`
            ${f.lastExpression} = ${this.addition}${f.end} + ${f.lastExpression}${f.endSemicolon}
          `)
          break
        }
        
        // language=text
        await f.inputSync(`
          ${f.lastExpression} += ${this.addition}${f.end}${f.keepSpace}${f.endSemicolon}
        `)
        
        break
      }
    default:
      // << \)\s*\{\s*$
      // xx) {.a ➞ xx ++&& end++){
      
      if(f.isJs() && /\(\s*(\.\.\.)?\s*$/g.test(f.trimmedArgText) && _.startsWith(_.trimStart(f.argStrEnd), ')')) {
        // language=text
        await f.inputSync(f.endTrimmedArgText + `
          arguments
        `)
        break
      }
      
      
      if(!f.lastExpression) {
        // language=text
        await f.inputSync(f.endTrimmedArgText + `
          ${f.end} && ${f.keepSpace}
        `)
        break
      }
      
      if(await fromEnd.call(this, argStrTrim, child)) break
      f.input.inputString(f.endTrimmedArgText + `${_.endsWith(f.endTrimmedArgText, '(') ? f.end : ''} && ` + this.last_)
      break
  }
}










export function getExpressionBefore() {
  this.last = ''
  if(f.endsWithSpace) {
    
    this.last = _.last(f.argStrEncode.match(/[a-zA-Z$_][a-zA-Z$0-9_. =<>!]*/g) || [])
    
    let ss=_.split(this.last, /\s*=>\s*/g)
    if(_.size(ss) === 2) {
      this.last = _.last(ss)
    }
    
    if(!this.last) {
      this.last = (f.argStrEncode.match(/[a-zA-Z$_][a-zA-Z$0-9_.]*$/g) || [])[0]
    }
    if(!this.last) {
      this.last = _.trim(f.argStrEncode)
    }
    if(this.last) {
      this.last = _.trim(f.decodeString(this.last))
    }
  }
  
  if(/(\|\||&&)\s*$/g.test(f.argStrEnd) ||
    (f.isInParenthesis &&
      /^\s*(if|while|}\s*else\s+if)\b/g.test(f.argText) &&
      _.size(f.argText) > 65)) {
    f.argStrEncode = _.replace(f.argStrEncode, /(?<=(&&|\|\|)) */g, '\n' + f.leadingWhitespace)
    f.argText = f.decodeString(f.argStrEncode)
    f.trimmedArgText = _.trim(f.argText)
    f.endTrimmedArgText = _.trimEnd(f.argText)
    this.n = '\n' + f.leadingWhitespace
    
    
  }
  this.last_ = this.n + this.last // copy
  if(this.n) {
    if(!/^\s*(&&|\|\|)/g.test(f.argStrEnd)) {
      this.last_ += f.end + this.n
    }
  }
  if(this.isOutIf && this.n && !_.isEmpty(_.trim(f.argStrEnd))) {
    this.last_ += f.leadingWhitespace + f.argStrEnd
  }
  
  // let a = b
  this.last_ = _.replace(this.last_, /.*(?<![!=><])=(?![=>])\s*/g, '')
  
  // return xxx
  this.last_ = _.replace(this.last_, /^\s*return /g, '')
  
}


