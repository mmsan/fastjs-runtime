import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { parse } = require('@babel/parser');
const root = process.cwd();
const ignoredDirectories = new Set(['.git', 'node_modules', 'PaddleOCR-json']);

function files(directory) {
  const result = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (ignoredDirectories.has(entry.name)) continue;
    const filePath = path.join(directory, entry.name);
    if (entry.isDirectory()) result.push(...files(filePath));
    else if (entry.name.endsWith('.cjs')) result.push(filePath);
  }
  return result;
}

function walk(node, ancestors, visit) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) walk(item, ancestors, visit);
    return;
  }
  if (!node.type) return;
  visit(node, ancestors);
  const nextAncestors = [...ancestors, node];
  for (const value of Object.values(node)) {
    if (value && typeof value === 'object' && value.type !== 'CommentLine' && value.type !== 'CommentBlock') {
      walk(value, nextAncestors, visit);
    }
  }
}

function isInsideFunction(ancestors) {
  return ancestors.some(node => /Function(?:Declaration|Expression)$/.test(node.type) ||
    node.type === 'ArrowFunctionExpression');
}

function isModuleExports(node) {
  return node?.type === 'MemberExpression' && !node.computed &&
    node.object?.type === 'Identifier' && node.object.name === 'module' &&
    node.property?.type === 'Identifier' && node.property.name === 'exports';
}

const result = {
  total: 0,
  parseErrors: [],
  topLevelReturns: [],
  pathVariables: [],
  nonLiteralRequires: [],
  localRequiresOutsideAsync: [],
  moduleExportsNonObject: [],
  exportsAssignments: [],
  esmSyntaxInCjs: [],
};

for (const filePath of files(root)) {
  result.total++;
  const relativePath = path.relative(root, filePath).replace(/\\/g, '/');
  let ast;
  try {
    ast = parse(fs.readFileSync(filePath, 'utf8'), {
      sourceType: 'unambiguous',
      allowReturnOutsideFunction: true,
      plugins: ['jsx', 'classProperties', 'optionalChaining', 'dynamicImport'],
    });
  } catch (error) {
    result.parseErrors.push(`${relativePath}: ${error.message}`);
    continue;
  }

  walk(ast, [], (node, ancestors) => {
    if (node.type === 'ReturnStatement' && !isInsideFunction(ancestors)) {
      result.topLevelReturns.push(relativePath);
    }
    if (node.type === 'Identifier' && (node.name === '__dirname' || node.name === '__filename')) {
      result.pathVariables.push(relativePath);
    }
    if (node.type === 'ImportDeclaration' || node.type.startsWith('Export')) {
      result.esmSyntaxInCjs.push(relativePath);
    }
    if (node.type === 'AssignmentExpression' && isModuleExports(node.left) &&
      node.right.type !== 'ObjectExpression') {
      result.moduleExportsNonObject.push(relativePath);
    }
    if (node.type === 'AssignmentExpression' && node.left?.type === 'MemberExpression' &&
      node.left.object?.type === 'Identifier' && node.left.object.name === 'exports') {
      result.exportsAssignments.push(relativePath);
    }
    if (node.type !== 'CallExpression' || node.callee?.type !== 'Identifier' || node.callee.name !== 'require') return;
    const argument = node.arguments[0];
    if (argument?.type !== 'StringLiteral' && argument?.type !== 'Literal') {
      result.nonLiteralRequires.push(relativePath);
      return;
    }
    if (!argument.value.startsWith('./') && !argument.value.startsWith('../')) return;
    const nearestFunction = [...ancestors].reverse().find(item =>
      /Function(?:Declaration|Expression)$/.test(item.type) || item.type === 'ArrowFunctionExpression');
    if (!nearestFunction?.async) result.localRequiresOutsideAsync.push(relativePath);
  });
}

for (const [key, value] of Object.entries(result)) {
  if (Array.isArray(value)) result[key] = [...new Set(value)].sort();
}
console.log(JSON.stringify(result, null, 2));
