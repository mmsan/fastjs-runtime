import _ from 'lodash'

/** Expand the original word cycle without changing camel-case boundaries. */
export function wordVariants(words) {
  const variants = [words]
  if (words.every(word => /^[A-Za-z]+$/.test(word))) {
    const alternate = words.map(word => _.upperFirst(word) === word ? _.lowerFirst(word) : _.upperFirst(word))
    variants.push(alternate)
    if (!words.some(word => /^[A-Z]+$/.test(word))) {
      variants.push(alternate.map(word => _.snakeCase(word).toUpperCase()))
    }
  }
  return variants
}

/** Index configured cycles using the same forms as built-in groups. */
export function configuredCycles(groups) {
  const cycles = new Map()
  for (const group of Array.isArray(groups) ? groups : []) {
    if (typeof group !== 'string') continue
    const words = [...new Set(group.trim().split(/\s+/))]
    if (words.length < 2) continue
    for (const cycle of wordVariants(words)) {
      for (const word of cycle) cycles.set(word, cycle)
    }
  }
  return cycles
}

/** Advance to the next word, wrapping at the end of the group. */
export function nextInCycle(words, word) {
  const index = words.indexOf(word)
  return index < 0 ? undefined : words[(index + 1) % words.length]
}

/** Mirror Host IsSpreadsheetWindow for callers that paste into the focused window. */
function isSpreadsheetWindow({process, title} = {}) {
  const name = (process || '').toLowerCase().replace(/\.exe$/, '')
  if (['excel', 'et', 'scalc'].includes(name)) return true
  if (name === 'wps' || name === 'wpsoffice') return /WPS\s*(表格|Spreadsheets?)\s*$/i.test(title)
  return (name === 'soffice' || name === 'soffice.bin') && /(LibreOffice|OpenOffice) Calc\s*$/i.test(title)
}

/** Remove the spreadsheet row delimiter and reject selections spanning multiple cells. */
export function toggleSelection(text) {
  if (!isSpreadsheetWindow(f.fast.currentWindow ?? {})) return text
  const cell = text.replace(/\r?\n$/, '')
  return /[\r\n\t]/.test(cell) ? '' : cell
}

/** Paste and reselect text except where Shift+Left selects adjacent cells. */
export function inputToggle(str) {
  const spreadsheet = isSpreadsheetWindow(f.fast.currentWindow ?? {})
  f.fast.hasPerfectMatch = true
  if(str.includes('\n')) {
    str = _.first(str.match(/.*/)||[])
  }
  setTimeout(async () => {
    await f.ctrlV(str, true, {allowFromFindChildName: true})
    if (spreadsheet) return

    if (await f.shiftLeft(_.size(str), false, {allowFromFindChildName: true})) return
    let t_ = new Date()
    await f.sleep(100)
    while (true) {
      if (new Date() - t_ > 6000) break
      let t = await f.ctrlC()
      if(t.includes('\n')) {
        t = _.first(t.match(/.*/)||[])
      }
      if(t) {
        if(_.size(t) < _.size(str)) {
          await f.shiftLeft(_.size(str) - _.size(t))
        } else if(_.size(t) > _.size(str)) {
          await f.shiftRight(_.size(t) - _.size(str))
        } else {
          break
        }
      } else {
        break
      }
      await f.sleep(20)
    }
  }, 1)
}
