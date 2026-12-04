/// Package current script
// >> 打包当前脚本
// @id 0NQnBwpuSiVN9oIEMK7CV8
// @desc Preview the saved current script in the host package picker. Unsaved editor changes are never saved automatically.

import {requestCurrentScriptPackage} from '../utils/script-package.js'

export async function main({child} = {}) {
  switch(child) {
    default:
      await requestCurrentScriptPackage()
      break
  }
}
