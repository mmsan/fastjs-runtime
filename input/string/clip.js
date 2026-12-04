/// 临时剪切板
// @id 55G49ZCggiG1rFmwjbreH0

export async function main({context, child, argStr}) {
  async function run(key) {
    if (!f.clip) {
      let oldStr = await f.db.get('●clipTemp')
      if (oldStr) {
        f.clip=JSON.parse(oldStr)
      }
      f.clip = f.clip || {}
    }


    f.clip[key] && f.input.inputString(argStr+f.clip[key])
  }

  switch (child) {
    case 'aa':
    case 'bb':
    case 'cc':
    case 'dd':
    case 'ee':
      await run(child)
      break
    default:
      break
  }
}


