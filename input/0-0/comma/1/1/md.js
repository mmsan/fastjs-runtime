// @id 5Rfs5iKSmdsjSynwzhprGB
import {parseValue} from "./v.js";


export function main({argStr, child, search}) {
  if (!f.isEditMd()) return
  if (/^redis---/g.test(f.fast.currentWindow.title)) return
  let searchTrim = _.trim(search)
  // ,,123 ➞ 1 & 2 & 3 //
  if (f.isDouble && /(-?[A-Za-z0-9■*](\/[A-Za-z0-9■*])?){2,}/g.test(search)) {
    search = _.replace(search, /(\d)/g, '$1 ')
    let ss = _.split(searchTrim, /\s+/g)
    if (f.isDouble && !_.includes(searchTrim, ' ')) {
      ss = searchTrim.match(/-?[A-Za-z0-9](\/[A-Za-z0-9])?/g)
    }
    ss = _.compact(ss)
    ss = _.map(ss, (v, k) => {
      return _.replace(v, /([A-Za-z])(\d+)/g, '$1_{$2}');
    })
    // language=HTML
    f.inputCode(`
      ${_.join(ss, f.endsWithSpace ? ' \\\\ ' : ' & ')} \\\\
    `)
    return true
  }
  
  // region $$
  // [,,] ➞ $...$
  if (f.isDouble && _.isEmpty(_.trim(search)) && !_.endsWith(f.search, `  `)) {
    if (_.trim(argStr) === '*' && f.endsWithSpace) {
      f.inputCode(`
        * $$
          ${f.end}
          $$
      `)
      return true
    }
    if (f.endsWithSpace) {
      // language=HTML
      f.inputCode(argStr + `
        $$
        ${f.end}
        $$
      `)
      return true
    }
    // language=HTML
    f.inputCode(argStr + `
      $${f.end}$
    `)
    return true
  }
  // endregion
  
  
  if (f.isDouble) {
    argStr += ','
    f.isDouble = false
  }
  
  // region symbol
  // ,r ➞ Rⁿ
  // ,rm ➞ Rⁿ(上标换成 m )
  if (!f.isDouble && ['r', 'rn', 'rm', 'r2', 'r3', 'r4'].includes(searchTrim)) {
    let index = searchTrim[1]||''
    // language=HTML
    f.inputCode(argStr + `
      \\Bbb{R}^${index}
    `)
    return true
  }
  
  
  // [,=] ➞ ≠
  if (!f.isDouble && search === '=') {
    // language=HTML
    f.inputCode(argStr + `
      ≠
    `)
    return true
  }
  
  // [,] ➞ [\,]
  if (!f.isDouble && !search) {
    // language=HTML
    f.inputCode(argStr + `
      \\,
    `)
    return true
  }
  
  
  // ,[ ] ➞ [\ ]
  // ,[  ] ➞ \quad
  // ,[   ] ➞ \qquad
  if (!f.isDouble && search && _.isEmpty(searchTrim)) {
    let s = '\\ '
    switch (search) {
      case ' ':
        s = '\\ '
        break
      case '  ':
        s = '\\quad ' + f.end
        break
      default:
        s = '\\qquad ' + f.end
        break
    }
    // language=HTML
    f.inputCode(argStr + `
      ${s}
    `)
    return true
  }
  
  //[,*] ➞ \times
  //[,* ] ➞ \cdot
  if (!f.isDouble && searchTrim === '*') {
    let s = '\\times '
    if (f.endsWithSpace) {
      s = '\\cdot '
    }
    // language=HTML
    f.inputCode(argStr + `
      ${s}${f.end}
    `)
    return true
  }
  
  //[,/] ➞ \div
  //[,/ ] ➞ {a \over b}
  if (!f.isDouble && searchTrim === '/') {
    let s = '\\div '
    if (f.endsWithSpace) {
      s = '{[[a]] \\over [[b]]}'
    }
    // language=HTML
    f.inputCode(argStr + `
      ${s}${f.end}
    `)
    return true
  }
  
  
  // ,& ➞ \&
  if (!f.isDouble && /^[#$&%_{}]+$/g.test(searchTrim)) {
    if (searchTrim === '{}') {
      // language=HTML
      f.inputCode(argStr + `
        \\{${f.n1}\\}${f.end}
      `)
      return true
    }
    // language=HTML
    f.inputCode(argStr + `
      \\${_.toArray(searchTrim).join('\\')}
    `)
    return true
  }
  
  // ,... ➞ \cdots
  if (!f.isDouble && search === '...') {
    // ,... 独占一样 ➞ 多个... 组成的行
    if (_.isEmpty(_.trim(argStr))) {
      // language=HTML
      f.inputCode(argStr + `
        \\ \\vdots & \\vdots & \\ & \\vdots \\\\
      `)
      return true
    }
    
    if (/,\s*/g.test(argStr)) {
      // language=HTML
      f.inputCode(argStr + `
        \\ldots ,
      `)
    } else {
      // language=HTML
      f.inputCode(argStr + `
        \\cdots ${f.end}
      `)
    }
    return true
  }
  
  // [,... ] ➞ \vdots
  // [, ...] ➞ \vdots
  if (!f.isDouble && searchTrim === '...') {
    if (_.endsWith(search, '  ')) {
      // language=HTML
      f.inputCode(argStr + `
        \\ddots ${f.end}
      `)
    } else {
      // language=HTML
      f.inputCode(argStr + `
        \\vdots ${f.end}
      `)
    }
    return true
  }
  
  
  // endregion
  // region matrix
  // [,i  ] ➞ 矩阵 I
  if (/i {2,}/g.test(f.search)) {
    // language=HTML
    f.inputCode(f.argText + `
      \\boldsymbol{I}
    `)
    return true
  }
  
  function getMathChar(char) {
    let _searchTrim = _.trim(search)
    if (/[α-ω]/gi.test(_searchTrim) && !f.endsWithSpace) {
      return _.toUpper(char)
    }
    let char_ = _.get(f.greeks, _.toLower(_searchTrim))
    if (char_) {
      char = '\\' + char_
    }
    
    return char
  }
  
  // [,0] ➞ _0
  // [,0 ] ➞ 0 矩阵
  if (!f.endsWithSpace && searchTrim === '0') {
    // language=HTML
    f.inputCode(argStr + `
      _${searchTrim}
    `)
    return true
  }
  let matrixChars = 'a-euvwxyzp0qαβγδεζηθικμορτνχωψπλφσξυ'
  // ,a ➞ 矩阵 A
  // [,a ] ➞ 矩阵 a
  if (!f.isDouble && new RegExp(`^[${matrixChars}]$`, 'gi').test(searchTrim)) {
    let v = ''
    searchTrim = _.toUpper(searchTrim)
    if (f.endsWithSpace) {
      searchTrim = _.toLower(searchTrim)
    }
    searchTrim = getMathChar(searchTrim)
    if (/[α-ω]/gi.test(_.trim(search))) {
      if (/[Α-Ω]/g.test(searchTrim)) {
        // language=HTML
        f.inputCode(argStr + `
          ${v}{\\bf ${searchTrim}}${v}
        `)
        return true
      }
      // language=HTML
      f.inputCode(argStr + `
        ${v}\\boldsymbol{${searchTrim}}${v}
      `)
      return true
    }
    // language=HTML
    f.inputCode(argStr + `
      ${v}\\boldsymbol{${searchTrim}}${v}
    `)
    return true
  }
  
  
  // ,a| ➞ |A|
  // ,|a ➞ |A|
  // ,|a| ➞ |A|
  // ,a‖ ➞ ‖A‖
  // ,‖a ➞ ‖A‖
  // ,‖a‖ ➞ ‖A‖
  if (!f.isDouble && new RegExp(`^(\\||\\|\\|)?[${matrixChars}](\\||\\|\\|)?$`, 'gi').test(searchTrim) && _.size(searchTrim) > 1) {
    searchTrim[0] = getMathChar(searchTrim[0])
    this.char = _.toUpper(_.replace(searchTrim, /\|/g, ''))
    if (f.endsWithSpace) {
      this.char = _.toLower(this.char)
    }
    if (_.includes(searchTrim, '||')) {
      // language=HTML
      f.inputCode(argStr + `
        ‖\\boldsymbol{${this.char}}‖
      `)
      return true
    }
    // language=HTML
    f.inputCode(argStr + `
      |\\boldsymbol{${this.char}}|
    `)
    return true
  }
  
  // ,a* ➞ A*
  // ,at ➞ A转置
  // ,a-1 ➞ A逆矩阵
  if (!f.isDouble && new RegExp(`^[${matrixChars}](\\*|t|-1)$`, 'gi').test(searchTrim)) {
    this.first = _.toUpper(searchTrim[0])
    this.first = getMathChar(this.first)
    if (f.endsWithSpace && _.size(this.first) === 1) {
      this.first = _.toLower(this.first)
    }
    this.second = searchTrim.substring(1)
    switch (this.second) {
      case 't':
        this.second = '{\\rm T}'
        break
      case '-1':
        this.second = '{-1}'
        break
      default:
        break
    }
    // language=HTML
    f.inputCode(argStr + `
      \\boldsymbol{${this.first}}^${this.second}
    `)
    return true
  }
  // endregion
  // region ,a11x1+ ➞ a₁₁x₁,a₁₂x₂,...,a₁ₙ
  if (!f.isDouble) {
    let regex = /^(?<a>[A-Za-zλξηαβ])(?<aa>\d*(\d|m|n|i|j)\d*)((?<b>[A-Za-zλξηαβ])(?<bb>\d*(\d|m|n|i|j)\d*))?(?<c>\s*|\s*\+|\s*-|\s*\*|\s*\/|\s*\\cdot|\s*\\div|\s*&|\s*=|\s*\\\\)(?<n>\d)?$/g
    let matchArr
    while ((matchArr = regex.exec(searchTrim)) != null) {
      
      let a = matchArr.groups.a
      let aa = matchArr.groups.aa
      let bb = matchArr.groups.bb || ''
      let b = matchArr.groups.b || ''
      let c = matchArr.groups.c
      let n = matchArr.groups.n
      
      
      let d = ''
      let space = ''
      let dots = 'cdots'
      switch (_.trim(c)) {
        case '':
          c = ','
          dots = 'ldots'
          break
        case '\\\\':
          c = ' \\\\ '
          dots = 'vdots'
          break
        case '*':
        case '\\cdot':
          c = '\\cdot '
          space = '\\,'
          if (f.endsWithSpace) {
            c = '\\times '
            space = ''
          }
          break
        case '/':
          c = '\\div  '
          break
        case '&':
          c = ' & '
          d = ' \\\\'
          break
        default:
          if (_.includes(c, '\\')) {
            if (!_.endsWith(c, ' ')) {
              c += ' '
            }
          }
          break
      }
      
      // ,a1+3 ➞ a₁ + a₂ + a₃
      if (n) {
        n = parseInt(n)
        let _re = /\d/g
        let aaFrom=1
        if (/^\d$/g.test(aa)) {
          aaFrom=parseInt(aa)
        }
        let bbFrom=1
        if (/^\d+$/g.test(bb)) {
          bbFrom=parseInt(bb)
        }
        aa = _.replace(aa, _re, (v, i, all) => !_re.test(all.substring(i + 1)) ? '*' : v)
        if (_.size(aa) > 1) {
          aa = `{${aa}}`
        }
        if (b) {
          b += '_'
        }
        bb = _.replace(bb, /\d/g, (v, i, all) => all.lastIndexOf(v) == i ? '*' : v)
        if (_.size(bb) > 1) {
          bb = `{${bb}}`
        }
        let str = ''
        for (let i = 1; i < n + 1; i++) {
          str += a + '_' + _.replace(aa, '*', aaFrom+i-1) + b + _.replace(bb, '*', bbFrom+i-1)
          str += i === n ? d : c
        }
        // language=HTML
        f.inputCode(argStr + `
          ${_.replace(str, / {2,}/g, ' ')}
        `)
        
        return true
      }
      
      if (!/\d/g.test(aa)) {
        break
      }
      
      let a1 = 1
      let a2 = 2
      let an = 'n'
      if (_.size(aa) > 1) {
        if (/\d/g.test(_.last(aa))) {
          a1 = '{' + aa.substring(0, 1) + 1 + '}'
          a2 = '{' + aa.substring(0, 1) + 2 + '}'
          an = '{' + aa.substring(0, 1) + 'n' + '}'
        } else {
          a1 = '{' + 1 + aa.substring(1) + '}'
          a2 = '{' + 2 + aa.substring(1) + '}'
          an = '{' + 'n' + aa.substring(1) + '}'
        }
      }
      if (b) {
        b += '_'
      }
      let b1 = ''
      let b2 = ''
      let bn = ''
      if (bb) {
        if (_.size(bb) === 1) {
          if (bb !== 'n') {
            b1 = '1'
            b2 = '2'
            bn = 'n'
          }
        } else {
          if (/\d/g.test(_.last(bb))) {
            b1 = '{' + bb.substring(0, 1) + 1 + '}'
            b2 = '{' + bb.substring(0, 1) + 2 + '}'
            bn = '{' + bb.substring(0, 1) + 'n' + '}'
          } else {
            b1 = '{' + 1 + bb.substring(1) + '}'
            b2 = '{' + 2 + bb.substring(1) + '}'
            bn = '{' + 'n' + bb.substring(1) + '}'
          }
        }
      }
      
      
      if (a === 'α') {
        a = '\\boldsymbol{\\alpha}'
      } else if (a === 'β') {
        a = '\\boldsymbol{\\beta}'
      }
      let str = `${a}_${a1}${b}${b1}${c}${a}_${a2}${b}${b2}${c}${space}\\${dots} ${space}${c}${a}_${an}${b}${bn}${d}`
      // language=HTML
      f.inputCode(argStr + `
        ${_.replace(str, / {2,}/g, ' ')}
      `)
      
      return true
    }
  }
  // endregion
  // region habit

  // ,> ➞ ≥
  if (!f.isDouble && (searchTrim==='>' || searchTrim==='>=')) {
    this.funName='geqslant'
    // language=HTML
    f.inputCode(argStr + `
      \\${this.funName} ${f.end}
    `)
    return true
  }

  // ,< ➞ ≤
  if (!f.isDouble && (searchTrim==='<' || searchTrim==='<=')) {
    this.funName='leqslant'
    // language=HTML
    f.inputCode(argStr + `
      \\${this.funName} ${f.end}
    `)
    return true
  }

  
  // ,a/b ➞ 分数形式
  if (!f.isDouble && _.includes(search, '/') && !_.includes(search, ' ')) {
    
    let i = search.indexOf('/')
    let u = _.trim(search.substring(0, i))
    let d = _.trim(search.substring(i + 1))
    // language=HTML
    f.inputCode(argStr + `
      {${u} \\over ${d}}
    `)
    return true
  }
  
  
  // ,sin ➞ \sin
  if (!f.isDouble && ['log', 'lg', 'ln', 'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'det'].includes(searchTrim)) {
    // language=HTML
    f.inputCode(argStr + `
      \\${searchTrim} ${f.end}
    `)
    return true
  }
  
  
  // ,t ➞ 转置
  if (!f.isDouble && searchTrim === 't' && !f.endsWithSpace) {
    // language=HTML
    f.inputCode(argStr + `
      ^{\\rm T}
    `)
    return true
  }
  
  
  // A,[2 ] ➞ A²
  // A,[ 2] ➞ A²
  if (!f.isDouble && search !== searchTrim) {
    if (_.size(searchTrim) > 1) {
      searchTrim = `{${searchTrim}}`
    }
    
    // language=HTML
    f.inputCode(argStr + `
      ^${searchTrim}
    `)
    return true
  }
  
  // ,op ➞ 向量 OP
  if (!f.isDouble && /^o[A-Za-z]\d?$/gi.test(searchTrim)) {
    let n = _.first(searchTrim.match(/\d/g))
    if (n) {
      n = '_' + n
    }
    searchTrim = _.replace(searchTrim, /\d/g, '')
    searchTrim = _.toUpper(searchTrim)
    // language=HTML
    f.inputCode(argStr + `
      \\overrightarrow {${searchTrim}${n}}
    `)
    return true
  }
  
  // ,axb ➞ a✖b
  if (/[A-Za-z0-9α-ω]?x[A-Za-z0-9α-ω]/g.test(f.search)) {
    // language=HTML
    f.inputCode(argStr + `
      ${_.replace(f.search, 'x', '×')}
    `)
    return true
  }
  
  
  // A,1 ➞ A₁
  // A,n1 ➞ Aₙ₁
  if (!f.isDouble && _.size(searchTrim) < 3) {
    if (_.size(searchTrim) > 1) {
      searchTrim = `{${searchTrim}}`
    }
    // language=HTML
    f.inputCode(argStr + `
      _${searchTrim}
    `)
    return true
  }
  
  
  // endregion
  // region infer
  // ,1 n ➞ 1,2,...,n
  if (!f.isDouble && ['1 n', '1...n'].includes(searchTrim)) {
    // language=HTML
    f.inputCode(argStr + `
      1,2,\\ldots ,n${f.end}
    `)
    return true
  }
  
  if (f.isDouble) {
    argStr += ','
  }
  
  
  // ,a b c ➞ a & b & c \\
  let ss = _.split(searchTrim, /\s+/g)
  ss = _.compact(ss)
  ss = _.map(ss, (v, k) => {
    return _.replace(v, /([A-Za-z])(\d+)/g, '$1_{$2}');
  })
  if (_.size(ss) > 1) {
    // language=HTML
    f.inputCode(`
      ${_.join(ss, ' & ')} \\\\
    `)
    return true
  }
  
  
  // endregion
  

  // ,xxx ➞ 文本 xxx
  // language=HTML
  f.inputCode(argStr + `
    {\\rm ${searchTrim}}
  `)
  return true
}









