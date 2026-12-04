#!/usr/bin/env node
/**
 * Explicit release utility; never runs during normal feature discovery.
 *
 * node scripts/feature-manifest.js --root <library> --output <manifest.json>
 * node scripts/feature-manifest.js --output <manifest.json> --key <existing.pem>
 *   [--signature <manifest.sig>]
 *
 * Reads fastgoto.libraryId from the library's package.json. Every feature must
 * already have its unique @id; this utility never edits scripts or creates keys.
 * Unsigned output is only an inventory, not a trusted production manifest.
 */
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {featureDirectories, isFeatureId, parseFeatureSource} from '../utils/feature-metadata.js'
import {canonicalizeFeatureManifest, parseFeatureManifest, signFeatureManifest} from '../utils/feature-manifest.js'

const protectedDirectories = new Set([...featureDirectories, 'utils', 'handlers', 'scripts', 'node_modules', '.git', '.i18n'])
const protectedNames = new Set(['package.json', 'package-lock.json', 'npm-shrinkwrap.json', 'fastgoto.json', 'config.json', 'settings.json', 'tsconfig.json', 'jsconfig.json'])

/** Parse only documented explicit CLI options; no implicit signing. */
function argumentsFor(argv) {
  const options = {}
  for(let i = 0; i < argv.length; i++) {
    const flag = argv[i]
    if(flag === '--help' || flag === '-h') { options.help = true; continue }
    if(!['--root', '--output', '--key', '--signature'].includes(flag) || Object.hasOwn(options, flag.slice(2)) || !argv[i + 1] || argv[i + 1].startsWith('--')) throw new Error('Expected --root, --output, --key or --signature with one value')
    options[flag.slice(2)] = argv[++i]
  }
  if(!options.help && !options.output) throw new Error('An explicit --output path is required')
  if(options.signature && !options.key) throw new Error('--signature requires an explicitly supplied existing --key; no signing key is configured')
  return options
}

function within(root, target) {
  const relative = path.relative(root, target)
  return relative === '' || relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative)
}

