// @id 1Ftq7DY7gNHDjZk2PtHyNy
export async function main({argStr, child, index, lines, copies}) {
  await f.ctrlShiftW(8)
  let {varName, isAfter, n, isNewLine, isPrintCurrentLine} = await f.getVarName()


  switch (child) {
    case '拆-解':
      // xxx(yyy)
      //  └──────── yyy
      if (/\)\s*/g.test(varName)) {
        let t = await f.ctrlC()
        if (t !== varName) {
          await f.selectTextInSelection(varName, t, true)
        }

        varName = _.replace(varName, /.*?\((.*)\)\s*/g, '$1')

        // language=HTML
        await f.inputSync(`
          ${varName}
        `)
        return true
      }

      return false
    case '包':
      // yyy
      //  └──────── [end](yyy)
      let t = await f.ctrlC()
      if (t !== varName) {
        await f.selectTextInSelection(varName, t)
      }
      // language=HTML
      await f.inputSync(`
        ${f.end}(${varName})
      `)
      return true
  }
}





