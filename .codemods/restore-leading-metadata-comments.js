'use strict';;
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

const childProcess = require('node:child_process');
const path = require('node:path');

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

const __moduleExports = function transform(fileInfo, api, options) {
  const base = options.base || 'esm-v1';
  const sourcePath = path.relative(process.cwd(), fileInfo.path)
    .replace(/\\/g, '/')
    .replace(/\.js$/, '.cjs');
  let previousSource;

  try {
    previousSource = childProcess.execFileSync('git', ['show', `${base}:${sourcePath}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return null;
  }

  const metadata = leadingComments(previousSource);
  if (!metadata.length) return null;

  const eol = fileInfo.source.includes('\r\n') ? '\r\n' : '\n';
  const expected = metadata.join(eol);
  const current = leadingComments(fileInfo.source).join(eol);
  if (current.startsWith(expected)) return null;

  const metadataPattern = new RegExp(metadata.map(escapeRegExp).join('\\r?\\n\\s*'), 'm');
  const withoutMovedMetadata = fileInfo.source.replace(metadataPattern, '').replace(/^\s+/, '');
  api.stats('restored');
  return `${expected}${eol}${eol}${withoutMovedMetadata}`;
};

export default __moduleExports;

export { __moduleExports as 'module.exports' };
