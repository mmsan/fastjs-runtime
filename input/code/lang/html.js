// >>> .*(\.js|\.vue|\.wpy|\.html|\.htm)(\.vm)?.*
// @id 7Q09QIyYd2WwUOXCdYL5Y5
export function main ({argStr, child}) {
  let re
  switch (child) {
    case '空格':
      f.input.inputString(argStr + `&nbsp;`)
      break
    case '小于号':
      f.input.inputString(argStr + `&lt;`)
      break
    case '大于号':
      f.input.inputString(argStr + `&rt;`)
      break

    case 'placeholder 占位符':
      f.input.inputString(argStr + `placeholder=""`)
      f.input.script('left')
      break
    case 'autofocus 焦点':
      re = `autofocus`
      break
    case '刷新网页':
      re = `location.reload()`
      break

    default:
      break
  }

  re && f.input.inputString(argStr + re)
}



