const builtins = [
  '一 二 三 四 五 六 七 八 九 十 十一 十二',
  '星期一 星期二 星期三 星期四 星期五 星期六 星期日',
  'one two three four five six seven eight nine ten eleven twelve',
  'One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve',
  'January February March April May June July August September October November December',
  'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec',
  'Monday Tuesday Wednesday Thursday Friday Saturday Sunday',
  'Mon Tue Wed Thur Fri Sat Sun',
]

/** Build independent cycles so shared entries such as May keep their context. */
function createCycles(groups) {
  const first = new Map()
  let previous
  for (const group of groups) {
    const cycle = new Map()
    group.forEach((value, i) => {
      cycle.set(value, {
        up: group[(i + 1) % group.length],
        down: group[(i + group.length - 1) % group.length],
      })
      if (!first.has(value)) first.set(value, cycle)
    })
  }

  return (value, direction) => {
    const cycle = previous && previous.value === value ? previous.cycle : first.get(value)
    const result = cycle?.get(value)?.[direction]
    previous = result === undefined ? undefined : {cycle, value: result}
    return result
  }
}

const defaults = builtins.map(line => line.split(' '))
let lookup = createCycles(defaults)

/** Install the configured lists until the owning node-init instance is disposed. */
export function configureSeries(lines) {
  if (!Array.isArray(lines)) throw new TypeError('Expected a list of strings')
  const groups = []
  for (const [index, line] of lines.entries()) {
    if (typeof line !== 'string') throw new TypeError('Expected a string at row ' + (index + 1))
    if (!line.trim()) continue
    const items = line.trim().split(/\s+/u)
    if (items.length < 2 || new Set(items).size !== items.length) {
      throw new Error('Expected at least two distinct entries without duplicates at row ' + (index + 1))
    }
    groups.push(items)
  }
  const current = createCycles([...groups, ...defaults])
  lookup = current
  return {
    /** A stale cleanup must not remove a newer configuration. */
    dispose() {
      if (lookup === current) lookup = createCycles(defaults)
    },
  }
}

/** Return the adjacent item, or undefined to allow ordinary selection handling. */
export function stepSeries(value, direction) {
  return lookup(value, direction)
}
