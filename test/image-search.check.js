import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

// Load the production helper without booting the live runtime or its service connections.
const source = await readFile(new URL('../utils/f-input-commands.js', import.meta.url), 'utf8')
const start = source.indexOf('export function findAnyImage(')
const end = source.indexOf('export function findImage(', start)
assert.ok(start >= 0 && end > start)
const {findAnyImage} = await import(`data:text/javascript,${encodeURIComponent(source.slice(start, end))}`)
const originalF = globalThis.f

/** Give request continuations a turn without contacting a Host. */
async function flush() {
  await new Promise(resolve => setImmediate(resolve))
}

/** Creates controlled RPCs to check dispatch counts and late completion. */
function controlled() {
  const calls = []
  globalThis.f = {findImage(file, range, options) {
    return new Promise((resolve, reject) => calls.push({file, range, options, resolve, reject}))
  }}
  return calls
}

try {
  const candidates = Array.from({length: 9}, (_, i) => ({file: `image-${i}`, range: '1, 2'}))
  let calls = controlled()
  const first = findAnyImage(candidates)
  assert.equal(calls.length, 4)
  assert.deepEqual({range: calls[1].range, options: calls[1].options}, {range: '1, 2', options: {}})
  calls[1].resolve({x: 0, y: 0, rate: 1})
  assert.deepEqual(await first, {x: 0, y: 0, rate: 1, file: 'image-1'})
  calls[0].reject(new Error('late failure'))
  calls[2].resolve({x: 8, y: 9})
  calls[3].resolve({})
  await flush()
  assert.equal(calls.length, 4, 'queued candidates must never reach RPC after a hit')

  calls = controlled()
  const refill = findAnyImage(candidates)
  calls[0].resolve({})
  await flush()
  assert.equal(calls.length, 5, 'a miss refills one vacant slot')
  calls[4].resolve({x: 10, y: 20})
  assert.equal((await refill).file, 'image-4')
  for (const call of calls.slice(1, 4)) call.resolve({})
  await flush()
  assert.equal(calls.length, 5)

  let active = 0, peak = 0, total = 0
  globalThis.f = {async findImage() {
    total++
    peak = Math.max(peak, ++active)
    await flush()
    active--
    return {}
  }}
  assert.deepEqual(await findAnyImage(candidates), {})
  assert.equal(total, 9)
  assert.equal(peak, 4)
  assert.deepEqual(await findAnyImage([]), {})
  assert.equal(total, 9)

  const failure = new Error('transport failed')
  globalThis.f = {findImage(file) {
    if(file === 'image-0') throw failure
    return Promise.resolve({})
  }}
  await assert.rejects(findAnyImage(candidates), error => error === failure)
  globalThis.f = {async findImage(file) {
    if(file === 'image-0') throw failure
    return {x: 4, y: 6}
  }}
  assert.equal((await findAnyImage(candidates)).file, 'image-1')

  calls = controlled()
  const frozen = Object.freeze([Object.freeze({file: 'kept', range: '3, 4'})])
  const snapshot = findAnyImage(frozen)
  calls[0].resolve({x: 1, y: 2})
  assert.equal((await snapshot).file, 'kept')
  assert.deepEqual(frozen[0], {file: 'kept', range: '3, 4'})
  await assert.rejects(findAnyImage(null), TypeError)
  await assert.rejects(findAnyImage([{}]), TypeError)
  await assert.rejects(findAnyImage(new Array(2)), TypeError)
  const clickStart = source.indexOf('export async function clickImage(')
  const clickEnd = source.indexOf('/**\n * Click matching text', clickStart)
  const {clickImage} = await import(`data:text/javascript,${encodeURIComponent("const _ = {castArray: value => Array.isArray(value) ? value : [value]};\n" + source.slice(clickStart, clickEnd))}`)
  calls = controlled()
  const effects = []
  Object.assign(globalThis.f, {
    findAnyImage,
    async emit(name, value) {
      effects.push({name, value})
      return name === 'captureClickTarget' ? {ok: true, target: {id: 'original'}} : {ok: true}
    },
    async sleep() {
      for (const call of calls) call.resolve({x: 99, y: 99})
      await flush()
    }
  })
  const clicked = clickImage(candidates.map(candidate => candidate.file), '1, 2')
  await flush()
  assert.equal(calls.length, 4)
  calls[1].resolve({x: 0, y: 2.9})
  assert.equal(await clicked, 'image-1', 'late matches must not change the returned winning file')
  assert.equal(calls.length, 4)
  assert.deepEqual(effects[1], {name: 'guardedClick', value: {target: {id: 'original'}, x: 0, y: 2}})
  console.log('PASS: four-request bound, lazy refill, queued skip, zero coordinates, late failures, misses and input preservation.')
} finally {
  if(originalF === undefined) delete globalThis.f
  else globalThis.f = originalF
}
