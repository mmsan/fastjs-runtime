import {canonicalFeatureId} from './feature-id.js'

const tables = Object.freeze({string: 'store_strings', hash: 'store_hashes', list: 'store_lists', set: 'store_sets', zset: 'store_sorted_sets'})

/** Keep the existing physical primary keys collision-free for global and script clients. */
export function physicalKey(id, name) {
  if(!id || canonicalFeatureId(id) !== id) throw new TypeError('A canonical script ID is required')
  return 'script:' + id + ':' + name
}

/** Extend the existing Host tables in the caller's transaction. Unscoped clients omit script_id. */
export function ensureFieldSchema(db) {
  db.exec('CREATE TABLE IF NOT EXISTS store_keys(name TEXT PRIMARY KEY,type TEXT NOT NULL,expires_at INTEGER);' +
    'CREATE TABLE IF NOT EXISTS store_strings(name TEXT PRIMARY KEY,value BLOB);' +
    'CREATE TABLE IF NOT EXISTS store_hashes(name TEXT NOT NULL,field TEXT NOT NULL,value TEXT,PRIMARY KEY(name,field));' +
    'CREATE TABLE IF NOT EXISTS store_lists(name TEXT NOT NULL,position INTEGER NOT NULL,value TEXT,PRIMARY KEY(name,position));' +
    'CREATE TABLE IF NOT EXISTS store_sets(name TEXT NOT NULL,value TEXT NOT NULL,PRIMARY KEY(name,value));' +
    'CREATE TABLE IF NOT EXISTS store_sorted_sets(name TEXT NOT NULL,value TEXT NOT NULL,score REAL NOT NULL,PRIMARY KEY(name,value));')
  const all = [...Object.values(tables), 'store_keys']
  for(const table of all) {
    if(!db.prepare('PRAGMA table_info(' + table + ')').all().some(column => column.name === 'script_id')) {
      db.exec('ALTER TABLE ' + table + ' ADD COLUMN script_id TEXT')
    }
    db.exec('CREATE INDEX IF NOT EXISTS ' + table + '_script_name ON ' + table + '(script_id,name) WHERE script_id IS NOT NULL')
  }
  const cascade = all.map(table => 'DELETE FROM ' + table +
    " WHERE script_id=OLD.script_id AND name=('script:' || OLD.script_id || ':' || OLD.name);").join(' ')
  db.exec("CREATE TRIGGER IF NOT EXISTS script_payload_delete AFTER DELETE ON script_store_records " +
    "WHEN OLD.script_id<>'' AND OLD.value='null' BEGIN " + cascade + ' END')
}

/** Reject collisions with unowned keys and corrupt external metadata. */
export function checkPayload(db, id, name, type) {
  const key = physicalKey(id, name)
  const row = db.prepare('SELECT script_id,type,expires_at FROM store_keys WHERE name=?').get(key)
  if(row?.script_id !== id || row.type !== type || row.expires_at !== null) throw new Error('Invalid script payload metadata')
  return key
}

/** Replace one key without allowing the shared cleanup pass to expire its metadata separately. */
export function replacePayload(db, id, name, type, value) {
  const key = physicalKey(id, name)
  if(!Object.hasOwn(tables, type)) throw new TypeError('Invalid script storage type')
  const prior = db.prepare('SELECT script_id,type FROM store_keys WHERE name=?').get(key)
  const record = db.prepare('SELECT type,value FROM script_store_records WHERE script_id=? AND name=?').get(id, name)
  if(prior) {
    if(record?.value !== 'null' || prior.type !== record.type) throw new Error('Unbound physical key')
    if(prior.script_id !== id || !Object.hasOwn(tables, prior.type)) throw new Error('Shared storage key collision')
    db.prepare('DELETE FROM ' + tables[prior.type] + ' WHERE name=? AND script_id=?').run(key, id)
    db.prepare('UPDATE store_keys SET type=?,expires_at=NULL WHERE name=? AND script_id=?').run(type, key, id)
  } else {
    if(record?.value === 'null' || Object.values(tables).some(table => db.prepare('SELECT 1 FROM ' + table + ' WHERE name=? LIMIT 1').get(key))) {
      throw new Error('Missing script key or payload collision')
    }
    db.prepare('INSERT INTO store_keys(name,type,expires_at,script_id) VALUES(?,?,NULL,?)').run(key, type, id)
  }
  const columns = {string: 'value', hash: 'field,value', list: 'position,value', set: 'value', zset: 'value,score'}[type]
  const insert = db.prepare('INSERT INTO ' + tables[type] + '(name,script_id,' + columns + ') VALUES(?,?,' + (columns.includes(',') ? '?,?' : '?') + ')')
  if(type === 'string') insert.run(key, id, value)
  else if(type === 'hash') for(const [field, item] of Object.entries(value)) insert.run(key, id, field, item)
  else if(type === 'list') value.forEach((item, index) => insert.run(key, id, index, item))
  else if(type === 'set') for(const item of value) insert.run(key, id, item)
  else for(const [item, score] of value) insert.run(key, id, item, score)
}

/** Load a complete logical value for bulk operations and package export. */
export function readPayload(db, id, name, type) {
  const key = checkPayload(db, id, name, type)
  if(type === 'string') return db.prepare('SELECT value FROM store_strings WHERE name=? AND script_id=?').get(key, id)?.value
  if(type === 'hash') return Object.fromEntries(db.prepare('SELECT field,value FROM store_hashes WHERE name=? AND script_id=? ORDER BY field')
    .all(key, id).map(row => [row.field, row.value]))
  if(type === 'zset') return db.prepare('SELECT value,score FROM store_sorted_sets WHERE name=? AND script_id=? ORDER BY score,value')
    .all(key, id).map(row => [row.value, row.score])
  if(type !== 'set' && type !== 'list') throw new Error('Unknown script data type')
  return db.prepare('SELECT value FROM ' + tables[type] + ' WHERE name=? AND script_id=? ORDER BY ' + (type === 'list' ? 'position' : 'value'))
    .all(key, id).map(row => row.value)
}

/** Retain revision tombstones when deleting expired records, including their external fields. */
export function sweepExpiredScripts(db) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const now = Date.now()
    const condition = "script_id<>'' AND expires_at IS NOT NULL AND expires_at<=?"
    const overflow = db.prepare("SELECT 1 FROM script_store_records r LEFT JOIN script_store_revisions t USING(script_id,name) " +
      "WHERE r.script_id<>'' AND r.expires_at<=? AND (r.revision>=9007199254740991 OR t.revision>=9007199254740991) LIMIT 1").get(now)
    if(overflow) throw new RangeError('Expired script revision overflow')
    db.prepare('INSERT INTO script_store_revisions(script_id,name,revision) SELECT script_id,name,revision+1 FROM script_store_records WHERE ' +
      condition + ' ON CONFLICT(script_id,name) DO UPDATE SET revision=MAX(script_store_revisions.revision+1,excluded.revision)').run(now)
    const result = db.prepare('DELETE FROM script_store_records WHERE ' + condition).run(now)
    db.exec('COMMIT')
    return result.changes
  } catch(error) {
    db.exec('ROLLBACK')
    throw error
  }
}
