// @id 1loGgbhsp8wjdUoPAfJA4x
import {createNavigatePayload} from '../utils/editor-bridge-path.js'

/** Opens a requested source location in its editor. */
export async function main({id, data, context}) {
  let {process, title, file, hwnd, fallbackHwnd} = data
  file = await f.normalizeGotoFilePath(file, hwnd)
  
  if(process === 'devenv' && file.startsWith('fast.')) {
    let [xx, file_, method] = _.split(file, /\./g)
    method += '('
    f.gotoProcess(process, title, {sure: true,}).then()
    await f.gotoFile(process, file_ + '.cs')
    await f.ctrlF(method)
  } else if(process === 'idea64' && file.includes(':')) {
    if(hwnd && hwnd !== '0') {
      await f.setTopWindow({data: hwnd})
      await f.gotoJs(file, {hwnd})
    } else {
      if(fallbackHwnd && fallbackHwnd !== '0') await f.setTopWindow({data: fallbackHwnd})
      else f.gotoProcess(process, title, {sure: true,}).then()
      await f.gotoFile(process, file)
    }
  } else {
    f.gotoProcess(process, title, {sure: true,}).then()
    if(f.fs.existsSync(createNavigatePayload(file).path)) {
      await f.gotoFile(process, file)
    }
  }
}


