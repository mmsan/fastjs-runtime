import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const recast = require('recast');
const types = require('ast-types');
const { namedTypes: n, builders: b } = types;
const babelParser = require('recast/parsers/babel');

const root = process.cwd();
const dryRun = process.argv.includes('--dry');
const includeTooling = process.argv.includes('--include-tooling');
const summaryOnly = process.argv.includes('--summary');
const overwrite = process.argv.includes('--overwrite');
const onlyPaths = new Set(process.argv.filter(argument => argument.startsWith('--only='))
  .map(argument => argument.slice('--only='.length).replace(/\\/g, '/')));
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

function leadingComments(source) {
  const comments = [];
  let inBlockComment = false;
  for (const rawLine of source.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (inBlockComment) {
      comments.push(rawLine);
      if (line.includes('*/')) inBlockComment = false;
      continue;
    }
    if (line.startsWith('//')) {
      comments.push(rawLine);
      continue;
    }
    if (line.startsWith('/*')) {
      comments.push(rawLine);
      if (!line.includes('*/')) inBlockComment = true;
      continue;
    }
    break;
  }
  return comments;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function restoreLeadingComments(source, output) {
  const metadata = leadingComments(source);
  if (!metadata.length) return output;
  const eol = output.includes('\r\n') ? '\r\n' : '\n';
  const header = metadata.join(eol);
  if (output.startsWith(header)) return output;
  const pattern = new RegExp(metadata.map(escapeRegExp).join('\\r?\\n\\s*'), 'm');
  return `${header}${eol}${eol}${output.replace(pattern, '').replace(/^\s+/, '')}`;
}

function isModuleExports(node) {
  return n.MemberExpression.check(node) && !node.computed &&
    node.object?.type === 'Identifier' && node.object.name === 'module' &&
    node.property?.type === 'Identifier' && node.property.name === 'exports';
}

function containsTopLevelReturn(program) {
  let found = false;
  recast.visit(program, {
    visitReturnStatement(path) {
      let parent = path.parent;
      while (parent && !n.Program.check(parent.node)) {
        if (n.FunctionDeclaration.check(parent.node) || n.FunctionExpression.check(parent.node) ||
          n.ArrowFunctionExpression.check(parent.node) ||
          ['ObjectMethod', 'ClassMethod', 'ClassPrivateMethod'].includes(parent.node.type)) return false;
        parent = parent.parent;
      }
      found = true;
      return false;
    },
  });
  return found;
}

function collectIdentifiers(program) {
  const names = new Set();
  recast.visit(program, {
    visitIdentifier(path) {
      names.add(path.node.name);
      this.traverse(path);
    },
  });
  return names;
}

function nextIdentifier(names, prefix) {
  let index = 0;
  let name = prefix;
  while (names.has(name)) name = `${prefix}${++index}`;
  names.add(name);
  return name;
}

function hasRequire(program) {
  let found = false;
  recast.visit(program, {
    visitCallExpression(path) {
      if (n.Identifier.check(path.node.callee, { name: 'require' })) found = true;
      this.traverse(path);
    },
  });
  return found;
}

function hasRequireBinding(program) {
  return program.body.some(statement => {
    if (n.FunctionDeclaration.check(statement) || n.ClassDeclaration.check(statement)) {
      return statement.id?.name === 'require';
    }
    if (!n.VariableDeclaration.check(statement)) return false;
    return statement.declarations.some(declaration =>
      declaration.id?.type === 'Identifier' && declaration.id.name === 'require');
  });
}

function hasPathVariable(program) {
  const result = { filename: false, dirname: false };
  recast.visit(program, {
    visitIdentifier(path) {
      if (path.node.name === '__filename') result.filename = true;
      if (path.node.name === '__dirname') result.dirname = true;
      this.traverse(path);
    },
  });
  return result;
}

function createImports(program, names) {
  const imports = [];
  if (hasRequire(program)) {
    imports.push(b.importDeclaration([
      b.importSpecifier(b.identifier('createRequire')),
    ], b.stringLiteral('node:module')));
    imports.push(b.variableDeclaration('const', [
      b.variableDeclarator(b.identifier('require'), b.callExpression(
        b.identifier('createRequire'), [b.memberExpression(b.metaProperty(b.identifier('import'), b.identifier('meta')),
          b.identifier('url'))],
      )),
    ]));
  }

  const pathVariables = hasPathVariable(program);
  if (pathVariables.filename || pathVariables.dirname) {
    const filenameHelper = nextIdentifier(names, '__fileURLToPath');
    const dirnameHelper = nextIdentifier(names, '__pathDirname');
    imports.push(b.importDeclaration([
      b.importSpecifier(b.identifier('fileURLToPath'), b.identifier(filenameHelper)),
    ], b.stringLiteral('node:url')));
    imports.push(b.importDeclaration([
      b.importSpecifier(b.identifier('dirname'), b.identifier(dirnameHelper)),
    ], b.stringLiteral('node:path')));
    imports.push(b.variableDeclaration('const', [
      b.variableDeclarator(b.identifier('__filename'), b.callExpression(b.identifier(filenameHelper), [
        b.memberExpression(b.metaProperty(b.identifier('import'), b.identifier('meta')), b.identifier('url')),
      ])),
    ]));
    imports.push(b.variableDeclaration('const', [
      b.variableDeclarator(b.identifier('__dirname'), b.callExpression(b.identifier(dirnameHelper), [
        b.identifier('__filename'),
      ])),
    ]));
  }
  return imports;
}

function moduleExportsStatement(statement) {
  if (!n.ExpressionStatement.check(statement) || !n.AssignmentExpression.check(statement.expression) ||
    statement.expression.operator !== '=' || !isModuleExports(statement.expression.left)) return null;
  return statement.expression.right;
}

function supportedProperties(objectExpression) {
  const properties = [];
  for (const property of objectExpression.properties) {
    const isProperty = n.Property.check(property) || property.type === 'ObjectProperty';
    const isMethod = property.type === 'ObjectMethod';
    if (!(isProperty || isMethod) || property.computed || (isProperty && property.method) ||
      (isProperty && property.kind && property.kind !== 'init') ||
      (isMethod && property.kind && property.kind !== 'method') || !n.Identifier.check(property.key)) return null;
    properties.push(property);
  }
  return properties;
}

function exportStatements(value, names) {
  const exportsName = b.identifier(nextIdentifier(names, '__moduleExports'));
  const statements = [
    b.variableDeclaration('const', [b.variableDeclarator(exportsName, value)]),
    b.exportDefaultDeclaration(exportsName),
  ];
  if (!n.ObjectExpression.check(value)) {
    return { statements, namedExportCount: 0, moduleExportsName: exportsName.name };
  }

  const properties = supportedProperties(value);
  if (!properties) return { statements, namedExportCount: 0, moduleExportsName: exportsName.name };
  const exportedNames = new Set();
  for (const property of properties) {
    if (property.key.name === 'default' || exportedNames.has(property.key.name)) continue;
    exportedNames.add(property.key.name);
    const local = b.identifier(nextIdentifier(names, `__export_${property.key.name}`));
    statements.push(b.variableDeclaration('const', [
      b.variableDeclarator(local, b.memberExpression(exportsName, b.identifier(property.key.name))),
    ]));
    statements.push(b.exportNamedDeclaration(null, [
      b.exportSpecifier.from({ local, exported: b.identifier(property.key.name) }),
    ]));
  }
  return { statements, namedExportCount: properties.length, moduleExportsName: exportsName.name };
}

function transform(filePath) {
  const relativePath = path.relative(root, filePath).replace(/\\/g, '/');
  if (!includeTooling && relativePath.startsWith('.codemods/')) return { status: 'skip:tooling' };
  const source = fs.readFileSync(filePath, 'utf8');
  const ast = recast.parse(source, { parser: babelParser });
  const program = ast.program;
  if (containsTopLevelReturn(program)) return { status: 'skip:top-level-return' };
  const assignments = program.body.map(moduleExportsStatement).filter(Boolean);
  if (assignments.length > 1) return { status: 'skip:exports' };

  const names = collectIdentifiers(program);
  if (hasRequireBinding(program)) return { status: 'skip:require-binding' };
  const value = assignments[0];
  const replacement = value && exportStatements(value, names);
  if (replacement) {
    const exportIndex = program.body.findIndex(statement => moduleExportsStatement(statement));
    program.body.splice(exportIndex, 1, ...replacement.statements);
  } else {
    program.body.push(b.exportNamedDeclaration(null, []));
  }
  program.body.unshift(...createImports(program, names));

  const destination = `${filePath.slice(0, -3)}js`;
  if (fs.existsSync(destination) && !overwrite) return { status: 'skip:destination-exists' };
  if (!dryRun) {
    const eol = source.includes('\r\n') ? '\r\n' : '\n';
    const output = recast.print(ast, { quote: 'single', lineTerminator: eol }).code;
    const withInterop = replacement ? `${output.replace(/\s*$/, '')}${eol}${eol}export { ${replacement.moduleExportsName} as 'module.exports' };${eol}` : output;
    fs.writeFileSync(destination, restoreLeadingComments(source, withInterop), 'utf8');
  }
  return { status: 'converted', destination, namedExportCount: replacement?.namedExportCount || 0 };
}

const summary = {};
const converted = [];
const skipped = {};
for (const filePath of files(root)) {
  const relativePath = path.relative(root, filePath).replace(/\\/g, '/');
  if (onlyPaths.size && !onlyPaths.has(relativePath)) continue;
  try {
    const result = transform(filePath);
    summary[result.status] = (summary[result.status] || 0) + 1;
    if (result.status === 'converted') converted.push(path.relative(root, filePath).replace(/\\/g, '/'));
    else (skipped[result.status] ||= []).push(relativePath);
  } catch (error) {
    summary['error'] = (summary.error || 0) + 1;
    console.error(`${path.relative(root, filePath)}: ${error.message}`);
  }
}
console.log(JSON.stringify({
  dryRun,
  summary,
  convertedCount: converted.length,
  ...(summaryOnly ? {} : { converted, skipped }),
}, null, 2));
