/** Translation-key changes are review requests, not proof of equivalent meaning. */
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {syncAll, syncRoot, extract} from '../node-init/i18n-sync.js'

function fixture(t, relative, before, yaml) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'fast-i18n-key-preservation-'))
  t.after(() => fs.rmSync(root, {recursive: true, force: true}))
  const source = path.join(root, relative)
  const resource = source.replace(/\.js$/, '.i18n.yml')
  fs.mkdirSync(path.dirname(source), {recursive: true})
  fs.writeFileSync(source, before)
  fs.writeFileSync(resource, yaml)
  syncRoot(root)
  return {root, source, resource}
}

test('one removed text and one unrelated new text never move a translation', t => {
  const yaml = '# retain comments and bytes\ntext:\n  Old meaning: {zh-CN: 原有含义}\n'
  const {root, source, resource} = fixture(t, 'example.js', "f.t('Old meaning')", yaml)
  fs.writeFileSync(source, "f.t('Completely different meaning')")
  syncRoot(root, [source])
  assert.equal(fs.readFileSync(resource, 'utf8'), yaml)
  syncRoot(root, [resource])
  assert.equal(fs.readFileSync(resource, 'utf8'), yaml)
})

test('one removed command ID and one unrelated new ID never move a translation', t => {
  const before = '/// Old action\n// @i18n oldId\n'
  const after = '/// Different action\n// @i18n newId\n'
  assert.deepEqual([...extract(before).cmd], ['oldId'])
  assert.deepEqual([...extract(after).cmd], ['newId'])
  const yaml = 'cmd:\n  oldId: {zh-CN: 原有命令}\n'
  const {root, source, resource} = fixture(t, 'cmd/example.js', before, yaml)
  fs.writeFileSync(source, after)
  syncRoot(root, [source])
  assert.equal(fs.readFileSync(resource, 'utf8'), yaml)
})

test('existing new translations and removed translations are both retained', t => {
  const yaml = 'text:\n  Before: {zh-CN: 原文}\n  After: {zh-CN: 新文}\n'
  const {root, source, resource} = fixture(t, 'example.js', "f.t('Before')", yaml)
  fs.writeFileSync(source, "f.t('After')")
  syncRoot(root, [source])
  assert.equal(fs.readFileSync(resource, 'utf8'), yaml)
})

test('source deletion never deletes the companion or its translations', t => {
  const yaml = 'text:\n  Before: {zh-CN: 保留}\n'
  const {root, source, resource} = fixture(t, 'example.js', "f.t('Before')", yaml)
  fs.unlinkSync(source)
  syncRoot(root, [source])
  assert.equal(fs.readFileSync(resource, 'utf8'), yaml)
})

test('configuration title translations are recognized without hiding unrelated keys', t => {
  const previous = globalThis.f
  t.after(() => {
    if(previous === undefined) delete globalThis.f
    else globalThis.f = previous
  })
  const messages = []
  globalThis.f = {error: message => messages.push(message)}
  const yaml = 'defaultLocale: zh-CN\ncmd:\n  J: {en: J sequences}\n'
  const {root, resource} = fixture(t, 'node-init/series.js', '// @title J 键枚举切换\n', yaml)
  syncAll([])
  assert.equal(messages.some(message => message.includes(root)), false)
  fs.writeFileSync(resource, yaml + '  Unused: {en: Unused}\n')
  syncRoot(root, [resource])
  syncAll([])
  assert.ok(messages.some(message => message.includes(root) && message.includes(': Unused')))
})
