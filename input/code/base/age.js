/// age1 用时1 毫秒2 .ms2 - 分钟29 .minute29 时28 .小时28 .hour28 天27 .日27 .day27 月26 .month26 年25 .year25
// @id 2TIK2pCzM6bhawY7jTPqEC
// time.age 8 min ➞ new Date() - time < 8*60_000
// time.age 8 min ] ➞ new Date() - time **>** 8*60_000
export async function main({child, argStr}) {
  let {lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)
  let lSuffix = `${['cs', 'java'].includes(f.editCodeType) ? 'L' : ''}`

  if(f.has25) {
    this.ms = `${f.dStr || f.end} * 365 * 24 * 3600_000${lSuffix}`
  } else if(f.has26) {
    this.ms = `${f.dStr || f.end} * 30 * 24 * 3600_000${lSuffix}`
  } else if(f.has27) {
    this.ms = `${f.dStr || f.end} * 24 * 3600_000${lSuffix}`
  } else if(f.has28) {
    this.ms = `${f.dStr || f.end} * 3600_000${lSuffix}`
  } else if(f.has29) {
    this.ms = `${f.dStr || f.end} * 60_000`
  } else if(f.dStr) {
    f.dStr = parseInt(f.dStr)
    if(f.dStr < 20) {
      this.ms = `${f.dStr}000`
    } else {
      this.ms = f.dStr
    }
  }
  if(this.ms) {
    this.ms = (f.endsWithSpace ? ' > ' : ' < ') + this.ms
  }
  let old = lastExpression || '[[old]]'

  if(!f.has1 || f.has2){
    // language=text
    await f.inputSync(f.argText + `
      ${this.ms.substring(3)}
    `)
    return
  }
  switch(child) {
    case 'js':
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        new Date() - ${old}${this.ms}
      `)
      break;
    case 'cs':
      f.inputCode(surplusNoLastExpression + `
        DateTime.Now.Subtract(${old}).TotalMilliseconds${this.ms || ` [[${f.tLong({"zh-CN": "比较值很大加L", "en": "Add L for a large comparison value", "zh-TW": "比較值很大加L", "ja": "比較値が大きい場合はLを追加", "es": "Añade L si el valor de comparación es grande", "de": "Bei großem Vergleichswert L hinzufügen", "fr": "Ajouter L si la valeur de comparaison est grande", ko: "큰 비교값에는 L 추가"})}]]`}
      `)
      break;
    case 'py':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.fDot}time.time() - ${old}
      `)
      break;
    case 'java':
      f.inputCode(surplusNoLastExpression + `
        System.currentTimeMillis() - ${old}.getTime()${this.ms || ` [[${f.tLong({"zh-CN": "比较值很大加L", "en": "Add L for a large comparison value", "zh-TW": "比較值很大加L", "ja": "比較値が大きい場合はLを追加", "es": "Añade L si el valor de comparación es grande", "de": "Bei großem Vergleichswert L hinzufügen", "fr": "Ajouter L si la valeur de comparaison est grande", ko: "큰 비교값에는 L 추가"})}]]`}
      `)
      break;
    default:
      break;
  }

}




