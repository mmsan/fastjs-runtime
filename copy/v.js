// @id 4da5ufcstAPJdQIOwrVC00
export async function main({argStr, child, index, lines, copies}) {
  await f.ctrlShiftW(8)
  let {varName, isAfter, n, isNewLine, isPrintCurrentLine} = await f.getVarName()
  switch (child) {
    case 'v':
      // xxx(yyy)
      //      └──────── yyy.v

      if (f.isIdea64()) {

        let last

        let t_ = new Date()

        while (true) {
          if (new Date() - t_ > 3000) break
          let t = await f.ctrlC()
          if (t === varName || t === last) break
          last = t
          await f.ctrlShiftW()
          await f.sleep(50)
        }

        // language=HTML
        await f.scriptSync(`
          ctrl alt v
        `)
        return true
      }

      // language=HTML
      await f.scriptSync(`
        left
        shift enter
      `)


      let postfix = '.var'
      if (f.isJs()) {
        postfix = '.let'
      }
      f.inputPostfix(varName, postfix)

      return true
      break
    case 't 提取':
      // xxx(yyy)
      //      └──────── yyy.v

      // language=HTML
      await f.scriptSync(`
        left
        sleep 200
        shift enter
        sleep 200
      `)

      // language=HTML
      await f.inputSync(`
        ${varName}
      `)

      return true
      break
    case 'c 复制':
      // xxx(yyy)
      //      └──────── copy(yyy)

      f.copyText(varName)

      if (n) {
        for (let i = 0; i < n; i++) {
          await f.ctrlShiftW()

          let t = await f.ctrlC()
          if (_.size(t) <= _.size(varName)) break
        }
      }
      return true
      break
  }
}





