// Run after npm install --package-lock-only when runtime production dependencies change.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'))
assert.deepEqual(lock.packages[''].dependencies, manifest.dependencies, 'Refresh package-lock.json before the release snapshot')
const packages = Object.fromEntries(Object.entries(lock.packages).filter(([name, value]) => !name || !value.dev))
delete packages[''].devDependencies
for(const [name, value] of Object.entries(packages)) {
  if(!name) continue
  assert(value.integrity && /^https:\/\//.test(value.resolved), `Unpinned dependency: ${name}`)
  const url = new URL(value.resolved)
  assert(!url.username && !url.password, `Authenticated dependency URL: ${name}`)
}
fs.mkdirSync(path.join(root, 'release'), {recursive: true})
fs.writeFileSync(path.join(root, 'release/npm-lock.json'), JSON.stringify({
  name: manifest.name, version: manifest.version, lockfileVersion: 3, requires: true, packages,
}, null, 2) + '\n')
console.log(`Pinned ${Object.keys(packages).length - 1} production dependency records`)
