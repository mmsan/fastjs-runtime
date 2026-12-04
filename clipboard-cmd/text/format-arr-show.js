// 格式化显示 json 数值
/*

[1,2,4]

 ↓

- 1
- 2
- 3

 */
// @id 6V1MRXtLfYEkiUVmkIwJQV

export const getCmds = async ({isForCode, text, textTrimEnd, lines}) => {
  if (isForCode) return

  if(f.fast.currentWindow.process !== 'fast') {
    return
  }
  if(_.size(lines) > 1) return
  if(!/^\s*\[.*\]\s*$/g.test(text)) return

  try {
    f.fast.hasPerfectMatch = true
    f.show(JSON.parse(text), true)
  } catch (e) {
  }
};



