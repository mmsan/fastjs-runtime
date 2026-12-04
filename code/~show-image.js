/*

let {rate} = await f.findImage(`data:image/png;base64,iVBOR...kJggg==`, undefined, {
  isShow: false,
})

↓

显示图片(`data:image/png;base64,iVBOR...kJggg==`)

*/
// @id 3RZni22T08MOEmR9IO9T9X

import { fileURLToPath as __fileURLToPath } from 'node:url';
import { dirname as __pathDirname } from 'node:path';
import {getCmds} from "../clipboard-cmd/text/show-iamge.js";
const __filename = __fileURLToPath(import.meta.url);
const __dirname = __pathDirname(__filename);


export function main({text, ins, to, filesDone}) {
  if (to || !_.includes(text, '`data:image/')) return
  
  let ms = text.match(/`data:image\/.+?`/g)
  
  filesDone.push(__filename)
  let lastMatch = f.fast.hasPerfectMatch
  _.forEach(ms, (m, i) => {
    getCmds({text:m})
  })
  f.fast.hasPerfectMatch = lastMatch
}








