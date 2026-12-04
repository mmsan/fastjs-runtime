import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import vm from 'node:vm'

// Exercise the production receiver without starting services or reading the system clipboard.
const source = await readFile(new URL('../handlers/clipboard.js', import.meta.url), 'utf8')
const start = source.indexOf('let clipboardGeneration = 0')
const end = source.indexOf('// endregion', start)
assert.ok(start >= 0 && end > start)
const timers = []
const f = {fast: {clipboard: {}}, editorBridge: {invokeCurrent: () => 'fixture.txt'}}
const commands = {}
const {updateClipboard, onClipBoardChange} = vm.runInNewContext(
  source.slice(start, end) + '\n;({updateClipboard, onClipBoardChange})', {
    f, Buffer, clipboardRunsMap: commands,
    setTimeout(callback, delay) {
      const timer = {callback, delay, unref() { return this }}
      timers.push(timer)
      return timer
    },
    clearTimeout(timer) { timer.cleared = true },
  })

const fields = ['text', 'html', 'files', 'imagePngBuffer', 'imagePngBase64', 'imageName']
const png = Buffer.from('synthetic-image')

/** Builds an incoming snapshot with foreign fields to expose accidental priority selection. */
function payload(type) {
  return {type, text: 'plain text', html: '<b>plain text</b>', files: ['fixture.txt'],
    imagePngBuffer: Buffer.from('old-image'), imagePngBase64: png.toString('base64'),
    imageName: 'fixture.png', time: '2026-12-03T01:02:03Z'}
}

for(const type of ['files', 'text', 'image', 'html', 'files']) {
  const previous = f.fast.clipboard
  const content = payload(type)
  updateClipboard(content)
  assert.equal(f.fast.clipboard, content)
  assert.equal(content.type, type)
  assert.equal(content.time, '2026-12-03T01:02:03Z', 'normalization must not refresh copy time')
  const kept = type === 'files' ? ['files'] : type === 'image' ? ['imagePngBuffer', 'imageName'] : ['text', 'html']
  for(const field of fields) {
    assert.equal(Object.hasOwn(content, field), kept.includes(field), `${type}: ${field}`)
    assert.equal(Object.hasOwn(previous, field), false, `released snapshot: ${field}`)
  }
  if(type === 'text' || type === 'html') {
    assert.equal(content.text, 'plain text')
    assert.equal(content.html, '<b>plain text</b>')
  } else if(type === 'image') {
    assert.deepEqual(content.imagePngBuffer, png)
  } else {
    assert.deepEqual(content.files, ['fixture.txt'])
  }
}

// A new plain-text copy must not inherit HTML from a previous rich-text copy.
updateClipboard({type: 'text', text: 'next text'})
assert.equal(f.fast.clipboard.html, undefined)
const previous = f.fast.clipboard
assert.throws(() => updateClipboard({type: 'image', imagePngBase64: 'invalid!'}))
assert.equal(f.fast.clipboard, previous, 'invalid images must not replace the current snapshot')

await onClipBoardChange(payload('files'))
assert.equal(f.fast.clipboard.time.toISOString(), '2026-12-03T01:02:03.000Z')
const files = f.fast.clipboard
commands.current = {cmd: {__clipGeneration: files.__clipGeneration}}
commands.other = {cmd: {__clipGeneration: -1}}
const expiry = timers.at(-1)
assert.equal(expiry.delay, 300_000)
assert.ok(timers.slice(0, -1).every(timer => timer.cleared))
expiry.callback()
assert.equal(Object.keys(f.fast.clipboard).length, 0)
assert.equal(files.files, undefined, 'expiry must also release retained file paths')
assert.equal(commands.current, undefined)
assert.ok(commands.other)

console.log('Passed clipboard group exclusivity, text/HTML preservation, replacement, and expiry checks.')
