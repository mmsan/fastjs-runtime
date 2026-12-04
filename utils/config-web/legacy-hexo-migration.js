/** Imports legacy Host values once, through the ordinary validated configuration CAS path. */
import path from 'node:path'
import {ConfigError, invariant} from './errors.js'
import {validateConfigValue} from '../feature-metadata.js'
export const LEGACY_HEXO_ID = 'e748f0b9-ef17-4602-a03e-d687c12784da'
const RELATIVE_PATH = 'host-init/hexo-content.js'
const fields = {hexoNote: 'dir', localBaseUrl: 'string', remoteBaseUrl: 'string'}

export async function migrateLegacyHexoSettings({service, repository, call, readOptions, applicationRoots = []}) {
  const feature = service.inventory.get(LEGACY_HEXO_ID)
  if (!feature) return {status: 'unavailable'}
  invariant(!feature.conflict && typeof feature.root === 'string' && applicationRoots.some(root => path.resolve(root) === path.resolve(feature.root)) && feature.relativePath === RELATIVE_PATH,
  'HEXO_MIGRATION_IDENTITY', 'The Hexo migration target needs identity or schema repair.', 409)
  // A private fixed-constant provider has no fields to import. Keep old rows intact;
  // ordinary identity, enablement and Host admission still apply independently.
  if(feature.fields.length === 0) {
    const existing = repository.read(LEGACY_HEXO_ID)
    invariant(!existing || service.displayBindingMatches(feature, existing),
      'HEXO_MIGRATION_IDENTITY', 'The stored Hexo identity needs repair.', 409)
    return {status: 'private-constants'}
  }
  invariant(Object.entries(fields).every(([key, type]) => feature.fields.some(field => field.key === key && field.type === type)),
  'HEXO_MIGRATION_IDENTITY', 'The Hexo migration target needs identity or schema repair.', 409)
  const row = repository.read(LEGACY_HEXO_ID)
  if (row) {
    invariant(service.displayBindingMatches(feature, row), 'HEXO_MIGRATION_IDENTITY', 'The stored Hexo identity needs repair.', 409)
    // Any existing row is authoritative, including a partial configuration or all fields reset.
    // Reset retains the row in the standard Host upsert, so restart cannot resurrect legacy values.
    return {status: 'existing-configuration'}
  }
  const generation = service.host.generation ?? 0
  const detail = service.details(LEGACY_HEXO_ID)
  let legacy
  try { legacy = await call('legacyHexoSettings', {}, readOptions) }
  catch (error) {
    if (error?.code === 'PRODUCTION_BRIDGE_UNAVAILABLE')
      throw new ConfigError('HEXO_MIGRATION_VALUES', 'Legacy Hexo settings are unavailable; legacy loading remains active.', 503)
    throw error // Shared session, integrity and storage failures remain global failures.
  }
  service.assertGeneration(generation)
  invariant(legacy && typeof legacy === 'object' && !Array.isArray(legacy) &&
    Object.keys(legacy).length === 3 && Object.keys(fields).every(key =>
      Object.hasOwn(legacy, key) && typeof legacy[key] === 'string' && validateConfigValue(fields[key], legacy[key]) && legacy[key].length <= 32768 && !legacy[key].includes('\0')),
  'HEXO_MIGRATION_VALUES', 'Legacy Hexo settings could not be read safely.', 503)
  // A new import remains disabled until the one-time local compatibility acceptance.
  // An existing row returned above is never enabled/disabled or otherwise overwritten.
  await service.save(LEGACY_HEXO_ID, {revision: detail.revision, state: 'disabled',
    changes: Object.keys(fields).map(key => ({key, op: 'set', value: legacy[key]}))}, {skipNotify: true})
  // Read the protected persisted snapshot before runtime execution/reload is allowed to continue.
  await repository.refresh(readOptions)
  service.assertGeneration(generation)
  const saved = repository.read(LEGACY_HEXO_ID)
  invariant(saved && saved.state === 'disabled' && service.displayBindingMatches(feature, saved) &&
    Object.keys(fields).every(key => Object.hasOwn(saved.values, key) && saved.values[key] === legacy[key]),
  'HEXO_MIGRATION_VERIFY', 'Saved Hexo settings could not be verified. Legacy loading remains available.', 503)
  return {status: 'imported'}
}
