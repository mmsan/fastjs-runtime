import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import path from 'node:path'

process.env.FASTJS_DATA_ROOT = mkdtempSync(path.join(tmpdir(), 'fastjs-arguments-'))
delete process.env.FAST_DB_PATH
const {default: f} = await import('../utils/f.js')

const text = 'let name = user.name'
for(const [name, legacy] of Object.entries({
  beforeLastExpression: 'surplusNoLastExpression',
  argText: 'argStr',
  startsWithSpace: 'isStartSpace',
  parseArgs: 'getArg',
  copyUntilNotEmpty: 'ctrlCUntilNotEmpty'
})) {
  assert.ok(Object.hasOwn(f, legacy))
  const original = f[legacy]
  f[name] = 'new'
  assert.equal(f[legacy], 'new')
  f[legacy] = original
  assert.equal(f[name], original)
}

const parsed = f.parseArgs(text)
assert.equal(parsed.beforeLastExpression, 'let name = ')
assert.equal(parsed.lastExpression, 'user.name')
assert.equal(parsed.trimmedArgText, text)
assert.equal(parsed.beforeLastArg, parsed.surplusNoLastArg)
assert.equal(parsed.beforeArgs, parsed.surplusNoArgs)
assert.equal(parsed.allArgs, parsed.argsAll)
assert.equal(parsed.leadingWhitespace, '')
assert.equal(f.parseLastExpression('').beforeLastExpression, '')
assert.equal(f.parseLastExpression(text).beforeLastExpression, 'let name = ')
assert.equal(f.getCondition('x = y').beforeCondition, 'x = ')
assert.equal(f.decodeString(f.encodeString('fn("hello")')), 'fn("hello")')
parsed.beforeLastExpression = 'return '
assert.equal(parsed.surplusNoLastExpression, 'return ')
assert.ok(!Object.keys(parsed).includes('beforeLastExpression'))
console.log('Argument names and legacy bindings passed')
