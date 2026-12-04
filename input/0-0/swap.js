/// 交换
// @id 12eqwjIRNwsGCqwlpeZumH
// a=1 b=2 ➞ a=2 b=1




export async function main({child, argStr}) {
  if(_.size(f.args) < 2) {
    f.error('参数数量 < 2', true)
    return
  }


  let [a, b] = f.args
  switch(child) {
    case 'py':
      // language=HTML
      await f.inputSync(f.surplusNoArgs + `
        ${a}, ${b} = ${b}, ${a}
      `)
      break
    case 'cs':
      // language=HTML
      await f.inputSync(f.surplusNoArgs + `
        var temp = ${a};
        ${a} = ${b};
        ${b} = temp;
      `)
      break
    case 'js':
      // language=HTML
      await f.inputSync(f.surplusNoArgs + `
        let temp = ${a}
        ${a} = ${b}
        ${b} = temp
      `)
      break
    default:


      break
  }
}


