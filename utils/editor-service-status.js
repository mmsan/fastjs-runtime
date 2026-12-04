// Read-only F12 evidence. Importing this module does not discover applications or contact editors.
import fs from 'node:fs'
import path from 'node:path'
import {inflateRawSync} from 'node:zlib'
import {resolveApplicationExecutable} from './application-executable.js'

const definitions = [
  {id: 'idea', bridge: 'ideaFocusBridge', plugin: 'com.mirror.ideafocusbridge'},
  {id: 'visualStudio', bridge: 'visualStudioBridge', plugin: 'FastVisualStudioBridge.27861355-A640-4497-911A-EA99B558E93F'},
  {id: 'vscode', bridge: 'vscodeBridge', plugin: 'mmsan.scs'},
]
const version = value => typeof value === 'string' && /^\d+(?:\.\d+){1,4}(?:[-+][a-zA-Z0-9.-]+)?$/.test(value) ? value : ''

/** Read one small manifest, never editor settings, logs, credentials or document contents. */
function read(fileSystem, file, maximum = 256 * 1024) {
  const stat = fileSystem.statSync(file)
  if(!stat.isFile() || stat.size > maximum) throw new Error('Manifest unavailable')
  return fileSystem.readFileSync(file)
}

/** Read only the bounded plugin.xml member; no archive entry is written or executed. */
export function ideaPluginManifest(data) {
  let end = data.length - 22
  for(; end >= Math.max(0, data.length - 65557); end--) if(data.readUInt32LE(end) === 0x06054b50) break
  if(end < 0 || end + 22 > data.length || data.readUInt16LE(end + 10) > 512) throw new Error('Invalid plugin archive')
  let offset = data.readUInt32LE(end + 16)
  for(let index = 0; index < data.readUInt16LE(end + 10); index++) {
    if(offset + 46 > end || data.readUInt32LE(offset) !== 0x02014b50) throw new Error('Invalid plugin directory')
    const nameSize = data.readUInt16LE(offset + 28), extra = data.readUInt16LE(offset + 30), comment = data.readUInt16LE(offset + 32)
    const name = data.subarray(offset + 46, offset + 46 + nameSize).toString('utf8')
    if(name === 'META-INF/plugin.xml') {
      const size = data.readUInt32LE(offset + 24), packed = data.readUInt32LE(offset + 20), method = data.readUInt16LE(offset + 10)
      const local = data.readUInt32LE(offset + 42)
      if(size > 128 * 1024 || packed > 128 * 1024 || local + 30 > data.length || data.readUInt32LE(local) !== 0x04034b50) throw new Error('Invalid plugin member')
      const start = local + 30 + data.readUInt16LE(local + 26) + data.readUInt16LE(local + 28)
      if(start + packed > data.length) throw new Error('Invalid plugin member bounds')
      const content = data.subarray(start, start + packed)
      const result = method === 0 ? content : method === 8 ? inflateRawSync(content, {maxOutputLength: 128 * 1024}) : null
      if(!result || result.length !== size) throw new Error('Invalid plugin content')
      return result.toString('utf8')
    }
    offset += 46 + nameSize + extra + comment
  }
  throw new Error('Plugin identity unavailable')
}

