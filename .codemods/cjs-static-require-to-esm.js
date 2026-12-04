'use strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const fs = require('node:fs')
const path = require('node:path')

const TOOLING_FILES = new Set(['.eslintrc.js', 'config.js'])
const MANUAL_PREFIXES = [
  'utils/',
  'watch/',
  'proto/',
  'input/0-0/',
  'input/code/lang/',
]
const MANUAL_FILES = new Set([
  'in/code/base/if.cjs',
  'in/code/base/regexp.cjs',
  'in/0-project/2-lodash.cjs',
  'clipboard-cmd/text/1-json-yml.cjs',
  'cmd/idea.cjs',
  'cmd/email.cjs',
  'request/ctrl+shift+a.cjs',
  'request/ctrl+shift+c.cjs',
])

let cjsRequiredTargets

function normalizedRelativePath(filePath, rootPath) {
  return path.relative(rootPath, filePath).replace(/\\/g, '/');
}

function isManualModule(filePath, rootPath) {
  const relativePath = normalizedRelativePath(filePath, rootPath)
  return MANUAL_FILES.has(relativePath) || MANUAL_PREFIXES.some(prefix =>
    relativePath.startsWith(prefix))
}

function addExistingModuleTarget(targets, basePath) {
  for(const candidate of [
    basePath,
    `${basePath}.js`,
    `${basePath}.cjs`,
    path.join(basePath, 'index.js'),
    path.join(basePath, 'index.cjs'),
  ]) {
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
      } else if(entry.name.endsWith('.cjs') && path.resolve(filePath) !== path.join(rootPath, 'fast.js')) {
        const source = fs.readFileSync(filePath, 'utf8')
        for(const match of source.matchAll(/require\(\s*[\x22\x27]([^\x22\x27]+)[\x22\x27]\s*\)/g)) {
          const specifier = match[1]
          if(specifier.startsWith('./') || specifier.startsWith('../')) {
            addExistingModuleTarget(targets, path.resolve(path.dirname(filePath), specifier))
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

function getStaticRequireSpecifier(node) {
  if(node?.type !== 'CallExpression' || node.callee?.type !== 'Identifier' ||
    node.callee.name !== 'require' || node.arguments.length !== 1) return null
  const argument = node.arguments[0]
  if(argument.type !== 'Literal' && argument.type !== 'StringLiteral') return null
  if(argument.value.endsWith('.json') || argument.value.endsWith('.mjs')) return null
  return argument.value
}

function isTopLevelStatement(pathNode) {
  return pathNode.parent?.node?.type === 'Program'
}

function hasTopLevelReturn(root, j) {
  return root.find(j.ReturnStatement).filter(p => {
    let current = p.parent
    while(current?.node?.type !== 'Program') {
      if(/Function(?:Expression|Declaration)$/.test(current?.node?.type || '') ||
        current?.node?.type === 'ArrowFunctionExpression') return false
      current = current.parent
    }
    return true
  }).size() > 0;
}

function collectIdentifierNames(root, j) {
  const names = new Set()
  root.find(j.Identifier).forEach(p => names.add(p.node.name))
  return names
}

function nextModuleIdentifier(names) {
  let index = 0
  while(names.has(`__cjsModule${index}`)) index++
  const name = `__cjsModule${index}`
  names.add(name)
  return name
}

function makeExportDeclarations(value, j, topLevelBindings) {
  if(value.type !== 'ObjectExpression' || !value.properties.length) return null

  const exportNames = new Set()
  const declarations = []
  const specifiers = []
  for(const property of value.properties) {
    if((property.type !== 'Property' && property.type !== 'ObjectProperty') ||
      property.computed || property.kind && property.kind !== 'init' || property.method ||
      property.key.type !== 'Identifier' || !/^[$A-Z_a-z][$\w]*$/.test(property.key.name) ||
      exportNames.has(property.key.name)) return null

    const exported = property.key.name
    exportNames.add(exported)
    if(property.value.type === 'Identifier') {
      specifiers.push(j.exportSpecifier.from({
        local: property.value,
        exported: j.identifier(exported),
      }))
    } else {
      if(topLevelBindings.has(exported)) return null
      declarations.push(j.exportNamedDeclaration(
        j.variableDeclaration('const', [j.variableDeclarator(j.identifier(exported), property.value)]),
      ))
    }
  }

  const replacements = []
  if(specifiers.length) replacements.push(j.exportNamedDeclaration(null, specifiers))
  replacements.push(...declarations)
  return replacements
}

function collectTopLevelBindings(root, j) {
  const bindings = new Set()
  root.find(j.FunctionDeclaration).forEach(p => {
    if(isTopLevelStatement(p) && p.node.id) bindings.add(p.node.id.name)
  })
  root.find(j.ClassDeclaration).forEach(p => {
    if(isTopLevelStatement(p) && p.node.id) bindings.add(p.node.id.name)
  })
  root.find(j.VariableDeclaration).forEach(p => {
    if(!isTopLevelStatement(p)) return
    for(const declaration of p.node.declarations) {
      if(declaration.id.type === 'Identifier') bindings.add(declaration.id.name)
    }
  })
  return bindings
}

const __moduleExports = function transform(fileInfo, api, options = {}) {
  const j = api.jscodeshift
  const rootPath = process.cwd()
  const filePath = path.resolve(fileInfo.path)
  const fileName = path.basename(filePath)
  if(TOOLING_FILES.has(fileName) || isManualModule(filePath, rootPath)) {
    api.stats('skip:manual-boundary')
    return null
  }

  const root = j(fileInfo.source)
  if(root.find(j.ImportDeclaration).size() || hasTopLevelReturn(root, j) ||
    root.find(j.Identifier, {name: '__dirname'}).size() ||
    root.find(j.Identifier, {name: '__filename'}).size() ||
    root.find(j.MemberExpression, {object: {type: 'Identifier', name: 'exports'}}).size()) {
    api.stats('skip:cjs-runtime')
    return null
  }

  if(!options.ignoreCjsConsumers) {
    cjsRequiredTargets = cjsRequiredTargets || collectCjsRequiredTargets(rootPath)
    if(cjsRequiredTargets.has(filePath)) {
      api.stats('skip:cjs-consumer')
      return null
    }
  }

  const assignments = root.find(j.AssignmentExpression, {operator: '='}).filter(p =>
    isModuleExports(p.node.left) && p.parent.node.type === 'ExpressionStatement' &&
    isTopLevelStatement(p.parent))
  if(assignments.size() !== 1) {
    api.stats('skip:exports')
    return null
  }

  const exportsPath = assignments.at(0).get()
  const exportDeclarations = makeExportDeclarations(
    exportsPath.node.right, j, collectTopLevelBindings(root, j))
  if(!exportDeclarations) {
    api.stats('skip:export-shape')
    return null
  }

  const requireDeclarations = []
  let unsupportedRequire = false
  root.find(j.CallExpression, {callee: {type: 'Identifier', name: 'require'}}).forEach(p => {
    const specifier = getStaticRequireSpecifier(p.node)
    const declarationPath = p.parent
    const variablePath = declarationPath.parent
    if(!specifier || declarationPath.node.type !== 'VariableDeclarator' ||
      variablePath.node.type !== 'VariableDeclaration' || variablePath.node.kind !== 'const' ||
      variablePath.node.declarations.length !== 1 || !isTopLevelStatement(variablePath)) {
      unsupportedRequire = true
      return
    }
    requireDeclarations.push({specifier, declarationPath, variablePath})
  })
  if(unsupportedRequire) {
    api.stats('skip:require-shape')
    return null
  }

  const usedNames = collectIdentifierNames(root, j)
  const imports = []
  for(const {specifier, declarationPath, variablePath} of requireDeclarations) {
    const binding = declarationPath.node.id
    if(binding.type === 'Identifier') {
      imports.push(j.importDeclaration([
        j.importDefaultSpecifier(j.identifier(binding.name)),
      ], j.literal(specifier)))
      variablePath.prune()
      continue
    }
    if(binding.type !== 'ObjectPattern') {
      api.stats('skip:require-binding')
      return null
    }
    const moduleIdentifier = j.identifier(nextModuleIdentifier(usedNames))
    imports.push(j.importDeclaration([
      j.importDefaultSpecifier(moduleIdentifier),
    ], j.literal(specifier)))
    declarationPath.node.init = moduleIdentifier
  }

  exportsPath.parent.replace(...exportDeclarations)
  root.get().node.program.body.unshift(...imports)
  api.stats('converted')
  return root.toSource({quote: 'single', lineTerminator: '\r\n'})
};

export default __moduleExports;

module.exports.parser = 'babel'

export { __moduleExports as 'module.exports' };
