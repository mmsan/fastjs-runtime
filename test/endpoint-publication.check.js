import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import net from 'node:net'
import {mock} from 'node:test'

const pipe = `\\\\.\\pipe\\fast-endpoint-check-${process.pid}`
process.env.FAST_NODE_RESUME_PIPE = pipe
delete process.env.FAST_OPEN_SERVICE_TOKEN
let peer, hold = false, held
const server = net.createServer(socket => {
  peer = socket
  let input = ''
  socket.on('error', () => {})
  socket.on('data', chunk => {
    input += chunk
    while(input.includes('\n')) {
      const index = input.indexOf('\n'), message = JSON.parse(input.slice(0, index))
      input = input.slice(index + 1)
      if(message.type !== 'endpoints') {
        socket.write(JSON.stringify({version: 4, pid: message.pid, clientNonce: message.clientNonce,
          token: randomBytes(32).toString('base64'), credential: randomBytes(32).toString('base64'), hostPort: 19991}) + '\n')
      } else if(hold) {
        held?.([socket, message])
      } else {
        socket.write(JSON.stringify({version: 3, type: 'endpointsReady', revision: message.revision}) + '\n')
      }
    }
  })
})
const resume = await import('../utils/node-resume.js')
const endpoints = await import('../utils/service-endpoints.js')
mock.timers.enable({apis: ['setTimeout']})
const publication = resume.publishServiceEndpoints()
mock.timers.tick(61000)
mock.timers.reset()
await new Promise(resolve => server.listen(pipe, resolve))
await publication
assert.ok(resume.getRpcToken())

hold = true
let received = new Promise(resolve => { held = resolve })
endpoints.setServiceEndpoint('HTTP', 19992)
let settled = false
const retry = resume.publishServiceEndpoints().then(() => { settled = true })
const [oldPeer, oldReport] = await received
oldPeer.destroy()
received = new Promise(resolve => { held = resolve })
const [newPeer, newReport] = await received
oldPeer.write(JSON.stringify({version: 3, type: 'endpointsReady', revision: oldReport.revision}) + '\n')
await new Promise(resolve => setImmediate(resolve))
assert.equal(settled, false)
newPeer.write(JSON.stringify({version: 3, type: 'endpointsReady', revision: newReport.revision}) + '\n')
await retry

received = new Promise(resolve => { held = resolve })
endpoints.setServiceEndpoint('HTTP', 19993)
const stalled = resume.publishServiceEndpoints()
const [stalledPeer] = await received
let completed = false
stalled.then(() => { completed = true })
received = new Promise(resolve => { held = resolve })
const [replacementPeer, replacementReport] = await received
assert.equal(stalledPeer.destroyed, true)
assert.equal(completed, false)
replacementPeer.write(JSON.stringify({version: 3, type: 'endpointsReady', revision: replacementReport.revision}) + '\n')
await stalled
assert.equal(completed, true)

peer?.destroy()
await new Promise(resolve => server.close(resolve))
console.log('Endpoint publication checks passed')
