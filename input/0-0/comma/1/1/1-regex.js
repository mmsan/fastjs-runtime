// @id 5O6PKAqUasdGfik6Od7Okk
import {refName, replaceName, nameGroup} from "#/input/code/base/regexp.js";


export function isIn(argStr) {
  let isSimple = false
  let isInRegex = false
  let isForFast = false
  let lang = false
  let argStrEncode = f.encodeQuotes(argStr)
  switch(f.editCodeType) {
    case 'js':
      if(f.isEditFast() &&
        (/^\s*\/\/\s*!?>>>\s*/g.test(argStrEncode) ||
          /^\s*\/\/\s*!?<<<?\s*/g.test(argStrEncode))) {
        isSimple = true
        isForFast = true
        isInRegex = true
        break
      }
      if(!(_.includes(argStrEncode, '/') || _.includes(argStrEncode, 'new RegExp'))) break
      
      if(/(?<!(\\|\/|\d\s*))\/([^\/]*|([^\/]*\\\/[^\/]*)*)$/g.test(argStrEncode)) {
        isSimple = true
        isInRegex = true
        break
      }
      if(/new RegExp\s*\(['"`]/g.test(argStrEncode)) {
        isInRegex = true
        break
      }
      break
    case 'cs':
      if(!/\bRegex\b/g.test(argStrEncode) && !/^\s*@"/g.test(argStrEncode)) break
      if(_.includes(argStrEncode, '@"')) {
        isSimple = true
        isInRegex = true
        break
      }
      isInRegex = _.includes(argStrEncode, '"') && !argStr.includes('@"')
      break
    case 'py':
      if(!/\bre\b/g.test(argStrEncode)) break
      if(/[rf]+['"]/g.test(argStrEncode)) {
        isSimple = true
        isInRegex = true
        break
      }
      isInRegex = _.includes(argStrEncode, '"')
      break
    case 'java':
      if(/\b(replaceAll|matches|Pattern)\b/g.test(argStrEncode)) {
        isInRegex = true
      }
      break
    default:
      // linux shell
      if(/\.sh\b/g.test(f.fast.currentWindow.title)) {
        let isAwk = /\bawk\b.*?['"].*\//g.test(argStrEncode)
        if(isAwk) {
          lang = 'awk'
        }
        
        if(isAwk || /\be?grep\s+(-P)?\s*['"]/g.test(argStrEncode) ||
          /\bnl\b.*?-b\b.*?p['"]/g.test(argStrEncode) ||
          /\bsed\b.*?-re?\b.*?['"]s\//g.test(argStrEncode)
        ) {
          isSimple = true
          isInRegex = true
        }
      }
      break
  }
  
  
  // regVar
  if(!isInRegex) {
    if(/(\breg[a-zA-Z$0-9_]*|[a-zA-Z$_][a-zA-Z$0-9_]*Reg[a-zA-Z$0-9_]*)\s*(?<![!=><])=(?![=>])/g.test(argStr)) {
      isInRegex = true
      isSimple = false
    }
  }
  
  
  return {isSimple, isInRegex, isForFast, lang}
}

export async function main({argStr, child, search}) {
  let {isSimple, isInRegex, isForFast, lang} = isIn(argStr)
  if(!isInRegex) {
    let isInString = /['"`]/g.test(f.encodeQuotes(argStr))
    if(isInString) {
      if(['c'].includes(f.editCodeType)) {
        // ,0 ➞ \0
        if(search === '0') {
          // language=HTML
          f.inputCode(argStr + `
            \\0
          `)
          return
        }
        return
      }
      
      
      d`,n ➞ \\n`
      d`,y ➞ \\"`
      if(search === 'n') {
        // language=HTML
        f.inputCode(argStr + `
          \\n
        `)
        return
      }
      if(search === 'y') {
        // language=HTML
        f.inputCode(argStr + `
          \\"${f.end}\\"
        `)
        return
      }
      
      
      if(search.includes('>>')) {
        d`,>>name ➞ 替换中使用命名分组`
        d`,>>1 ➞ 替换中使用分组`
        if(/^\s*>>\s*[a-zA-Z$_][a-zA-Z$0-9_]*/g.test(search)) {
          
          let name = _.first(search.match(/(?<=^\s*>>\s*)[a-zA-Z$_][a-zA-Z$0-9_]*/g))
          let reName = replaceName(name)
          // language=HTML
          f.inputCode(argStr + `
            ${reName}
          `)
          return true
        }
        
        if(/^\s*>>\s*\d+/g.test(search)) {
          
          let name = _.first(search.match(/(?<=^\s*>>\s*)\d+/g))
          let reName = replaceName(name)
          // language=HTML
          f.inputCode(argStr + `
            ${reName}
          `)
          return true
        }
      }
    }
    
    return
  }
  
  let searchtrim = _.trim(search)
  let backslash = isSimple ? '\\' : '\\\\'
  
  
  if(searchtrim === '') {
    d`[,] ➞ []`
    d`[, ] ➞ [　 \\t]`
    d`[,,] ➞ ^$`
    d`[,, ] ➞ \\[\\]`
    d`[,,  ] ➞ \\(\\)`
    d`[,,   ] ➞ \\{\\}`
    if(f.isDouble) {
      if(search === '') {
        let argStr_ = f.encodeQuotes(argStr)
        argStr_ = _.replace(argStr_, /\\['"`]/g, f.replaceEncode)
        
        if(f.isJs()) {
          if(isForFast) {
            this.body = _.last(_.split(argStr_, /^\s*\/\/\s*(>>>|>>|<<<?)\s*/g))
          } else if(isSimple) {
            this.body = _.last(_.split(argStr_, /(?<!\\)\//g))
          } else {
            this.body = _.last(_.split(argStr_, /`/g))
          }
        } else if(f.isPy()) {
          this.body = _.last(_.split(argStr_, /'/g))
        } else {
          this.body = _.last(_.split(argStr_, /"/g))
        }
        
        this.body = f.decodeString(this.body)
        if(this.body) {
          argStr = _.replace(argStr, new RegExp(`${_.escapeRegExp(this.body)}$`, 'g'), '')
        }
        
        if(/(^\^|\$$)/g.test(this.body)) {
          this.body = _.replace(this.body, /(^\^|\$$)/g, '')
        } else {
          this.body = `^${this.body || f.end}$`
        }
        
        // language=HTML
        f.inputCode(argStr + `
          ${this.body}
        `)
        return
      }
      search = search.substring(0, _.size(search) - 1)
    }
    let c = '['
    if(_.endsWith(search, '  ')) {
      c = '[　 \\t]'
    } else if(_.endsWith(search, ' ')) {
      c = '[　 \\t]'
    }
    if(f.isDouble) {
      c = `${backslash}${c}${f.end}${backslash}${f.getBackBracket(c)}`
    } else {
      c = `${c}${f.end}${f.getBackBracket(c)}`
    }
    // language=HTML
    f.inputCode(argStr + `
      ${this.c || c}
    `)
    return true
  }
  
  
  if(f.isDouble && searchtrim) {
    d`[,,abc] ➞ [abc]`
    d`[,,abc ] ➞ [^abc]`
    if(_.chain(searchtrim).countBy().values().every((v, k) => v === 1).value()) {
      // language=HTML
      f.inputCode(f.argText + `
        [${f.endsWithSpace ? '^' : ''}${escape(searchtrim)}]
      `)
      return
    }
  }
  
  
  let nReg = `r?${backslash}n`
  
  if(f.endsWithSpace && searchtrim === 'n') {
    d`,n ➞ \\r?\\n`
    d`[,n ] ➞ (\\r?\\n|^)`
    d`[,n  ] $ ➞ (\\r?\\n|$)`
    let c = '^'
    if(_.endsWith(search, '  ')) {
      c = '$'
    }
    // language=HTML
    f.inputCode(argStr + `
      (${backslash}${nReg}|${c})
    `)
    return
  }
  
  if(searchtrim === '<') {
    d`[,<] ➞ (?<=)`
    d`[,< ] ➞ (?<!)`
    let c = `(?<${f.endsWithSpace ? '!' : '='}${f.end})`
    // language=HTML
    f.inputCode(argStr + `
      ${c}
    `)
    return
  }
  
  if(searchtrim === '>') {
    d`[,>] ➞ (?=)`
    d`[,> ] ➞ (?!)`
    let c = `(?${f.endsWithSpace ? '!' : '='}${f.end})`
    // language=HTML
    f.inputCode(argStr + `
      ${c}
    `)
    return
  }
  
  if(search.includes('>>')) {
    d`,>>name ➞ 分组命名(已经有同名 ➞ 引用|替换)`
    d`,>>1 ➞ \\1`
    d`",>>name]" ➞ 替换中使用命名分组`
    if(/^\s*>>\s*[a-zA-Z$_][a-zA-Z$0-9_]*/g.test(search)) {
      
      let name = _.first(search.match(/(?<=^\s*>>\s*)[a-zA-Z$_][a-zA-Z$0-9_]*/g))
      let name_ = nameGroup(argStr, name)
      let nameOld = nameGroup('(', name)
      if(_.includes(argStr, nameOld)) {
        let replace = replaceName(name)
        if(_.includes(argStr, name) && !_.includes(f.encodeString(argStr), name)) {
          name_ = argStr + replace
        } else {
          name_ = argStr + refName(name)
        }
      }
      // language=HTML
      f.inputCode(`
        ${name_}
      `)
      return true
    }
    
    
    if(/^\s*>>\s*\d+/g.test(search)) {
      
      let name = _.first(search.match(/(?<=^\s*>>\s*)\d+/g))
      // language=HTML
      f.inputCode(argStr + `
        \\${name}
      `)
      return true
    }
    
  }
  
  function getSymbo(char) {
    let c = char
    if(char === 's' || char === 'S') {
      if(f.endsWithSpace) {
        c += '+'
      } else {
        c += '*'
      }
    } else if(char === 'n') {
      c = nReg
    } else if(char === 'd') {
      c += '+'
    } else if(char === 'b' && f.endsWithSpace) {
      c = `(${backslash}b|^|${backslash}s)`
    }
    return c
  }
  
  
  if(searchtrim === 'l') {
    d`[,l] ➞ |`
    d`[,l ] ➞ \\|`
    d`[,l  ] ➞ \\\\`
    if(search === 'l  ') {
      // language=HTML
      f.inputCode(argStr + `
        ${backslash}${backslash}
      `)
      return true
    } else if(search === 'l ') {
      // language=HTML
      f.inputCode(argStr + `
        ${backslash}|
      `)
      return true
    } else if(search === 'l') {
      // language=HTML
      f.inputCode(argStr + `
        |
      `)
      return true
    }
  }
  
  let searchLower = _.toLower(searchtrim)
  
  if(searchLower === 's') {
    d`[,s  ] ➞ ^\\s*`
    if(search === 's  ') {
      // language=HTML
      f.inputCode(argStr + `
        ^${backslash}s*
      `)
      return true
    }
  }
  
  this.isS = ['s', 'n', 'd', 'w', 't', 'b'].includes(searchLower)
  this.isSS = ['ss', 'nn', 'dd', 'ww', 'tt', 'bb'].includes(searchLower)
  if(this.isS || this.isSS) {
    d`,s ➞ \\s* \`n\` \`d\` \`w\` \`t\` \`b\``
    d`,bb ➞ \\b end \\b`
    d``
    d`[,] ➞ []`
    d`[, ] ➞ [　 \\t]`
    d``
    d`[,,] ➞ ^$`
    d`[,, ] ➞ \\[\\]`
    d`[,,  ] ➞ \\(\\)`
    d`[,,   ] ➞ \\{\\}`
  }
  // ,s ➞ \s*
  if(this.isS) {
    let c = getSymbo(searchtrim)
    if(lang === 'awk' && searchLower === 'd') {
      c = '[0-9]+'
    }
    // language=HTML
    f.inputCode(argStr + `
      ${/^[a-zS]+/g.test(c) ? backslash : ''}${c}
    `)
    return true
  }
  
  // ,bb ➞ \b end \b
  if(this.isSS) {
    let c = getSymbo(searchtrim[0])
    // language=HTML
    f.inputCode(argStr + `
      ${/^[a-z]+/g.test(c) ? backslash : ''}${c}${f.end}${/^[a-z]+/g.test(c) ? backslash : ''}${c}
    `)
    return true
  }
  
  
  
  if(['\'', '"', '\'\'', '""'].includes(searchLower)) {
    d`,' ➞ ['"\`]`
    d`,'' ➞ (['"\`]) end \\1`
    
    let c = '\'"`'
    if(f.isCs() && f.argText.includes('@"')) {
      c = '\'""`'
    }
    
    if(!_.includes(f.encodeString(_.replace(argStr, /\\\[/g, '')), '[')) {
      c = `[${c}]`
    }
    
    if(_.size(searchtrim) === 2) {
      let q = nameGroup(`(${c}`, 'q')
      let qRef = refName('q')
      
      let text = nameGroup(`((?:${backslash}${backslash}[\\s\\S]|(?!${qRef})[^${backslash}${backslash}])*`, 'text')
      let textRef = refName('text')
      
      // language=HTML
      f.inputCode(argStr + `
        ${q})${text})${f.end}${qRef}
      `)
      return true
    }
    f.show(['  2 :| c '+'\n     | ', c], true)
    // language=HTML
    f.inputCode(argStr + `
      ${c}
    `)
    return true
  }
  
  if(/^\d{1,2}(\s+\d{1,2})?$/g.test(searchtrim)) {
    d`[,2] ➞ {2}`
    d`[,2 ] ➞ {2,}`
    d`[,2  ] ➞ {,2}`
    d`[,2 5] ➞ {2,5}`
    let ss = _.split(searchtrim, /\s+/g)
    if(_.size(ss) === 2) {
      // language=HTML
      f.inputCode(f.argText + `
        {${ss[0]},${ss[1]}}
      `)
      return
    }
    if(_.size(ss) === 1) {
      if(f.endsWithDoubleSpace) {
        // language=HTML
        f.inputCode(f.argText + `
          {1,${ss[0]}}
        `)
        return
      }
      if(f.endsWithSpace) {
        // language=HTML
        f.inputCode(f.argText + `
          {${ss[0]},}
        `)
        return
      }
      
      // language=HTML
      f.inputCode(f.argText + `
        {${ss[0]}}
      `)
      return
    }
  }
  let searchtrim_ = _.escapeRegExp(searchtrim)
  if(searchtrim_ !== searchtrim) {
    d`,(x) ➞ \\(x\\)`
  }
  d`,a b ➞ (a|b)`
  d`,abc ➞ [abc] (无转义)`
  if(_.includes(searchtrim, ' ')) {
    let ss = _.split(searchtrim, /\s+/g)
    ss = _.map(ss, (v, k) => {
      return escape(v)
    })
    this.left= /(\(|\|)\s*$/g.test(argStr) ? '' : '('
    this.right= /(\(|\|)\s*$/g.test(argStr) ? '' : ')'
    // language=HTML
    f.inputCode(argStr + `
      ${this.left}${_.join(ss, '|')}${this.right}
    `)
    return true
  }

  
  function escape(str) {
    let searchtrim_ = _.escapeRegExp(str)
    searchtrim_ = _.replace(searchtrim_, /\\/g, `${backslash}`)
    return searchtrim_
  }
  
  // 转义 (含 /)
  if(f.isJs() && /\//g.test(searchtrim)) {
    d`,/ ➞ \\/`
    d`,/ ] ➞ [/\\]`
    d`,\\ ➞ \\\\`
    if(f.endsWithSpace && searchtrim === '/') {
      searchtrim = '/\\'
      let searchtrim_ = escape(searchtrim)
      // language=HTML
      f.inputCode(argStr + `
        [${searchtrim_}]
      `)
      return true
    }
    
    let searchtrim_ = escape(searchtrim)
    
    if(searchtrim === '/' && isSimple && f.isJs()) {
      searchtrim_='\\/'
    }
    // language=HTML
    f.inputCode(argStr + `
      ${searchtrim_}
    `)
    return true
  }
  
  // 转义
  if(searchtrim_ !== searchtrim) {
    f.inputCode(argStr + `
      ${_.replace(searchtrim_, /\\/g, backslash)}
    `)
    return true
  }
  
  if(searchtrim) {

    if(_.chain(searchtrim).countBy().values().every((v, k) => v === 1).value()) {
      // language=HTML
      f.inputCode(f.argText + `
        [${f.endsWithSpace ? '^' : ''}${searchtrim}]
      `)
      return
    }
  }
  
}












