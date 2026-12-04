/// 临时剪切板
// @id 6Q5QvUP8HRrz7nnbkkp8kO
// 1. 命令调用 ➞ 设置剪切板
// 2. 输入调用 ➞ 输入剪切内容
// @tip ➞ 当前选中
export async function main({context, child, argStr}) {
  async function run(key) {
    if (!f.clip) {
      let oldStr = await f.db.get('●clipTemp')
      if (oldStr) {
        f.clip=JSON.parse(oldStr)
      }
      f.clip = f.clip || {}
    }

    let text = await f.ctrlC()

    f.clip[key] = text
    await f.db.set('●clipTemp', JSON.stringify(f.clip), 72 * 3600)
    // f.clip[key] && f.input.inputString(f.clip[key])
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


