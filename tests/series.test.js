import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {parseFeatureSource} from '../utils/feature-metadata.js'
import {configureSeries, stepSeries} from '../utils/series.js'
import {onUDLR} from '../utils/f-select.js'

test('J series declares an optional list of strings', () => {
  const source = readFileSync(new URL('../node-init/series.js', import.meta.url), 'utf8')
  const feature = parseFeatureSource(source, {category: 'node-init'})
  assert.deepEqual(feature.diagnostics, [])
  assert.equal(feature.config[0].declaredType, 'list<string>')
  assert.deepEqual(feature.config[0].defaultValue, [])
})

test('cycle context, reload and late disposal preserve built-ins', () => {
  const first = configureSeries(['  低  中 高 ', '前 中 后', 'constructor __proto__'])
  assert.equal(stepSeries('高', 'up'), '低')
  assert.equal(stepSeries('低', 'down'), '高')
  assert.equal(stepSeries('前', 'up'), '中')
  assert.equal(stepSeries('中', 'up'), '后')
  assert.equal(stepSeries('constructor', 'down'), '__proto__')
  assert.throws(() => configureSeries(['a b a']))
  assert.throws(() => configureSeries([42]))
  assert.throws(() => configureSeries('a b'))
  const next = configureSeries(['开 关'])
  first.dispose()
  assert.equal(stepSeries('低', 'up'), undefined)
  assert.equal(stepSeries('开', 'up'), '关')
  assert.equal(stepSeries('Apr', 'up'), 'May')
  assert.equal(stepSeries('May', 'up'), 'Jun')
  assert.equal(stepSeries('April', 'up'), 'May')
  assert.equal(stepSeries('May', 'up'), 'June')
  next.dispose()
  assert.equal(stepSeries('关', 'up'), undefined)
  assert.equal(stepSeries('December', 'up'), 'January')
})

test('J directions replace and reselect text, falling back to numeric and alphabet steps', async t => {
  const owner = configureSeries(['A C B', '待处理 处理中 已完成'])
  const previous = globalThis.f
  t.after(() => {
    owner.dispose()
    if (previous === undefined) delete globalThis.f
    else globalThis.f = previous
  })
  let value
  let selection
  globalThis.f = {
    debounce() {},
    copyUntilNotEmpty: () => value,
    ctrlV: text => { value = text },
    shiftLeft: size => { selection = size },
  }
  for (const [input, direction, expected] of [
    ['A', 'up', 'C'], ['待处理', 'down', '已完成'], ['January', 'up', 'February'], ['3', 'down', '2'],
  ]) {
    value = input
    await onUDLR(direction, {})
    assert.equal(value, expected)
    assert.equal(selection, expected.length)
  }
  owner.dispose()
  value = 'A'
  await onUDLR('up', {})
  assert.equal(value, 'B')
})
