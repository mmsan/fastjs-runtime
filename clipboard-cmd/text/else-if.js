// else ➞ else if
// @id 1z5VIZNebiP2jPx51URWiW

export const getCmds = ({isForCode, text}) => {
  if (isForCode) return
  if(/^else$/g.test(text)) {
    f.fast.hasPerfectMatch = true
    f.paste(`else if(${f.end})`)
  }
};

