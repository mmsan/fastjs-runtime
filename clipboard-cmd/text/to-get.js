// py: dic[name] ➞ dic.get(name)
// @id 6n5kUltVJtbm0P0yvQ6pZX

export const getCmds = async ({isForCode, text, lines}) => {
  if (isForCode) return
  if(_.size(lines) > 1) return
  if(!f.isPy()) return
  if(!_.endsWith(text, ']')) return


  let regex = /^(?<obj>[a-zA-Z$_][a-zA-Z$0-9_.]*)\[(?<pre>['"`]+)(?<name>.+)\k<pre>\]$/g
  let matchArr
  while ((matchArr = regex.exec(text)) != null) {
    let name = matchArr.groups.name
    let obj = matchArr.groups.obj

    f.fast.hasPerfectMatch = true
    // language=HTML
    await f.inputSync(`${obj}.get('${name}')`)

    return
  }
};

export const run = async ({}) => {
};
