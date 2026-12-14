// @id 2sKqA6ATrkYaHh2TXQO20i
export function main ({context, argStr, child}) {


  let {argStrTrim, surplusNoArgs, lastExpression,surplusNoLastExpression} = f.parseArgs(argStr)

  function input(){
    // language=HTML
    f.inputCode(surplusNoLastExpression+`
      StringEscapeUtils.${_.includes(child, '反')?'unescape':'escape'}${_.upperFirst(_.first(_.split(child, ' ')))}(${lastExpression||f.end})
    `)
  }

  switch (child) {
    case 'xml 转义':
      // @i18n escapeXml
      // >>> java
    case 'xml 反转义':
      // @i18n unescapeXml
      // >>> java
    case 'html 转义':
      // @i18n escapeHtml
      // >>> java
    case 'html 反转义':
      // @i18n unescapeHtml
      // >>> java
      input()
      break
    default:
      break
  }


}



