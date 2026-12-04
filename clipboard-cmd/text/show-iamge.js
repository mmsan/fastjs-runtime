// 显示 base64 图片
// @id 2Iux8mRuWcehj7HnWTL3wb

export const getCmds = ({isForCode, text}) => {
    if (isForCode) return

    if (/^`?data:image\//g.test(text)) {
      text = f.util.unQuotes(text)
      let path = f.saveBase64Temp(text)
      if (path) {
        f.fast.hasPerfectMatch = true
        f.show(f.path.normalize(path), true)
        return
      }
    }
  };
export const run = async ({}) => {
  };








