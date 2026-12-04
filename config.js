// config.js

import { fileURLToPath as __fileURLToPath } from 'node:url';
import { dirname as __pathDirname } from 'node:path';
import * as path from "path";
const __filename = __fileURLToPath(import.meta.url);
const __dirname = __pathDirname(__filename);



export const resolve = {
    alias: {
      '~': path.resolve(__dirname),
    }
  };






