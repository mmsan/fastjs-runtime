// @id 3oberya7iYBH31CIRCniq5
import { fileURLToPath as __fileURLToPath } from 'node:url';
import { dirname as __pathDirname } from 'node:path';
const __filename = __fileURLToPath(import.meta.url);
const __dirname = __pathDirname(__filename);
import {logRoot} from '../utils/runtime-paths.js'

/** Removes runtime logs older than seven days from the active data directory. */
export async function main() {
  if(!(f.isDo(600/5, __filename))) return;
  
  if(!f.fs.existsSync(logRoot)) return
  f.util.readDir(logRoot, {
    deepness: 0,
    dirCallback: (dirPath) => {},
    fileCallback: ({filePath, parentPath}) => {
      let d = _.first(filePath.match(/[1-9]\d{3}-(0?[1-9]|1[0-2])-(((1|2)[0-9])|30|31|(0?[1-9]))/)||[])
      if(new Date() - f.moment(d)>7*24*3600_000) {
        f.fs.removeSync(filePath)
      }
    },
  })
  
}









