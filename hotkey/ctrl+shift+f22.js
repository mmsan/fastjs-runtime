// 当前代码选区或截图 ➞ ChatGPT 网页

/** 获取当前窗口提供的截图或文件。 */
// @id 2UKXboGlskF08fkxgRp631
export async function getScreenshot() {
  let isFile
  if(f.fast.currentWindow.process === 'Weixin' && f.fast.currentWindow.x === 0) {
    const dpi = f.fast.lastWindow?.monitor?.dpi
    const resize = Number.isFinite(dpi) && dpi > 96 ? 96 / dpi : undefined
    f.fast.clipboard.files = null
    f.fast.clipboard.imagePngBuffer = null
    // language=HTML
    await f.scriptSync(`
      enter
    `)
    let t_ = new Date()
    while (!f.fast.clipboard.files && !f.fast.clipboard.imagePngBuffer) {
      await f.sleep(50)
      if(new Date() - t_ > 5000) return
    }
    
    for(let file of f.fast.clipboard.files || []) {
      await f.compress(file,file,resize)
    }
    
    if(f.fast.clipboard.imagePngBuffer) {
      f.fast.clipboard.imagePngBuffer = await f.compressBuffer(f.fast.clipboard.imagePngBuffer, undefined, resize)
    }

    isFile = !!(f.fast.clipboard.files || f.fast.clipboard.imagePngBuffer)
  }
  
  return isFile
}

// Read configuration at invocation time so an importing hotkey cannot retain stale values.
export function getAiApplication() {
  // @config aiAppTarget string
  // @label AI 应用启动目标
  // @desc 可执行文件或快捷方式的绝对路径，或 shell:AppsFolder\包身份!应用身份；不含命令行参数。
  // @configRequired aiAppTarget
  const aiAppTarget = 'shell:AppsFolder\\OpenAI.Codex_2p2nqsd0c76g0!App'

  // @config aiAppProcess string
  // @label AI 应用进程名
  // @desc 用于切换和等待应用窗口的进程名，不含 .exe；需与启动目标对应。
  // @configRequired aiAppProcess
  const aiAppProcess = 'ChatGPT'
  return {aiAppTarget, aiAppProcess}
}

