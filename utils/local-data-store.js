import {temporaryExpiry} from './temporary-expiry.js'
import {DatabaseSync} from 'node:sqlite'
import {dirname} from 'node:path'
import {mkdirSync} from 'node:fs'
import {databasePath} from './runtime-paths.js'

mkdirSync(dirname(databasePath), {recursive: true})

function open() {
  const db = new DatabaseSync(databasePath)
  db.exec(`PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS store_keys(name TEXT PRIMARY KEY,type TEXT NOT NULL,expires_at INTEGER);
    CREATE TABLE IF NOT EXISTS store_strings(name TEXT PRIMARY KEY,value BLOB);
    CREATE TABLE IF NOT EXISTS store_hashes(name TEXT NOT NULL,field TEXT NOT NULL,value TEXT,PRIMARY KEY(name,field));
    CREATE TABLE IF NOT EXISTS store_lists(name TEXT NOT NULL,position INTEGER NOT NULL,value TEXT,PRIMARY KEY(name,position));
    CREATE TABLE IF NOT EXISTS store_sets(name TEXT NOT NULL,value TEXT NOT NULL,PRIMARY KEY(name,value));
    CREATE TABLE IF NOT EXISTS store_sorted_sets(name TEXT NOT NULL,value TEXT NOT NULL,score REAL NOT NULL,PRIMARY KEY(name,value));`)
  return db
}

function cleanup(db) {
  const expired = db.prepare('SELECT name FROM store_keys WHERE expires_at IS NOT NULL AND expires_at<=?').all(Date.now())
  for(const {name} of expired) remove(db, name)
}

function remove(db, name) {
  for(const table of ['store_strings', 'store_hashes', 'store_lists', 'store_sets', 'store_sorted_sets']) {
    db.prepare(`DELETE FROM ${table} WHERE name=?`).run(name)
  }
  db.prepare('DELETE FROM store_keys WHERE name=?').run(name)
}

/**
 * Find matching local storage keys
 * @param {string} [pattern=*] - Key-matching pattern
 * @returns {object[]} A list of key metadata records
 */
function keys(pattern = '*') {
  const db = open()
  try {
    cleanup(db)
    const like = pattern.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_').replaceAll('*', '%').replaceAll('?', '_')
    const scoped = db.prepare("SELECT 1 FROM pragma_table_info('store_keys') WHERE name='script_id'").get()
    return db.prepare("SELECT name,type,expires_at FROM store_keys WHERE " + (scoped ? 'script_id IS NULL AND ' : '') + "name LIKE ? ESCAPE '\\' ORDER BY name").all(like)
  } finally { db.close() }
}

/**
 * Read local storage data
 * @param {string} name - Key name
 * @returns {object|null} The key's metadata and data, or null if the key does not exist
 */
function get(name) {
  const db = open()
  try {
    cleanup(db)
    const key = db.prepare('SELECT name,type,expires_at FROM store_keys WHERE name=?').get(name)
    if(!key) return null
    switch(key.type) {
      case 'string': key.value = db.prepare('SELECT value FROM store_strings WHERE name=?').get(name)?.value ?? ''; break
      case 'hash': key.value = db.prepare('SELECT field,value FROM store_hashes WHERE name=? ORDER BY field').all(name); break
      case 'list': key.value = db.prepare('SELECT position,value FROM store_lists WHERE name=? ORDER BY position').all(name); break
      case 'set': key.value = db.prepare('SELECT value FROM store_sets WHERE name=? ORDER BY value').all(name); break
      case 'zset': key.value = db.prepare('SELECT value,score FROM store_sorted_sets WHERE name=? ORDER BY score,value').all(name); break
    }
    return key
  } finally { db.close() }
}

/**
 * Read a local string value
 * @param {string} name - Key name
 * @returns {string|null} The string value, or null if the key is absent or has another type
 */
function getString(name) {
  const item = get(name)
  return item?.type === 'string' ? item.value : null
}

/**
 * Write a local string value
 * @param {string} name - Key name
 * @param {*} value - Value to store
 * @param {number} [expiresSeconds] - Expiration time in seconds
 */
function setString(name, value, expiresSeconds) {
  const db = open()
  try {
    remove(db, name)
    db.prepare('INSERT INTO store_keys(name,type,expires_at) VALUES(?,?,?)').run(name, 'string', expiresSeconds ? Date.now() + expiresSeconds * 1000 : temporaryExpiry(name))
    db.prepare('INSERT INTO store_strings(name,value) VALUES(?,?)').run(name, value == null ? '' : String(value))
  } finally { db.close() }
}

/**
 * Write a local hash field
 * @param {string} name - Key name
 * @param {string} field - Field name
 * @param {*} value - Field value
 */
function setHash(name, field, value) {
  const db = open()
  try {
    db.exec('BEGIN IMMEDIATE')
    if(db.prepare('SELECT 1 FROM store_keys WHERE name=? AND expires_at<=?').get(name, Date.now())) remove(db, name)
    db.prepare("INSERT INTO store_keys(name,type,expires_at) VALUES(?,'hash',?) ON CONFLICT(name) DO UPDATE SET type='hash',expires_at=COALESCE(store_keys.expires_at,excluded.expires_at)").run(name, temporaryExpiry(name))
    db.prepare('INSERT INTO store_hashes(name,field,value) VALUES(?,?,?) ON CONFLICT(name,field) DO UPDATE SET value=excluded.value').run(name, field, value == null ? '' : String(value))
    db.exec('COMMIT')
  } finally { db.close() }
}

export {databasePath, keys, get, getString, setString, setHash}
