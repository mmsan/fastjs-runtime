import path from 'node:path'

const names = ['CSHARP', 'NODE', 'EDITOR', 'HTTP']
const testVariables = ['FAST_TEST_RUN_ID', 'FAST_TEST_ROOT', 'FAST_DB_PATH', ...names.map(name => `FAST_PORT_${name}`)]
const defaults = {CSHARP: 9070, NODE: 9071, EDITOR: 9072, HTTP: 9073}

/** Resolves the complete validated endpoint set inherited from the test broker. */
function resolveEndpoints() {
  if(!testVariables.some(name => process.env[name] !== undefined)) return Object.freeze(defaults)
  if(!testVariables.every(name => process.env[name])) throw new Error('Incomplete Fast test endpoint configuration')
  if(!/^[0-9a-f]{32}$/i.test(process.env.FAST_TEST_RUN_ID) || !process.env.FAST_TEST_ROOT)
    throw new Error('Invalid Fast test instance identity')
  const root = path.resolve(process.env.FAST_TEST_ROOT)
  const database = path.resolve(process.env.FAST_DB_PATH)
  if(!path.isAbsolute(process.env.FAST_TEST_ROOT) || !path.isAbsolute(process.env.FAST_DB_PATH) ||
    !database.toLowerCase().startsWith((root + path.sep).toLowerCase()))
    throw new Error('Invalid Fast test database path')
  const ports = Object.fromEntries(names.map(name => {
    const raw = process.env[`FAST_PORT_${name}`]
    if(!/^[0-9]+$/.test(raw)) throw new Error('Invalid Fast test endpoint')
    const port = Number(raw)
    if(!Number.isInteger(port) || port < 1024 || port > 65535 || (port >= 9070 && port <= 9073))
      throw new Error('Invalid Fast test endpoint')
    return [name, port]
  }))
  if(new Set(Object.values(ports)).size !== names.length) throw new Error('Duplicate Fast test endpoints')
  return Object.freeze(ports)
}

export const fastEndpoints = resolveEndpoints()
