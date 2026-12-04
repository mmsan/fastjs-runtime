// @id 6BGJDWrqVzD3vsFvjygDUg
import {toStrs} from "../strs.js";
import {double} from "../kv-auto.js";
import {readArgStr} from "../../comma.js";





export function main({argStr, child, search}) {
  // ➞ dict
  d`,kv key value ➞ {'key': value,}`
  d`,,k1 v1  k2 v2 ➞ {k1:v1, k2:v2}`
  if(f.isDouble &&
    _.includes(search, '  ')) {
    let kvs = _.split(search, /\s{2,}/g)
    if(_.every(kvs, (kv, k) => _.includes(_.trim(kv), ' '))) {
      search = _.replace(search, /\s{2,}/g, ' ')
      search = `kv ${search}`
    }
  }


  if(_.isEmpty(_.trim(argStr))) return
  if(!/^kv( |$)/g.test(search) && !/{\s*$/g.test(argStr)) {
    return
  }
  search = _.replace(search, /^kv( |$)/g, '')

  let isFloat = false
  let strs = search
  let words = _.split(search, /\s(?=\S)/g)
  let isNum = _.chain(words).chunk(2).every((v, k) => {
    if(_.includes(v[1], '.')) {
      isFloat = true
    }
    return /^(\-)?\d+(\.\d+)?$/g.test(v[1]);
  }).value()


  if(isNum) {
    if(isFloat) {
      strs = f.intStr2FloatStr(strs)
    }
  }
  strs = double(strs)
  let isNull = _.isEmpty(_.trim(search))


  if(isNum) {
    strs = _.replace(strs, /(?<=: )'(?<num>(\-)?\d+(\.\d+)?)'/g, '$<num>')
  }
  let {isDefine, commaStr} = readArgStr(argStr)
  // argStr:变量名 ➞ 赋值
  if(!isDefine || /[a-zA-Z$_][a-zA-Z$\d_]*/g.test(_.trim(argStr))) {
    argStr = _.trim(argStr)
    let isStartBigBrace = /\{\s*$/g.test(f.argStr)
    switch(f.editCodeType) {
      case 'py':

        strs = _.replace(strs, /\n/g, '\n    ')
        if(!isDefine) {
          if(isNull) {
            // language=Python
            f.inputCode(commaStr + `
                {${f.end}}
            `)
            break
          }

          if(/:\s*$/g.test(strs)) {
            strs += f.util.unQuotes(_.replace(strs, /\s*:\s*/g, ''))

            // language=Python
            f.inputCode(commaStr + strs)
            return
          }

          // language=Python
          f.inputCode(commaStr + `
              ${isStartBigBrace ? f.keepSpace : '{'}
              ${strs}
              ${isStartBigBrace ? f.keepSpace : '}'}
          `)
          break
        }

        if(isNull) {
          // language=Python
          f.inputCode(f.surplusNoLastExpression + `
              ${f.lastExpression} = {${f.end}}
          `)
          break
        }

        // language=Python
        f.inputCode(f.surplusNoLastExpression + `
            ${f.lastExpression} = {
                ${strs}
            }
        `)
        break
      case 'js':
        if(!isDefine) {
          if(isNull) {
            // language=JavaScript
            f.inputCode(commaStr + `
              ${isStartBigBrace ? f.keepSpace : '{'}
              ${f.end}
              ${isStartBigBrace ? f.keepSpace : '}'}
            `)
            break
          }
          // language=JavaScript
          f.inputCode(commaStr + `
            ${isStartBigBrace ? f.keepSpace : '{'}
            ${strs}
            ${isStartBigBrace ? f.keepSpace : '}'}
          `)
          break
        }


        if(isNull) {
          // language=JavaScript
          f.inputCode(f.surplusNoLastExpression + `
            let ${f.lastExpression} = {${f.end}}
          `)
          break
        }
        // language=JavaScript
        f.inputCode(f.surplusNoLastExpression + `
          let ${f.lastExpression} = {
            ${strs}
          }
        `)
        break
      case 'java':
        let lines = _.split(strs, /\r?\n/g)
        lines = _.map(lines, (line, k) => {
          return _.replace(line, /(?<key>\S+?):\s*(?<value>.+?),/g, `put($<key>, ${isNum ? '' : '"'}$<value>${isNum ? '' : '"'});`);
        })
        if(!isDefine) {
          if(isNull) {
            f.inputCode(commaStr + `
              new HashMap<String, [[(String)]]>();
            `)
            break
          }

          f.inputCode(commaStr + `
            new HashMap<String, ${isFloat ? 'Double' : (isNum ? 'Integer' : 'String')}>(){{
                ${_.join(lines, '\n')}
              }};
          `)
          break
        }


        if(isNull) {
          f.inputCode(f.surplusNoLastExpression + `
            Map ${f.lastExpression} = new HashMap<String, [[(String)]]>();
          `)
          break
        }
        f.inputCode(f.surplusNoLastExpression + `
          Map ${f.lastExpression} = new HashMap<String, ${isFloat ? 'Double' : (isNum ? 'Integer' : 'String')}>(){{
              ${_.join(lines, '\n')}
            }};
        `)
        break
      default:
        break
    }


    return
  }

}









