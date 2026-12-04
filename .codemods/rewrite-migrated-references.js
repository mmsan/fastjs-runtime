import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const recast = require('recast');
const babelParser = require('recast/parsers/babel');

const root = process.cwd();
const dryRun = process.argv.includes('--dry');
const ignoredDirectories = new Set(['.git', 'node_modules', 'PaddleOCR-json']);

function sourceFiles(directory) {
  const result = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (ignoredDirectories.has(entry.name)) continue;
    const filePath = path.join(directory, entry.name);
    if (entry.isDirectory()) result.push(...sourceFiles(filePath));
    else if (/\.(?:cjs|mjs|js)$/.test(entry.name)) result.push(filePath);
  }
  return result;
}

function migratedModules(directory) {
  const result = new Map();
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (ignoredDirectories.has(entry.name)) continue;
    const filePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      for (const [oldPath, newPath] of migratedModules(filePath)) result.set(oldPath, newPath);
    } else if (entry.name.endsWith('.cjs')) {
      const newPath = `${filePath.slice(0, -3)}js`;
      if (fs.existsSync(newPath)) result.set(path.resolve(filePath), path.resolve(newPath));
    }
  }
  return result;
}

function replacementFor(specifier, sourcePath, moduleMap, basenames) {
  if (typeof specifier !== 'string' || !specifier.endsWith('.cjs')) return null;
  if (specifier.startsWith('./') || specifier.startsWith('../')) {
    const oldPath = path.resolve(path.dirname(sourcePath), specifier);
    const newPath = moduleMap.get(oldPath);
    if (!newPath) return null;
    return `${specifier.slice(0, -3)}js`;
  }
  if (specifier.startsWith('~/')) {
    const oldPath = path.resolve(root, specifier.slice(2));
    if (!moduleMap.has(oldPath)) return null;
    return `${specifier.slice(0, -3)}js`;
  }
  if (basenames.has(specifier)) return `${specifier.slice(0, -3)}js`;
  return null;
}

const moduleMap = migratedModules(root);
const basenames = new Set();
const ambiguousBasenames = new Set();
for (const oldPath of moduleMap.keys()) {
  const basename = path.basename(oldPath);
  if (basenames.has(basename)) ambiguousBasenames.add(basename);
  else basenames.add(basename);
}
for (const basename of ambiguousBasenames) basenames.delete(basename);

let updatedFiles = 0;
let updatedSpecifiers = 0;
for (const filePath of sourceFiles(root)) {
  const source = fs.readFileSync(filePath, 'utf8');
  const ast = recast.parse(source, { parser: babelParser });
  let changed = false;
  recast.visit(ast, {
    visitLiteral(pathNode) {
      const replacement = replacementFor(pathNode.node.value, filePath, moduleMap, basenames);
      if (replacement) {
        pathNode.node.value = replacement;
        if (pathNode.node.extra) {
          pathNode.node.extra.rawValue = replacement;
          pathNode.node.extra.raw = JSON.stringify(replacement);
        }
        changed = true;
        updatedSpecifiers++;
      }
      this.traverse(pathNode);
    },
    visitStringLiteral(pathNode) {
      const replacement = replacementFor(pathNode.node.value, filePath, moduleMap, basenames);
      if (replacement) {
        pathNode.node.value = replacement;
        if (pathNode.node.extra) {
          pathNode.node.extra.rawValue = replacement;
          pathNode.node.extra.raw = JSON.stringify(replacement);
        }
        changed = true;
        updatedSpecifiers++;
      }
      this.traverse(pathNode);
    },
  });
  if (!changed) continue;
  updatedFiles++;
  if (!dryRun) fs.writeFileSync(filePath, recast.print(ast, { quote: 'single' }).code, 'utf8');
}

console.log(JSON.stringify({
  dryRun,
  migratedModules: moduleMap.size,
  updatedFiles,
  updatedSpecifiers,
}, null, 2));
