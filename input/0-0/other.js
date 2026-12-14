// @id 2M1uqZ4bkEZZpTrMWzjMFY
export async function main({argStr, child, search}) {


  if(/^[a-zA-Z$_][a-zA-Z$0-9_.]*$/g.test(f.trimmedArgText)) {
    this.end = f.endSemicolonSure
  }


  switch(child) {
    case 'k - 括号':
      // @i18n parenthesize
      // xx.k ➞ (xx)
      // language=HTML
      let notEnd = _.first(f.beforeLastExpression.match(/!?!$/) || [])
      if(notEnd) {
        f.beforeLastExpression = _.replace(f.beforeLastExpression, /!?!$/g, '')
        f.lastExpression = notEnd + f.lastExpression
      }
      await f.inputSync(f.beforeLastExpression + `
        (${f.lastExpression})
      `)
      break
    case 'j':
    // >>> c|java
    case 'i':
    case 'k':
      // <<< [a-zA-Z$_][a-zA-Z$0-9_.]*\[\s*$
      this.inBracket = true
    case 'j ':
    // >>> c|java
    case 'i ':
    case 'k ':
      // <<< \[\s*$
      this.isBlankBefore = _.isEmpty(_.trim(f.argText))
      if(_.endsWith(f.endTrimmedArgText, '[')) {
        this.end = this.dStr || ''
      } else {
        this.end = this.dStr + f.endSemicolonSure
      }

    async function initValue() {
      // language=HTML
      await f.scriptSync(`
        end
      `)
      await f.shiftHome()
      let t = await f.ctrlC()
      let tTrimEnd = _.trimEnd(t)
      if(_.endsWith(tTrimEnd, ']')) {
        // language=HTML
        await f.inputSync(tTrimEnd + ` = ${f.dStr || f.end}${f.endSemicolonSure}`)
      }
    }

      // xx[.i] ➞ xx[i] =
      if(!f.endsWithSpace && this.inBracket) {
        // language=HTML
        await f.inputSync(f.beforeLastExpression + `
          ${f.funName}
        `)
        await initValue()
        return
      }


      // ...xx[.i ] ➞ xx[i++]
      // xx[.i ] ➞ xx[i++] =
      // ...xx[.i  ] ➞ xx[i--]
      // xx[.i  ] ➞ xx[i--] =
      if(f.endsWithSpace) {
        if(f.isPy()) {
          // language=HTML
          await f.inputSync(f.beforeLastExpression + `
            ${f.funName} ${f.endsWithDoubleSpace ? '-' : '+'}= ${f.dStr || '1'}
          `)
        } else {
          // language=HTML
          await f.inputSync(f.beforeLastExpression + `
            ${f.funName}${f.endsWithDoubleSpace ? '--' : '++'}${this.end}
          `)
        }
        this.inBracket && (await initValue())
        return
      }

      // i ➞ int i = 0
      this.type = 'int '
      if(f.isJs()) {
        this.type = 'let '
      } else if(f.isCs()) {
        this.type = 'var '
      } else if(f.isPy()) {
        this.type = ''
      }

      // language=HTML
      await f.inputSync(f.beforeLastExpression + `
        ${this.type}${f.funName} = 0${this.end}
      `)
      break
    case 'jj':
      // <<< [^)]\s*$
      if(f.isPy()) {
        f.inputCode(f.endTrimmedArgText + (f.endsWithSpace ? ' -= ' : ' += ') + (f.dStr || '1'))
        return
      }
      f.inputCode(f.endTrimmedArgText + `${f.endsWithSpace ? '--' : '++'}` + this.end)
      break
    case 'jd':
      // <<< [^)]\s*$
      f.inputCode(f.endTrimmedArgText + `${f.endsWithSpace ? ' -= ' : ' += '}` + f.end + this.end)
      break
    case 'cd':
      // <<< [^)]\s*$
      f.inputCode(f.endTrimmedArgText + `${f.endsWithSpace ? ' /= ' : ' *= '}` + f.end + this.end)
      break
    case 'z 指向':
      // aa `.z`bb cc
      //     └─── 指向
      //
      // ↓
      //
      // aa bb cc
      //    ---- end


      // aa .z xx ]bb cc ➞ 只加指向不格式化 **用于多个指向**
      let note = _.first(f.argText.match(/^\s*(\/\/|(\/\*)?\*|#)\s*/) || []) || ''
      let spacesStart = _.replace(f.argText, /./g, v => {
        v = f.isWideChar(v) ? '　' : ' '
        return v
      })

      note = _.padEnd(note, _.size(spacesStart), spacesStart)
      let divid = '-----'
      if(f.dStr && f.d > 1) {
        divid = _.repeat('-', f.d - 1) + '|---'
        f.searchArgStr = _.replace(f.searchArgStr, new RegExp(`\\s*${_.escapeRegExp(f.dStr)}\\s*`, 'g'), '')
      }

      await f.shiftHomeFromEnd()
      let text = f.argText + `${f.argStrEnd}${_.endsWith(f.argStrEnd, '\n') ? '' : '\n'}${note}${divid} ${f.searchArgStr}${f.keepSpace}`

      await f.paste(text)
      if(f.searchArgStr && !f.endsWithSpace) {
        await f.shiftHome()
        await f.shiftUp()
        // language=HTML
        await f.scriptSync(`
          f24
        `)
      }

      break

    default:
      break
  }

}



