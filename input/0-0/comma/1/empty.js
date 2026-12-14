
// @id 3s0JtSWE1M3yhaSAxfz1kx
export async function main({argStr, child, search}) {
  if(f.isDouble || !_.isEmpty(_.trim(search))) return

  if(f.isRs() && /".*\{$/g.test(f.argStrEncode) && _.startsWith(f.argStrEnd, '}')){
    d`"{\`,\`}" ➞ "{:?}"`
    await f.pasteWithoutPosition(f.argText+':?')
    return true
  }
  
  d`[xxx,] ➞ xxx = end;`
  d`[isxx, ] ➞ bool isxx = [[(false)]];`
  d`[timexx, ] ➞ Date timexx = new Date();`
  d`[Xxx,] ➞ Xxx xxx = new Xxx(end);`
  // [[<x,x>]]
  //     └── [[<x \ufffd x>]]
  // f.argText.indexOf()
  if(f.argText.indexOf('[[<') > f.argText.indexOf('>]]')) {
    // language=HTML
    await f.inputSync(f.trimmedArgText + ' ' + `
      \ufffd ${f.keepSpace}
    `)
    return
  }
  var isType = isAllVarBefore && f.trimmedArgText === _.upperFirst(f.trimmedArgText)

  var isVarBefore = /\s*[a-zA-Z$_][a-zA-Z$0-9_.\[+\-\]]*\s*$/g.test(argStr)
  if(!isVarBefore) return



  var isAllVarBefore = /^\s*[a-zA-Z$_][a-zA-Z$0-9_]*\s*$/g.test(argStr)
  if((f.endsWithSpace || isType) && isAllVarBefore) {
    let init = getInit(f.trimmedArgText)

    // language=HTML
    await f.inputSync(`
      ${init}
    `)
    return true
  }


  if(f.isInParenthesis) {
    d`xx(a, ➞ xx(a=`
    // language=HTML
    await f.scriptSync(`
      right
      back
      =
    `)
    return true
  }


  // xx.aa, ➞ xx.aa =
  // xx.aa, ] ➞ let aa = xx.aa
  if(isVarBefore && _.includes(argStr, '.')) {
    let name = _.first(argStr.match(/[a-zA-Z$_][a-zA-Z$0-9_]*$/) || [])
    if(f.endsWithSpace) {
      let init = getInit(name)
      init = _.replace(init, /(?<==\s*).*(?=;?)/g, f.trimmedArgText)
      // language=HTML
      await f.inputSync(`
        ${init}
      `)
      return true
    }
  }



  if(!isType && isVarBefore) {
    // language=HTML
    await f.scriptSync(`
      right
      back
      end
      space
      =
      space
      ${f.endSemicolonSure}
      ${f.endSemicolonSure && 'left'}
    `)

    return true
  }
}

let init = {
  js: {
    bool: `let xxx = false`,
    time: 'let xxx = new Date([[(0)]])',
    type: `let xxx = new Xxx(${f.end})`,
    int: 'let xxx = [[(0' + ')]]',
    str: `let xxx = '${f.end}'`,
    other: 'let xxx = [[(0' + ')]]',
  },
  py: {
    bool: `xxx = False`,
    time: 'xxx = new Date()',
    type: `xxx = Xxx(${f.end})`,
    int: 'xxx = [[(0' + ')]]',
    str: `xxx = '${f.end}'`,
    other: 'xxx = [[(0' + ')]]',
  },
  cs: {
    bool: `bool xxx = false;`,
    time: 'DateTime xxx = DateTime.MinValue;',
    type: `Xxx xxx = new Xxx(${f.end});`,
    int: 'int xxx = [[(0' + ')]];',
    sb: 'StringBuilder xxx = new StringBuilder();',
    str: `string xxx = "${f.end}";`,
    other: 'string xxx = null;',
  },
  c: {
    bool: `bool xxx = false;`,
    time: 'long long xxx = time(NULL);',
    type: `Xxx xxx = new Xxx(${f.end});`,
    int: 'int xxx = [[(0' + ')]];',
    str: `char *xxx = "${f.end}";`,

    other: '[[(int)]] xxx = [[(0' + ')]];',
  },
  java: {
    bool: `Boolean xxx = false;`,
    time: 'Date xxx = new Date();',
    type: `Xxx xxx = new Xxx(${f.end});`,
    sb: 'StringBuilder xxx = new StringBuilder();',
    int: 'int xxx = [[(0' + ')]];',
    str: `String xxx = "${f.end}";`,
    other: '[[(int)]] xxx = [[(0' + ')]];',
  },
  go: {
    bool: `var xxx = false`,
    time: 'var xxx = time.Now()',
    type: `var xxx = new Xxx(${f.end})`,
    sb: 'var xxx strings.Builder',
    int: 'var xxx = [[(0' + ')]]',
    str: `var xxx = "${f.end}"`,
    other: 'var xxx = [[(0' + ')]]',
  },
}

function getInit(name) {
  let type = 'other'

  if(/(^sb|sb$)/gi.test(name) && ['java', 'cs', 'go'].includes(f.editCodeType)) {
    type = 'sb'
  } else if(/^[A-Z]/g.test(name)) {
    type = 'type'
  } else if(f.isBoolVar(name)) {
    type = 'bool'
  } else if(f.isTimeVar(name)) {
    type = 'time'
  } else if(f.isStrVar(name)) {
    type = 'str'
  } else if(f.isIntVar(name)) {
    type = 'int'
  }


  let r = _.replace(_.replace(init[f.editCodeType]?.[type], 'xxx', _.lowerFirst(name)), /Xxx/g, name)

  r = _.replace(r, /;$/g, f.endSemicolon)
  if(/\bindex\b/g.test(_.kebabCase(name))) {
    r = _.replace(r, /\[\[\(0\)\]\]/g, '[[(-1)' + ']]')
  }
  return r
}


