///  ↑
// >>> .*\.bat(\.vm)?\b.*

// @id 4iVXtvBw473SMqynnu9f1Z
function addAndOr() {
  if (!_.isEmpty(_.trim(f.argText))) {
    let isAnd = /&&\s*$/g.test(f.argText)
    if (isAnd) {
      f.argText = _.trimEnd(f.argText, '& ') + ' && '
    } else {
      let isOr = /\|\|\s*$/g.test(f.argText)
      if (isOr) {
        f.argText = _.trimEnd(f.argText, '| ') + ' || '
      } else {
        f.argText = _.trimEnd(f.argText) + ' && '
      }
    }
  }
}

export async function main({argStr, child}) {
  let arg = _.trim(f.argText) || f.n1
  let surplus = _.replace(arg, /(?<=(&&|\||^)\s*)[^&|]*$/g, v => {
    arg = _.trim(v)
    return ''
  })
  surplus = _.replace(surplus, /\s*(&&|\|\||\|)\s*$/g, ' $1 ')
  surplus = _.trimEnd(surplus) + ' '

  switch(child) {
    case 'i if':
      if(f.endsWithSpace) {
        f.inputCode(surplus + `
          if "%${arg}%"=="${f.n2}" (
            ${f.n3}
          ) else (
            ${f.end}
          )
        `)
      }
      f.inputCode(surplus + `
        if "%${arg}%"=="${f.n2}" (
          ${f.end}
        )
      `)
      break
    case 'yes no goto':
      f.inputCode(f.argText + `
        [[(tasklist)]]|findstr /i [[xxx]] && goto yes || goto no

        goto out
        :yes
          ${f.n1}
        :: -- End --
        ECHO.&GOTO:EOF
        :no
          ${f.n2}
        :: -- End --
        ECHO.&GOTO:EOF
        :out

      `)
      break
    case '文件目录 当前目录':
      f.inputCode(surplus + `
        set currentDir="%~dp0"
        ${_.trimStart(f.argText)}%currentDir%
      `)
      break
    case 'exist 存在 - not1':
      if(f.endsWithDoubleSpace) {
        f.inputCode(surplus + `
          if exist "${arg}" (
            :: yes
            ${f.n2}
          ) else (
            :: no
            ${f.n3}
          )
        `)
        return
      }

      if(f.endsWithSpace || f.has1) {
        this.not = ' not'
      }
      f.inputCode(surplus + `
        if${this.not} exist ${arg} (
          ${f.end}
        )
      `)
      break
    case 's show echo':
      f.inputCode(surplus + `
        echo ${arg}
      `)
      break
    case 'v':
      f.inputCode(surplus + `
        set ${_.trim(f.search.substring(1))}=${arg}
      `)
      break
    case 'del 删除-文件':
      f.inputCode(surplus + `
        ${f.funName} /q ${arg}
      `)
      break
    case 'rd 删除-目录':
      f.inputCode(surplus + `
        ${f.funName} /q ${arg}
      `)
      break
    case 'md 创建-目录':
      f.inputCode(surplus + `
        ${f.funName} ${arg}
      `)
      break
    case 'taskkill 结束进程':
      f.inputCode(surplus + `
        ${f.funName} /f /im ${arg}
      `)
      break
    case 'cd 切换目录':
      f.inputCode(surplus + `
        ${f.funName} /d ${arg}
      `)
      break
    case 'findStr 查找':
      f.argText = _.trim(f.argText, ' |') + ' | '
      f.inputCode(f.argText + `
        ${f.funName} /i ${f.n1} && [[has]] || [[no]]
      `)
      break
    case 'pause 暂停':
      addAndOr()
      f.inputCode(f.argText + `
        ${f.funName}
      `)
      break
    case 'mklink link 链接':
      f.inputCode(f.argText + `
        mklink /d [[link]] [[target]]
      `)
      // language=HTML
      f.info(`
        mklink /d upload-files d:\\v\\map-view\\upload-files
      `)
      break
    case 'UserProfile 用户目录 user':
      f.inputCode(f.argText + `
        %${f.funName}%
      `)
      break
    case 'sleep 延迟':
      // language=HTML
      await f.inputSync(f.beforeLastExpression + `
        choice /C yn /T ${f.lastExpression||'[[10 s]]'} /D y >nul
      `)
      break
    default:
      break
  }

}



