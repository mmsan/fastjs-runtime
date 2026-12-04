'use strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const path = require('node:path')
const fs = require('node:fs')

const TOOLING_FILES = new Set([
  '.eslintrc.js',
  'config.js',
])

let cjsRequiredTargets

function addExistingModuleTarget(targets, basePath) {
  for(const candidate of [basePath, `${basePath}.js`, path.join(basePath, 'index.js')]) {
    if(fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      targets.add(path.resolve(candidate))
      return
    }
  }
}

function collectCjsRequiredTargets(rootPath) {
  const targets = new Set()
  const visit = directory => {
    for(const entry of fs.readdirSync(directory, {withFileTypes: true})) {
      if(['.git', 'node_modules', 'PaddleOCR-json', '.codemods'].includes(entry.name)) continue
      const filePath = path.join(directory, entry.name)
      if(entry.isDirectory()) {
        visit(filePath)
      } else if((entry.name.endsWith('.js') || entry.name.endsWith('.cjs')) &&
        path.resolve(filePath) !== path.join(rootPath, 'fast.js')) {
        const source = fs.readFileSync(filePath, 'utf8')
        for(const match of source.matchAll(/require\(\s*[\x22\x27]([^\x22\x27]+)[\x22\x27]\s*\)/g)) {
          const specifier = match[1]
          if(specifier.startsWith('./') || specifier.startsWith('../')) {
            addExistingModuleTarget(targets, path.resolve(path.dirname(filePath), specifier))
          } else if(specifier.startsWith('~/')) {
            addExistingModuleTarget(targets, path.resolve(rootPath, specifier.slice(2)))
          }
        }
      }
    }
  }
  visit(rootPath)
  return targets
}

function isModuleExports(node) {
  return node?.type === 'MemberExpression' && !node.computed &&
    node.object?.type === 'Identifier' && node.object.name === 'module' &&
    node.property?.type === 'Identifier' && node.property.name === 'exports'
}

function hasCjsOnlySyntax(root, j) {
  return root.find(j.CallExpression, {
    callee: {type: 'Identifier', name: 'require'},
  }).size() > 0 || root.find(j.MemberExpression, {
    object: {type: 'Identifier', name: 'exports'},
  }).size() > 0 || root.find(j.Identifier, {name: '__dirname'}).size() > 0 ||
    root.find(j.Identifier, {name: '__filename'}).size() > 0
}

const __moduleExports = function transform(fileInfo, api) {
  const j = api.jscodeshift
  const fileName = path.basename(fileInfo.path)
  if(TOOLING_FILES.has(fileName)) {
    api.stats('skip:tooling')
    return null
  }

  const root = j(fileInfo.source)
  if(hasCjsOnlySyntax(root, j)) {
    api.stats('skip:cjs-dependency')
    return null
  }

  cjsRequiredTargets = cjsRequiredTargets || collectCjsRequiredTargets(process.cwd())
  if(cjsRequiredTargets.has(path.resolve(fileInfo.path))) {
    api.stats('skip:cjs-consumer')
    return null
  }

  const assignments = root.find(j.AssignmentExpression, {operator: '='}).filter(p =>
    isModuleExports(p.node.left) && p.parent.node.type === 'ExpressionStatement')
  if(assignments.size() !== 1) {
    api.stats('skip:exports-count')
    return null
  }

  const assignment = assignments.at(0).get()
  const value = assignment.node.right
  if(value.type !== 'ObjectExpression' || !assignment.parent.parent.node?.body?.includes(assignment.parent.node)) {
    api.stats('skip:non-object-or-non-top-level')
    return null
  }

  const exportNames = new Set()
  const declarations = []
  const specifiers = []
  for(const property of value.properties) {
    if((property.type !== 'Property' && property.type !== 'ObjectProperty') ||
      property.computed || property.kind && property.kind !== 'init' || property.method ||
      property.key.type !== 'Identifier' || !/^[$A-Z_a-z][$\w]*$/.test(property.key.name) ||
      exportNames.has(property.key.name)) {
      api.stats('skip:unsupported-property')
      return null
    }

    const exported = property.key.name
    exportNames.add(exported)
    if(property.value.type === 'Identifier') {
      specifiers.push(j.exportSpecifier.from({
        local: property.value,
        exported: j.identifier(exported),
      }))
    } else {
      declarations.push(j.exportNamedDeclaration(
        j.variableDeclaration('const', [j.variableDeclarator(j.identifier(exported), property.value)]),
      ))
    }
  }

  const replacements = []
  if(specifiers.length) replacements.push(j.exportNamedDeclaration(null, specifiers))
  replacements.push(...declarations)
  if(!replacements.length) {
    api.stats('skip:empty-object')
    return null
  }

  assignment.parent.replace(...replacements)
  api.stats('converted')
  return root.toSource({quote: 'single', lineTerminator: '\r\n'})
};

export default __moduleExports;

module.exports.parser = 'babel'

export { __moduleExports as 'module.exports' };
