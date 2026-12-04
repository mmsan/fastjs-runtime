// _.map(ss, k => {})
//           └─── (k, end) => ...
// @id 10ERTyh8glBm8AL4uFNref

export const getCmds = ({isForCode, text}) => {
  if (!isForCode) return

  if (!f.isJs()) return
  if (!/^\s*[a-zA-Z$_][a-zA-Z$0-9_]*\s*=>/g.test(text)) {
    return
  }
  text = _.replace(text, /(?<=^\s*)(?<var>[a-zA-Z$_][a-zA-Z$0-9_]*)/g, `($<var>, ${f.end})`)

  f.fast.hasPerfectMatch = true
  f.input.inputString(text)
};
