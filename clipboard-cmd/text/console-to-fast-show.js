// 序号整理
// console.log(a)  　 ➞　　　f.show([' xx | a '+'\n     | ', a], true)

// @id 0vCWga5PVYozlUrIpXG9vg
export const getCmds = async ({isForCode, text, textTrimEnd}) => {
  if (!f.isEditFast()) return
  if (isForCode) return
  if(f.isJs() && text.includes('console.log(')){
    await formatJs(text)
  } else if(f.isCs() && /\b(Console|Debug)\.WriteLine/g.test(text)){
    await formatCs(text)
  }
};

export const run = async ({}) => {
};



async function formatJs(text) {
  let has = false
  let i = 0
  text = _.replace(text, /(?<fun>\bconsole\.log)\s*\((?<arg>.*)\)/g, (v, ...args) => {
    let {fun, arg} = _.last(args)
    has = true
    let number = i++
    return `f.show(['${number <= 99 ? ' ' : ''}\uffff${number} :${''}| ',${arg.includes(',') ? `[${arg}]` : arg}], true)`
  })

  if(has) {
    let regex = /\s*\uffff\d+/g
    let match
    while ((match = regex.exec(text)) != null) {
      let all = match[0]
      text = text.replace(all, _.padStart(await f.getLogId(), 3, '   '))
    }
    await f.pasteWithoutPosition(text)
  }
}

async function formatCs(text) {
  let has = false
  let i = 0
  text = _.replace(text, /(?<fun>\b(System\.Diagnostics\.)?(Console|Debug)\.WriteLine)\s*\(/g, (v, ...args) => {
    has = true
    let number = i++
    return `Log.Show("${number <= 99 ? ' ' : ''}\uffff${number} :${''}| "+"\\n     | ",`
  })

  if(has) {
    let regex = /\s*\uffff\d+/g
    let match
    while ((match = regex.exec(text)) != null) {
      let all = match[0]
      text = text.replace(all, _.padStart(await f.getLogId(), 3, '   '))
    }
    await f.pasteWithoutPosition(text)
  }
}
