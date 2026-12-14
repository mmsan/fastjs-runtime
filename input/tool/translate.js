/// 翻译
// @id 0IxSfNLSneGQCMECUCthyG
// 编程语言 ➞ ProgramingLanguage

export async function main ({child, argStr}) {
  let {lastArg, surplusNoLastArg} = f.parseArgs(argStr)
  let tr = await f.translate(lastArg)

  // 短语? ➞ 驼峰
  let spaces = tr.match(/ /g) || []
  let hump = tr

  if (/(\w+ \w+)+/.test(tr) && spaces.length < 4) {
    hump = f.to.humpName(tr)
  }

  // 短语? ➞ 首字母小写
  if (/^[A-Z]/.test(tr) && spaces.length < 4) {
    hump = hump.replace(/^[A-Z]/g, (x) => {
      return x.toLowerCase()
    })
  }

  f.input.inputString(surplusNoLastArg + (hump || tr))
}



