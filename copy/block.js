// @id 1imX1qhMmMgMKRGGdDG1aC
export async function main({argStr, child, lines, index, copies}) {
  if (!_.includes(argStr, '\n')) return

  let key
  switch (child) {
    case 'else⁺':
    case 'case⁺':
    case 'cc 复制块':
      this.regex = /^\s*(?<key>(if|case)\b)/g
      this.matchArr
      while ((this.matchArr = this.regex.exec(argStr)) != null) {
        key = this.matchArr.groups.key
      }

      if (!key) return

      switch (key) {
        case 'if':
          if (_.startsWith(child, 'else')) {
            argStr = _.replace(argStr, /\r?\n$/g, '') +
              ' else {\n' + f.n1 + '\n}'
          } else {
            argStr = _.replace(argStr, /\r?\n$/g, '') +
              ' else ' +
              _.replace(_.replace(argStr, /^\s+/g, ''), /(?<=^\s*if\s*\().*(?=\))/g, f.n1)
          }
          await f.paste(argStr)
          break
        case 'case':
          argStr = _.replace(argStr, /\r?\n$/g, '') +
            '\n' + _.replace(argStr, /(?<=^\s*case\s+(?<left>['"`])).*(?=\k<left>)/g, f.n1)
          await f.paste(argStr)
          break
        default:
          break
      }


      break
    case '拆':
      this.regex = /^\s*(?<key>(if|try)\b)/g
      this.matchArr
      while ((this.matchArr = this.regex.exec(argStr)) != null) {
        key = this.matchArr.groups.key
      }
      if (!key) return

      let lines = _.split(argStr, /\r?\n/g)
      let bodies = []
      let startSpaces
      let isStartBody = false
      _.forEach(lines, (line, i) => {
        if (!isStartBody && /\{\s*$/g.test(line)) {
          isStartBody = true
          return
        }
        if (!isStartBody) return


        let startSpaces_ = _.first(line.match(/^\s*/g))


        if (!startSpaces && /\S/g.test(line)) {
          startSpaces = startSpaces_
        }


        if (startSpaces && _.size(startSpaces) > _.size(startSpaces_)) {
          return false
        }

        bodies.push(line)
      })


      await f.paste(_.join(bodies, '\n')+(/\r?\n$/g.test(argStr) ? '\n' : ''))

      break
  }
}



