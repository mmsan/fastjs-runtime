// @id 6AM00aeir7Zg1gauEcvGQ9
import {parseValue} from "../1/1/v.js";



/**
 * 根据值推断 定义变量
 * @param argStr
 * @param child
 * @param search
 */
export async function main({argStr, child, search}) {
  
  
  let isIndex = /^[ijkl]( |$)/g.test(search)
  if(!f.isDouble && !isIndex && !/^\s*[a-zA-Z$_][a-zA-Z$\d_\.]*\s*$/g.test(argStr)) return
  let isBoolName = /^[a-zA-Z$_][a-zA-Z$0-9_]*$/g.test(f.lastExpression) && f.isBoolVar(f.lastExpression)
  let isEndVar = /[a-zA-Z$_][a-zA-Z$0-9_]*$/g.test(f.argText)
  let isDef = !f.trimmedArgText || /^[a-zA-Z$_][a-zA-Z$0-9_]*$/g.test(f.trimmedArgText)
  if(_.isEmpty(_.trim(search))) { // --------------------------- 空
    if(f.trimmedArgText && !/([{\[(]|\|\||=|\b(var|let|const))\s*$/g.test(f.trimmedArgText)) {
      this.before = ', '
    }
    
    let isVarBefore = /^[a-zA-Z$_][a-zA-Z$0-9_.]*$/g.test(f.trimmedArgText)
    d`xx,, ➞ let xx = []`
    d`xx,, ] ➞ let xx = {}`
    d`xx(,, ➞ xx([]`
    d`[name, ] ➞ let name = ''`
    switch(f.editCodeType) {
      case 'js':
        if(f.isDouble) {
          this.value = `[${f.end}]`
          if(f.endsWithSpace) {
            this.value = `{${f.end}}`
          }
          if(isVarBefore) {
            // language=HTML
            await f.inputSync(f.beforeLastExpression + `
              ${_.includes(f.lastExpression, 'this.') ? '' : 'let'} ${f.lastExpression} = ${this.value}
            `)
            return
          }
          
          // language=JavaScript
          f.inputCode(f.argText + `
            ${this.before}${this.value}
          `)
          break
        }
        let v = `'${f.end}'`
        if(isBoolName) v = 'false'
        this.def = isDef ? `${_.includes(f.lastExpression, '.') ? '' : 'let '}${f.lastExpression} = ` : ''
        // language=JavaScript
        f.inputCode(f.beforeLastExpression + `
          ${this.def}${v}
        `)
        break
      case 'rs':
        if(f.isDouble) {
          this.value = `vec![${f.end}]`
          if(f.endsWithSpace) {
            this.value = `vec![${f.end}]`
          }
          if(isVarBefore) {
            this.def = ''
            if(isDef) {
              this.def = `${_.includes(f.lastExpression, 'self.') ? '' : 'let mut'} ${f.lastExpression} = `
            }
            // language=HTML
            await f.inputSync(f.beforeLastExpression + `
              ${this.def}${this.value}${f.endSemicolon}
            `)
            return
          }
          
          // language=JavaScript
          f.inputCode(f.argText + `
            ${this.before}${this.value}
          `)
          break
        }
        this.v = `'${f.end}'`
        if(isBoolName) this.v = 'false'
        this.def = ''
        if(isDef) {
          this.def = `${_.includes(f.lastExpression, '.') ? '' : 'let '}${f.lastExpression} = `
        }
        // language=JavaScript
        f.inputCode(f.beforeLastExpression + `
          ${this.def}${this.v}
        `)
        break
      case 'py':
        if(f.isDouble) {
          this.value = `[${f.end}]`
          if(f.endsWithSpace) {
            this.value = `{${f.end}}`
          }
          if(isVarBefore) {
            // language=HTML
            await f.inputSync(f.beforeLastExpression + `
              ${f.lastExpression} = ${this.value}
            `)
            return
          }
          
          // language=JavaScript
          f.inputCode(f.argText + `
            ${this.before}${this.value}
          `)
          break
        }
        
        this.value = 'None'
        if(isBoolName) this.value = 'False'
        this.def = ''
        if(isDef) {
          this.def = `${f.lastExpression} = `
        }
        // language=Python
        f.inputCode(f.beforeLastExpression + `
            ${this.def}${this.value}
        `)
        break
      case 'java':
      case 'cs':
        if(f.isDouble) {
          if(_.includes(f.lastExpression, '.')) {
            this.var = f.lastExpression
          }
          if(f.isCs()) {
            if(f.endsWithSpace) {
              d`dict,, ] ➞ new Dictionary`
              d`dict,,  ] ➞ new Dictionary +++ ${f.tLong({"zh-CN": "初始化", "en": "Initialize", "zh-TW": "初始化", "ja": "初期化", "es": "Inicializar", "de": "Initialisieren", "fr": "Initialiser", ko: "초기화"})}++`
              if(f.endsWithDoubleSpace){
                // language=text
                await f.inputSync(`
                  ${this.var || `Dictionary<string, string> ${f.lastExpression}`} = new Dictionary<string, string>(){
                    { [[k]], [[v]]},
                  };
                `)
                break
                
              }
              
              await f.inputSync(f.beforeLastExpression + `
                ${this.var || `Dictionary<string, object${f.end}> ${f.lastExpression}`} = new ();
              `)
              return
            }
            this.def = ''
            if(isDef) {
              this.def = `${this.var || `List<string${f.end}> ${f.lastExpression}`} = `
            }
            
            if(f.isCs()){
              // language=Text
              f.info(`
                'cs
                List<string> ls = new List<string>(){"a", "b", "c"};
                                                    └──── ${f.tLong({"zh-CN": "初始化", "en": "Initialize", "zh-TW": "初始化", "ja": "初期化", "es": "Inicializar", "de": "Initialisieren", "fr": "Initialiser", ko: "초기화"})}
                '
              `)
            }
            await f.inputSync(f.beforeLastExpression + `
              ${this.def}new ()${f.endSemicolon}
            `)
            return
          }
          if(!isVarBefore) {
            // language=HTML
            f.argText = _.replace(f.argText, /\s*,\s*$/g, '')
            await f.inputSync(f.argText + `
              , Lists.newArrayList(${f.n1})
            `)
            return
          }
          if(f.endsWithSpace) {
            d`map,, ] ➞ new HashMap`
            d`map,,  ] ➞ new HashMap +++ ${f.tLong({"zh-CN": "初始化", "en": "Initialize", "zh-TW": "初始化", "ja": "初期化", "es": "Inicializar", "de": "Initialisieren", "fr": "Initialiser", ko: "초기화"})}++`
            // language=Text
            if(f.endsWithDoubleSpace){
              // language=text
              await f.inputSync(`
                Map <String, [[(Integer)]]> ${f.lastExpression} = new HashMap(){
                  {
                    put(${f.end});
                  }
                };
              `)
              break
            }
            
            await f.inputSync(f.beforeLastExpression + `
              Map <String, [[(Integer)]]> ${f.lastExpression} = new HashMap<>();
            `)
            break
          }
          this.def = isDef ? `${this.var || `List<[[(String)]]> ${f.lastExpression}`} = ` : ''
          f.inputCode(f.beforeLastExpression + `
            ${this.def}Lists.newArrayList(${f.end})${f.endSemicolon}
          `)
          break
        }
        
        this.value = `"${f.end}"`
        this.type = 'String '
        if(isBoolName) {
          this.value = 'false'
          if(f.isCs()) {
            this.type = 'bool '
          } else {
            this.type = 'boolean '
          }
        }
        f.inputCode(f.beforeLastExpression + `
          ${_.includes(f.lastExpression, '.') ? '' : this.type}${f.lastExpression} = ${this.value};
        `)
        break
      case 'c':
        if(f.isDouble) {
          this.value = `([[(int)]] []){${f.end}}`
          
          if(isVarBefore) {
            // language=HTML
            await f.inputSync(f.beforeLastExpression + `
              ${f.lastExpression} = ${this.value}
            `)
            return
          }
          
          // language=JavaScript
          f.inputCode(f.argText + `
            ${this.before}${this.value}
          `)
        }
        break
      default:
        break
    }
  } else {
    d`xxx,i ➞ xxx[i]`
    d`xxx,k ➞ xxx[k]`
    
    d`name,f ➞ let name = false`
    d`name,n ➞ let name = null`

    d`name,,1 ➞ let name = 1`
    d`name,,f ➞ let name = false`
    d`[name,,abc ] ➞ let name = 'abc'`
    d`[num,,123 ] ➞ let num = 123`
    d`[num,,n ] ➞ let num = null`
    
    d`,,123 ] ➞ '1', '2', '3'`
    d`,,nn ] ➞ 'n', 'n'`
    if(isIndex) {
      // language=HTML
      f.inputCode(`
        ${argStr}[${_.size(search)>1 ? _.trim(search.substring(2)) : search}]
      `)
    } else if(isEndVar) {
      
      let {defineStr} = parseValue(argStr, _.trimStart(search), {isDouble: false})
      if(/['"`]+.* /g.test(defineStr)) { // ,,aa bb
        let {defineStr: v} = parseValue(argStr, _.trimStart(search), {isDouble: true})
        defineStr = v
      }
      // language=HTML
      f.inputCode(`
        ${defineStr}
      `)
    }
    
  }
}