/** Launches one literal target through the existing command interface. */
export function launchAiTarget(target) {
  if(/[\0\r\n]/.test(target)) throw new Error('AI launch target contains control characters')
  const literal = "'" + target.replace(/'/g, "''") + "'"
  const command = /^shell:AppsFolder\\/i.test(target)
    ? `Start-Process explorer.exe -ArgumentList ${literal} -ErrorAction Stop`
    : `Start-Process -FilePath ${literal} -ErrorAction Stop`
  f.cmd('powershell.exe -NoProfile -NonInteractive -EncodedCommand ' + Buffer.from(command, 'utf16le').toString('base64'),
    err => err && f.error(err, true))
}

/** Compresses an image buffer and places it on the OS clipboard for native paste. */
export async function copyImageToClipboard(image = f.fast.clipboard.imagePngBuffer) {
  if(!Buffer.isBuffer(image)) return false
  const compressed = await f.compressBuffer(image)
  if(!Buffer.isBuffer(compressed) || compressed.length > 16 * 1024 * 1024)
    throw new Error('Compressed clipboard image exceeds 16 MiB')
  const result = await f.emit('copyClipboardImage', {pngBase64: compressed.toString('base64')})
  if(result?.ok !== true) throw new Error('Clipboard image copy failed')
  return true
}

/** 将文件或截图复制到系统剪贴板。 */
export async function copyFiles(isFile=true, files=f.fast.clipboard.files) {
  let backup = f.fast.clipboard.text
  
  let image = !files && f.fast.clipboard.imagePngBuffer
  if(!files && !image && isFile) {
    f.fast.clipboard.imagePngBuffer = null
    let t_ = new Date()
    // language=HTML
    await f.scriptSync(`
      ctrl c
    `)
    while (!files && !image) {
      files = f.fast.clipboard.files
      image = !files && f.fast.clipboard.imagePngBuffer
      if(files || image || new Date() - t_ > 2000) break
      await f.sleep(20)
    }
  }
  if(image) await copyImageToClipboard(image)
  
  if(!files) {
    if(!image) await f.emit('copyFiles', {files})
  }
  if(backup && !image) f.copyText(backup)
  return files || image
}


export async function main({context,child}) {
  let {title, process} = context
  switch (child) {
    case '*':
      await code('')
    
    default:
     
      break
  }
}

/**
 * 解析代码提问并获取当前可用的选中文本
 * @param {string} prompt - 用户输入的提问
 * @param {boolean} isScreenshot - 是否已经取得截图
 * @param {object} [flags] - 应用侧识别出的提示词意图
 * @returns {Promise<object>} 代码提问所需的上下文
 */
export async function prepareCodeContext(prompt, isScreenshot, {isThis = false, isCode = false, isFile = false} = {}) {
  const hasPrompt = !_.isEmpty(_.trim(prompt))
  isFile = isScreenshot || isFile
  const selectable = f.isEditCode() || f.fast.currentWindow.process === 'chrome'
  let selection

  if(!isCode && !isFile && !isThis && selectable) {
    const text = await f.ctrlC()
    if(/\r?\n.+/g.test(text) || !text.includes('\n')) selection = text
  }

  return {prompt, hasPrompt, isFile, selectable, selection,
    shouldStop: !isCode && !isFile && !isThis && !selection}
}

let askSelector = '.ProseMirror'

/**
 * 处理代码提问并完成截图、文件和网页输入
 * @param {string} prompt - 用户输入的提问
 * @param {object} [flags] - 应用侧识别出的提示词意图
 * @returns {Promise<boolean|undefined>} 是否已处理提问
 */

export async function code(prompt, flags = {}) {
  const prepared = await prepareCodeContext(prompt, await getScreenshot(), flags)
  const {hasPrompt, isFile, selectable} = prepared
  let {selection} = prepared
  prompt = prepared.prompt
  let files = f.fast.clipboard.files
  const image = f.fast.clipboard.imagePngBuffer
  if(prepared.shouldStop && !files && !image) {
    if(!hasPrompt) await openGPT()
    return
  }
  // code
  if(!files && !image && !isFile && selectable) {
    if(!selection) selection = await f.ctrlC()
    if(selection) {
      const filePath = !hasPrompt ? await f.editorBridge.getCurrentFilePathFresh() : null
      await openGPT()
      if(hasPrompt) {
        await f.pasteWithoutPosition(prompt + '\n---\n' + selection)
        
        await f.sleep(300)
        while (await f.getValueChrome(askSelector, true)) {
          // language=HTML
          await f.scriptSync(`
            enter
          `)
          await f.sleep(300)
        }
      } else {
        let ext = f.getSuffix(filePath)
        let p = prompt + '\n```'+ext+'\n' + f.formatIndent(selection)+'\n```\n'
        await f.pasteWithoutPosition(p)
        
        if(new Date() - f.fast.clipboard.time > 15000) {
          f.copyText(p)
        }
      }
      return true
    }
  }
  
  // file
  files = await copyFiles(isFile)
  
  if(files) {
    try {
      await openGPT()
    } catch(e) {
      await copyFiles(files)
      throw e
    }
    
    // language=HTML
    await f.scriptSync(`
      ctrl v
    `)
    await f.sleep(200)
    
    await inputAsk(prompt, hasPrompt)
    return true
  }
}

/** 将提问输入 ChatGPT 网页并按需提交。 */
export async function inputAsk(ask, isSubmit) {
  if(!ask && !isSubmit) return
  let t_ = new Date()
  do {
    if(new Date() - t_ > 6000) break
    await f.focusChrome(askSelector)
    await f.pasteWithoutPosition(ask)
    await f.sleep(200)
  } while (!(await f.getValueChrome(askSelector, true)))
  
  if(!isSubmit) return
  
  {
    let t_ = new Date()
    do {
      if(new Date() - t_ > 6000) break
      // language=HTML
      await f.scriptSync(`
        enter
      `)
      await f.sleep(200)
    } while (await f.getValueChrome(askSelector, true))
  }
}

/** 打开 ChatGPT 网页并聚焦输入框。 */
export async function openGPT(ask, deep = 3) {
 
  // @config aiWebsiteUrl string
  // @label AI 网页地址
  // @desc HTTP(S) 地址；网页需兼容现有 ChatGPT 输入框和粘贴逻辑。
  // @configRequired aiWebsiteUrl
  const aiWebsiteUrl = 'https://chatgpt.com'
  const url = aiWebsiteUrl
  if(!['http:', 'https:'].includes(new URL(url).protocol))
    throw new Error('AI website URL must use HTTP(S)')
  if(f.fast.currentWindow.process !== 'chrome') {
    const foreground = await f.setTopWindow({data: {process: 'chrome'}})
    if(foreground?.ok) {
      const foregroundDeadline = Date.now() + 1500
      while(f.fast.currentWindow.process !== 'chrome' && Date.now() < foregroundDeadline) {
        await f.sleep(20)
      }
    }
  }
  let target = await f.gotoChrome(url)
  if(!target.success) {
    launchAiTarget(url)
  }
  const deadline = Date.now() + 6000
  while(!target.pageAnnounced && Date.now() < deadline) {
    await f.sleep(250)
    target = await f.gotoChrome(url)
  }
  if(!target.pageAnnounced) {
    throw new Error(`ChatGPT 标签页连接未就绪（${target.pageStatus || target.reason || (target.success ? '扩展未返回页面确认状态' : '扩展后台未响应')}）`)
  }
  if(!await f.focusChrome(askSelector)) {
    throw new Error('ChatGPT 输入框聚焦失败')
  }
  
  if(ask) {
    await inputAsk(ask)
  }
}

export {askSelector}
