// 当前编辑位置和选区 ➞ ChatGPT
// @id 2sDoNWZJMaQ7zYIPYKtpWU
import {getScreenshot, copyFiles, copyImageToClipboard, getAiApplication, launchAiTarget} from './ctrl+shift+f22.js'

export async function main({context,child}) {
  let {title, process} = context
  switch (child) {
    case '*':

      await codexWithContext()
    default:
      break
  }
}

/**
 * 将当前编辑器位置、选区和近期剪贴板内容复制为 AI 上下文
 * @returns {Promise<void>} 上下文复制完成后解决
 */
export async function copyCodexContext() {
  let context = ''
  let path = ''
  let select = ''
  let hasBridge = false

  if(f.editorBridge?.isCurrentEditor?.()) {
    const [filePath, line, selectedText] = await Promise.all([
      f.editorBridge.getCurrentFilePathFresh?.(),
      f.editorBridge.getCurrentLine?.(),
      f.editorBridge.getCurrentSelectedText?.(),
    ])
    path = filePath ||
      (f.isCode() ? f.fast.currentWindow.filePath : '')
    if(line) {
      hasBridge = true
      if(path) path += ':' + line
    }
    select += selectedText || ''

    if(!path && f.isVisualStudio()) {
      const title = _.replace(f.fast.currentWindow.title, /^\S+\s*/g, '')
      path = _.first(title.match(/[a-zA-Z]:\\(?:\w+\\)*\w+\.\w+/) || [''])
    } else if(!path && f.isCode()) {
      const title = _.replace(f.fast.currentWindow.title, /^\S+\s*/g, '')
      path = _.first(title.match(/[a-zA-Z]:\\(?:[^\\/:*?"<>|]+\\)*[^\\/:*?"<>|]+\.[^\\/:*?"<>|\s]+/) || [''])
    }
  } else if(f.fast.currentWindow.process === 'explorer') {
    select += await f.ctrlC()
  }

  select = f.formatIndent(select)
  context += path

  let clip = ''
  
  if(new Date() - f.fast.clipboard.time < 5000 &&
    f.fast.clipboard.text || f.fast.clipboard.files) {
    clip = '\n' + f.fast.clipboard.text || f.fast.clipboard.files
  }
  if(!hasBridge && !select) select = await f.ctrlC()
  if(!_.isEmpty(_.trim(select)) && !/^.*\r?\n$/g.test(select)) {
    let suffix = _.first(path.match(/(?<=\.)[A-Za-z]+(?=(:\d+)*$)/) || [''])
    context += `\n\`\`\`${suffix}\n${select}\n\`\`\`\n\n`
  }
  
  context += clip
  
  if(context) {
    await f.copyText(context)
  } else if(f.fast.clipboard.imagePngBuffer) {
    await copyImageToClipboard(f.fast.clipboard.imagePngBuffer)
  }
}

/**
 * 采集上下文并打开 ChatGPT 会话
 * @returns {Promise<void>} 会话准备完成后解决
 */
export async function codexWithContext() {
  if(await getScreenshot()) {
    await copyFiles()
  } else {
    await copyCodexContext()
  }
  await openChatGPT()
  const mode = await findChatMode()
  if(mode?.search === 'chatgpt') await SwitchChatMode(mode)
}

/** 在同一次 OCR 中查找 ChatGPT/Codex 模式按钮, 并等待窗口内容就绪。 */
async function findChatMode() {
  let t_ = new Date()
  while (true) {
    if(new Date() - t_ > 2_000) break
    const mode = await f.findText(['ChatGPT', 'Codex'], '0')
    if(Number.isFinite(mode.x)) return mode
    
    await f.sleep(200)
  }
  return null
}

/** 检查 ChatGPT 当前是否处于聊天模式。 */
export async function isChat() {
  const mode = await findChatMode()
  return mode?.search === 'chatgpt' ? mode.x : false
}

/** 打开或切换到 ChatGPT 应用窗口。 */
export async function openChatGPT() {
  const {aiAppTarget, aiAppProcess} = getAiApplication()
  if(!/^(?:[a-z]:[\\/]|\\\\|shell:AppsFolder\\)/i.test(aiAppTarget))
    throw new Error('AI application target must be an absolute path or shell:AppsFolder identity')
  let process = aiAppProcess
  if(f.fast.currentWindow.process === process) return
  
  const {ok} = await f.setTopWindow({data: {process}})
  if(!ok) {
    launchAiTarget(aiAppTarget)
  }
  
  let t_ = new Date()
  while (f.fast.currentWindow.process !== process) {
    if(new Date() - t_ > 1500) break
    await f.sleep(20)
  }
}

// ChatGPT ⇌ Codex
/** 在 ChatGPT 聊天模式与 Codex 模式之间切换, 可复用刚识别的模式按钮。 */
export async function SwitchChatMode(mode) {
  const {x, y, search} = mode || await f.findText(['ChatGPT', 'Codex'], '0')
  if(search === 'chatgpt' && Number.isFinite(x)) {
    // language=HTML
    await f.scriptSync(`
      click(${x}, ${y})
    `)
    await f.clickText('Codex', '10')
  } else if(search === 'codex' && Number.isFinite(x)) {
    // language=HTML
    await f.scriptSync(`
      click(${x}, ${y})
    `)
    await f.clickText('ChatGPT', '0,10')
    setTimeout(async () => {
      let t_ = new Date()
      while (true) {
        if(new Date() - t_ > 2_000) break

        {
          let {x, y} = await f.findText('发消息', '93, 95')
          if(x) {
            // language=HTML
            await f.scriptSync(`
              ctrl n
            `)
          }
        }
        
        let {x, y} = await f.findText('Chat', '5')
        if(x) {
          // language=HTML
          await f.scriptSync(`
            click(${x}, ${y})
          `)
          return
        }
        await f.sleep(100)
      }

      // language=HTML
      await f.scriptSync(`
        ctrl n
      `)
    }, 10)
  }
}
