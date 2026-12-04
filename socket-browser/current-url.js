// 自动关闭下载状态栏
// region type
// @id 5AfxsxS1O2YjOhuh34mWq5

import { fileURLToPath as __fileURLToPath } from 'node:url';
import { dirname as __pathDirname } from 'node:path';
const __filename = __fileURLToPath(import.meta.url);
const __dirname = __pathDirname(__filename);

let name = f.path.basename(__filename)
name = name.substr(0, name.lastIndexOf('.'))
const type = f.to.humpName(name)

// endregion

export function send (msg) {
  f.send(msg, type)
}


/** Accept only background invalidations and heartbeats, never page-provided URLs. */
export function onMessage (msg, ws) {
  if (msg.__from !== 'fastChromeBackground' || msg.tid || !ws.browserBackground) return
  f.notifyBrowserUrlChange(msg.invalidate === true)
}












