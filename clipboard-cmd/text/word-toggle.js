/// 反义词切换
// @id 5WsMlYxTmDivOrUzqbAJ5n

import {configuredCycles, inputToggle, nextInCycle, toggleSelection} from '../../utils/word-toggle.js'

// @config wordGroups list<string>
// @label 反义词切换
// @desc 每项一组，用空格分隔，例如“显示 隐藏”或“低 中 高”。按顺序循环，英文兼容首字母大小写和全大写。清空列表可关闭本脚本的切换。
const wordGroups = ['true false', 'on off', 'yes no']

const cycles = configuredCycles(wordGroups)

/** Apply a configured cycle to an exact selection or identical selected lines. */
export function getCmds({text, isForCode}) {
  if (!cycles.size || !text || f.fast.hasPerfectMatch || !f.fast.currentWindow ||
      f.fast.currentWindow.process === 'fast') return
  text = toggleSelection(text)
  if (!text) return
  const lines = text.split(/\r?\n/)
  const word = lines[0]
  const cycle = cycles.get(word)
  if (!cycle || !lines.every(line => line === word)) return
  if (isForCode && (/^[A-Za-z]$/.test(word) || !/[\u4E00-\u9FA5A-Za-z0-9_]/.test(word))) return
  inputToggle(nextInCycle(cycle, word))
}
