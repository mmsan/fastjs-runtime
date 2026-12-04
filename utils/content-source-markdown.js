/** Portable, opt-in Markdown indexing. No app folders or endpoint defaults live here. */
import fs from 'node:fs/promises'
import {constants, watch as watchDirectory} from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {execFile} from 'node:child_process'
import http from 'node:http'
import https from 'node:https'
import {parseConfigYaml} from './config-web/yaml.js'

const excluded = new Set(['node_modules', '.git', '.hg', '.svn', '.obsidian', 'public', '.cache'])

export function markdownMetadata(text) {
  const match = text.replace(/^\uFEFF/, '').match(/^---\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)(?:\r?\n|$)/)
  if(!match) return {}
  const value = parseConfigYaml(match[1])
  if(value === null) return {}
  if(typeof value !== 'object' || Array.isArray(value)) throw new Error('Markdown frontmatter must be a mapping')
  return value
}

/** Reject symlink traversal, including a configured root with symlink ancestors. */
function samePhysicalPath(left, right) {
  return process.platform === 'win32' ? left.toLowerCase() === right.toLowerCase() : left === right
}

async function assertPhysicalPath(file) {
  let current = path.parse(file).root
  for(const segment of file.slice(current.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, segment)
    if((await fs.lstat(current)).isSymbolicLink()) throw new Error('Markdown paths must not traverse symbolic links')
  }
  if(!samePhysicalPath(await fs.realpath(file), file)) throw new Error('Markdown path leaves its physical location')
}

export async function checkedMarkdownPath(root, id) {
  if(typeof root !== 'string' || !root.trim() || !path.isAbsolute(root)) throw new Error('Configure an absolute Markdown folder')
  const base = path.resolve(root)
  await assertPhysicalPath(base)
  if(!id || id.includes('\\') || id.split('/').some(part => !part || part === '.' || part === '..')) throw new Error('Invalid Markdown item path')
  const file = path.resolve(base, ...id.split('/'))
  if(!file.startsWith(base.endsWith(path.sep) ? base : base + path.sep)) throw new Error('Markdown item leaves configured root')
  await assertPhysicalPath(file)
  const stat = await fs.lstat(file)
  if(!stat.isFile() || stat.isSymbolicLink()) throw new Error('Markdown item is not a regular file')
  return file
}