/** Factory seams are limited to read-only dependencies for isolated fixture verification. */
export function createEditorServiceStatus({fileSystem = fs, resolve = resolveApplicationExecutable, env = process.env} = {}) {
  const directories = root => fileSystem.readdirSync(root, {withFileTypes: true}).filter(item => item.isDirectory()).slice(0, 128)
  const json = (file, maximum) => JSON.parse(read(fileSystem, file, maximum).toString('utf8').replace(/^\uFEFF/, ''))

  async function installation(definition) {
    const result = {id: definition.id, installation: 'unknown', plugin: 'unknown', productVersion: '', pluginVersion: '', profile: 'unknown'}
    const executable = await resolve(definition.id, '', [], {shellSafe: false})
    if(!executable) return {result}
    result.installation = 'present'
    const app = definition.id === 'idea' ? path.dirname(path.dirname(executable)) : path.dirname(executable)
    try {
      if(definition.id === 'vscode') {
        const packages = [path.join(app, 'resources', 'app', 'package.json')]
        try {packages.push(...directories(app).filter(item => /^[a-f0-9]{10,64}$/i.test(item.name)).slice(0, 4)
          .map(item => path.join(app, item.name, 'resources', 'app', 'package.json')))} catch { /* Standard layout may still be readable. */ }
        for(const file of packages) try {result.productVersion = version(json(file).version); if(result.productVersion) break} catch { /* Product version is optional installation metadata. */ }
        let root, profile
        if(env.VSCODE_EXTENSIONS) {root = env.VSCODE_EXTENSIONS; profile = 'configured'}
        else if(fileSystem.existsSync(path.join(app, 'data'))) {root = path.join(app, 'data', 'extensions'); profile = 'portable'}
        else if(env.USERPROFILE) {root = path.join(env.USERPROFILE, '.vscode', 'extensions'); profile = 'default'}
        else return {result, executable}
        const registered = json(path.join(root, 'extensions.json')).filter(item => item.identifier?.id?.toLowerCase() === definition.plugin)
        for(const entry of registered.slice(0, 4)) {
          if(typeof entry.relativeLocation !== 'string' || path.basename(entry.relativeLocation) !== entry.relativeLocation) continue
          const manifest = json(path.join(root, entry.relativeLocation, 'package.json'))
          if(`${manifest.publisher}.${manifest.name}`.toLowerCase() !== definition.plugin || manifest.version !== entry.version) continue
          result.plugin = 'installed'; result.pluginVersion = version(manifest.version); result.profile = profile
          break
        }
        const profilesRoot = env.APPDATA && path.join(env.APPDATA, 'Code', 'User', 'profiles')
        if(profile === 'default' && profilesRoot && fileSystem.existsSync(profilesRoot) && directories(profilesRoot).length) result.profile = 'multiple'
      } else if(definition.id === 'idea') {
        const product = json(path.join(app, 'product-info.json'), 1024 * 1024)
        result.productVersion = version(product.version)
        if(!/^IntelliJIdea\d{4}\.\d+$/.test(product.dataDirectoryName || '')) return {result, executable}
        const profile = product.dataDirectoryName
        if(!env.APPDATA) return {result, executable}
        const root = path.join(env.APPDATA, 'JetBrains', profile, 'plugins', 'fast-idea-bridge', 'lib')
        for(const entry of fileSystem.readdirSync(root, {withFileTypes: true}).slice(0, 32)) {
          if(!entry.isFile() || !/^fast-idea-bridge-[\w.+-]+\.jar$/.test(entry.name) || /searchableOptions/.test(entry.name)) continue
          const xml = ideaPluginManifest(read(fileSystem, path.join(root, entry.name), 4 * 1024 * 1024))
          if(!/<id>\s*com\.mirror\.ideafocusbridge\s*<\/id>/.test(xml)) continue
          result.plugin = 'installed'; result.pluginVersion = version(/<version>\s*([^<]+)\s*<\/version>/.exec(xml)?.[1]); result.profile = profile
          break
        }
      } else {
        const major = /[\\/]Microsoft Visual Studio[\\/](\d+)[\\/]/i.exec(executable)?.[1]
        if(!major || !env.LOCALAPPDATA) return {result, executable}
        const root = path.join(env.LOCALAPPDATA, 'Microsoft', 'VisualStudio')
        const profiles = directories(root).filter(item => new RegExp(`^${major}\\.0_[a-zA-Z0-9]+$`).test(item.name))
        if(profiles.length > 1) result.profile = 'multiple'
        for(const profile of profiles.slice(0, 16)) {
          const extensions = path.join(root, profile.name, 'Extensions')
          for(const entry of directories(extensions)) {
            const file = path.join(extensions, entry.name, 'extension.vsixmanifest')
            if(!fileSystem.existsSync(file)) continue
            const xml = read(fileSystem, file).toString('utf8')
            const identity = /<Identity\s+[^>]*\bId\s*=\s*["']FastVisualStudioBridge\.27861355-A640-4497-911A-EA99B558E93F["'][^>]*>/i.exec(xml)?.[0]
            if(!identity) continue
            result.plugin = 'installed'; result.pluginVersion = version(/\bVersion\s*=\s*["']([^"']+)["']/i.exec(identity)?.[1]); result.profile = profiles.length === 1 ? profile.name : 'multiple'
          }
        }
      }
    } catch { /* A failed read or unsupported/custom profile is unknown, never proof of absence. */ }
    if(result.profile === 'multiple') result.plugin = 'unknown'
    return {result, executable}
  }

  let pending
  const collect = async facade => {
    const services = await Promise.all(definitions.map(async definition => {
      let evidence
      try {evidence = await installation(definition)} catch {evidence = {result: {id: definition.id, installation: 'unknown', plugin: 'unknown', productVersion: '', pluginVersion: '', profile: 'unknown'}}}
      const {result} = evidence
      const bridge = facade?.[definition.bridge]
      const family = definition.id === 'visualStudio' ? 'visualstudio' : definition.id
      // Connection status comes from the admitted live session, not a second OS lookup or command probe.
      const connected = [...(bridge?.clients?.values() || [])].some(client =>
        client.ws?.readyState === 1 && client.ws.bridgeAuthenticated === true && client.ws.bridgeClient === family)
      result.connection = connected ? 'connected' : 'disconnected'
      if(connected) {
        result.installation = 'present'
        result.plugin = 'installed'
      }
      return result
    }))
    return {protocol: 1, services}
  }
  return facade => pending || (pending = collect(facade).finally(() => {pending = undefined}))
}

export const readEditorServiceStatus = createEditorServiceStatus()
