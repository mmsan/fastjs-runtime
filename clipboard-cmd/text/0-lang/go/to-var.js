// a := 1 ➞ var a = 1
// @id 2UlPfPTYVSHOZCjM9DHQNK

export const getCmds = async ({isForCode, text}) => {
  if(text !== ':=') return
  f.fast.hasPerfectMatch = true

  let {t, n} = await f.ctrlWUntil(t => {
    return _.includes(t, '\n')
  })

  if(/^\s*([a-zA-Z$_][a-zA-Z$0-9_]*(\s*,\s*)?)+\s*:=/g.test(t)) {
    t = _.replace(t, /^(?<spaces>\s*)(?<names>([a-zA-Z$_][a-zA-Z$0-9_]*\s*,?\s*)+)\s*:=/g, '$<spaces>var $<names> =')
    t = _.replace(t, /(?<=^\s*var ([a-zA-Z$_][a-zA-Z$0-9_]*\s*,?\s*))\s{2,}=/g, ' =')
    await f.pasteWithoutPosition(t)
  } else {
    await f.ctrlShiftW(n)
  }


};

export const run = async ({}) => {
};
