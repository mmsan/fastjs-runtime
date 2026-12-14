/// 修改自己
// @id 4zba9wVOJ8KmsX4HRuZ3TA
export async function main({argStr, child, search}) {
  let {argStrTrim} = f.parseArgs(argStr)
  
  if(f.isPy()) {
    if(_.includes(_.trim(search), ' this ')) {
      search = _.replace(search, ' this ', ' self.')
    }
    
    if(_.includes(_.trim(search), ' self ')) {
      search = _.replace(search, ' self ', ' self.')
    }
  } else {
    if(_.includes(_.trim(search), ' this ')) {
      f.argText = _.replace(f.argText, /(?<=^\s*)[a-zA-Z][a-zA-Z$\d]*\s+[a-zA-Z$_][a-zA-Z$\d_]*\s*=\s/g, '')
      argStr = f.argText
      argStrTrim = _.trim(argStr)
      
      search = _.replace(search, ' this ', ' this.')
    }
  }
  
  
  let type = ''
  if(f.isCs()) {
    type = 'var '
  } else if(f.isJs()) {
    type = 'let '
  }
  
  switch(child) {
    case '=':
    case 'v':
      // xx.v t name ➞ this.name = xx
      if(/^t\s+[a-zA-Z$_][a-zA-Z$0-9_]*\s*$/g.test(f.searchArgStr)) {
        // language=HTML
        f.inputCode(f.leadingWhitespace + `
          ${f.isPy() ? 'self' : 'this'}.${_.trim(_.replace(f.searchArgStr, /^t\s+/g, ''))} = ${f.trimmedArgText}
        `)
        return
      }
      
      
      // [obj.v] a b ➞ let {a, b} = obj
      // [arr.v ] a b ➞ let [a, b] = obj
      if(/v\s+([a-zA-Z$_][a-zA-Z$\d_]*\s*){2,}/g.test(f.search)) {
        let vars = _.split(_.replace(_.trim(f.search), /^v\s+/g, ''), /\s+/g)
        if(_.size(vars) > 1) {
          if(f.isJs()) {
            _.remove(vars, (v, i) => v === '_')
            
            if(f.endsWithSpace) {
              f.inputCode(f.leadingWhitespace + `
              let [${_.join(vars, ', ')}] = ${f.trimmedArgText}
            `)
            } else {
              f.inputCode(f.leadingWhitespace + `
              let {${_.join(vars, ', ')}} = ${f.trimmedArgText}
            `)
            }
            
            return
          }
        }
      }
      
      
      // [v xxx ] ➞ let xxx =
      let name = search.substring(1)
      if(/v\s+[a-zA-Z$_][a-zA-Z$\d_]*\s+/g.test(f.search)) {
        switch(f.editCodeType) {
          case 'js':
            if(_.trim(name) !== '_' && f.keywords().includes(_.trim(name))) {
              // language=HTML
              f.info(`
                **${f.tLong({"zh-CN": "设置变量失败", "en": "Failed to set variable", "zh-TW": "設定變數失敗", "ja": "変数の設定に失敗しました", "es": "No se pudo establecer la variable", "de": "Variable konnte nicht gesetzt werden", "fr": "Échec de la définition de la variable", ko: "변수를 설정하지 못했습니다"})}**
                **${_.trim(name)}** ${f.tLong({"zh-CN": "是关键字|保留关键字", "en": "is a keyword or reserved keyword", "zh-TW": "是關鍵字或保留關鍵字", "ja": "はキーワードまたは予約語です", "es": "es una palabra clave o reservada", "de": "ist ein Schlüsselwort oder reserviertes Wort", "fr": "est un mot-clé ou un mot réservé", ko: "은(는) 키워드 또는 예약어입니다"})}
              `, true, {tag: 'err-var'})
              return
            }
            break
        }
        
        search = `v ${getType()}${name}`
      }
      
      
      if(_.startsWith(search, '=') || _.startsWith(search, 'v')) {
        search = search.substring(1)
      } else {
        search = search.replace('self', '')
      }
      
      // v name a ➞ let name='a'
      if(_.isEmpty(_.trim(f.argText)) && !_.isEmpty(_.trim(search))) {
        let regex = /(?<name>[a-zA-Z$_][a-zA-Z$\d_]*)\s+(?<value>.*)/g
        let matchArr
        while ((matchArr = regex.exec(search)) != null) {
          let name = matchArr.groups.name
          let value = matchArr.groups.value
          
          f.lastExpression = name
          const {main: vmain} = vJsModule
          vmain.call(this, {search: 'v ' + value, argStr: name})
          
          return
        }
      }
      
      
      search = _.trim(search)
      // xxx = 123.v ➞ 123  (去除 xxx=)
      if(_.isEmpty(search)) {
        let regExp = /^\s*([a-zA-Z$_][a-zA-Z$0-9\._]*\s+)?[a-zA-Z$_][a-zA-Z$0-9\._\[\]]*\s*=\s*/g
        if(regExp.test(argStr)) {
          argStr = _.replace(argStr, regExp, '')
          f.inputCode(f.leadingWhitespace + `
            ${argStr}
          `)
          return
        }
        
        
        if(f.isCs()) {
          f.inputPostfix(argStr, '.var')
          return
        }
        
        let self = getVarName(argStrTrim)
        let type = getType()
        if(type) type += ' '
        
        if(_.isEmpty(_.trim(search))) type = ''
        if(f.endsWithSpace) {
          type = 'let '
          if(f.isCs()) type = 'var '
        }
        
        // xx.v ➞ let xx_ = xx
        if(self === argStrTrim && _.isEmpty(_.trim(type))) {
          type = 'let '
          self += '_'
          if(f.isCs()) type = 'var '
        }
        
        
        if(_.startsWith(self, 'this.')) {
          type = ''
        }
        
        if(!f.searchArgStr && f.endsWithSpace) {
          type = ''
          self = f.end
        }
        // language=HTML
        f.inputCode(`
          ${type}${self} = ${argStrTrim}${f.endSemicolonSure}
        `)
        return
      }
      
      
      // xxx=x.v 2 ➞ xxx2=x
      // xxx=x.v _ ➞ xxx_=x
      if(!f.isPy() && /^([a-zA-Z$_][a-zA-Z$0-9_]*\s+)(\d+|_)$/g.test(search)) {
        if(_.includes(search, ' ')) {
          let ss = _.split(search, /\s+/g)
          search = ss[1]
        }
        ss = _.split(argStrTrim, '=')
        if(/(?<=^\s*([A-Za-z0-9]+)?\s*[a-zA-Z$_][a-zA-Z$\d_]*\s*)=(?![=>])/g.test(argStrTrim)) {
          // 有=
          search = _.trimEnd(_.replace(_.first(ss), /\d+\s*$/g, '')) + _.trim(search)
          // language=HTML
          f.inputCode(`
            ${type}${search} = ${_.chain(ss).tail().join('=').trimStart().value()}${f.endSemicolonSure}
          `)
          return
        } else {
          // 无= ➞ let xxx
          let self = getVarName(argStrTrim)
          self = _.trimEnd(_.replace(self, /\d+\s*$/g, '')) + search
          if(f.isJs()) {
            self = `let ${self}`
          } else if(f.isCs()) {
            self = `var ${self}`
          }
          // language=HTML
          f.inputCode(`
            ${self} = ${_.chain(ss).join('=').trimStart().value()}${f.endSemicolon}
          `)
          return
        }
      }
      
      
      if(f.isPy()) {
        ss = _.split(argStrTrim, '=')
        if(/^[a-zA-Z$_][a-zA-Z$\d_]*\s*=/g.test(argStrTrim)) {
          // .v 2 ➞ xxx2 =
          if(/^(\-)?\d+(\.\d+)?$/g.test(search)) search = _.replace(_.first(ss), /\d*\s*$/g, '') + search
          // language=HTML
          f.inputCode(`
            ${search} = ${_.chain(ss).tail().join('=').trimStart().value()}
          `)
        } else {
          let self = getVarName(argStrTrim)
          if(/^(\-)?\d+(\.\d+)?$/g.test(search)) {
            self = _.replace(self, /\d+\s*$/g, '') + search
          } else {
            self = search
          }
          if(_.includes(self, ' ')) self = _.replace(self, /\s+/g, ', ')
          
          // + global | nonlocal
          if(!f.endsWithSpace && !f.endsWithDoubleSpace && _.startsWith(argStr, f.leadingWhitespace)) {
            await addGlobal(self)
            return
          }
          
          // language=HTML
          f.inputCode(`
            ${self} = ${_.chain(ss).join('=').trimStart().value()}
          `)
        }
        return
      }
      
     
      
      if(f.isJs() && _.includes(search, ' ') && !/\bthis\./g.test(search)) {
        let ss = _.split(_.trim(search), /\s+/g)
        if(!_.some(ss, (v, k) => _.includes(f.keywords(), v))) search = `let [${_.join(ss, ', ')}]`
      }
      if(!_.includes(_.trim(search), ' ') && /^\s*[A-Za-z0-9]+\s+[a-zA-Z$_][a-zA-Z$\d_]*\s*=/g.test(argStrTrim)) {
        if(search === 'this') {
          argStrTrim = _.replace(argStrTrim, /[A-Za-z0-9]+\s+(?=[a-zA-Z$_][a-zA-Z$\d_]*\s*=)/g, search + '.')
        } else {
          argStrTrim = _.replace(argStrTrim, /(?<=^\s*[A-Za-z0-9]+\s+)[a-zA-Z$_][a-zA-Z$\d_]*(?=\s*=)/g, search)
        }
        f.inputCode(argStrTrim)
        return
      }
      // xx=yy.v let ➞ let xx=yy
      if(f.isJs() && ['let', 'const', 'var'].includes(search.trim())) {
        if(/^[a-zA-Z$_][a-zA-Z$\d_]*\s*=/g.test(argStrTrim)) {
          // language=HTML
          f.inputCode(`
            ${_.trim(search)} ${argStrTrim}
          `)
          
          return
        }
      }
      // x=y.v let xx ➞ let xx=y
      if(f.isJs() && /^\s*[A-Za-z0-9]+\s+[a-zA-Z$_][a-zA-Z$\d_]*\s*$/g.test(search)) {
        if(/^[a-zA-Z$_][a-zA-Z$\d_]*\s*=\s*(?!=)/g.test(argStrTrim)) {
          // language=HTML
          f.inputCode(`
            ${_.trim(search)} = ${_.replace(argStrTrim, /^[a-zA-Z$_][a-zA-Z$\d_]*\s*=\s*/g, '')}
          `)
          return
        }
      }
      
      search = _.replace(search, /let (?=this\.)/g, '')
      
      search = _.replace(search, /(let )+/g, 'let ')
      
      search = _.replace(search, /(?<=^\s*)let(?=\s*$)/g, v => {
        if(_.endsWith(f.search, 'let ')) return `let [${f.end}] `
        return `let {${f.end}} `
      })
      
      
      // List<Long> list ➞ List<Long> xxx
      if(!_.includes(search, ' ') && f.isJava() && _.includes(argStrTrim, '=')) {
        argStrTrim = _.replace(argStrTrim, /(?<=^[^\s]+\s*)[a-zA-Z$_][a-zA-Z$\d_]*(?=\s*=)/g, search)
        // language=JavaScript
        f.inputCode(`
          ${argStrTrim}
        `)
        return
      }
      
      if((f.isC() || f.isJava()) && f.endsWithSpace) search = `[[(int)]] ` + search
      if(f.isRs()) search = `let ` + search
      argStrTrim = _.replace(argStrTrim, /(?<=^\s*)[a-zA-Z$_][a-zA-Z$0-9_]*\s*=\s*(?![=>])/, '')
      
      if(['_', '2'].includes(search)) {
        search = type + getVarName(argStrTrim) + search
      }
      // b.v a  ] ➞ let {a} = b
      if(f.isJs() && f.endsWithDoubleSpace) {
        let ss = _.split(_.trim(f.searchArgStr), /\s+/g)
        if(!_.some(ss, (v, k) => _.includes(f.keywords(), v))) search = `let {${_.join(ss, ', ')}}`
      }
      
      // language=JavaScript
      f.inputCode(`
        ${search} = ${argStrTrim}${f.endSemicolon}
      `)
      break
    default:
      break
  }
  
  
}

