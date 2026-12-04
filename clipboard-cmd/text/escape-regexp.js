// new RegExp(`${name}`, 'g')
//               └─── _.escapeRegExp(name)
// @id 7PG7VUMtVygiQQzeqKfAS0

export const getCmds = ({isForCode, text}) => {
  if (!isForCode) return

  if (!(f.isJs() && /^new RegExp\(.*\)$/g.test(text))) return

  let t = _.replace(text, /(?<=\$\{).*?(?=\})/g, v => {
    if (_.includes(v, 'escapeRegExp')) return v
    return `_.escapeRegExp(${v})`
  })


  if (t !== text) {
    f.fast.hasPerfectMatch = true
    setTimeout(async () => {
      await f.paste(t)
    }, 1)
  }
};

export const run = async ({}) => {
};
