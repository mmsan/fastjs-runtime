import {fastEndpoints} from './test-endpoints.js'
import {setTimeout as delay} from 'node:timers/promises'

const isolated = !!process.env.FAST_TEST_RUN_ID
const listeners = new Set()
export const serviceEndpoints = Object.seal({
  CSHARP: process.env.FAST_OPEN_SERVICE_TOKEN ? fastEndpoints.CSHARP : 0,
  NODE: 0, EDITOR: 0, HTTP: 0,
})

/** Observe bound endpoint changes without persisting capabilities or discovery files. */
export function onEndpointChange(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Publish only actual bound ports, or zero when their transport becomes unavailable. */
export function setServiceEndpoint(name, port) {
  if(!Object.hasOwn(serviceEndpoints, name) || !Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid service endpoint')
  if(serviceEndpoints[name] === port) return
  serviceEndpoints[name] = port
  for(const listener of listeners) listener(name)
}

/** Bind a TCP server and remove the temporary startup listeners on completion. */
function bindTcp(server, port, host) {
  return new Promise((resolve, reject) => {
    const failed = error => { server.off('listening', ready); reject(error) }
    const ready = () => { server.off('error', failed); resolve(server.address().port) }
    server.once('error', failed)
    server.once('listening', ready)
    try { server.listen(host ? {port, host} : {port}) }
    catch(error) { server.off('error', failed); server.off('listening', ready); reject(error) }
  })
}

/** Keep the public API address stable while a previous listener releases its port. */
export async function listenFixed(server, port, host) {
  for(;;) {
    try { return await bindTcp(server, port, host) }
    catch(error) {
      if(isolated || error?.code !== 'EADDRINUSE') throw error
      await delay(1000)
    }
  }
}

/** Keep the gRPC address stable while a previous listener releases its port. */
export async function bindGrpcFixed(createServer, port, credentials) {
  const conflict = `No address added out of total 1 resolved errors: [listen EADDRINUSE: address already in use 127.0.0.1:${port}]`
  for(;;) {
    const server = createServer()
    try {
      return await new Promise((resolve, reject) => {
        server.bindAsync(`127.0.0.1:${port}`, credentials, (error, actual) => error ? reject(error) : resolve(actual))
      })
    } catch(error) {
      server.forceShutdown()
      if(isolated || error?.message !== conflict) throw error
      await delay(1000)
    }
  }
}
