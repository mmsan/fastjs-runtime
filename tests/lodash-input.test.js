import assert from 'node:assert/strict'
import {main} from '../input/0-project/2-lodash.js'

let output
globalThis.f = {
  parseArgs: () => ({lastExpression: 'items', surplusNoLastExpression: ''}),
  getSingular: expression => {
    assert.equal(expression, 'items')
    return 'item'
  },
  inputCode: code => { output = code.trim() },
  getFilesFromException: () => ['test.js:1:1'],
  info: () => {},
  t: text => text
}

for(const [child, expected] of [
  ['min 最小值', '_.min(items)'],
  ['max 最大值', '_.max(items)'],
  ['minBy 最小值', '_.minBy(items, [[((item) => )|属性名]])'],
  ['partition 真假汇总', '_.partition(items, [[Arr|(item => )|Obj|str]])']
]) {
  await main({child, argStr: 'items'})
  assert.equal(output, expected)
}

console.log('Lodash input regression checks passed')
