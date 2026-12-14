// @id 3kHGB0LPZuwErcxEkojUA5
export async function main({argStr, child}) {

  let {lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)
  lastExpression = lastExpression || f.end
  switch(child) {
    case 'parse 解析':
      // @i18n parseJson
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        JSON.parse(${lastExpression})
      `)
      break
    case 'to string jsons':
      // @i18n stringifyJsonJs
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        JSON.stringify(${lastExpression})
      `)
      break
    case 'to string 格式化 美化':
      // @i18n formatJson
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        JSON.stringify(${lastExpression}, null, 2)
      `)
      break


    case 'parse 解析 ':
      // @i18n parseJson
      // >>> py
      f.inputCode(surplusNoLastExpression + `
        ${f.fDot}json.loads(${lastExpression})
      `)
      break
    case 'to string .jsons':
      // @i18n stringifyJsonPython
      // >>> py
      f.currentImport = 'import json'
      f.inputCode(surplusNoLastExpression + `
        ${f.fDot}json.dumps(${lastExpression})
      `)
      break
    case 'to string 格式化 美化 ':
      // @i18n formatJson
      // >>> py
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${f.fDot}json.dumps(${lastExpression}, indent = 2)
      `)
      break

    case 'parse 解析  ':
      // @i18n parseJson
      // >>> java
      // str.json ] ➞ JSONArray.**parseArray**(str)
      if(!f.endsWithSpace) {
        f.inputCode(surplusNoLastExpression + `
          JSONObject.parseObject(${lastExpression})
        `)
        break
      }
    case 'parse 解析 arr ':
      // @i18n parseJsonArray
      // >>> java
      f.inputCode(surplusNoLastExpression + `
        JSONArray.parseArray(${lastExpression})
      `)
      break
    case 'to str string jsons ':
      // @i18n stringifyJsonTyped
      // >>> java
      f.inputCode(surplusNoLastExpression + `
        JSON.toJSONString(${lastExpression})
      `)
      break

    case 'parse 解析   ':
      // @i18n parseJson
      // .ToObject ➞  jObj["files"].**ToObject**<string[]>()
      // >>> cs
      let empty = _.isEmpty(_.trim(f.beforeLastExpression))||''
      f.inputCode(surplusNoLastExpression + `
        ${empty ? 'JObject jObj = ' : ''}JObject.Parse(${f.lastExpression})${empty&&f.endSemicolon}
      `)
      break
    case 'to str string jsons  ':
      // @i18n stringifyJsonTyped
      // >>> cs
      f.inputCode(f.endTrimmedArgText + `
        .ToJson()
      `)
      break
    case `ToObject - ${f.types}`:
      // .ToObject ➞  jObj["files"].**ToObject**<string[]>()
      // language=text
      this.type = _.first(f.getTypesForIn())||f.end
      await f.inputSync(f.beforeLastExpression + `
        ${f.lastExpression}.${f.funName}<${this.type}>()${f.endSemicolon}
      `)
      break

    default:
      break
  }


}




