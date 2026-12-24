import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {getVarName} from '../utils/f-common.js'
import {ctrlW, ctrlWUntil, ctrlShiftW} from '../utils/f-select.js'
import {keywords} from '../utils/f-keywords.js'
import * as encoder from '../utils/encoder.js'
import {getVarToNewLine} from '../hotkey/ctrl+s.js'

process.env.FASTJS_DATA_ROOT = mkdtempSync(path.join(tmpdir(), 'fastjs-selection-'))
delete process.env.FAST_DB_PATH
const {encoderString, decoderString, encoderStringQuotation} = await import('../utils/f-string.js')

/** Replay editor selections and check both the expression and the actual newline command. */
async function check(line, selections, expected, placement) {
  const steps = [line + '\n', ...selections]
  let index = 0
  let shrinks = 0
  const read = () => steps[index]
  const commands = []
  globalThis.f = {
    fast: {currentWindow: {process: 'idea64'}},
    editCodeType: 'js', isJs: () => true, isCs: () => false, isPy: () => false,
    keywords, encoder, encodeString: encoderString, decodeString: decoderString,
    encodeQuotes: encoderStringQuotation, getVarName, ctrlW, ctrlWUntil, ctrlShiftW,
    ctrlC: read, copyUntilNotEmpty: read, getFilesFromException: () => [],
    setLastRunnedJs: () => {}, sleep: () => {}, scriptSync: keys => commands.push(keys.trim()),
    editorBridge: {
      isLive: () => true,
      ctrlW: () => index = Math.min(index + 1, steps.length - 1),
      ctrlShiftW: () => {
        assert.ok(++shrinks < 30, 'Selection did not converge')
        index = Math.max(index - 1, 0)
      }
    }
  }
  const result = await getVarToNewLine('example.js', 'idea64')
  assert.equal(result, expected, line)
  if(placement === 'none') return assert.deepEqual(commands, [], line)
  assert.equal(commands.length, 1, line)
  if(placement === 'inside') assert.equal(index, 0, line)
  const patterns = {before: /shift enter/, after: /^right[\s\S]*end[\s\S]*enter$/, inside: /^end\b[\s\S]*enter$/}
  assert.match(commands[0], patterns[placement], line)
}

for(const header of [
  'export function getCmds({text, isForCode}) {', 'async getCmds({text, isForCode}) {',
  'const run = ({text, isForCode}) => {', 'items.map(({title: text}) => {',
  'for (const text of items) {', '} catch (text) {', 'if (text) {', 'while (text) {'
]) {
  const args = header.match(/\([^()]*\)/)[0]
  const steps = ['text', args, header + '\n  use(text)\n}']
  await check(header, steps, 'text', /^(if|while)/.test(header) ? 'before' : 'inside')
}

for(const [line, word, expected, placement] of [
  ['return user.name', 'name', 'user.name', 'before'],
  ['const result = rows[i]?.user.name.length', 'name', 'rows[i]?.user.name', 'before'],
  ['user.name = value', 'name', 'user.name', 'after'],
  ['const value = name + "user.name"', 'name', 'name', 'before'],
  ['const value = text + "text = 1"', 'text', 'text', 'before'],
  ['const value = text // text = 1', 'text', 'text', 'before'],
  ['const { text, other } = obj', 'text', 'text', 'after'],
  ['const { title: text } = obj', 'text', 'text', 'after'],
  ['let [ text, other ] = items', 'text', 'text', 'after'],
  ['({ text, other } = obj)', 'text', 'text', 'after'],
  ['const text = value', 'text', 'text', 'after'],
  ['text ??= fallback', 'text', 'text', 'after'],
  ['const value = text + "a=b"', 'text', 'text', 'before'],
  ['const value = fn(text, other = 1)', 'text', 'text', 'before'],
  ['return text = value', 'text', 'text', 'before'],
  ['return fn(text = 1)', 'text', 'text', 'before'],
  ['if ((text = read())) {', 'text', 'text', 'inside'],
  ['if (text === other) {', 'text', 'text', 'before']
]) {
  await check(line, [word, line, line + '\n'], expected, placement)
}
const header = 'export function getCmds({text, isForCode}) {'
await check(header, ['isForCode', 'text, isForCode', '{text, isForCode}', '({text, isForCode})',
  header + '\n  run()\n}'], 'isForCode', 'inside')
await check('return user.name.length', ['name', 'user.name', 'user.name.length', 'return user.name.length\n'], 'user.name', 'before')
await check('return arr[i]', ['i', 'arr[i]', 'return arr[i]\n'], 'i', 'before')
await check('const { text, other } = obj', ['text', '{ text, other }', 'const { text, other } = obj\n'], 'text', 'after')
await check('user.name = x', ['name', 'user.name', 'user.name = x\nnext()\n}'], 'user.name', 'after')
await check('text', ['text\nother\nmore'], '', 'none')
