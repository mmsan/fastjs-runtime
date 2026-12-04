import assert from 'node:assert/strict'
import {mock} from 'node:test'
import {startSessionDeadline} from '../utils/session-deadline.js'

mock.timers.enable({apis: ['setTimeout']})
let connected = true
let listener
let failures = 0
const stop = startSessionDeadline(() => connected, callback => {
  listener = callback
  return () => { listener = undefined }
}, 45000, () => failures++)

mock.timers.tick(10000)
connected = false
listener()
mock.timers.tick(90000)
assert.equal(failures, 0)
connected = true
listener()
mock.timers.tick(44999)
assert.equal(failures, 0)
mock.timers.tick(1)
assert.equal(failures, 1)
connected = false
listener()
connected = true
listener()
const staleListener = listener
stop()
staleListener()
mock.timers.tick(90000)
assert.equal(failures, 1)
assert.equal(listener, undefined)
mock.timers.reset()