export async function scanMarkdown(root, {maxFiles = 10000, maxBytes = 2 * 1024 * 1024, cache = new Map(), onDirectory = () => {}, signal} = {}) {
  const check = () => signal?.throwIfAborted()
  check()
  if(typeof root !== 'string' || !root.trim()) return []
  if(!path.isAbsolute(root)) throw new Error('Configure an absolute Markdown folder')
  const base = path.resolve(root)
  await assertPhysicalPath(base)
  const jobs = [], nextCache = new Map()
  let visited = 0, budget = performance.now(), steps = 0
  async function yieldBudget() {
    check()
    if(++steps >= 64 || performance.now() - budget >= 8) {
      steps = 0
      await new Promise(resolve => setImmediate(resolve))
      budget = performance.now()
      check()
    }
  }
  async function walk(dir, depth) {
    check()
    if(depth > 64) throw new Error('Markdown folder depth exceeds 64')
    await assertPhysicalPath(dir)
    check()
    onDirectory(dir)
    const entries = await fs.readdir(dir, {withFileTypes: true})
    check()
    if(visited + entries.length > 100000) throw new Error('Markdown directory entry limit exceeded')
    entries.sort((a, b) => a.name.localeCompare(b.name))
    for(const entry of entries) {
      await yieldBudget()
      if(++visited > 100000) throw new Error('Markdown directory entry limit exceeded')
      if(entry.isSymbolicLink() || excluded.has(entry.name) || entry.name.startsWith('.')) continue
      const file = path.join(dir, entry.name)
      if(entry.isDirectory()) { await walk(file, depth + 1); continue }
      if(!entry.isFile() || !/\.md$/i.test(entry.name)) continue
      if(jobs.length >= maxFiles) throw new Error('Markdown item limit exceeded')
      const id = path.relative(base, file).split(path.sep).join('/')
      if(id.length > 256) throw new Error('Markdown relative path exceeds item ID limit')
      jobs.push({id, file, filename: entry.name})
    }
  }
  await walk(base, 0)
  const records = new Array(jobs.length)
  let cursor = 0, failed
  async function readRecord({id, file, filename}) {
    check()
    await checkedMarkdownPath(base, id)
    check()
    const observed = await fs.stat(file)
    const signature = `${observed.dev}:${observed.ino}:${observed.size}:${observed.mtimeMs}:${observed.ctimeMs}`
    const cached = cache.get(id)
    if(cached?.signature === signature) { nextCache.set(id, cached); return cached.record }
    check()
    const handle = await fs.open(file, constants.O_RDONLY | (constants.O_NOFOLLOW || 0))
    let text
    try {
      check()
      const stat = await handle.stat()
      if(stat.dev !== observed.dev || stat.ino !== observed.ino) throw new Error('Markdown file changed during opening')
      await assertPhysicalPath(file)
      check()
      if(!stat.isFile() || stat.size > maxBytes) throw new Error('Markdown file exceeds size limit')
      const buffer = Buffer.alloc(maxBytes + 1)
      const {bytesRead} = await handle.read(buffer, 0, buffer.length, 0)
      check()
      if(bytesRead > maxBytes) throw new Error('Markdown file exceeds size limit')
      text = buffer.toString('utf8', 0, bytesRead)
    } finally { await handle.close() }
    await yieldBudget()
    const metadata = markdownMetadata(text)
    const basename = path.basename(filename, path.extname(filename))
    const name = typeof metadata.title === 'string' && metadata.title.trim() ? metadata.title.trim() : basename
    const rawKeywords = metadata.keywords ?? metadata.tags ?? []
    const keywords = [...new Set((Array.isArray(rawKeywords) ? rawKeywords : [rawKeywords]).filter(value => typeof value === 'string').map(value => value.trim()).filter(Boolean))]
    if(name.length > 512 || keywords.length > 32 || keywords.some(value => value.length > 256)) throw new Error('Markdown metadata exceeds item limits')
    const record = {id, name, keywords, target: file, actions: ['open', 'edit'], basename, metadata}
    nextCache.set(id, {signature, record})
    return record
  }
  // Four workers bound handles/buffers and drain before errors escape. No unbounded Promise.all.
  await Promise.all(Array.from({length: Math.min(4, jobs.length)}, async () => {
    try {
      while(!failed) {
        check()
        const index = cursor++
        if(index >= jobs.length) return
        records[index] = await readRecord(jobs[index])
        await yieldBudget()
      }
    } catch(error) { failed ||= error }
  }))
  if(failed) throw failed
  check()
  cache.clear()
  for(const [id, cached] of nextCache) cache.set(id, cached)
  return records
}

export function markdownItems(records) {
  return records.map(({id, name, keywords, target, actions}) => ({id, name, keywords, target, actions, icon: 'markdown'}))
}

/** Watch events are hints, never trusted paths. Every refresh uses the bounded scanner.
 * Idle sources only reconcile every 15 minutes. Events coalesce; scans never overlap.
 * Missing/failed watchers fall back to reconciliation and are retried on refresh.
 */
