// 阿里图标 ➞ 项目名称 ➞ 自动替换文件
// region type
// @id 3gGTBJFWInrN1vnkMeoBsQ

import { fileURLToPath as __fileURLToPath } from 'node:url';
import { dirname as __pathDirname } from 'node:path';
const __filename = __fileURLToPath(import.meta.url);
const __dirname = __pathDirname(__filename);


let name = f.path.basename(__filename)
name = name.substr(0, name.lastIndexOf('.'))
const type = f.to.humpName(name)

// endregion


export async function onMessage(msg, ws) {
  f.__iconfontProjectName = msg.projectName

  if (!_.isEmpty(_.trim(msg.projectName))) {
    await f.db.setex('__iconfontProjectName', 12 * 3600_000, msg.projectName)
  }
}








