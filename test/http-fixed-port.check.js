import assert from 'node:assert/strict'
import net from 'node:net'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {EventEmitter} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import grpc from '@grpc/grpc-js'
import {listenFixed, bindGrpcFixed} from '../utils/service-endpoints.js'

const blocker = net.createServer()
const server = net.createServer()
let grpcServer
const deadline = setTimeout(() => { throw new Error('Fixed-port check timed out') }, 8000)
try {
  await new Promise(resolve => blocker.listen(0, '127.0.0.1', resolve))
  const port = blocker.address().port
  let settled = false
  const pending = listenFixed(server, port, '127.0.0.1').then(actual => {
    settled = true
    return actual
  })
  await delay(1200)
  assert.equal(settled, false)
  assert.equal(server.listening, false)
  assert.equal(server.listenerCount('error'), 0)
  assert.equal(server.listenerCount('listening'), 0)
  await new Promise(resolve => blocker.close(resolve))
  assert.equal(await pending, port)
  assert.equal(server.listenerCount('error'), 0)
  assert.equal(server.listenerCount('listening'), 0)

  const denied = new EventEmitter()
  const error = Object.assign(new Error('Access denied'), {code: 'EACCES'})
  denied.listen = () => queueMicrotask(() => denied.emit('error', error))
  await assert.rejects(listenFixed(denied, port), candidate => candidate === error)
  assert.equal(denied.listenerCount('listening'), 0)
  await new Promise(resolve => blocker.listen(0, '127.0.0.1', resolve))
  const grpcPort = blocker.address().port
  let grpcSettled = false
  const grpcPending = bindGrpcFixed(() => grpcServer = new grpc.Server(), grpcPort, grpc.ServerCredentials.createInsecure()).then(actual => {
    grpcSettled = true
    return actual
  })
  await delay(1200)
  assert.equal(grpcSettled, false)
  await new Promise(resolve => blocker.close(resolve))
  assert.equal(await grpcPending, grpcPort)

  const grpcError = new Error('Invalid credentials')
  await assert.rejects(bindGrpcFixed(() => ({bindAsync: (address, credentials, callback) => callback(grpcError), forceShutdown() {}}), grpcPort, null), candidate => candidate === grpcError)
  const isolated = spawnSync(process.execPath, ['--input-type=module', '-e', `
    import assert from 'node:assert/strict'
    import {EventEmitter} from 'node:events'
    import {listenFixed, bindGrpcFixed} from './utils/service-endpoints.js'
    const port = 18002
    const conflict = Object.assign(new Error('Occupied'), {code: 'EADDRINUSE'})
    const tcp = new EventEmitter()
    const tcpPorts = []
    tcp.listen = options => { tcpPorts.push(options.port); queueMicrotask(() => tcp.emit('error', conflict)) }
    await assert.rejects(listenFixed(tcp, port, '127.0.0.1'), error => error === conflict)
    assert.deepEqual(tcpPorts, [port])
    assert.equal(tcp.listenerCount('error'), 0)
    assert.equal(tcp.listenerCount('listening'), 0)
    const grpcError = new Error(\`No address added out of total 1 resolved errors: [listen EADDRINUSE: address already in use 127.0.0.1:\${port}]\`)
    const addresses = []
    let shutdowns = 0
    await assert.rejects(bindGrpcFixed(() => ({
      bindAsync(address, credentials, callback) { addresses.push(address); callback(grpcError) },
      forceShutdown() { shutdowns++ },
    }), port, null), error => error === grpcError)
    assert.deepEqual(addresses, [\`127.0.0.1:\${port}\`])
    assert.equal(shutdowns, 1)
  `], {
    cwd: process.cwd(),
    env: {...process.env, FAST_TEST_RUN_ID: 'a'.repeat(32), FAST_TEST_ROOT: path.resolve('test'),
      FAST_DB_PATH: path.resolve('test', 'synthetic.db'), FAST_PORT_CSHARP: '18001', FAST_PORT_NODE: '18002',
      FAST_PORT_EDITOR: '18003', FAST_PORT_HTTP: '18004'},
    encoding: 'utf8', timeout: 2500,
  })
  assert.ifError(isolated.error)
  assert.equal(isolated.status, 0, isolated.stderr)
  console.log('Fixed port checks passed')
} finally {
  clearTimeout(deadline)
  grpcServer?.forceShutdown()
  for(const listener of [server, blocker]) {
    if(listener.listening) await new Promise(resolve => listener.close(resolve))
  }
}
