import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {findText} from '../utils/f-image.js'

// Isolate clickText from imports that initialize the live Host transport.
const source = await readFile(new URL('../utils/f-input-commands.js', import.meta.url), 'utf8')
const start = source.indexOf('export async function clickText(')
const end = source.indexOf('\n/**', start)
const {clickText} = await import(`data:text/javascript,${encodeURIComponent(source.slice(start, end))}`)
const item = (text, x, y) => ({text, center_x: x, center_y: y, score: 0.99})
let items = [item('Target', 80, 90), item('Target', 60, 10), item('Target', 20, 90)]
globalThis.exe = {ocr: (_request, callback) => callback(null, {ok: true, x: 100, y: 200, items})}
assert.equal((await findText('target')).y, 210)
assert.equal((await findText('target', '', {isFromBottom: true})).x, 120)
items = [item('Target suffix', 20, 90), item('TARGET', 60, 10)]
assert.equal((await findText('target', '', {isFromBottom: true})).y, 210)
assert.equal((await findText(['suffix', 'target'])).search, 'target')
items = [item('Target suffix', 20, 90)]
assert.equal((await findText('suffix')).t, 'Target suffix')
assert.deepEqual(await findText('suffix', '', {isCompleteMatch: true}), {})
assert.deepEqual(await findText('absent'), {})

const calls = []
globalThis.f = {
  findText,
  sleep: async () => {},
  t: value => value,
  emit: async (name, data) => {
    calls.push({name, data})
    return name === 'captureClickTarget' ? {ok: true, target: 'window'} : {ok: true}
  }
}
items = [item('Target', 60, 10), item('Target', 20, 90)]
const result = {}
assert.equal(await clickText('target', '', {isFromBottom: true, isCompleteMatch: true, result}), 'target')
assert.deepEqual(result, {text: 'Target', search: 'target'})
assert.deepEqual(calls.at(-1), {name: 'guardedClick', data: {target: 'window', x: 120, y: 290}})
assert.equal(await clickText('target', ''), 'target')
assert.equal(calls.at(-1).data.y, 210)
assert.equal(await clickText('target', '', {isNotExitTimeout: true, timeout: -1}), false)
await assert.rejects(clickText('target', '', {timeout: -1}), /not found/)
f.emit = async () => ({ok: false})
await assert.rejects(clickText('target', ''), /target unavailable/)
f.emit = async name => name === 'captureClickTarget' ? {ok: true, target: 'window'} : {ok: false}
await assert.rejects(clickText('target', ''), /target changed/)
console.log('clickText and findText offline checks passed')
