// 自动关闭下载状态栏
// region type
// @id 0I7dh8G2HXn5ZkilEdpXiV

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


export function onMessage (msg, ws) {
  f.__onLoadBrowser=new Date()
}












