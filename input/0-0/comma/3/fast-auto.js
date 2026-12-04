// @id 0HKFMayr8H1UiZ7LNTbUi2
export function main({argStr, child, search}) {
  if (!(f.fast.currentWindow.process === 'idea64' &&
    f.isJs()&&
    f.isEditFast())) {
    return
  }
  // exe.xxx, ➞ 自动补全 grpc 方法
  if (/^\s*exe\.[a-zA-Z$_][a-zA-Z$\d_]*\s*\(?\s*/g.test(argStr)) {
    let hasBrace = _.includes(argStr, '(')
    // language=JavaScript
    f.inputCode(_.replace(argStr, /\s*\(\s*/g, '')+`
      ({data: [[(null)]]}, (err, response) => {
        ${f.end}
      }${hasBrace?'':')'}
    `)
    return
  }

}



