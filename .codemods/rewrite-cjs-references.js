'use strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const fs = require('node:fs')
const path = require('node:path')

function loadCjsFiles(mapPath) {
  return new Set(JSON.parse(fs.readFileSync(mapPath, 'utf8')).map(file => path.resolve(file)))
}

function resolveCjsTarget(cjsFiles, rootPath, sourcePath, specifier) {
  let basePath
  if(specifier.startsWith('./') || specifier.startsWith('../')) {
    basePath = path.resolve(path.dirname(sourcePath), specifier)
  } else if(specifier.startsWith('~/')) {
    basePath = path.resolve(rootPath, specifier.slice(2))
  } else {
    return null
  }

  for(const candidate of [basePath, `${basePath}.js`, path.join(basePath, 'index.js')]) {
    if(cjsFiles.has(candidate)) return candidate
  }
  return null
}

function cjsSpecifier(rootPath, sourcePath, specifier, targetPath) {
  if(specifier.endsWith('.js')) return `${specifier.slice(0, -3)}.cjs`
  if(specifier.startsWith('./') || specifier.startsWith('../')) {
    const relativeBase = path.resolve(path.dirname(sourcePath), specifier)
    if(targetPath === `${relativeBase}.js`) return `${specifier}.cjs`
    if(targetPath === path.join(relativeBase, 'index.js')) {
      return `${specifier.replace(/\/$/, '')}/index.cjs`;
    }
  }
  if(specifier.startsWith('~/')) {
    const aliasBase = path.resolve(rootPath, specifier.slice(2))
    if(targetPath === `${aliasBase}.js`) return `${specifier}.cjs`
    if(targetPath === path.join(aliasBase, 'index.js')) return `${specifier.replace(/\/$/, '')}/index.cjs`;
  }
  return null
}

const __moduleExports = function transform(fileInfo, api, options) {
  if(!options.cjsMap) throw new Error('Missing --cjsMap')

  const j = api.jscodeshift
  const rootPath = process.cwd()
  const cjsFiles = loadCjsFiles(options.cjsMap)
  const sourcePath = path.resolve(fileInfo.path)
  const root = j(fileInfo.source)
  let changed = false

  root.find(j.CallExpression, {
    callee: {type: 'Identifier', name: 'require'},
  }).forEach(p => {
    const [argument] = p.node.arguments
    if(!argument || (argument.type !== 'Literal' && argument.type !== 'StringLiteral')) return

    const targetPath = resolveCjsTarget(cjsFiles, rootPath, sourcePath, argument.value)
    if(!targetPath) return

    const replacement = cjsSpecifier(rootPath, sourcePath, argument.value, targetPath)
    if(!replacement || replacement === argument.value) return

    argument.value = replacement
    if(Object.hasOwn(argument, 'raw')) argument.raw = JSON.stringify(replacement)
    changed = true
  })

  return changed ? root.toSource({quote: 'single', lineTerminator: '\r\n'}) : null
};

export default __moduleExports;

module.exports.parser = 'babel'

export { __moduleExports as 'module.exports' };
