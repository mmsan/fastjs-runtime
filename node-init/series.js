// @title J 键枚举切换
// @id 4iuqecWJvWe7cFy2GPyb8v
// @desc 选中一项，按 J + E 切到下一项，按 J + D 切回上一项。首尾循环。
import {configureSeries} from '../utils/series.js'

/** Apply saved settings on startup and configuration reload. */
export function main() {
  // @config series list<string>
  // @label 自定义枚举
  // @desc 每条填一组，用空格分隔至少两个不重复的值，例如「待处理 处理中 已完成」。优先匹配靠前的组，留空使用内置规则。
  const series = []
  return configureSeries(series)
}
