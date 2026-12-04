// @id 4D2ZdWar3fDlGYfy9ci2Qg
import {pathToFileURL} from 'node:url'


/** Acknowledges long async waits without releasing the script's completion and error handling. */
export async function main({id, data, context}) {
  let [file, child] = _.split(data, /,/g)

  let that = {
    xx:1,
    context: f.fast.currentWindow,
    child,
  }
  that = f.getProxyInThis(that)
  
  const pending = setTimeout(() => {
    f.responseCommon({id, running: true}).catch(error => f.error(error, true))
  }, 5000)
  try {
    let {main} = await import(pathToFileURL(file).href)
    if (!main) return
    f.lastRunnedJs = file
    await main.call(that, that)
    return true
  } finally {
    clearTimeout(pending)
  }
}








