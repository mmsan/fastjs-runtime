/// 三目 三目运算符
// @id 6N4Vdhxbooz9AlnzNH8QxL
// a.sm ➞ a ? x : x
export async function main({argStr, child}) {
  let {condition, surplusNoCondition} = f.getCondition(argStr)
  // let condition=argStr.match(/$/g)
  switch(child) {
    case 'py':
      f.inputCode(surplusNoCondition + `
        ${f.n1} if ${condition} else ${f.n2}
      `)
      break
    default:
      this.other = f.argStrEnd && f.parseFirstExpression(f.argStrEnd)?.expression
      this.other = _.trimStart(this.other)

      // a[.sm ] b ➞  a ? b : end
      if(f.endsWithSpace && this.other) {
        await f.shiftHomeFromEnd()
        f.inputCode(surplusNoCondition + `
          ${condition} ? ${this.other} : ${f.n1}${f.argStrEnd.replace(this.other, '')}
        `)

        break
      }

      if(_.trim(this.other) === '"') {
        this.other = f.n2
      } else if(this.other) {
        this.other = ''
      } else {
        this.other = f.n2
      }

      f.inputCode(surplusNoCondition + `
        ${condition} ? ${f.n1} : ${this.other}
      `)
      break
  }
}