export async function startMarkdownSource({root, publish, onRecords = () => {}, onError = () => {}, intervalMs = 15 * 60 * 1000, signal}) {
  let disposed = false, timer, reconcileTimer, running, previous
  const watchers = new Set()
  let watchWarning = false
  let dirty = false, lastFinished = 0
  const cache = new Map()
  const reconcileMs = Math.max(1000, intervalMs)
  const debounceMs = 250
  const cooldownMs = 1000
  function report(error) {
    if(disposed) return
    // A diagnostic callback must not break cleanup or create an unhandled rejection.
    try { onError(error) } catch {}
  }
  function schedule() {
    if(disposed || !dirty || running || timer) return
    const delay = Math.max(debounceMs, lastFinished + cooldownMs - Date.now())
    timer = setTimeout(() => { timer = undefined; launch() }, delay)
    timer.unref?.()
  }
  function requestRefresh() { dirty = true; schedule() }
  function watchHint(_event, filename) {
    if(disposed) return
    // Null names/rename events may represent subtree replacement: rescan safely.
    if(filename != null) {
      const parts = String(filename).split(/[\\/]/)
      if(parts.some(part => excluded.has(part) || part.startsWith('.'))) return
    }
    requestRefresh()
  }
  function closeWatchers() {
    for(const watcher of watchers) watcher.close()
    watchers.clear()
  }
  function watchWarningOnce(error) {
    // Warn once per source lifetime, not once on every reconciliation.
    if(watchWarning || disposed) return
    watchWarning = true
    const warning = new Error(`Markdown change watching is incomplete; updates may wait for reconciliation (up to ${Math.ceil(reconcileMs / 1000)} seconds)`)
    warning.code = 'CONTENT_WATCH_DEGRADED'
    warning.cause = error
    report(warning)
  }
  function attachDirectory(dir) {
    if(disposed) return
    // Only directories physically validated by scanMarkdown are watched. Never
    // let recursive fs.watch enumerate excluded directories or follow links.
    if(watchers.size >= 2048) {
      watchWarningOnce(new Error('Markdown directory watch limit exceeded; unwatched changes require reconciliation'))
      return
    }
    try {
      const current = watchDirectory(dir, {persistent: false}, watchHint)
      watchers.add(current)
      current.on('error', error => {
        current.close()
        watchers.delete(current)
        watchWarningOnce(error)
        // No rapid retry loop. The next reconciliation rebinds the directory.
      })
    } catch(error) { watchWarningOnce(error) }
  }
  async function refresh() {
    // Rebinding recovers replaced directories. A listener is attached before
    // reading each directory, so edits during the scan request another pass.
    closeWatchers()
    if(disposed) return
    const records = await scanMarkdown(root, {cache, onDirectory: attachDirectory, signal})
    if(disposed) return
    const items = markdownItems(records)
    const digest = createHash('sha256')
    for(let i = 0; i < items.length; i++) {
      digest.update(JSON.stringify(items[i])).update('\n')
      if(i % 64 === 63) { await new Promise(resolve => setImmediate(resolve)); signal?.throwIfAborted() }
    }
    const fingerprint = digest.digest('hex')
    if(fingerprint === previous) { onRecords(records); return }
    signal?.throwIfAborted()
    await publish(items)
    if(disposed) return
    onRecords(records)
    previous = fingerprint
  }
  function launch() {
    if(disposed || running) return running
    dirty = false
    running = refresh().catch(report).finally(() => {
      running = undefined
      lastFinished = Date.now()
      schedule()
    })
    return running
  }
  function stop() {
    disposed = true
    dirty = false
    clearTimeout(timer)
    clearInterval(reconcileTimer)
    closeWatchers()
  }
  signal?.throwIfAborted()
  signal?.addEventListener('abort', stop, {once: true})
  // Install the listener before the initial scan so writes during it cause a rerun.
  // Initialization errors still reject, rather than registering an empty fallback.
  try {
    running = refresh()
    await running
  } catch(error) {
    stop()
    signal?.removeEventListener('abort', stop)
    cache.clear()
    throw error
  } finally { running = undefined; lastFinished = Date.now() }
  if(!disposed && root.trim()) {
    reconcileTimer = setInterval(requestRefresh, reconcileMs)
    reconcileTimer.unref?.()
    schedule()
  }
  return {async dispose() {
    stop()
    signal?.removeEventListener('abort', stop)
    await running
    cache.clear()
    previous = undefined
  }}
}

export function contentBaseUrl(value) {
  const url = new URL(value)
  if(!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error('Content base URL must be HTTP(S), without credentials, query or fragment')
  if(!url.pathname.endsWith('/')) url.pathname += '/'
  return url
}

export function hexoItemUrl(base, record) {
  const url = contentBaseUrl(base)
  // Preserve the legacy route even when existing frontmatter contains a permalink.
  url.pathname += encodeURIComponent(record.basename)
  return url.href
}

export function probeContentUrl(value, timeoutMs = 1500) {
  contentBaseUrl(value)
  const url = new URL(value)
  return new Promise(resolve => {
    let timer, request, finished = false
    const finish = ok => { if(finished) return; finished = true; clearTimeout(timer); request?.destroy(); resolve(ok) }
    request = (url.protocol === 'https:' ? https : http).get(url, response => { response.resume(); finish(response.statusCode >= 200 && response.statusCode < 400) })
    request.on('error', () => finish(false))
    timer = setTimeout(() => finish(false), timeoutMs)
  })
}

/** Pass an argument vector, never interpolate content into shell commands. */
export function openContentUrl(value) {
  const url = new URL(value)
  if(!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Only HTTP(S) content links can be opened')
  const executable = process.platform === 'win32' ? 'rundll32.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open'
  const args = process.platform === 'win32' ? ['url.dll,FileProtocolHandler', url.href] : [url.href]
  return new Promise((resolve, reject) => execFile(executable, args, {windowsHide: true, timeout: 5000}, error => error ? reject(error) : resolve()))
}
