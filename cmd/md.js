/// md  ↑↑↑
// @id 27Id9EiENRodmdhZN5NwSv
// >>> .*\.md\b.*



export function main ({child}) {
  switch (child) {
    case 'js ':
    case 'java ':
    case 'go ':
    case 'sql ':
    case 'html ':
    case 'vm ':
    case 'python ':
    case 'xml ':
    case 'json ':
    case 'cs ':
    case 'rs rust':
    case 'css ':
    case 'scss ':
    case 'yml ':
    case 'cmd ':
    case 'ini ':
    case 'bash ':
      inputCode(child.trim())
      break
    case '代码块 空':
      inputCode()
      break

    case '黑体 加粗':
      // language=HTML
      f.input.script(`
        ctrl x
        "****"
        left
        left
        ctrl v
        left
        left
      `)
      break
    case '链接':
      // language=HTML
      f.input.script(`
        ctrl l
      `)
      break
    case 'math 公式':
      // language=HTML
      f.input.script(`
        sleep 200
        Home
        sleep 100
        "$$ "
        sleep 100
        End
        "$$"
      `)
      break
    case '标题1':
      // language=HTML
      f.input.script(`
        sleep 200
        Home
        sleep 100
        "## "
        sleep 100
        End
        return
      `)
      break
    case '标题2':
      // language=HTML
      f.input.script(`
        sleep 200
        Home
        sleep 100
        "### "
        sleep 100
        End
        return
      `)
      break
    case '图片 md':
      // language=HTML
      f.input.script(`
        "![](/images/.png)"
        left
        left
        left
        left
        left
      `)
      break
    case '列表 序号':
      // @i18n orderedList
      // language=HTML
      f.input.script(`
        ctrl m
        ctrl 1
      `)
      break
    case '列表 无序':
      // @i18n unorderedList
      // language=HTML
      f.input.script(`
        ctrl m
        ctrl b
      `)
      break
    default:
      break
  }
}

export function inputCode (type) {
  let clip = f.fast.clipboard.text
  let time = f.fast.clipboard.time
  clip = f.trimStartLines(clip)
  // language=HTML
  f.scriptSync(`
    back
    "\`\`\`${type || ''}\`\`\`"
    left
    left
    left
    sleep 200
    return
    sleep 200
    return
    sleep 100
    up
    sleep 100
  `)?.then(async () => {
    if (new Date() - time>20000) return
    if (_.isEmpty(_.trim(clip))) return

    await f.paste(clip)
    // language=HTML
    await f.scriptSync(`
      down
      End
      return
    `)
  })

}












