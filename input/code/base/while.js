/// w
// @id 5A3X8yvhLHK5kjYKElU2Tq
import * as ifJsModule from "./if.js";

export async function main({argStr, child, search = ''}) {


  let hasSleep = f.hasChildWord('sleep', 'wait')
  let {beginSpaceStr, argStrTrim} = f.parseArgs(argStr)
  switch(child) {
    case 'gowhile':
      // >>> go
      f.inputCode(beginSpaceStr + `
        for {
          ${f.end}
        }
      `)
      break


    case 'while else2':
      // @i18n cWhile
      // >>> c
      this.hasCase = true
    case 'while else2 sleep wait - 时间1 时限1':
      // @i18n whileWithTimeout
      // >>> js
      if(!this.hasCase) this.sleep = 'await f.sleep(100)'
      this.hasCase = true
    case 'w while else2 sleep wait - 时间1 时限1  ':
      // @i18n pythonWhile
      // >>> py
      if(!this.hasCase) this.sleep = `${f.fDot || f.fDotMini || 'time.'}sleep(0.02)`
      this.hasCase = true
    case 'while else2 sleep wait - 时间1 时限1 ':
      // @i18n whileWithTimeout
      // >>> java
      if(!this.hasCase){
        this.sleep = f.formatWithIndent(`
          try {
            Thread.sleep(100);
          } catch (InterruptedException e) {
            throw new RuntimeException(e);
          }
        `)
      }
      this.hasCase = true
    case 'while else2 sleep wait - 时间1 时限1  ':
      // @i18n whileWithTimeout
      // >>> cs
      if(f.d<20) {
        f.d=f.d*1000
      }
      
      if(f.endsWithSpace) {
        f.has2 = true
      }
      let timeDefine
      let timeBreak
      let timeCondition
      if(f.has1 || f.dStr) {
        ({timeBreak, timeDefine, timeCondition} = getTimeStr(f.dStr))
      }
      if(!this.hasCase) this.sleep = 'Thread.Sleep(100);'

      this.hasCase = true
      this.leftBrackets = ''
      this.rightBrackets = ''
      if(f.isMultipleVar(argStrTrim)) {
        this.leftBrackets = '('
        this.rightBrackets = ')'
      }

      if(f.isPy()) {
        const pyCondition = `${f.has2 ? 'not ' + this.leftBrackets : ''}${argStrTrim || 'True'}${f.has2 ? this.rightBrackets : ''}`
        if(timeDefine) {
          await f.inputSync(f.leadingWhitespace + `
            for t in iter(lambda t=${timeDefine}: t, None):
                if not (${pyCondition}): break
                ${timeBreak}__emptyRemove__
                ${this.sleep}
          `)
        } else {
          await f.inputSync(f.leadingWhitespace + `
            while ${pyCondition}:
                ${timeBreak}__emptyRemove__
                ${this.sleep}
          `)
        }

        return
      }
      const {negate} = ifJsModule
      const condition = f.has2 && argStrTrim ? negate(argStrTrim) : argStrTrim || 'true'
      // language=JavaScript
      f.inputCode(`
        ${timeDefine ? `for (${timeDefine}; ${condition};)` : `while (${condition})`} {
          ${timeBreak || ''}${timeBreak.includes(f.end) ? '' : f.end}
          ${this.sleep}
        }
      `)
      break
  }

}


export function getTimeStr(limit) {
  let hasDefault = limit
  if(_.isString(limit) && /^\d+$/g.test(limit)) {
    limit = parseInt(limit)
  }
  if(limit) {
    if(parseInt(limit)<=1000) {
      limit+='_000'
    }
  }
  let timeDefine
  let timeBreak
  let timeCondition
  switch(f.editCodeType) {
    case 'js':
      limit = limit || `6${f.n1}000`
      timeDefine = `const t = new Date()`
      timeBreak = `if (new Date() - t > ${limit}) break${hasDefault ? '\n__indent__'+f.end : ''}`
      timeCondition = `new Date() - t < ${limit}`
      break
    case 'cs':
      limit = limit || `5${f.n1}_000`
      timeDefine = `DateTime t_ = DateTime.Now`
      timeBreak = `if (DateTime.Now.Subtract(t_).TotalMilliseconds > ${limit}) break;`
      timeCondition = `DateTime.Now.Subtract(t_).TotalMilliseconds < ${limit}`
      break
    case 'java':
      limit = limit || `5${f.n1}_000`
      timeDefine = `long t_ = System.currentTimeMillis()`
      timeBreak = `if (System.currentTimeMillis() - t_ > ${limit}) break;`
      timeCondition = `System.currentTimeMillis() - t_ < ${limit}`
      break
    case 'py':
      limit = limit || `6${f.n1}_000`
      timeDefine = `${f.fDot}time.time()`
      timeBreak = `if ((${f.fDot}time.time() - t)*1000 > ${limit}): break`
      if(f.fDotMini) {
        timeDefine = `${f.fDotMini}time.time_ns()`
        timeBreak = `if ((${f.fDotMini}time.time_ns() - t)/1_000_000 > ${limit}): break`
      }
      break
    default:
      break
  }

  return {timeBreak, timeDefine, timeCondition}
}











