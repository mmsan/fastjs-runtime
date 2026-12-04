// @id 0QL1uSY4GRwXhCy81LpOTj
export function replaceVerticalBar(text) {
  return _.replace(text, /!!.+?!!/g, v => {
    v = _.replace(v, /\|/g, '┆')
    v = _.replace(v, /│/g, '┊')
    return v
  });
}

export function rebackVerticalBar(t) {
  return _.replace(t, /!!.+?!!/g, v => {
    v = _.replace(v, /┆/g, '|')
    v = _.replace(v, /┊/g, '│')
    return v
  });
}

export const getCmds = async ({isForCode, text, textTrimEnd, lines}) => {
    if(isForCode) return
    if(!_.includes(textTrimEnd, '\n')) return
    if(_.size(lines) > 50) return
    
    
    if(!/^\s*[|│].+[|│]/g.test(text)) return
    text = replaceVerticalBar(text)
    
    lines = _.split(text, /\r?\n/g)
    let startSpaces = _.first(text.match(/^\s*/)||[])||''
    let rows = []
    let seps = []
    let hasHorizontal
    let hasDoubleHorizontal
    let maxCol = 0
    let maxWidth = []
    
    
    let countEmptyStart = 0
    _.forEach(lines, (line, i) => {
      if(_.isEmpty(_.trim(line))) {
        countEmptyStart++
      } else {
        return false
      }
    })
    let countEmpty = 0
    _.forEachRight(lines, (line, i) => {
      if(_.isEmpty(_.trim(line))) {
        countEmpty++
      } else {
        return false
      }
    })
    
    if(countEmpty) {
      lines = _.slice(lines, countEmptyStart, _.size(lines)-countEmpty)
    }
    
    // let startSpaces = _.first(lines[0].match(/^\s*/)||[])||''
    
    
    let isErr = false
    for(let i = 0; i < _.size(lines); i++) {
      let line = lines[i]
      
      if(i === 1 && /^[\s|-|=]+$/g.test(line)) {
        hasHorizontal = true
        hasDoubleHorizontal = line.includes('=')
        rows.push([])
        continue
      }
      let cols = []
      let regex = /(?<sep>[|│])(?<col>.*?)(?=([|│]|$))/g
      let matchArr
      while ((matchArr = regex.exec(line)) != null) {
        if(i === 0) {
          seps.push(matchArr.groups.sep)
        }
        
        let indexCol = _.size(cols)
        maxWidth[indexCol] = maxWidth[indexCol] || 0
        let col = _.trim(matchArr.groups.col)
        let w = f.getWidth(col)
        if(w > maxWidth[indexCol]) {
          maxWidth[indexCol] = w
        }
        cols.push(col)
      }
      
      if(!_.size(cols)) {
        isErr = true
        break
      }
      
      
      let n = _.size(cols)
      if(n > maxCol) maxCol = n
      rows.push(cols)
    }
    
    if(isErr) return
    rows = _.map(rows, (cols, k) => {
      let line = ''
      let wSurplus=0
      for(let i = 0; i < maxCol; i++) {
        let isLast = i == maxCol - 1
        let sep = k === 0 ? (seps[i] || '|') : '|'
        sep = ' ' + sep + ' '
        let wMax = maxWidth[i]
        if((!wMax && !seps[i]) || (isLast && !seps[i] && !wMax)) sep = ''
        wMax+=wSurplus
        if(k === 1 && hasHorizontal) {
          wSurplus = wMax-_.floor(wMax)
          line += sep + _.repeat(hasDoubleHorizontal ? '=' : '-', wMax)
          continue
        }
        let col = cols[i] || ''
        let wMaxSurplus = wMax - f.getWidth(col)
        wSurplus = wMaxSurplus-_.floor(wMaxSurplus)
        let spaces = isLast ? '' : _.repeat(' ', wMaxSurplus)
        line += sep + col + spaces
      }
      
      return startSpaces+_.trim(line)
    })
    
    f.fast.hasPerfectMatch = true
    let t = _.join(rows, '\n')
    t = rebackVerticalBar(t)
    if(countEmptyStart) {
      t = _.repeat('\n', countEmptyStart)+t
    }
    if(countEmpty) {
      t+=_.repeat('\n', countEmpty)
    }
    await f.pasteWithoutPosition(t)
  };
export const run = async ({}) => {
  };














