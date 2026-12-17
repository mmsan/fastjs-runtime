import assert from 'node:assert/strict'
import test from 'node:test'
import {emptyWindow, updateWindowHistory} from '../utils/window-history.js'

test('first focus and empty reconnect allow direct previous-window reads', () => {
  const state = {currentWindow: emptyWindow(), lastWindow: {}}
  const cmd = {hwnd: '1', process: 'cmd'}
  updateWindowHistory(state, {...cmd})
  assert.deepEqual(state.currentWindow.lastFocusContent, {})
  assert.equal(state.lastWindow.process, undefined)
  updateWindowHistory(state, {hwnd: '2', process: 'Weixin'})
  updateWindowHistory(state, {...cmd, skipFocusCommands: true, lastFocusContent: null})
  assert.deepEqual(state.lastWindow, {})
  assert.equal(state.currentWindow.lastFocusContent, state.lastWindow)
})

test('distinct windows advance history while title changes preserve it', () => {
  const state = {currentWindow: emptyWindow(), lastWindow: {}}
  const chat = {hwnd: '2', process: 'Weixin'}
  updateWindowHistory(state, chat)
  updateWindowHistory(state, {hwnd: '1', process: 'cmd'})
  updateWindowHistory(state, {hwnd: '1', process: 'cmd', title: 'SSH'})
  assert.equal(state.lastWindow, chat)
  assert.equal(state.lastWindow.lastFocusContent, undefined)
  updateWindowHistory(state, {hwnd: '3', process: 'cmd', skipFocusCommands: true, lastFocusContent: chat})
  assert.equal(state.currentWindow.lastFocusContent, chat)
})
