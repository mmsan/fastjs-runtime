// Register only application-approved browser extensions with the current user's native host.

import {spawn} from 'node:child_process'
import {createHash} from 'node:crypto'
import {realpathSync} from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const publicDirectory = path.resolve(path.dirname(realpathSync.native(fileURLToPath(import.meta.url))), '../../fast-browser/dist')
const publicStoreId = 'kiaabfmejkdiafdmgmpfamklncnjfbhl'
const maxRoots = 8, maxOrigins = 64, maxInput = 16 * 1024, maxPreferences = 16 * 1024 * 1024
const roots = new Map()
let revision = 0, pending, lastRegistration

/** Keep isolated runtime checks from changing the user's browser installation. */
function effectsAllowed() {
  return process.platform === 'win32' && ![
    'FAST_TEST_RUN_ID', 'FAST_TEST_ROOT', 'FAST_DB_PATH',
    'FAST_PORT_CSHARP', 'FAST_PORT_NODE', 'FAST_PORT_EDITOR', 'FAST_PORT_HTTP',
  ].some(name => process.env[name] !== undefined)
}

/** Accept bounded local Windows paths without following network locations. */
function localPath(value) {
  return typeof value === 'string' && value.length <= 4096 && /^[a-z]:[\\/]/i.test(value) && !value.includes('\0')
}

/** Check canonical files against their explicitly approved directory. */
function within(root, candidate) {
  const relative = path.relative(root, candidate)
  return !relative || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative))
}

/** Resolve an existing output, rejecting output or manifest links outside its owner. */
async function approvedDirectory(directory) {
  try {
    if(!localPath(directory)) return undefined
    const owner = await fs.realpath(path.dirname(directory))
    const root = await fs.realpath(directory)
    if(!within(owner, root) || !(await fs.stat(root)).isDirectory()) return undefined
    const manifest = await fs.realpath(path.join(root, 'manifest.json'))
    if(!within(root, manifest) || !(await fs.stat(manifest)).isFile()) return undefined
    return root
  } catch {
    return undefined
  }
}

/** Match Chromium's unpacked-extension ID before profile metadata has been persisted. */
function directoryId(directory) {
  const native = directory.replace(/^[a-z]:/, drive => drive.toUpperCase())
  return createHash('sha256').update(native, 'utf16le').digest('hex').slice(0, 32)
    .replace(/[0-9a-f]/g, digit => String.fromCharCode(97 + parseInt(digit, 16)))
}

/** Read only the bounded extension-install metadata from one known preference file. */
async function extensionSettings(filename) {
  let file
  try {
    file = await fs.open(filename, 'r')
    const stat = await file.stat()
    if(!stat.isFile() || stat.size > maxPreferences) return {}
    const buffer = Buffer.alloc(stat.size + 1)
    const {bytesRead} = await file.read(buffer, 0, buffer.length, 0)
    if(bytesRead !== stat.size) return {}
    const settings = JSON.parse(buffer.subarray(0, bytesRead).toString('utf8')).extensions?.settings
    return settings && typeof settings === 'object' && !Array.isArray(settings) && Object.keys(settings).length <= 4096 ? settings : {}
  } catch {
    return {}
  } finally {
    await file?.close().catch(() => {})
  }
}

/** Approve the fixed Chrome Web Store ID and unpacked IDs from approved outputs. */
async function approvedIds(directories) {
  const ids = new Set([publicStoreId, ...directories.map(directoryId)])
  if(!directories.length) return [...ids]
  const approved = new Set(directories.map(directory => directory.toLowerCase()))
  const local = process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || '', 'AppData/Local')
  if(!localPath(local)) return [...ids].sort()
  for(const browser of ['Google/Chrome/User Data', 'Microsoft/Edge/User Data']) {
    for(const filename of ['Preferences', 'Secure Preferences']) {
      const settings = await extensionSettings(path.join(local, browser, 'Default', filename))
      for(const [id, extension] of Object.entries(settings)) {
        if(!/^[a-p]{32}$/.test(id) || extension?.location !== 4 || !localPath(extension.path)) continue
        try {
          const actual = await fs.realpath(extension.path)
          if(approved.has(actual.toLowerCase())) ids.add(id)
        } catch {
          // Removed unpacked aliases cannot authorize another directory.
        }
        if(ids.size > maxOrigins) throw new Error('Too many browser extensions')
      }
    }
  }
  return [...ids].sort()
}

