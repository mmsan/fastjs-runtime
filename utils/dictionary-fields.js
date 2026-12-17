import {ensureFieldSchema, physicalKey, replacePayload, readPayload} from './script-fields.js'
/** Only the corpus owner's two reserved names use indexed fields. */
export const dictionaryOwner = 'b89718bf-8a75-4b96-9937-424633b78966'
/** Match both the stable owner and reserved key. */
export function isDictionary(id, name) {
  return id === dictionaryOwner && (name === 'dictionary' || name === 'dictionary_en')
}

/** Reject malformed corpus input before replacing any fields. */
export function validateDictionary(values) {
  if(!values || typeof values !== 'object' || Array.isArray(values)) throw new TypeError('Invalid dictionary')
  for(const [field, value] of Object.entries(values)) {
    if(!field || typeof value !== 'string' || !Array.isArray(JSON.parse(value))) throw new TypeError('Invalid dictionary entry')
  }
  return values
}

/** Convert prior JSON strings in one transaction with their existing revision tombstones. */
export function migrateDictionaryFields(db, inTransaction = false) {
  const id = dictionaryOwner
  const counts = {}
  if(!inTransaction) db.exec('BEGIN IMMEDIATE')
  try {
    ensureFieldSchema(db)
    for(const name of ['dictionary', 'dictionary_en']) {
      const row = db.prepare('SELECT * FROM script_store_records WHERE script_id=? AND name=?').get(id, name)
      if(!row) continue
      if(row.type === 'hash' && row.value === 'null') {
        counts[name] = Object.keys(validateDictionary(readPayload(db, id, name, 'hash'))).length
        continue
      }
      if(row.type !== 'string' || row.expires_at !== null) throw new Error('Unexpected dictionary metadata')
      const values = validateDictionary(JSON.parse(JSON.parse(row.value)))
      const previous = db.prepare('SELECT revision FROM script_store_revisions WHERE script_id=? AND name=?').get(id, name)
      const revision = Math.max(previous?.revision ?? 0, row.revision) + 1
      if(!Number.isSafeInteger(revision) || revision < 2) throw new Error('Invalid dictionary revision')
      if(db.prepare('SELECT 1 FROM store_keys WHERE name=?').get(physicalKey(id, name))) throw new Error('Dictionary collision')
      replacePayload(db, id, name, 'hash', values)
      const copy = readPayload(db, id, name, 'hash')
      const words = Object.keys(values)
      if(words.length !== Object.keys(copy).length || words.some(word => copy[word] !== values[word])) {
        throw new Error('Dictionary verification failed')
      }
      db.prepare("UPDATE script_store_records SET type='hash',value='null',revision=? WHERE script_id=? AND name=?").run(revision, id, name)
      db.prepare('INSERT INTO script_store_revisions(script_id,name,revision) VALUES(?,?,?) ' +
        'ON CONFLICT(script_id,name) DO UPDATE SET revision=excluded.revision').run(id, name, revision)
      counts[name] = words.length
    }
    if(!inTransaction) db.exec('COMMIT')
    return counts
  } catch(error) {
    if(!inTransaction) db.exec('ROLLBACK')
    throw error
  }
}
