import path from 'node:path'
import './test-endpoints.js'

const legacyRoot = path.join(process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || process.cwd(), 'AppData', 'Local'), 'Fast')
export const dataRoot = process.env.FASTJS_DATA_ROOT && path.resolve(process.env.FASTJS_DATA_ROOT)
export const databasePath = process.env.FAST_DB_PATH || path.join(dataRoot || path.join(path.dirname(legacyRoot), 'FastGoTo'), 'FastGoTo.db')
export const logRoot = path.join(dataRoot || legacyRoot, 'logs')
