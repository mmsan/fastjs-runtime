/** Explicit, dictionary-only copy tooling; never run during runtime startup. */
import {DatabaseSync} from 'node:sqlite'
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {canonicalBase62FeatureId} from '../utils/feature-id.js'
import {dictionaryFeatureId} from '../utils/dictionary.js'

const ownerId = canonicalBase62FeatureId(dictionaryFeatureId)
const names = ['dictionary', 'dictionary_en']
const recordsSchema = 'CREATE TABLE IF NOT EXISTS script_store_records (script_id TEXT NOT NULL,name TEXT NOT NULL,type TEXT NOT NULL,value TEXT NOT NULL,expires_at INTEGER,revision INTEGER NOT NULL,PRIMARY KEY(script_id,name));'
const revisionsSchema = 'CREATE TABLE IF NOT EXISTS script_store_revisions (script_id TEXT NOT NULL,name TEXT NOT NULL,revision INTEGER NOT NULL,PRIMARY KEY(script_id,name));'
const hasTable = (db, name) => !!db.prepare('SELECT 1 FROM sqlite_master WHERE type=? AND name=?').get('table', name)
const digest = entries => createHash('sha256').update(JSON.stringify(entries)).digest('hex')
const failure = (code, message) => Object.assign(new Error(message), {code})

function readPlan(db) {
  if(!hasTable(db, 'store_keys') || !hasTable(db, 'store_hashes')) throw failure('DICTIONARY_SOURCE_MISSING', 'Legacy dictionary tables are missing')
  return names.map(name => {
    const key = db.prepare('SELECT name,type,expires_at FROM store_keys WHERE name=?').get(name)
    if(key?.type !== 'hash' || key.expires_at !== null) throw failure('DICTIONARY_SOURCE_INVALID', `Legacy ${name} must be a persistent hash`)
    const source = db.prepare('SELECT field,value FROM store_hashes WHERE name=? ORDER BY field').all(name)
    if(source.some(row => {
      try { return typeof row.value !== 'string' || !Array.isArray(JSON.parse(row.value)) } catch { return true }
    })) throw failure('DICTIONARY_SOURCE_INVALID', `Legacy ${name} contains invalid dictionary values`)
    const target = hasTable(db, 'script_store_records')
      ? db.prepare('SELECT * FROM script_store_records WHERE script_id=? AND name=?').get(ownerId, name) : undefined
    let values = Object.create(null)
    if(target) {
      try {
        const stored = JSON.parse(target.value)
        if(typeof stored !== 'string') throw new TypeError()
        values = JSON.parse(stored)
      } catch { throw failure('DICTIONARY_TARGET_INVALID', `Invalid target ${name}`) }
      if(target.type !== 'string' || target.expires_at !== null || !values || Array.isArray(values) || typeof values !== 'object' || Object.values(values).some(value => typeof value !== 'string')) {
        throw failure('DICTIONARY_TARGET_INVALID', `Target ${name} must be a persistent JSON text map`)
      }
    }
    const priorRevision = hasTable(db, 'script_store_revisions')
      ? db.prepare('SELECT revision FROM script_store_revisions WHERE script_id=? AND name=?').get(ownerId, name)?.revision ?? 0 : 0
    const currentRevision = target?.revision ?? 0
    if(!Number.isSafeInteger(priorRevision) || priorRevision < 0 || !Number.isSafeInteger(currentRevision) || currentRevision < (target ? 1 : 0) || Math.max(priorRevision, currentRevision) >= Number.MAX_SAFE_INTEGER) {
      throw failure('DICTIONARY_TARGET_INVALID', `Invalid target revision for ${name}`)
    }
    const conflicts = source.filter(({field, value}) => Object.hasOwn(values, field) && values[field] !== value).length
    const added = source.filter(({field}) => !Object.hasOwn(values, field)).length
    const merged = Object.assign(Object.create(null), values)
    for(const {field, value} of source) if(!Object.hasOwn(merged, field)) merged[field] = value
    const sourceHash = digest(source.map(({field, value}) => [field, value]))
    return {name, key, source, target, priorRevision, revision: Math.max(priorRevision, currentRevision) + 1,
      merged, summary: {name, sourceFields: source.length, targetFields: Object.keys(values).length, added, conflicts, sourceSha256: sourceHash}}
  })
}

export function previewDictionaryMigration(db) {
  return {ownerId, dictionaries: readPlan(db).map(item => item.summary)}
}

