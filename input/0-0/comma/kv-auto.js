// @id 6k4yCgystTMeEQOlabkfvo
export function alone(search) {
  let [k, ...v] = _.split(search, /\s+/g)
  if(search.includes('  ')) {
    [k, ...v] = _.split(search, /\s{2,}/g)
  }
  v = _.compact(v)
  if(_.size(v) > 1) {
    v = `'${_.join(v, ' ')}'`
  } else {
    v = v[0]
  }


  if(_.endsWith(search, ' ') || _.includes(v, ' ')) {
    v = `'${v}'`
  }

  // k ➞ 'k'
  switch(f.editCodeType) {
    case 'js':
      if(k.includes(' ')) {
        k = `'${k}'`
      }
      break
    case 'py':
      k = `'${k}'`
      break
    case 'java':
      k = `"${k}"`
      break
    default:
      break
  }


  v = _.replace(v, /(^'{2,}|'{2,})/g, '\'')
  return {k, v}
}

export function double(search) {
  let words = _.split(search, /\s(?=\S)/g)
  if(_.size(words) === 0) {
    return ''
  }

  if(!_.includes(search, ' ')) {
    if(f.isJs()) {
      return `${search}: `
    }
    return `'${search}': `
  }

  let kvs = _.chunk(words, 2)
  kvs = _.map(kvs, (kv, k) => alone(_.join(kv, ' ')))

  let str = _.chain(kvs).map(({k, v}) => {
    let value = `'${v}'`
    if((f.isPy() && /^((\-)?\d+(\.\d+)?|true|false|null|undefined)$/g.test(v)) ||
      f.isJs() && /^((\-)?\d+(\.\d+)?|true|false|null)$/g.test(v)) {
      value = v
    }

    return `${k}: ${value},`
  }).join('\n').value()
  return f.beginSpaceStr + str
}

export async function main({argStr, child, search}) {
  // argStr isBlank
  d`,k v ➞ 'k': v,`
  d`,k v ] ➞ 'k': 'v',`
  if(!['py', 'js'].includes(f.editCodeType)) return
  if(/:\s*$/g.test(argStr)) return
  
  let isAfterDict = /(\{|.+:[^\[(]+),*\s*$/g.test(f.encoderStringQuotation(argStr))
  if(!(_.isEmpty(_.trim(argStr)) ||
    _.endsWith(argStr, ',') ||
    isAfterDict
  )) return
  
  if(/[A-Za-z_0-9"']+\s*$/g.test(argStr)) {
    argStr = _.trimEnd(argStr)
    argStr += ', '
  }
  
  if(!_.trim(search).includes(' ')) {
    let k = _.trim(search)
    let k_ = k
    if(['t', 'f'].includes(search)) {
      let v= search === 't' ? 'true' : 'false'
      // language=HTML
      await f.inputSync(f.argStr + `
        , ${v}
      `)
      return true
    }
    if(f.isPy()) {
      k = `'${k}'`
    } else if(f.isJs()) {
      f.inputCode(`
        ${k},
      `)
      return
    }
    f.inputCode(`
      ${k}: ${k_ + f.end},
    `)
    return
  }
  if(f.isDouble) {
    let str = double(search)
    if(isAfterDict) {
      str = _.replace(str, /\r?\n/g, '')
      str = _.replace(str, /,\s*/g, ', ')
    }
    f.inputCode((isAfterDict ? (argStr + ',') : '') + `
      ${str}
    `)
    return
  }
  let {k, v} = alone(search)
  if(/[a-zA-Z$_][a-zA-Z$\d_]*/g.test(search)) {
    f.inputCode(argStr + `
      ${k}: ${v},
    `)
  }
}