/** Reject symlinks rather than permitting a feature tree to escape its root. */
function featureFiles(root, runtime) {
  const files = []
  const visit = directory => {
    const stat = fs.lstatSync(directory)
    if(stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('A feature directory must be a physical directory within the library')
    for(const entry of fs.readdirSync(directory, {withFileTypes: true})) {
      if(entry.name.startsWith('.')) continue
      const file = path.join(directory, entry.name)
      if(entry.isSymbolicLink()) throw new Error('Symbolic links are not permitted in a release feature tree')
      if(entry.isDirectory()) { visit(file); continue }
      if(!entry.isFile() || !/\.(?:c?js|mjs)$/.test(entry.name)) continue
      const relativePath = path.relative(root, file).split(path.sep).join('/')
      if(runtime && ['watch/fast-watch.js', 'node-init/full-screen-bridge.js'].includes(relativePath)) continue
      files.push({file, relativePath})
    }
  }
  for(const name of featureDirectories) {
    const directory = path.join(root, name)
    if(fs.existsSync(directory)) visit(directory)
  }
  return files.sort((a, b) => a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : 0)
}

/** Protect source/configuration locations and existing non-manifest files. */
function checkOutput(root, destination, kind, keyPath) {
  const target = path.resolve(destination)
  const base = path.basename(target).toLowerCase()
  if(target === root || keyPath && target === path.resolve(keyPath)) throw new Error('Output must not replace the library directory or signing key')
  if(protectedNames.has(base) || base.startsWith('.env') || /\.(?:[cm]?js|jsx|tsx?|ya?ml|toml|ini|pem|key|pfx|p12)$/i.test(base)) throw new Error('Output must not replace a source, configuration or key file')
  if(within(root, target)) {
    const first = path.relative(root, target).split(path.sep)[0]
    if(protectedDirectories.has(first)) throw new Error('Output cannot be placed in a source or configuration directory')
  }
  let ancestor = target
  while(true) {
    try {
      const stat = fs.lstatSync(ancestor)
      if(stat.isSymbolicLink()) throw new Error('Output paths cannot traverse symbolic links')
      if(ancestor === target && !stat.isFile()) throw new Error('Output must refer to a regular file')
    } catch(error) { if(error.code !== 'ENOENT') throw error }
    const parent = path.dirname(ancestor)
    if(parent === ancestor) break
    ancestor = parent
  }
  if(fs.existsSync(target)) {
    if(keyPath && fs.realpathSync(target) === fs.realpathSync(keyPath)) throw new Error('Output must not replace the signing key')
    const previous = fs.readFileSync(target)
    if(kind === 'manifest') {
      try { parseFeatureManifest(previous) }
      catch { throw new Error('Refusing to overwrite an existing file that is not a canonical feature manifest') }
    } else if(!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?\n?$/.test(previous.toString('utf8')) || !previous.length) throw new Error('Refusing to overwrite an existing file that is not a detached signature')
  }
  return target
}

/** Write after every input, signature and destination has been validated. */
function writeOutputs(outputs) {
  const staged = []
  try {
    for(const {target, bytes} of outputs) {
      fs.mkdirSync(path.dirname(target), {recursive: true})
      const temporary = `${target}.${process.pid}.${Date.now()}.tmp`
      fs.writeFileSync(temporary, bytes, {flag: 'wx', mode: 0o600})
      staged.push({temporary, target})
    }
    for(const {temporary, target} of staged) fs.renameSync(temporary, target)
  } finally {
    for(const {temporary} of staged) {
      try { fs.unlinkSync(temporary) } catch(error) { if(error.code !== 'ENOENT') throw error }
    }
  }
}

/** Execute an explicit manifest generation; useful to release wrappers. */
export function generateManifest(argv = process.argv.slice(2)) {
  const options = argumentsFor(argv)
  if(options.help) {
    return {help: 'Usage: node scripts/feature-manifest.js [--root DIRECTORY] --output MANIFEST.json [--key EXISTING.pem [--signature MANIFEST.sig]]'}
  }
  const root = fs.realpathSync(path.resolve(options.root || process.cwd()))
  const packageData = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  const libraryId = packageData.fastgoto?.libraryId
  if(!isFeatureId(libraryId)) throw new Error('package.json fastgoto.libraryId must already contain a library UUID')
  const runtime = packageData.name === 'fastjs-runtime'
  const entries = []
  for(const {file, relativePath} of featureFiles(root, runtime)) {
    const feature = parseFeatureSource(fs.readFileSync(file, 'utf8'), {file, relativePath})
    if(!isFeatureId(feature.id)) throw new Error(`Missing or malformed feature ID: ${relativePath}`)
    if(feature.diagnostics.length) throw new Error(`Invalid feature metadata: ${relativePath} (${feature.diagnostics.map(item => item.code).join(', ')})`)
    entries.push({id: feature.id, relativePath})
  }
  const bytes = canonicalizeFeatureManifest(entries, {libraryId})
  const output = checkOutput(root, options.output, 'manifest', options.key)
  const outputs = [{target: output, bytes}]
  let signaturePath = null
  if(options.key) {
    const keyPath = path.resolve(options.key)
    const keyStat = fs.lstatSync(keyPath)
    if(!keyStat.isFile() || keyStat.isSymbolicLink()) throw new Error('The supplied signing key must be an existing regular file')
    signaturePath = checkOutput(root, options.signature || `${output}.sig`, 'signature', keyPath)
    if(signaturePath === output) throw new Error('Manifest and detached signature paths must be different')
    const signature = signFeatureManifest(bytes, fs.readFileSync(keyPath), {libraryId})
    outputs.push({target: signaturePath, bytes: Buffer.from(signature, 'utf8')})
  }
  writeOutputs(outputs)
  return {output, signaturePath, libraryId, count: entries.length, signed: Boolean(signaturePath)}
}

if(process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = generateManifest()
    if(result.help) console.log(result.help)
    else console.log(`${result.signed ? 'Signed' : 'Unsigned'} feature manifest: ${result.output} (${result.count} entries)${result.signed ? `\nDetached signature: ${result.signaturePath}` : '\nUnsigned inventory is not a trusted production manifest.'}`)
  } catch(error) {
    console.error(`Feature manifest generation failed: ${error.message}`)
    process.exitCode = 1
  }
}