function writeBackup(backupPath, sourcePath, plan) {
  if(!path.isAbsolute(backupPath)) throw new TypeError('An absolute dictionary backup path is required')
  fs.mkdirSync(path.dirname(backupPath), {recursive: true})
  fs.closeSync(fs.openSync(backupPath, 'wx', 0o600))
  const backup = new DatabaseSync(backupPath)
  try {
    backup.exec('PRAGMA synchronous=FULL; CREATE TABLE migration_info(key TEXT PRIMARY KEY,value TEXT NOT NULL);' +
      'CREATE TABLE store_keys(name TEXT PRIMARY KEY,type TEXT NOT NULL,expires_at INTEGER);' +
      'CREATE TABLE store_hashes(name TEXT NOT NULL,field TEXT NOT NULL,value TEXT,PRIMARY KEY(name,field));' +
      recordsSchema + revisionsSchema + 'BEGIN IMMEDIATE;')
    const info = backup.prepare('INSERT INTO migration_info VALUES(?,?)')
    for(const [key, value] of Object.entries({version: 1, createdAt: new Date().toISOString(), sourcePath, ownerId,
      dictionaries: plan.map(item => item.summary)})) info.run(key, JSON.stringify(value))
    for(const item of plan) {
      backup.prepare('INSERT INTO store_keys VALUES(?,?,?)').run(item.name, item.key.type, item.key.expires_at)
      const insert = backup.prepare('INSERT INTO store_hashes VALUES(?,?,?)')
      for(const row of item.source) insert.run(item.name, row.field, row.value)
      if(item.target) backup.prepare('INSERT INTO script_store_records VALUES(?,?,?,?,?,?)')
        .run(ownerId, item.name, item.target.type, item.target.value, item.target.expires_at, item.target.revision)
      if(item.priorRevision) backup.prepare('INSERT INTO script_store_revisions VALUES(?,?,?)').run(ownerId, item.name, item.priorRevision)
    }
    backup.exec('COMMIT')
  } catch(error) {
    try { backup.exec('ROLLBACK') } catch {}
    throw error
  } finally { backup.close() }
  const verification = new DatabaseSync(backupPath, {readOnly: true})
  try {
    const copied = readPlan(verification)
    for(let index = 0; index < plan.length; index++) {
      if(JSON.stringify(copied[index].summary) !== JSON.stringify(plan[index].summary) ||
        copied[index].target?.value !== plan[index].target?.value || copied[index].priorRevision !== plan[index].priorRevision) {
        throw failure('DICTIONARY_BACKUP_INVALID', 'Dictionary backup verification failed')
      }
    }
  } finally { verification.close() }
  return createHash('sha256').update(fs.readFileSync(backupPath)).digest('hex')
}

export function copyLegacyDictionaries(db, {backupPath, sourcePath = ':memory:'} = {}) {
  db.exec('PRAGMA busy_timeout=5000; BEGIN IMMEDIATE;')
  try {
    const plan = readPlan(db)
    const conflicts = plan.reduce((sum, item) => sum + item.summary.conflicts, 0)
    if(conflicts) throw failure('DICTIONARY_MIGRATION_CONFLICT', `Migration stopped: ${conflicts} conflicting dictionary values`)
    const added = plan.reduce((sum, item) => sum + item.summary.added, 0)
    if(!added) { db.exec('ROLLBACK'); return {ownerId, added: 0, dictionaries: plan.map(item => item.summary)} }
    const backupSha256 = writeBackup(backupPath, sourcePath, plan)
    db.exec(recordsSchema + revisionsSchema)
    for(const item of plan) {
      if(!item.summary.added) continue
      db.prepare('INSERT INTO script_store_records(script_id,name,type,value,expires_at,revision) VALUES(?,?,?,?,?,?) ON CONFLICT(script_id,name) DO UPDATE SET value=excluded.value,revision=excluded.revision')
        .run(ownerId, item.name, 'string', JSON.stringify(JSON.stringify(item.merged)), null, item.revision)
      db.prepare('INSERT INTO script_store_revisions(script_id,name,revision) VALUES(?,?,?) ON CONFLICT(script_id,name) DO UPDATE SET revision=excluded.revision')
        .run(ownerId, item.name, item.revision)
    }
    for(const item of plan) {
      const row = db.prepare('SELECT value FROM script_store_records WHERE script_id=? AND name=?').get(ownerId, item.name)
      const values = row ? JSON.parse(JSON.parse(row.value)) : Object.create(null)
      const actual = item.source.map(({field}) => [field, values[field]])
      if(digest(actual) !== item.summary.sourceSha256 || Object.keys(values).length !== Object.keys(item.merged).length) {
        throw failure('DICTIONARY_COPY_INVALID', 'Dictionary copy content/count verification failed')
      }
    }
    db.exec('COMMIT')
    return {ownerId, added, backupPath, backupSha256, dictionaries: plan.map(item => ({...item.summary, copiedSha256: item.summary.sourceSha256,
      finalFields: Object.keys(item.merged).length}))}
  } catch(error) {
    try { db.exec('ROLLBACK') } catch {}
    throw error
  }
}

if(process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2)
    const databasePath = args[args.indexOf('--database') + 1]
    const apply = args.includes('--apply')
    const backupPath = args[args.indexOf('--backup') + 1]
    if(!args.includes('--database') || !path.isAbsolute(databasePath) || !fs.existsSync(databasePath)) throw new TypeError('An explicit existing absolute --database path is required')
    if(apply && (!args.includes('--backup') || !path.isAbsolute(backupPath))) throw new TypeError('--apply requires an explicit absolute --backup path')
    const db = new DatabaseSync(databasePath, {readOnly: !apply})
    try {
      if(!apply) db.exec('PRAGMA query_only=ON; BEGIN;')
      const result = apply ? copyLegacyDictionaries(db, {backupPath, sourcePath: databasePath}) : previewDictionaryMigration(db)
      if(!apply) db.exec('ROLLBACK')
      process.stdout.write(JSON.stringify(result) + '\n')
    } finally { db.close() }
  } catch(error) {
    process.stderr.write(JSON.stringify({code: error.code ?? 'DICTIONARY_MIGRATION_FAILED', message: error.message}) + '\n')
    process.exitCode = 1
  }
}
