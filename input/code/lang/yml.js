// >>> .*(\.yml|.vue|\.js)(\.vm)?.*
// @id 0QZnpv84dYOxiRLTNOWXd6
export function main ({argStr, child}) {

  let re

  switch (child) {
    case '引用值':
      re = `*`
      break
    case '引用键值':
      re = `<<: *`
      break

    case '被引用 定义 引用':
      re = `&[[varName]]`
      break

    case '单行模式':
      re = `>`
      break


    case '多行模式':
      re = `|`
      break

    default:
      break
  }

  re && f.input.inputString(argStr + re)
}



