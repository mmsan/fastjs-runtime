// :之后的行  对齐 ➞ 缩进
/*

    if has:
    num2 = ~num ^ 0xff
    num2 = ~num ^ 0xff
     
     ↓
     
    if has:
        num2 = ~num ^ 0xff
        num2 = ~num ^ 0xff
    
 */
// @id 014eXUtefQNvxBZ5fxb9KL

export const getCmds = ({isForCode, text}) => {
  if (isForCode) return
  if(!f.isPy()) return

  let text_ = toALine(text)
  if(text_) {
    f.fast.hasPerfectMatch = true
    f.input.inputString(text_)
    return
  }
};

export const run = async ({}) => {
};

export function toALine(text) {
  let canALine = /(?<=^([\s\S]*\r?\n)*)(?<spaces> *)\S.*?: *\r?\n(?<body>( *\r?\n)*\k<spaces>\S[\s\S]+)/g
  if(canALine.test(text)) {
    text = _.replace(text, canALine, (v, ...o) => {
      let body = _.replace(_.last(o).body, /(^|\r?\n)/g, '$1    ')
      body = _.replace(body, /(^( *\r?\n)+|( *\r?\n)+$)/g, '')
      body = body.replaceAll('$', '_-_dollar__')
      return v.replace(_.last(o).body, body)
    })
    text = _.replace(text, /(\r?\n){2,}$/g, '$1')
    text = _.replace(text, /_-_dollar__/g, '$')
    return text
  }
}