/** Send approved origins through a hidden bounded helper without retaining its diagnostics. */
function invokeHelper(helper, input) {
  return new Promise(resolve => {
    let child, timer, output = '', outputBytes = 0, errorBytes = 0, failed = false
    /** Stop this invocation before another registration can start. */
    function fail() {
      failed = true
      try { child?.kill() } catch {}
    }
    try {
      child = spawn(helper, ['--browser-register'], {windowsHide: true, stdio: ['pipe', 'pipe', 'pipe']})
      timer = setTimeout(fail, 5000)
      child.on('error', fail)
      child.stdin.on('error', fail)
      child.stdout.on('data', chunk => {
        outputBytes += chunk.length
        if(outputBytes > 1024) return fail()
        output += chunk.toString('utf8')
      })
      child.stderr.on('data', chunk => {
        errorBytes += chunk.length
        if(errorBytes > 1024) fail()
      })
      child.on('close', code => {
        clearTimeout(timer)
        let ok = false
        try {
          const reply = JSON.parse(output)
          ok = !failed && code === 0 && reply?.ok === true && Object.keys(reply).length === 1
        } catch {}
        input.fill(0)
        resolve(ok)
      })
      child.stdin.end(input)
    } catch {
      clearTimeout(timer)
      if(child) {
        fail()
      } else {
        input.fill(0)
        resolve(false)
      }
    }
  })
}

/** Register one current root/session snapshot with bounded retries for transient helper failures. */
async function registerCurrent(expectedRevision) {
  if(!effectsAllowed() || !localPath(globalThis.f?.fast?.path) || !process.argv[1]) return false
  const {hasOpenService, currentCredentialSession, resumeEnabled} = await import('./open-service-auth.js')
  const session = currentCredentialSession()
  if(!resumeEnabled || !hasOpenService() || !session) return false
  const directories = [...new Set((await Promise.all([publicDirectory, ...roots.values()].map(entry =>
    approvedDirectory(typeof entry === 'string' ? entry : entry.directory)))).filter(Boolean))]
  const ids = await approvedIds(directories)
  if(ids.length > maxOrigins) return false
  const host = await fs.realpath(globalThis.f.fast.path)
  const helper = path.join(host, 'fastHelper.exe')
  const actualHelper = await fs.realpath(helper)
  const helperStat = await fs.stat(actualHelper)
  if(!within(host, actualHelper) || !helperStat.isFile()) return false
  const application = createHash('sha256').update(realpathSync.native(path.resolve(process.argv[1])).toLowerCase(), 'utf8').digest('hex')
  const origins = ids.map(id => `chrome-extension://${id}/`)
  const input = Buffer.from(JSON.stringify({version: 2, application, origins}), 'utf8')
  try {
    if(input.length > maxInput || expectedRevision !== revision || !effectsAllowed() || !hasOpenService() || currentCredentialSession() !== session) return false
    const fingerprint = createHash('sha256').update(`${actualHelper.toLowerCase()}\0${helperStat.size}\0${helperStat.mtimeMs}\0${session}\0`)
      .update(input).digest('hex')
    if(lastRegistration === fingerprint) return true
    lastRegistration = undefined
    for(let attempt = 0; attempt < 3; attempt++) {
      if(expectedRevision !== revision || !effectsAllowed() || !hasOpenService() || currentCredentialSession() !== session) return false
      if(await invokeHelper(helper, Buffer.from(input))) {
        lastRegistration = fingerprint
        return true
      }
      if(attempt < 2) await new Promise(resolve => setTimeout(resolve, 250 * (attempt + 1)))
    }
    return false
  } finally {
    input.fill(0)
  }
}

/** Coalesce application-initiated setup and Host handshakes into serialized best-effort work. */
export function refreshBrowserNativeHost() {
  revision++
  if(pending) return pending
  pending = Promise.resolve().then(async () => {
    let ok = false, current
    try {
      do {
        current = revision
        try { ok = await registerCurrent(current) } catch { ok = false }
      } while(current !== revision)
      return ok
    } finally {
      pending = undefined
    }
  })
  return pending
}

/** Approve one trusted startup-script output until its controller or Host session is disposed. */
export function registerBrowserExtension(directory, {signal} = {}) {
  if(!localPath(directory)) throw new Error('Invalid browser extension directory')
  const normalized = path.resolve(directory), key = normalized.toLowerCase()
  let disposed = false, entry
  /** Withdraw this source and cancel any queued snapshot that still includes it. */
  function dispose() {
    if(disposed) return
    disposed = true
    signal?.removeEventListener('abort', dispose)
    if(!entry || --entry.references) return
    roots.delete(key)
    return refreshBrowserNativeHost()
  }
  if(signal?.aborted) return {dispose}
  entry = roots.get(key)
  if(!entry) {
    if(roots.size >= maxRoots - 1) throw new Error('Too many browser extension directories')
    entry = {directory: normalized, references: 0}
    roots.set(key, entry)
  }
  entry.references++
  signal?.addEventListener('abort', dispose, {once: true})
  return {ready: refreshBrowserNativeHost(), dispose}
}
