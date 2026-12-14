import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

let output
globalThis.f = {
  parseArgs: () => ({argStrTrim: '', lastExpression: '', surplusNoLastExpression: ''}),
  fast: {clipboard: {text: ''}},
  argText: '',
  end: '[[end]]',
  inputCode: code => { output = code.trim() }
}

const source = await readFile(new URL('../input/0-project/0/0-fast.js', import.meta.url), 'utf8')
const child = source.match(/case '([^']*子命令名第一个单词)'/)[1]
f.funName = child.split(' ')[0]
const {main} = await import('../input/0-project/0/0-fast.js')
await main.call({}, {child, argStr: ''})
assert.equal(output, 'f.funName')
console.log('Fast input regression checks passed')
