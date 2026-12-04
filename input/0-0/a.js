/// a &&
// @id 2vKrfBXY96i6Qk8MVFzz60
// [xx.a] ➞ xx **&&** //end//
// [xx.a ] ➞ xx **&&** xx //复制修改//
// x.a  ] ➞ x **+=** //end//
// x.a y ➞ x **+=** y

async function fromEnd(argStrTrim, child) {
  if(/\)\s*\{\s*$/g.test(argStrTrim)) {
    f.argStrEnd = _.first(f.argStr.match(/\)\s*\{\s*$/) || [])
    f.argStr = _.replace(f.argStr, /\)\s*\{\s*$/g, '')
    
    await f.paste(f.argStr)
    await f.shiftHome()
    f.initArgStr()
    this.isOutIf = true
    await main.call(this, {argStr: f.argStr, child})
    return true
  }
}

export async function main({argStr, child}) {
  let {argStrTrim} = f.getArg(argStr)
  getExpressionBefore.call(this)
  
  switch(child) {
    case 'js':
      // <<< ^\s*$
      // .a ➞ arguments
      f.input.inputString(f.argStrTrimEnd + `arguments`)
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
      if(!_.isEmpty(this.addition) || f.isEndDoubleSpace) {
        // x.a1 ➞ x++
        // x.a1 ] ➞ x--
        if(this.addition === '1' && !(f.isRs() || f.isPy())) {
          // language=text
          await f.inputSync(`
            ${f.lastExpression}${f.isEndSpace ? '--' :'++'}
          `)
          break
        }
        
        // x.a   ] ➞ x = //end// **+** x //(字符串)//
        // x.a y ] ➞ x = y **+** x //(字符串)//
        if(_.endsWith(f.search, '   ') || (this.addition && f.isEndSpace)) {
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
      
      if(f.isJs() && /\(\s*(\.\.\.)?\s*$/g.test(f.argStrTrim) && _.startsWith(_.trimStart(f.argStrEnd), ')')) {
        // language=text
        await f.inputSync(f.argStrTrimEnd + `
          arguments
        `)
        break
      }
      
      
      if(!f.lastExpression) {
        // language=text
        await f.inputSync(f.argStrTrimEnd + `
          ${f.end} && ${f.keepSpace}
        `)
        break
      }
      
      if(await fromEnd.call(this, argStrTrim, child)) break
      f.input.inputString(f.argStrTrimEnd + `${_.endsWith(f.argStrTrimEnd, '(') ? f.end : ''} && ` + this.last_)
      break
  }
}










export function getExpressionBefore() {
  this.last = ''
  if(f.isEndSpace) {
    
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
      this.last = _.trim(f.decoderString(this.last))
    }
  }
  
  if(/(\|\||&&)\s*$/g.test(f.argStrEnd) ||
    (f.isInParenthesis &&
      /^\s*(if|while|}\s*else\s+if)\b/g.test(f.argStr) &&
      _.size(f.argStr) > 65)) {
    f.argStrEncode = _.replace(f.argStrEncode, /(?<=(&&|\|\|)) */g, '\n' + f.beginSpaceStr)
    f.argStr = f.decoderString(f.argStrEncode)
    f.argStrTrim = _.trim(f.argStr)
    f.argStrTrimEnd = _.trimEnd(f.argStr)
    this.n = '\n' + f.beginSpaceStr
    
    
  }
  this.last_ = this.n + this.last // copy
  if(this.n) {
    if(!/^\s*(&&|\|\|)/g.test(f.argStrEnd)) {
      this.last_ += f.end + this.n
    }
  }
  if(this.isOutIf && this.n && !_.isEmpty(_.trim(f.argStrEnd))) {
    this.last_ += f.beginSpaceStr + f.argStrEnd
  }
  
  // let a = b
  this.last_ = _.replace(this.last_, /.*(?<![!=><])=(?![=>])\s*/g, '')
  
  // return xxx
  this.last_ = _.replace(this.last_, /^\s*return /g, '')
  
}


