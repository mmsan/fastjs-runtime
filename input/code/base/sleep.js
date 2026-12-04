/// sleep



// @id 3eqO1as7SiuEnLfkl8o2K7
export function getDelay(argStr) {
  argStr = argStr || f.lastExpression || f.dStr
  argStr = argStr.trim()
  if(/\d+$/g.test(argStr)) {
    let num = _.toInteger(argStr)
    if(!f.isCs() && num < 10) {
      argStr = num * 1000 + ''
    }
  }
  return argStr
}

let logSign = ':' + '|'

export async function main({argStr, child}) {
  argStr = argStr.trim()
  argStr = getDelay(argStr)
  let t = parseFloat(argStr)
  switch(child) {
    case 's - /d':
      // >>> \.scs\b
      if(f.dStr) {
        t = getDelay(f.dStr)
      }
      // language=HTML
      f.inputCode(`
        sleep ${t}
      `)
      break
    case 'js':
      if(f.isEndSpace) {
        t = t === 0 ? '' : `, ${t}`
        f.inputCode(`
          setTimeout(() => {
            ${f.end}
          }${t})
        `)
        return
      }
      if(/^\d+000$/g.test(t)) this.log = `[[( // ${logSign} sleep)]]`
      
      let isInScript = false
      if(f.isEditFast()) {
        let hasRetrunLast = false
        await f.pasteWithoutPosition(f.surplusNoLastExpression)
        
        let {t, n} = await f.ctrlWUntil(t => {
          if(_.startsWith(t, '`') && _.endsWith(t, '`')) {
            isInScript = true
            return true
          }
          
          let lines = _.split(t, /\r?\n/g)
          if(_.startsWith(_.last(lines), ' ') && !_.startsWith(_.first(lines), ' ')) {
            return
          }
          if(_.trim(t).includes('\n')) {
            if(hasRetrunLast) return true
            let lines = _.split(t, /\r?\n/g)
            if (_.size(lines)>20) return true
            if(!_.startsWith(t, ')')) {
              hasRetrunLast = true
            }
          }
        })
        await f.ctrlShiftW(n)
        // Replace the prefix restored for context probing instead of inserting after it.
        if(f.surplusNoLastExpression) await f.shiftLeft(f.surplusNoLastExpression.length)
      }
      if(isInScript) {
        // language=text
        await f.inputSync(f.surplusNoLastExpression + `
          sleep ${t}
        `)
        break
      }
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        await f.sleep(${t})${this.log}
      `)
      
  
      break
    case 'cs':
      if(['1', '2', '3', '4', '5', '6', '7'].includes(argStr)) {
        argStr += '000'
        this.log = `[[( // ${logSign} sleep)]]`
      }
      if(f.isEndSpace && f.isEditFast()) {
        f.inputCode(f.startSpaceStr + `
          Runner.aThread = () => {
            Thread.Sleep(${_.trim(argStr)});
            ${f.end}
          };
        `)
        
        return
      }
      f.inputCode(`Thread.Sleep(${argStr || f.end});${this.log}`)
      break
    case 'java':
      if(f.isEndSpace) {
        // language=text
        await f.inputSync(`
          new Thread(() -> {
            try {
              Thread.sleep(2000);
            } catch (InterruptedException e) {}
            ${f.end}
          }).start();
        `)
        break
      }
      f.inputCode(`
        try {
          Thread.sleep(${argStr || f.end});
        } catch (InterruptedException e) {}
      `)
      break
    case 'py':
      f.currentImport = `from time import sleep`
      if(_.isNaN(t)) {
        t = f.lastExpression || '[[s]]'
      } else {
        t = t / 1000
      }
      // language=Python
      f.inputCode(`
          ${f.fDot || f.fDotMini || 'time.'}sleep(${t})
      `)
      break
    case 'go':
      f.inputCode(`
        time.Sleep(${argStr || f.end} * time.Millisecond)
      `)
      break
    case 'rs':
      if(/^\d+000$/g.test(t)) this.log = `[[( // ${logSign} sleep)]]`
      f.inputCode(`
        std::thread::sleep(std::time::Duration::from_millis(${argStr}));${this.log}
      `)
      break
    default:
      break
  }
  
}











