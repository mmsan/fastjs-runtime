// @id 5Xikv1dgzl7mDDz7si7yGY
export function main ({argStr, child}) {

  let {argStrTrim, args, surplusNoArgs, lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)


  let type=lastExpression||'[[(String)]]'
  let varName='list'


  if (_.upperFirst(lastExpression)===lastExpression) { // 首字母大写
    type=lastExpression
  }else{
    type='[[(String)]]'
    varName=lastExpression
  }


  switch (child) {

    case 'list':
      // >>> java
      if (lastExpression) {
        // language=HTML
        f.inputCode(surplusNoLastExpression+`
          List<${type}> ${varName} = Lists.newArrayList(${f.end});
        `)
      } else {
        // language=HTML
        f.inputCode(surplusNoLastExpression+`
          Arrays.asList([[e1, e2]])${f.end}
        `)
      }
      break
    case 'in':
      // >>> java
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        Arrays.asList([[e1, e2]]).contains(${lastExpression})
      `)
      break
    case 'list ':
      // >>> cs
      // language=HTML
      f.inputCode(surplusNoLastExpression+`
        List<${type}> ${varName} = new();
      `)
      break
    case 'list  ':
      // >>> js
      // language=JavaScript
      f.inputCode(`
        let ${varName} = [${f.end}]
      `)
      break

    case 'insert 插入':
      // >>> js
      // language=JavaScript
      f.inputCode(`
        ${argStrTrim}.splice([[index]], 0, [[e]])
      `)
      break
    case 'push ':
      // >>> py
      // language=Python
      f.inputCode(`
        ${argStr}.append(${f.end})
      `)
      break


    case 'pop':
      // >>> js
      // language=JavaScript
      f.inputCode(`
        ${argStr}.pop(${f.end})
      `)
      break
    case 'pop ':
      // >>> py
      // language=Python
      f.inputCode(`
        ${argStr}.pop(${f.end})
      `)
      break

    default:
      break
  }

}



