import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {setTimeout, clearTimeout} from 'node:timers'
import {canonicalFeatureId} from './feature-id.js'
import {SCRIPT_MISSING_RETENTION_MS} from './script-missing-tracker.js'

const hour = 3600000
const digest = input => createHash('sha256').update(input).digest('hex')
const requireEvidence = ok => {
  if(!ok) throw new Error('Incomplete script ownership evidence')
}

/** Bind the project to the same physical roots and library IDs as protected discovery. */
function projectRoots(roots) {
  return roots.map(root => {
    const dir = fs.realpathSync.native(root.path)
    const stat = fs.statSync(dir, {bigint: true})
    const library = canonicalFeatureId(JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).fastgoto?.libraryId)
    requireEvidence(stat.isDirectory() && library)
    return {dir, library, identity: digest(JSON.stringify([dir, library, String(stat.dev), String(stat.ino)]))}
  })
}

/** Validate every functional file against current Host-synchronized static metadata, including disabled scripts. */
function fullScan(project, categories, features, isFeature) {
  const expected = new Map(categories.flatMap(features).map(item => [item.file, item]))
  const present = new Map()
  const paths = new Set()
  function visit(root, dir) {
    for(const entry of fs.readdirSync(dir, {withFileTypes: true})) {
      if(entry.name.startsWith('.')) continue
      requireEvidence(!entry.isSymbolicLink())
      const file = path.join(dir, entry.name)
      if(entry.isDirectory()) {
        visit(root, file)
      } else if(isFeature(file)) {
        const item = expected.get(file)
        requireEvidence(entry.isFile() && item && item.rootKey === root.library &&
          item.sourceRevision === digest(fs.readFileSync(file)))
        expected.delete(file)
        paths.add(file)
        if(item.id === null) continue
        const id = canonicalFeatureId(item.id)
        requireEvidence(id && !present.has(id))
        present.set(id, file)
      }
    }
  }
  for(const root of project) {
    for(const category of categories) {
      const dir = path.join(root.dir, category)
      const stat = fs.lstatSync(dir, {throwIfNoEntry: false})
      if(!stat) continue
      requireEvidence(stat.isDirectory() && !stat.isSymbolicLink())
      visit(root, dir)
    }
  }
  requireEvidence(expected.size === 0)
  return {present, paths}
}

/** A missing parent, inaccessible library, replaced path or invalid alias cannot prove deletion. */
function confirmedMissing(project, categories, entry) {
  const root = project.find(item => {
    const relative = path.relative(item.dir, entry)
    return categories.includes(relative.split(path.sep)[0]) && path.join(item.dir, relative) === entry
  })
  if(!root || !/\.(?:c?js|mjs)$/.test(entry)) return false
  const parent = path.dirname(entry)
  const stat = fs.lstatSync(parent, {throwIfNoEntry: false})
  return !!stat?.isDirectory() && fs.realpathSync.native(parent) === parent &&
    fs.lstatSync(entry, {throwIfNoEntry: false}) === undefined
}

/** Only remove this exact JS namespace. The shared payload trigger and revision ledger commit with it. */
function retire(db, id) {
  requireEvidence(id && canonicalFeatureId(id) === id)
  const invalid = db.prepare('SELECT 1 FROM script_store_records r LEFT JOIN script_store_revisions t USING(script_id,name) ' +
    'WHERE r.script_id=? AND (t.revision IS NULL OR r.revision<>t.revision OR r.revision<1 OR r.revision>=9007199254740991) LIMIT 1').get(id)
  requireEvidence(!invalid && db.prepare("SELECT 1 FROM sqlite_master WHERE type='trigger' AND name='script_payload_delete'").get())
  db.prepare('UPDATE script_store_revisions SET revision=revision+1 WHERE script_id=? AND name IN ' +
    '(SELECT name FROM script_store_records WHERE script_id=?)').run(id, id)
  db.prepare("DELETE FROM script_store_records WHERE script_id=? AND script_id<>''").run(id)
}

