'use strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const path = require('node:path')

function relativeSpecifier(sourcePath, targetPath) {
  let result = path.relative(path.dirname(sourcePath), targetPath).replace(/\\/g, '/')
  if(!result.startsWith('.')) result = `./${result}`
  return result
}

const __moduleExports = function transform(fileInfo, api) {
  const j = api.jscodeshift
  const root = j(fileInfo.source)
  let changed = false

  root.find(j.CallExpression, {
    callee: {type: 'Identifier', name: 'require'},
  }).forEach(p => {
    const [argument] = p.node.arguments
    if(!argument || (argument.type !== 'Literal' && argument.type !== 'StringLiteral') ||
      !argument.value.startsWith('~/')) return

    const targetPath = path.resolve(process.cwd(), argument.value.slice(2))
    const replacement = relativeSpecifier(path.resolve(fileInfo.path), targetPath)
    argument.value = replacement
    if(Object.hasOwn(argument, 'raw')) argument.raw = JSON.stringify(replacement)
    changed = true
  })

  return changed ? root.toSource({quote: 'single', lineTerminator: '\r\n'}) : null
};

export default __moduleExports;

module.exports.parser = 'babel'

export { __moduleExports as 'module.exports' };
