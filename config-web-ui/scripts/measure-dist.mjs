import { readdir, readFile, writeFile } from 'node:fs/promises'
import { resolve, relative } from 'node:path'
import { gzipSync } from 'node:zlib'
const root = resolve(process.argv[2] ?? 'dist')
async function visit(directory) { const result = []; for (const entry of await readdir(directory, { withFileTypes: true })) { const path = resolve(directory, entry.name); if (entry.isDirectory()) result.push(...await visit(path)); else { const data = await readFile(path); result.push({ file: relative(root, path), bytes: data.byteLength, gzipBytes: gzipSync(data, { level: 9 }).byteLength }) } } return result }
const files = (await visit(root)).filter(file => file.file !== 'size-report.json')
const report = { measuredAt: new Date().toISOString(), method: 'Actual emitted file bytes; individual gzip level 9; includes HTML, JS, CSS. No sourcemaps.', files, totalBytes: files.reduce((total, file) => total + file.bytes, 0), totalGzipBytes: files.reduce((total, file) => total + file.gzipBytes, 0) }
await writeFile(resolve(root, 'size-report.json'), JSON.stringify(report, null, 2) + '\n')
console.log(JSON.stringify(report, null, 2))