import * as vJsModule from "./comma/1/1/v.js";
export function getVarName(argStrTrim) {
  if(f.isJs()) {
    argStrTrim = _.replace(argStrTrim, /\/[gi]/g, '')
  }
  let argStrTrim_ = _.replace(f.clearString(argStrTrim), /[a-zA-Z$_][a-zA-Z$\d_]*\.[a-zA-Z$_][a-zA-Z$\d_]*/g, '')
  
  argStrTrim_ = _.replace(argStrTrim_, /[a-zA-Z$_][a-zA-Z$\d_]*\s*\(/g, '')
  if(f.isPy()) {
    argStrTrim_ = _.replace(argStrTrim_, /(?<=:).+/g, '')
    argStrTrim_ = _.replace(argStrTrim_, /([a-zA-Z$_][a-zA-Z$\d_]*[\s,]*)+:/g, '')
  }
  let ms = argStrTrim_.match(/[a-zA-Z$_][a-zA-Z$\d_]*(?![a-zA-Z$\d_]*\s*=)/g)
  
  ms = _.difference(ms, f.keywords())
  
  if(_.isEmpty(ms)) {
    argStrTrim_ = argStrTrim
    argStrTrim_ = _.replace(argStrTrim_, /\.?[a-zA-Z$_][a-zA-Z$\d_]*\s*\(/g, '(')
    ms = argStrTrim_.match(/(?<!\.[a-zA-Z$_]*)[a-zA-Z$_][a-zA-Z$\d_.]*(\s*=)?/g)
    _.remove(ms, m => _.endsWith(m, '='))
  }
  
  ms = _.difference(ms, f.keywords())
  
  
  // this.xxx | self.xxx
  if(_.isEmpty(ms)) {
    argStrTrim_ = argStrTrim
    argStrTrim_ = _.replace(argStrTrim_, /[a-zA-Z$_][a-zA-Z$\d_]*\s*\(/g, '|')
    ms = argStrTrim_.match(/(this|self)\.[a-zA-Z$_][a-zA-Z$\d_]*(\s*=)?/g)
    _.remove(ms, m => _.endsWith(m, '='))
  }
  
  // xx.xxx | xx.xxx
  if(_.isEmpty(ms)) {
    argStrTrim_ = argStrTrim
    argStrTrim_ = _.replace(argStrTrim_, /[a-zA-Z$_][a-zA-Z$\d_]*\s*\(/g, '|')
    ms = argStrTrim_.match(/[a-zA-Z$_][a-zA-Z$\d_]*\.[a-zA-Z$_][a-zA-Z$\d_]*(\s*=)?/g)
    _.remove(ms, m => _.endsWith(m, '='))
  }
  
  ms = ms || []
  
  let self = ms[0]
  
  if(self === '$') {
    return getVarName(_.replace(argStrTrim, /\$/, ''));
  }
  
  return self
}


function getType() {
  switch(f.editCodeType) {
    case 'js':
      return 'let'
    case 'cs':
    case 'go':
      return 'var'
    default:
      return ''
  }
}


async function addGlobal(name) {
  // language=HTML
  await f.inputSync(f.beforeLastExpression + `
    ${name}${f.n1}${f.end} = ${f.trimmedArgText}
  `)
  
  
  function getRegx(bsDef) {
    return new RegExp(`(?<=(^|\\r?\\n))${bsDef}([a-zA-Z$_][a-zA-Z$0-9_]*\\s*,\\s*)*${_.escapeRegExp(name)}(\\s*,\\s*[a-zA-Z$_][a-zA-Z$0-9_]*)*\\s*=`)
  }
  
  let scope = ''
  let isCurrentFun = true
  let nCurrentFun = 0
  let deepFun = 0
  let {t, n} = await f.ctrlWUntil(async t => {
    if(isCurrentFun) nCurrentFun++
    let isFun = /^\s*def\s/g.test(t)
    if(isFun) {
      if(deepFun++ > 2) return true
    }
    if(isCurrentFun && isFun) {
      if(new RegExp(`^\\s*def\\b.*\\b${_.escapeRegExp(name)}\\b`, 'g').test(t)) {
        return true
      }
      isCurrentFun = false
    }
    let hasCurrentFun = isCurrentFun && (
      new RegExp(`\\b(global|nonlocal)\\s+.*\\b${_.escapeRegExp(name)}\\b`, 'g').test(t) ||
      _.first(t.match(getRegx(' *'))) // 出现过 xxx =
    )
    if(hasCurrentFun) return true
    if(!isCurrentFun) {
      
      let defGlobal = _.first(t.match(getRegx('')))
      if(defGlobal) {
        scope = 'global'
        return true
      }
      if(/\r?\n\S/g.test(t)) return
      if(new RegExp(`\\r?\\n\\s*global\\s+([a-zA-Z$_][a-zA-Z$0-9_]*\\s*,\\s*)*\\b${_.escapeRegExp(name)}\\b(\\s*,\\s*[a-zA-Z$_][a-zA-Z$0-9_]*)*`, 'g').test(t)) {
        scope = 'global'
        return true
      }
      
      if(new RegExp(`\\bdef\\s+.*\\b${_.escapeRegExp(name)}\\b`, 'g').test(t)) {
        scope = 'nonlocal'
        return true
      }
      
      let def = _.first(t.match(getRegx(' *')))
      if(def) {
        scope = 'nonlocal'
        return true
      }
    }
  })
  
  await f.ctrlShiftW(n)
  if(scope) {
    let bspace = ''
    let {t, n} = await f.ctrlWUntil(t => {
      if(/^\s*def\s/g.test(t)) {
        bspace = t.match(/^\s*/g)
        return true
      }
    })
    
    t = _.replace(t, /\n/, '\n' + bspace + f.indentSpace + scope + ' ' + name + '\n')
    await f.pasteWithoutPosition(t)
  }
  // language=HTML
  await f.scriptSync(`
    tab
  `)
}