/** Count only healthy observed uptime, checkpointing elapsed time solely on an orderly exit. */
export function createScriptRetention({database, roots, categories, features, isFeature, ready,
  now = () => Math.floor(performance.now()), watch = fs.watch, report = () => {}}) {
  let project, boundary, active, last, pending, stopped = false, resume = true
  const watchers = []
  const windows = new Map()

  /** Lost observation, a changed project or an uncertain scan invalidates all pending deletion windows. */
  function invalidate() {
    windows.clear()
    last = undefined
    resume = false
  }

  /** A restored source at its prior location or another ID-bearing path cancels the absence. */
  function changed(dir, file) {
    if(stopped) return
    if(!file) invalidate()
    else if(!categories.includes(file.split(/[\\/]/)[0])) return
    else {
      const target = path.resolve(dir, file)
      for(const [id, state] of windows) {
        if(state.entry === target || state.entry.startsWith(target + path.sep)) windows.delete(id)
      }
    }
    clearTimeout(pending)
    pending = setTimeout(check, 5000)
    pending.unref()
  }

  /** Independent watches also cover non-editable runtime roots and never import changed files. */
  function connect() {
    const current = projectRoots(roots)
    const scope = digest(JSON.stringify(current.map(root => root.identity)))
    if(active && scope === boundary) return
    if(boundary) invalidate()
    active = false
    for(const watcher of watchers.splice(0)) watcher.close()
    project = current
    boundary = scope
    for(const {dir} of project) {
      const watcher = watch(dir, {recursive: true, persistent: false}, (_, file) => changed(dir, file))
      watchers.push(watcher)
      const lost = () => {
        if(watchers.includes(watcher)) {
          active = false
          invalidate()
        }
      }
      watcher.on('error', lost)
      watcher.on('close', lost)
    }
    active = true
  }

  /** Check paths and active revisions again before retiring data. Never infer a JS owner from an unlabelled ID. */
  function check() {
    if(stopped) return
    try {
      if(!ready()) {
        if(active) invalidate()
        return
      }
      connect()
      const {present, paths} = fullScan(project, categories, features, isFeature)
      const at = now()
      if(last !== undefined && (at < last || at - last > hour * 2)) invalidate()
      const db = database()
      db.exec('BEGIN IMMEDIATE')
      try {
        db.exec('CREATE TABLE IF NOT EXISTS script_store_aliases(alias INTEGER PRIMARY KEY AUTOINCREMENT,script_id TEXT NOT NULL UNIQUE)')
        if(!db.prepare('PRAGMA table_info(script_store_aliases)').all().some(field => field.name === 'js_retention')) {
          db.exec('ALTER TABLE script_store_aliases ADD COLUMN js_retention TEXT')
        }
        const rows = db.prepare("SELECT DISTINCT r.script_id,a.js_retention FROM script_store_records r " +
          "LEFT JOIN script_store_aliases a USING(script_id) WHERE r.script_id<>''").all()
        const save = db.prepare('INSERT INTO script_store_aliases(script_id,js_retention) VALUES(?,?) ' +
          'ON CONFLICT(script_id) DO UPDATE SET js_retention=excluded.js_retention')
        const revisions = db.prepare('SELECT name,revision FROM script_store_records WHERE script_id=? ORDER BY name')
        for(const {script_id: id, js_retention: stored} of rows) {
          if(!id || canonicalFeatureId(id) !== id) continue
          const prior = stored ? JSON.parse(stored) : null
          const entry = present.get(id)
          if(entry) {
            windows.delete(id)
            const value = JSON.stringify({boundary, entry})
            if(stored !== value) save.run(id, value)
            continue
          }
          if(prior?.boundary !== boundary || typeof prior.entry !== 'string') continue
          if(prior.elapsed !== undefined) save.run(id, JSON.stringify({boundary, entry: prior.entry}))
          if(paths.has(prior.entry) || !confirmedMissing(project, categories, prior.entry)) {
            windows.delete(id)
            continue
          }
          const signature = digest(JSON.stringify(revisions.all(id)))
          const previous = windows.get(id)
          let elapsed = 0
          if(previous?.signature === signature && previous.entry === prior.entry && previous.at === last) {
            elapsed = previous.elapsed + at - last
          } else if(resume && prior.signature === signature && Number.isSafeInteger(prior.elapsed) &&
              prior.elapsed > 0 && prior.elapsed < SCRIPT_MISSING_RETENTION_MS) {
            elapsed = prior.elapsed
          }
          if(elapsed >= SCRIPT_MISSING_RETENTION_MS) {
            requireEvidence(active && ready() && confirmedMissing(project, categories, prior.entry))
            const final = fullScan(project, categories, features, isFeature)
            requireEvidence(!final.present.has(id) && !final.paths.has(prior.entry))
            retire(db, id)
            save.run(id, null)
            windows.delete(id)
          } else windows.set(id, {entry: prior.entry, signature, elapsed, at})
        }
        db.exec('COMMIT')
        last = at
        resume = false
      } catch(error) {
        db.exec('ROLLBACK')
        throw error
      }
    } catch {
      invalidate()
      report()
    }
  }

  /** Never count shutdown downtime. A crash leaves no resumable elapsed time. */
  function close(orderly = false) {
    if(stopped) return
    stopped = true
    clearTimeout(pending)
    for(const watcher of watchers.splice(0)) watcher.close()
    if(!orderly || !active || !windows.size) return
    try {
      const db = database()
      const save = db.prepare('UPDATE script_store_aliases SET js_retention=? WHERE script_id=? AND js_retention=?')
      for(const [id, {entry, signature, elapsed}] of windows) {
        save.run(JSON.stringify({boundary, entry, signature, elapsed}), id, JSON.stringify({boundary, entry}))
      }
    } catch { report() }
  }
  return {check, close, invalidate}
}

