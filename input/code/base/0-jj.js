/// jj
// @id 0Kuuk34SExZY9uIEyWwM89
export async function main({argStr, child}) {
  argStr = _.trimEnd(argStr)
  this.sign = '++'
  if (f.isPy()) this.sign = '+=1'
  if (f.isEndDoubleSpace) {
    this.sign = '--'
    if (f.isPy()) this.sign = '-=1'

  } else if (f.isEndSpace) {
    argStr += ' '
    this.sign = ' +='
    f.afterPosition = async () => {
      // language=HTML
      await f.scriptSync(`
        space
      `)
    }
  }
  // language=HTML
  await f.inputSync(argStr + `
    ${this.sign}
  `)
}



