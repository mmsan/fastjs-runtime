// @id 0JjIl2zROl88MbOs1cHt6s
export async function main({argStr, child, lines, index, copies}) {
  switch(child) {
    case 'if':
      // xxx.yyy()
      //  └──────── + if(xxx!=null)
      if(!_.last(copies).includes('\n')) return

      let firstWord
      let isSetValue = false
      let varName = _.get(arguments, '[0].varName')
      if(!varName) {

        await f.ctrlShiftW(_.size(copies))
        let {varName:name, isAfter, isAfterLine, n, isNewLine, isPrintCurrentLine,t} = await f.getVarName()
        await f.ctrlShiftW(n-_.size(copies))
        varName=name
        _.set(arguments[0], 'varName', varName)
      }

      if(!varName) return

      let i = _.findIndex(copies, (copy, k) => _.includes(copy, '\n'))
      let block = copies[i]

      if(block) {
        this.ifExpression = `${varName} != null`
        if(f.isJs()) this.ifExpression = `${varName}`
        if(f.isPy()) {
          if(isSetValue) {
            await f.inputSync(`
              ${_.trim(block)}
              if ${varName}${f.end}:

              ${f.keepSpace}
            `)
            return
          }
          await f.inputSync(`
            if ${varName}${f.end}:
                ${_.trim(block)}
            ${f.keepSpace}
          `)
          return
        }

        if(isSetValue) {
          // language=JavaScript
          await f.inputSync(`
            ${_.trimEnd(block)}
            if(${this.ifExpression}${f.end}) {

            }
            ${f.keepSpace}
          `)
          return
        }
        // language=JavaScript
        await f.inputSync(`
          if(${this.ifExpression}${f.end}) {
            ${_.trimEnd(block)}
          }
          ${f.keepSpace}
        `)
      }

      break
  }
}



