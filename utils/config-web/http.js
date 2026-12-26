/**
 * Local configuration HTTP boundary, mounted BEFORE every shared body parser/router.
 * No listener is created here. Authentication is bound to an exact browser origin.
 * Cookie Path is routing only: other applications on the same origin must be trusted.
 * The host delivers one-use tickets in a cleared bootstrap fragment, never URL queries or logs.
 */
import {EventEmitter} from 'node:events'
import {randomBytes, createHash, timingSafeEqual} from 'node:crypto'
import {constants} from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import {isIP} from 'node:net'
import {PassThrough} from 'node:stream'
import {ConfigError} from './errors.js'
import {normalizeHostLocale, supportedLocales} from './locale.js'
import {isFileViewReference} from './unidentified.js'

const COOKIE = 'fastgoto_config_session'
const DEVICE_COOKIE = 'fastgoto_api_device_session'
const ITEMS_COOKIE = 'fastgoto_items_session'
const ITEMS_LIMIT = 160 * 1024
const ITEM_REJECTIONS = new Set(['DEVICE_OFFLINE', 'DEVICE_UNAVAILABLE', 'INVALID_ITEM', 'INVALID_QUANTITY',
  'INSUFFICIENT_STOCK', 'DUPLICATE_CODE', 'ITEM_IN_BATCH', 'LIMIT_EXCEEDED', 'INVALID_ICON', 'UNKNOWN_ACTION', 'DEVICE_UNCONFIRMED'])
const ITEMS_RECOVERY_HTML = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>FastGoTo</title></head><body><main role="alert"><p>Close this window and reopen item management from FastGoTo.</p><p lang="zh-CN">请关闭此窗口，然后从 FastGoTo 重新打开物品管理。</p></main></body></html>'
const BODY_LIMIT = 2 * 1024 * 1024
const STATIC_LIMIT = 8 * 1024 * 1024
const TOKEN = /^[A-Za-z0-9_-]{43}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const MIME = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'], ['.svg', 'image/svg+xml'], ['.png', 'image/png'],
  ['.ico', 'image/x-icon'], ['.webp', 'image/webp'], ['.woff2', 'font/woff2'],
])
const SAFE_SERVICE_CODES = new Set([
  'PACKAGE_INSTALL_BUSY','SCRIPT_PACKAGE_UNAVAILABLE',
  'SOURCE_CHANGED','IDENTITY_SOURCE_READ_ONLY','IDENTITY_WRITE_OUTCOME_UNKNOWN','IDENTITY_REPAIR_REQUEST_INVALID','IDENTITY_REPAIR_EDIT_INVALID',
  'TRUST_NATIVE_UNAVAILABLE','TRUST_MODES_UNAVAILABLE','TRUST_STATE_INVALID','TRUST_INTENT_INVALID','TRUST_REVIEW_INVALID','TRUST_REVIEW_CHANGED','TRUST_REVIEW_EXPIRED','TRUST_OUTCOME_UNKNOWN','TRUST_RECOVERY_REQUIRED','TRUST_FORMAT_UNSUPPORTED','IDENTITY_SCAN_INCOMPLETE','TRUST_ROOT_CHANGED','TRUST_INVENTORY_CHANGED','TRUST_SOURCE_CHANGED','TRUST_OLD_LOCATION_PRESENT','TRUST_IDENTITY_CHANGED','TRUST_IDENTITY_METADATA_CONFLICT','TRUST_ADMISSION_INVALID','TRUST_ADMISSION_EXPIRED','TRUST_CLOCK_ROLLBACK',
  'BACKUP_STATUS_READ_FAILED','BACKUP_SETTINGS_EXPIRED','BACKUP_SETTINGS_CHANGED','BACKUP_INVALID','BACKUP_UNAVAILABLE','BACKUP_SETUP_REQUIRED','BACKUP_UNLOCK_REQUIRED','BACKUP_WRITE_FAILED','BACKUP_PREVIEW_EXPIRED','BACKUP_CONFIRM_REQUIRED','BACKUP_LIMIT','BACKUP_RESTORE_RETRYABLE','BACKUP_RESTORE_PENDING',
  'INVENTORY_INVALID', 'IDENTITY_INVALID', 'SCHEMA_INVALID', 'NOT_FOUND', 'INVALID_QUERY', 'INVALID_CURSOR',
  'IDENTITY_CONFLICT', 'REVISION_REQUIRED', 'REVISION_CONFLICT', 'INVALID_CHANGES', 'INVALID_FIELD',
  'INVALID_VALUE', 'INVALID_ALIASES', 'CONFIGURATION_CONFLICT', 'INVALID_STATE', 'CRON_INVALID',
  'CRON_VALIDATOR_UNAVAILABLE', 'INVALID_BATCH', 'EDITOR_UNAVAILABLE', 'PRODUCTION_BRIDGE_UNAVAILABLE',
  'STORAGE_INVALID', 'STORAGE_LIMIT', 'YAML_STORAGE_LIMIT', 'YAML_PARSE', 'YAML_DOCUMENTS',
  'YAML_UNSUPPORTED', 'YAML_MAP_KEY', 'YAML_VALUE_MISMATCH', 'PENDING_REVIEW_REQUIRED', 'INVALID_IMPORT',
  'INSTALL_REVIEW_CHANGED', 'INSTALL_RECEIPT_CHANGED', 'COMMIT_OUTCOME_UNKNOWN', 'HOST_SESSION_EXPIRED', 'TRUST_CONFLICT', 'EDITOR_PATH_INVALID', 'REVISION_LIMIT', 'SYNTHETIC_SECRET_ONLY',
])
// This unauthenticated shell is fixed code only: no inventory, configuration, or authentication minting.
const STARTUP_CSS = '.fg-startup{display:grid;place-items:center;min-height:120px;flex:1}\n.fg-startup-document{position:fixed;inset:0;background:var(--surface,#fff);min-height:0}\n.fg-startup-ring{display:block;width:28px;height:28px;box-sizing:border-box;border:2px solid var(--border,#dce0e5);border-top-color:var(--accent,#4776c1);border-radius:50%;animation:fg-startup-spin .8s linear infinite}\n.fg-startup[hidden]{display:none}\n.fg-startup-error,.fg-startup-late{position:fixed;inset:auto 1rem 18%;margin:0;text-align:center;color:var(--text,#343940);font:14px/1.5 system-ui,sans-serif}\n.fg-startup-late{visibility:hidden;animation:fg-startup-show 15s step-end forwards}\n@media(prefers-color-scheme:dark){.fg-startup-document{background:var(--surface,#17191d)}.fg-startup-ring{border-color:var(--border,#444951);border-top-color:var(--accent,#8aafea)}.fg-startup-error,.fg-startup-late{color:var(--text,#e8e9eb)}}\n@media(prefers-reduced-motion:reduce){.fg-startup-ring{animation:none}}\n@keyframes fg-startup-spin{to{transform:rotate(360deg)}}\n@keyframes fg-startup-show{to{visibility:visible}}'
const BOOTSTRAP_HTML = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><title>FastGoTo</title><link rel="stylesheet" href="/config/startup.css"><script defer src="/config/bootstrap.js"></script></head><body><div id="startup-spinner" class="fg-startup fg-startup-document" role="status" aria-label="Loading FastGoTo"><span class="fg-startup-ring" aria-hidden="true"></span></div><p id="status" class="fg-startup-error" role="alert" hidden></p><p class="fg-startup-late" role="alert">If this page stays here, reopen it from FastGoTo. <span lang="zh-CN">若一直无法打开，请从 FastGoTo 主程序重新打开。</span></p></body></html>'
// Fixed public text only. Document errors need an HTML body because no authenticated module can mount the UI.
const DEVICE_RECOVERY_HTML = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>API devices</title></head><body><main role="alert"><h1>API devices</h1><p>Connection unavailable. Reopen API devices from the main application.</p><p lang="zh-CN">连接不可用，请从主程序重新打开 API 设备授权。</p><details><summary>Other languages / 其他语言</summary><p lang="zh-TW">連線無法使用，請從主程式重新開啟 API 裝置授權。</p><p lang="ko">연결할 수 없습니다. 주 프로그램에서 API 기기 권한을 다시 여세요.</p><p lang="ja">接続できません。メインアプリから API デバイス認可を開き直してください。</p><p lang="de">Verbindung nicht verfügbar. API-Geräte in der Hauptanwendung erneut öffnen.</p><p lang="fr">Connexion indisponible. Rouvrez les appareils API depuis l’application principale.</p><p lang="es">Conexión no disponible. Vuelve a abrir Dispositivos API desde la aplicación principal.</p></details></main></body></html>'
const BOOTSTRAP_SCRIPT = String.raw`(() => {
  'use strict';
  let fragment = window.location.hash;
  window.history.replaceState(null, '', '/config/bootstrap');
  const status = document.getElementById('status');
  function showError(message) {
    document.getElementById('startup-spinner').hidden = true;
    document.querySelector('.fg-startup-late').hidden = true;
    status.textContent = message;
    status.hidden = false;
  }
  const fields = new URLSearchParams(fragment.slice(1));
  fragment = '';
  let ticket = fields.get('ticket');
  const valid = [...fields.keys()].length === 1 && fields.getAll('ticket').length === 1 && typeof ticket === 'string' && /^[A-Za-z0-9_-]{43}$/.test(ticket);
  fields.delete('ticket');
  if(!valid) {
    ticket = '';
    showError('This sign-in link is missing or expired. Open this page again from FastGoTo.');
    return;
  }
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 10000);
  Promise.resolve(crypto.subtle.digest('SHA-256', new TextEncoder().encode(ticket))).then(bytes => {
    document.title = 'FastGoTo configuration [' + [...new Uint8Array(bytes)].map(value => value.toString(16).padStart(2, '0')).join('') + ']';
    return fetch('/api/config/bootstrap', {
    method: 'POST', mode: 'same-origin', credentials: 'same-origin', redirect: 'error',
    cache: 'no-store', referrerPolicy: 'no-referrer', signal: controller.signal,
    headers: {'Content-Type': 'application/json'}, body: JSON.stringify({ticket})
    });
  }).then(async response => {
    if(!response.ok) throw new Error('Sign-in failed');
    const session = await response.json();
    if(session?.authenticated !== true || ![undefined,'apiDevices','items'].includes(session.entry)) throw new Error('Invalid page entry');
    if(session.entry === 'apiDevices' && session.windowManaged) await new Promise(resolve => window.setTimeout(resolve, 2500));
    window.location.replace(session.entry === 'items' ? '/config/items.html' : session.entry === 'apiDevices' ? '/config/api-device.html' : '/config/');
  }).catch(() => {
    showError('Sign-in could not be completed. Open this page again from FastGoTo.');
  }).finally(() => {
    ticket = '';
    window.clearTimeout(timeout);
  });
})();`
const ERROR_MESSAGES = {
  BAD_REQUEST: 'The configuration request is invalid.',
  FORBIDDEN: 'This request is not allowed.',
  UNAUTHENTICATED: 'Open configuration again from the trusted host to sign in.',
  INVALID_TICKET: 'The sign-in ticket is invalid or expired. Open configuration again from the host.',
  INVALID_CSRF: 'The session needs to be refreshed before making changes.',
  NOT_FOUND: 'The requested configuration resource was not found.',
  METHOD_NOT_ALLOWED: 'This method is not allowed.',
  BODY_TOO_LARGE: 'The request exceeds the 2 MiB limit.',
  UNSUPPORTED_MEDIA_TYPE: 'Use an application/json request with UTF-8 encoding.',
  INVALID_JSON: 'The request must contain a valid JSON object.',
  REQUEST_TIMEOUT: 'The request body was not received in time.',
  CONFLICT: 'Configuration changed elsewhere. Reload before saving.',
  VALIDATION_ERROR: 'The configuration could not be validated.',
  TOO_MANY_REQUESTS: 'Too many configuration connections are active.',
  UNAVAILABLE: 'Configuration is temporarily unavailable.',
  INTERNAL_ERROR: 'The configuration request could not be completed.',
}

class HttpError extends Error {
  constructor(status, code) {
    super(ERROR_MESSAGES[code])
    this.status = status
    this.code = code
  }
}

function fail(status, code) { throw new HttpError(status, code) }
function randomToken() { return randomBytes(32).toString('base64url') }
function digest(value) { return createHash('sha256').update(value).digest('hex') }
function isId(value) { return UUID.test(value) && value !== '00000000-0000-0000-0000-000000000000' }
function equalToken(left, right) {
  return typeof left === 'string' && typeof right === 'string' && TOKEN.test(left) && TOKEN.test(right) &&
    timingSafeEqual(Buffer.from(left), Buffer.from(right))
}
function positiveInteger(value, fallback, ceiling) {
  const result = value === undefined ? fallback : value
  if(!Number.isSafeInteger(result) || result <= 0 || result > ceiling) throw new TypeError('Invalid configuration security limit')
  return result
}

function canonicalOrigin(value) {
  if(typeof value !== 'string' || value.length > 200) throw new TypeError('An explicit canonical loopback origin is required')
  let url
  try { url = new URL(value) } catch { throw new TypeError('An explicit canonical loopback origin is required') }
  if(!['http:', 'https:'].includes(url.protocol) || url.origin !== value || url.username || url.password ||
    !(['localhost', '[::1]'].includes(url.hostname) || isLoopback(url.hostname))) {
    throw new TypeError('An explicit canonical loopback origin is required')
  }
  return url
}

function isLoopback(address) {
  if(typeof address !== 'string') return false
  const family = isIP(address)
  if(family === 4) return address.split('.')[0] === '127'
  if(family !== 6 || address.includes('%')) return false
  let normalized
  try { normalized = new URL(`http://[${address}]`).hostname.slice(1, -1) } catch { return false }
  return normalized === '::1' || /^::ffff:7f[0-9a-f]{2}:[0-9a-f]{1,4}$/.test(normalized)
}

/**
 * Process-local sessions. Only the trusted host may call issueBootstrapTicket().
 * hostGeneration/revokeAll must change whenever the trusted host connection changes.
 * These opaque random capabilities contain no credential-vault or OS credential data.
 */
export class ConfigSessions extends EventEmitter {
  #sessions = new Map()
  #tickets = new Map()
  #generation = 1
  #disposed = false
  #launch
  #now
  #sessionTtlMs
  #ticketTtlMs
  #maxSessions
  #maxTickets

  constructor({sessionTtlMs, ticketTtlMs, maxSessions, maxTickets, now = Date.now} = {}) {
    super()
    if(typeof now !== 'function') throw new TypeError('Invalid session clock')
    this.#now = now
    this.#sessionTtlMs = positiveInteger(sessionTtlMs, 5 * 60 * 1000, 15 * 60 * 1000)
    this.#ticketTtlMs = positiveInteger(ticketTtlMs, 30 * 1000, 60 * 1000)
    this.#maxSessions = positiveInteger(maxSessions, 32, 128)
    this.#maxTickets = positiveInteger(maxTickets, 32, 128)
  }

  get generation() { return this.#generation }

  #prune() {
    const now = this.#now()
    for(const [key, value] of this.#sessions) if(value.expiresAt <= now) this.#sessions.delete(key)
    for(const [key, value] of this.#tickets) if(value.expiresAt <= now) this.#tickets.delete(key)
  }

  issueBootstrapTicket(origin, {initialScriptId,initialReviewIds,initialFieldKey,windowManaged=false,entry} = {}) {
    canonicalOrigin(origin)
    if(entry!==undefined && entry!=='apiDevices' && entry!=='items')fail(400,'BAD_REQUEST')
    if(entry==='items' && (!windowManaged || initialScriptId!==undefined || initialFieldKey!==undefined || initialReviewIds!==undefined))fail(400,'BAD_REQUEST')
    if(initialScriptId!==undefined && !isId(initialScriptId)&&!isFileViewReference(initialScriptId))fail(400,'BAD_REQUEST')
    if(initialFieldKey!==undefined && (!initialScriptId || typeof initialFieldKey!=='string' || !initialFieldKey || initialFieldKey.length>200 || ['__proto__','constructor','prototype'].includes(initialFieldKey)))fail(400,'BAD_REQUEST')
    if(initialReviewIds!==undefined && (!Array.isArray(initialReviewIds)||initialReviewIds.length>20000||!initialReviewIds.every(isId)||new Set(initialReviewIds).size!==initialReviewIds.length))fail(400,'BAD_REQUEST')
    if(this.#disposed) fail(503, 'UNAVAILABLE')
    this.#prune()
    if(this.#tickets.size >= this.#maxTickets) fail(429, 'TOO_MANY_REQUESTS')
    const ticket = randomToken()
    this.#tickets.set(digest(ticket), {...(entry?{entry}:{}),origin, generation: this.#generation, expiresAt: this.#now() + this.#ticketTtlMs, ...(windowManaged?{windowId:digest(ticket)}:{}), ...(initialScriptId?{initialScriptId}:{}),...(initialFieldKey?{initialFieldKey}:{}),...(initialReviewIds?{initialReviewIds:[...initialReviewIds]}:{})})
    return ticket
  }

  redeemBootstrapTicket(ticket, origin) {
    this.#prune()
    if(this.#disposed || typeof ticket !== 'string' || !TOKEN.test(ticket)) return null
    const key = digest(ticket)
    const record = this.#tickets.get(key)
    this.#tickets.delete(key)
    if(!record || record.origin !== origin || record.generation !== this.#generation) return null
    if(this.#sessions.size >= this.#maxSessions) fail(429, 'TOO_MANY_REQUESTS')
    const token = randomToken()
    const session = {...(record.entry?{entry:record.entry}:{}),origin, generation: this.#generation, csrfToken: randomToken(), expiresAt: this.#now() + this.#sessionTtlMs, ...(record.windowId?{windowId:record.windowId,windowManaged:true}:{}), ...(record.initialScriptId?{initialScriptId:record.initialScriptId}:{}),...(record.initialFieldKey?{initialFieldKey:record.initialFieldKey}:{}),...(record.initialReviewIds?{initialReviewIds:[...record.initialReviewIds]}:{})}
    this.#sessions.set(digest(token), session)
    return {...session, token}
  }

  authenticate(token, origin) {
    this.#prune()
    if(this.#disposed || typeof token !== 'string' || !TOKEN.test(token)) return null
    const record = this.#sessions.get(digest(token))
    return record && record.origin === origin && record.generation === this.#generation ? {...record} : null
  }

  restore(token, origin, csrfToken, expiresAt, windowManaged=false, entry) {
    this.#prune()
    if(this.#disposed || !TOKEN.test(token || '') || !TOKEN.test(csrfToken || '') || !Number.isSafeInteger(expiresAt) || expiresAt <= this.#now() || expiresAt > this.#now() + this.#sessionTtlMs) return null
    if(entry!==undefined && (!['apiDevices','items'].includes(entry) || !windowManaged))return null
    const key = digest(token)
    const previous=this.#sessions.get(key)
    if(previous && previous.entry!==entry)return null
    if(!this.#sessions.has(key) && this.#sessions.size >= this.#maxSessions) fail(429, 'TOO_MANY_REQUESTS')
    const session = {...this.#sessions.get(key), ...(entry?{entry}:{}), origin, csrfToken, expiresAt, windowManaged, generation: this.#generation}
    this.#sessions.set(key, session)
    return {...session, token}
  }

  revokeAll() {
    this.#generation++
    this.#tickets.clear()
    this.#sessions.clear()
    this.emit('revoke')
  }
  publishLaunch(request) { this.#launch = request }
  get launch() { return this.#launch }

  dispose() {
    if(this.#disposed) return
    this.#disposed = true
    this.revokeAll()
    this.removeAllListeners()
  }
}

function rawHeader(req, name, required = false) {
  const values = []
  const headers = req.rawHeaders
  if(!Array.isArray(headers)) fail(400, 'BAD_REQUEST')
  for(let index = 0; index < headers.length; index += 2) {
    if(String(headers[index]).toLowerCase() === name) values.push(headers[index + 1])
  }
  if(values.length > 1 || (required && values.length !== 1)) fail(400, 'BAD_REQUEST')
  return values[0]
}

function securityHeaders(ctx, itemsPage = false) {
  ctx.set('Cache-Control', 'no-store')
  ctx.set('Pragma', 'no-cache')
  ctx.set('Referrer-Policy', 'no-referrer')
  ctx.set('X-Content-Type-Options', 'nosniff')
  ctx.set('X-Frame-Options', 'DENY')
  ctx.set('Cross-Origin-Resource-Policy', 'same-origin')
  ctx.set('Cross-Origin-Opener-Policy', 'same-origin')
  ctx.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()')
  const images = itemsPage ? "'self' data: blob:" : "'self'"
  ctx.set('Content-Security-Policy', `default-src 'none'; script-src 'self'; style-src 'self'; img-src ${images}; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'`)
  ctx.remove('Access-Control-Allow-Origin')
  ctx.remove('Access-Control-Allow-Credentials')
}

function requestOrigin(ctx, allowed) {
  if(!isLoopback(ctx.req.socket?.remoteAddress)) fail(403, 'FORBIDDEN')
  const host = rawHeader(ctx.req, 'host', true)
  if(typeof host !== 'string' || !host || /[\s,@\\/#?]/.test(host)) fail(400, 'BAD_REQUEST')
  // Never use ctx.ip, ctx.host, ctx.origin or any X-Forwarded-* header.
  const origin = `${ctx.req.socket.encrypted ? 'https' : 'http'}://${host}`
  if(!allowed.has(origin)) fail(403, 'FORBIDDEN')
  const suppliedOrigin = rawHeader(ctx.req, 'origin')
  if(suppliedOrigin !== undefined && suppliedOrigin !== origin) fail(403, 'FORBIDDEN')
  const fetchSite = rawHeader(ctx.req, 'sec-fetch-site')
  if(fetchSite !== undefined && !['same-origin', 'none'].includes(fetchSite)) fail(403, 'FORBIDDEN')
  return origin
}

function requireOrigin(ctx, origin) {
  if(rawHeader(ctx.req, 'origin', true) !== origin) fail(403, 'FORBIDDEN')
}

function cookieToken(req, name=COOKIE) {
  const cookie = rawHeader(req, 'cookie')
  if(!cookie) return null
  if(cookie.length > 16384) fail(400, 'BAD_REQUEST')
  const matches = cookie.split(';').map(value => value.trim()).filter(value => value.startsWith(`${name}=`))
  if(matches.length !== 1) return null
  const value = matches[0].slice(name.length + 1)
  return TOKEN.test(value) ? value : null
}

/** Keep independent managed-window identities even when all tools share a browser profile. */
function cookieFor(entry) {
  return entry === 'items' ? ITEMS_COOKIE : entry === 'apiDevices' ? DEVICE_COOKIE : COOKIE
}

function setCookie(ctx, session, origin, name=cookieFor(session?.entry)) {
  const secure = origin.startsWith('https:') ? '; Secure' : ''
  // The window proof survives sleep in an HttpOnly browser-session cookie; it never authorizes an expired data lease.
  const value = session ? `${name}=${session.token}${session.windowManaged?'':`; Max-Age=${Math.max(1, Math.floor((session.expiresAt - Date.now()) / 1000))}`}` : `${name}=; Max-Age=0`
  ctx.append('Set-Cookie', `${value}; Path=/; HttpOnly; SameSite=Strict${secure}`)
}

// Preflight JSON syntax without losing duplicate keys to JSON.parse. Bounds apply before materialization.
export function parseStrictJson(text) {
  if(typeof text !== 'string' || Buffer.byteLength(text, 'utf8') > BODY_LIMIT) fail(413, 'BODY_TOO_LARGE')
  let offset = 0
  let nodes = 0
  const invalid = () => fail(400, 'INVALID_JSON')
  const space = () => { while(/[ \t\r\n]/.test(text[offset] || '#')) offset++ }
  function string(asKey = false) {
    const start = offset
    if(text[offset++] !== '"') invalid()
    while(offset < text.length) {
      const char = text[offset++]
      if(char === '"') {
        if(!asKey) return
        const key = JSON.parse(text.slice(start, offset))
        if(['__proto__', 'prototype', 'constructor'].includes(key)) invalid()
        return key
      }
      if(char.charCodeAt(0) < 32) invalid()
      if(char === '\\') {
        const escaped = text[offset++]
        if(escaped === 'u') {
          if(!/^[0-9a-fA-F]{4}$/.test(text.slice(offset, offset + 4))) invalid()
          offset += 4
        } else if(!escaped || !'"\\/bfnrt'.includes(escaped)) invalid()
      }
    }
    invalid()
  }
  function value(depth) {
    if(depth > 36 || ++nodes > 30000) invalid()
    space()
    const char = text[offset]
    if(char === '"') { string(); return }
    if(char === '{' || char === '[') {
      const object = char === '{'
      const close = object ? '}' : ']'
      const keys = object ? new Set() : null
      offset++
      space()
      if(text[offset] === close) { offset++; return }
      while(offset < text.length) {
        if(object) {
          space()
          const key = string(true)
          if(keys.has(key)) invalid()
          keys.add(key)
          space()
          if(text[offset++] !== ':') invalid()
        }
        value(depth + 1)
        space()
        const next = text[offset++]
        if(next === close) return
        if(next !== ',') invalid()
      }
      invalid()
    }
    for(const literal of ['true', 'false', 'null']) {
      if(text.startsWith(literal, offset)) { offset += literal.length; return }
    }
    const number = /-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y
    number.lastIndex = offset
    const match = number.exec(text)
    if(!match || !Number.isFinite(Number(match[0]))) invalid()
    offset = number.lastIndex
  }
  value(0)
  space()
  if(offset !== text.length) invalid()
  return JSON.parse(text)
}

async function readJson(ctx, limit = BODY_LIMIT) {
  const req = ctx.req
  const type = rawHeader(req, 'content-type', true)
  if(!/^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?\s*$/i.test(type)) fail(415, 'UNSUPPORTED_MEDIA_TYPE')
  const encoding = rawHeader(req, 'content-encoding')
  if(encoding && encoding.toLowerCase() !== 'identity') fail(415, 'UNSUPPORTED_MEDIA_TYPE')
  const length = rawHeader(req, 'content-length')
  if(length !== undefined && !/^(?:0|[1-9][0-9]*)$/.test(length)) fail(400, 'BAD_REQUEST')
  if(length !== undefined && Number(length) > limit) {
    ctx.set('Connection', 'close')
    fail(413, 'BODY_TOO_LARGE')
  }
  // Mounting after a body parser would defeat the memory limit, so fail closed.
  if(ctx.request.body !== undefined || req.readableEnded || req.destroyed) fail(400, 'BAD_REQUEST')
  const buffer = await new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let settled = false
    const timer = setTimeout(() => finish(new HttpError(408, 'REQUEST_TIMEOUT')), 10000)
    timer.unref?.()
    function cleanup() {
      clearTimeout(timer)
      req.removeListener('data', data)
      req.removeListener('end', end)
      req.removeListener('error', error)
      req.removeListener('aborted', aborted)
    }
    function finish(problem) {
      if(settled) return
      settled = true
      cleanup()
      if(problem) {
        req.pause()
        ctx.set('Connection', 'close')
        reject(problem)
      } else resolve(Buffer.concat(chunks, size))
    }
    function data(chunk) {
      size += chunk.length
      if(size > limit) return finish(new HttpError(413, 'BODY_TOO_LARGE'))
      chunks.push(chunk)
    }
    function end() { finish() }
    function error() { finish(new HttpError(400, 'BAD_REQUEST')) }
    function aborted() { finish(new HttpError(400, 'BAD_REQUEST')) }
    req.on('data', data)
    req.once('end', end)
    req.once('error', error)
    req.once('aborted', aborted)
  })
  let body
  try { body = parseStrictJson(new TextDecoder('utf-8', {fatal: true}).decode(buffer)) } catch { fail(400, 'INVALID_JSON') }
  if(body === null || typeof body !== 'object' || Array.isArray(body)) fail(400, 'INVALID_JSON')
  return body
}

function queryFor(url, names) {
  for(const name of url.searchParams.keys()) {
    if(!names.includes(name) || url.searchParams.getAll(name).length !== 1) fail(400, 'BAD_REQUEST')
  }
}

function scrubError(error) {
  if(error instanceof HttpError) return {status: error.status, code: error.code}
  if(error instanceof ConfigError && SAFE_SERVICE_CODES.has(error.code) &&
    [400, 403, 404, 409, 422, 503].includes(error.status) && typeof error.message === 'string' && error.message.length <= 300) {
    return {status: error.status, code: error.code, message: error.message}
  }
  // Service errors may include source text or values. Neither messages nor details cross this boundary.
  const aliases = {
    CONFLICT: 'CONFLICT', REVISION_CONFLICT: 'CONFLICT', STALE_REVISION: 'CONFLICT',
    NOT_FOUND: 'NOT_FOUND', FEATURE_NOT_FOUND: 'NOT_FOUND',
    VALIDATION_ERROR: 'VALIDATION_ERROR', INVALID_VALUE: 'VALIDATION_ERROR',
    INVALID_YAML: 'VALIDATION_ERROR', YAML_PARSE_ERROR: 'VALIDATION_ERROR',
    FORBIDDEN: 'FORBIDDEN', UNAUTHORIZED: 'UNAUTHENTICATED',
    UNAVAILABLE: 'UNAVAILABLE', HOST_UNAVAILABLE: 'UNAVAILABLE',
  }
  const mapped = typeof error?.code === 'string' && Object.hasOwn(aliases, error.code) ? aliases[error.code] : undefined
  const statuses = {CONFLICT: 409, NOT_FOUND: 404, VALIDATION_ERROR: 422, FORBIDDEN: 403, UNAUTHENTICATED: 401, UNAVAILABLE: 503}
  if(mapped) return {status: statuses[mapped], code: mapped}
  const status = error?.status ?? error?.statusCode
  const codes = {400: 'BAD_REQUEST', 401: 'UNAUTHENTICATED', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 409: 'CONFLICT', 413: 'BODY_TOO_LARGE', 415: 'UNSUPPORTED_MEDIA_TYPE', 422: 'VALIDATION_ERROR', 429: 'TOO_MANY_REQUESTS', 503: 'UNAVAILABLE'}
  return Number.isInteger(status) && Object.hasOwn(codes, status) ? {status, code: codes[status]} : {status: 500, code: 'INTERNAL_ERROR'}
}

async function serveStatic(ctx, root, pathname) {
  if(typeof root !== 'string' || !root) fail(503, 'UNAVAILABLE')
  let relative = pathname === '/config' || pathname === '/config/' ? 'index.html' : pathname.slice('/config/'.length)
  try { relative = decodeURIComponent(relative) } catch { fail(400, 'BAD_REQUEST') }
  if(!relative || relative.includes('\\') || relative.includes('\0') || relative.split('/').some(part => !part || part.startsWith('.')) || path.isAbsolute(relative)) fail(404, 'NOT_FOUND')
  const type = MIME.get(path.extname(relative))
  if(!type) fail(404, 'NOT_FOUND')
  const base = path.resolve(root)
  const filename = path.resolve(base, relative)
  if(!filename.startsWith(base + path.sep)) fail(404, 'NOT_FOUND')
  let handle
  try {
    if(await fs.realpath(base) !== base || !(await fs.lstat(base)).isDirectory()) fail(404, 'NOT_FOUND')
    let current = base
    for(const part of relative.split('/')) {
      current = path.join(current, part)
      if((await fs.lstat(current)).isSymbolicLink()) fail(404, 'NOT_FOUND')
    }
    if(await fs.realpath(filename) !== filename) fail(404, 'NOT_FOUND')
    handle = await fs.open(filename, constants.O_RDONLY | (constants.O_NOFOLLOW || 0))
    const stat = await handle.stat()
    const named = await fs.lstat(filename)
    if(!stat.isFile() || stat.size > STATIC_LIMIT || named.isSymbolicLink() || stat.ino !== named.ino || stat.dev !== named.dev || await fs.realpath(filename) !== filename) fail(404, 'NOT_FOUND')
    ctx.status = 200
    ctx.set('Content-Type', type)
    if(ctx.method === 'HEAD') {
      ctx.body = ''
      ctx.set('Content-Length', String(stat.size))
    } else ctx.body = await handle.readFile()
  } catch(error) {
    if(error instanceof HttpError) throw error
    fail(404, 'NOT_FOUND')
  } finally { await handle?.close() }
}

/** Return only a validated inventory result, and keep PC navigation hints on the desktop. */
function itemResponse(result, desktop) {
  if(result?.rejected === 'UNAUTHENTICATED') fail(401, 'UNAUTHENTICATED')
  if(result?.rejected === 'FORBIDDEN') fail(403, 'FORBIDDEN')
  if(result?.rejected === 'STALE_REVISION') fail(409, 'CONFLICT')
  if(ITEM_REJECTIONS.has(result?.rejected)) fail(422, result.rejected)
  if(result?.rejected !== undefined || typeof result?.state?.revision !== 'string' || !result.state.revision) fail(503, 'UNAVAILABLE')
  if(desktop && typeof result.focusItemId === 'string' && /^[0-9a-f]{32}$/.test(result.focusItemId))
    return {...result.state, focusItemId:result.focusItemId}
  return desktop && result.picking === true ? {...result.state, picking:true} : result.state
}

/** Serve the built item entry and only assets explicitly referenced by that entry, never the configuration tree. */
async function itemMobilePage(ctx, root, route) {
  if(route === '/items/startup.css') {
    ctx.set('Content-Type', 'text/css; charset=utf-8')
    ctx.body = STARTUP_CSS
    return
  }
  const shell = {method:'GET', set() {}}
  await serveStatic(shell, root, '/config/items.html')
  const html = shell.body.toString('utf8')
  if(route === '/items/') {
    ctx.set('Content-Type', 'text/html; charset=utf-8')
    ctx.body = html.replaceAll('/config/', '/items/')
    return
  }
  const match = /^\/items\/assets\/([A-Za-z0-9_-]+\.(?:js|css|ico|svg|png|woff2))$/.exec(route)
  if(!match || !['href','src'].some(attr => html.includes(attr + '="/config/assets/' + match[1] + '"'))) fail(404, 'NOT_FOUND')
  await serveStatic(ctx, root, '/config/assets/' + match[1])
}

/** A separate LAN namespace. Never use desktop cookies, bootstrap, pairing or API authorization. */
async function itemMobileRequest(ctx, service, root) {
  const req = ctx.req, route = req.url
  securityHeaders(ctx, route === '/items/')
  try {
    if(!service.itemMobile || route.length > 200 || /[?#%\\]/.test(route)) fail(404, 'NOT_FOUND')
    const access = service.itemMobile.capture(req)
    const host = rawHeader(req, 'host', true)
    const origin = rawHeader(req, 'origin')
    const site = rawHeader(req, 'sec-fetch-site')
    if(host !== new URL(access.origin).host || origin !== undefined && origin !== access.origin ||
      site !== undefined && !['same-origin', 'none'].includes(site) ||
      req.rawHeaders.some((name, i) => !(i % 2) && /^(?:auth$|authorization$|proxy-authorization$|forwarded$|x-forwarded-|x-real-ip$)/i.test(name)))
      fail(403, 'FORBIDDEN')
    const token = rawHeader(req, 'x-items-token')
    if(['GET','HEAD'].includes(ctx.method)) {
      if(token !== undefined) fail(400, 'BAD_REQUEST')
      await itemMobilePage(ctx, root, route)
      access.check()
      return
    }
    if(ctx.method !== 'POST') fail(405, 'METHOD_NOT_ALLOWED')
    requireOrigin(ctx, access.origin)
    if(!['/items/login','/items/state','/items/change'].includes(route)) fail(404, 'NOT_FOUND')
    const login = route === '/items/login', change = route === '/items/change'
    if(login ? token !== undefined : !TOKEN.test(token || '')) fail(401, 'UNAUTHENTICATED')
    const body = await readJson(ctx, change ? ITEMS_LIMIT : 1024)
    if(login) {
      if(Object.keys(body).length !== 1 || typeof body.code !== 'string' || !/^[0-9]{8}$/.test(body.code)) fail(400, 'BAD_REQUEST')
      const result = await access.submit('itemMobileLogin', '', body)
      if(result?.rejected !== undefined) fail(401, 'UNAUTHENTICATED')
      const theme = await service.theme()
      const locale = normalizeHostLocale(await service.locale())
      access.check()
      ctx.body = {token:result.token, expiresAt:result.expiresAt, theme:theme === 'dark' ? 'dark' : 'light', locale}
      return
    }
    if(change ? typeof body.revision !== 'string' || typeof body.action !== 'string' : Object.keys(body).length) fail(400, 'BAD_REQUEST')
    const result = await access.submit(change ? 'itemMobileChange' : 'itemMobileState', token, body)
    ctx.body = itemResponse(result, false)
  } catch(error) {
    const safe = scrubError(error)
    ctx.status = safe.status
    ctx.set('Content-Type', 'application/json; charset=utf-8')
    ctx.body = {error:{code:safe.code}}
  }
}

function safeChange(event) {
  if(!event || typeof event !== 'object') return null
  if(event.type==='open-request') {
    if(!isId(event.requestId) || event.id!==undefined && !isId(event.id) && !isFileViewReference(event.id) ||
       event.fieldKey!==undefined && (typeof event.fieldKey!=='string'||!event.id||!event.fieldKey||event.fieldKey.length>200) ||
       event.nativeRecovery!==undefined && event.nativeRecovery!==true ||
       event.entry!==undefined && event.entry!=='apiDevices' ||
       event.reviewIds!==undefined && (!Array.isArray(event.reviewIds)||event.reviewIds.length>20000||!event.reviewIds.every(isId))) return null
    return {type:'open-request',requestId:event.requestId,...(event.entry?{entry:event.entry}:{}),...(event.id?{id:event.id}:{}),...(event.fieldKey?{fieldKey:event.fieldKey}:{}),...(event.reviewIds?{reviewIds:event.reviewIds}:{}),...(event.nativeRecovery===true?{nativeRecovery:true}:{})}
  }
  if(event.type==='trust-changed')return {type:'trust-changed'}
  if(event.type==='backup-status'){const value=event.status;if(!value||value.format!==1||!['ready','setup-required','unlock-required','recovery-required','unavailable'].includes(value.state)||typeof value.directorySelected!=='boolean'||typeof value.pending!=='boolean'||value.defaultRetention!==10||!(value.directoryPath===undefined||(value.directorySelected&&typeof value.directoryPath==='string'&&value.directoryPath.length>0&&value.directoryPath.length<=32000&&!/[\u0000-\u001f\u007f-\u009f]/.test(value.directoryPath))))return null;return {type:'backup-status',status:{format:1,state:value.state,...(typeof value.masterPasswordConfigured==='boolean'?{masterPasswordConfigured:value.masterPasswordConfigured}:{}),directorySelected:value.directorySelected,...(value.directoryPath!==undefined?{directoryPath:value.directoryPath}:{}),pending:value.pending,defaultRetention:10,...(typeof value.lastError==='string'&&/^BACKUP_[A-Z_]{1,48}$/.test(value.lastError)?{lastError:value.lastError}:{}),...(value.rotationWarning===true?{rotationWarning:true}:{})}}}
  if(event.type==='editor-status')return isId(event.id)&&typeof event.key==='string'&&event.key.length<=200&&typeof event.valid==='boolean'?{type:'editor-status',id:event.id,key:event.key,valid:event.valid,...(typeof event.revision==='string'?{revision:event.revision}:{}),...(typeof event.code==='string'&&/^[A-Z_]{1,64}$/.test(event.code)?{code:event.code}:{})}:null
  if(event.type==='pending-review')return Array.isArray(event.ids)&&event.ids.length<=20000&&event.ids.every(isId)?{type:'pending-review',ids:[...new Set(event.ids)]}:null
  if(event.type === 'locale') return supportedLocales.includes(event.locale) ? {type:'locale',locale:event.locale} : null
  if(event.type === 'theme') return ['light', 'dark', 'system'].includes(event.theme) ? {type: 'theme', theme: event.theme} : null
  if(event.type !== undefined && !['changed', 'change'].includes(event.type)) return null
  const result = {type: 'changed'}
  if(event.id !== undefined) {
    if(!isId(event.id)) return null
    result.id = event.id
  }
  if(event.revision !== undefined) {
    if(typeof event.revision !== 'string' || event.revision.length > 128 || !/^[A-Za-z0-9_:.+-]+$/.test(event.revision)) return null
    result.revision = event.revision
  }
  return result
}

/**
 * Install once on the existing Koa application before bodyParser and API dispatch.
 * service methods: list(query,cursor,limit), details(id), save(id,body), saveYaml(id,body),
 * parseYaml(id,body), openEditor(id), theme(), hostMode, on/off('change', listener).
 * The returned middleware has dispose() to remove listeners and close active SSE clients.
 */
export function createConfigMiddleware({service, sessions, staticRoot, origins, legacyOrigins = [], dedicatedOrigin = true, sessionAuthority} = {}) {
  if(!service || !(sessions instanceof ConfigSessions) || !Array.isArray(origins) || !origins.length) throw new TypeError('Configuration service, sessions and explicit origins are required')
  if(dedicatedOrigin !== true) throw new TypeError('Production configuration requires a dedicated origin')
  const allowed = new Set(origins.map(origin => canonicalOrigin(origin).origin))
  const legacy = new Set(legacyOrigins.map(origin=>canonicalOrigin(origin).origin))
  if([...legacy].some(origin=>allowed.has(origin)))throw new TypeError('Configuration and legacy origins must be distinct')
  const clients = new Set()
  let disposed = false
  const closeAll = () => { for(const client of [...clients]) client.expire() }
  const changed = event => {
    const safe = safeChange(event)
    if(!safe) return
    const parts=safe.type==='pending-review'?Array.from({length:Math.ceil(safe.ids.length/100)},(_,index)=>({...safe,ids:safe.ids.slice(index*100,index*100+100)})):[safe]
    for(const part of parts){const line = `data: ${JSON.stringify(part)}\n\n`;for(const client of [...clients])if((!client.device && !(safe.type==='open-request' && safe.entry==='apiDevices')) || (client.device && ['locale','theme'].includes(safe.type)))client.send(line)}
  }
  if(typeof service.on === 'function') service.on('change', changed)
  sessions.on('revoke', closeAll)

  async function sessionData(session,apiDeviceSingleSave=false) {
    const theme = typeof service.theme === 'function' ? await service.theme() : 'system'
    const locale = normalizeHostLocale(typeof service.locale === 'function' ? await service.locale() : undefined)
    const mode = typeof service.hostMode === 'function' ? await service.hostMode() : service.hostMode
    const hostMode = typeof mode === 'string' && /^[a-z-]{1,32}$/.test(mode) ? mode : 'unknown'
    const readOnly = hostMode === 'production' && service.host?.productionReady !== true
    if(session.entry === 'items') {
      if(!sessionAuthority || !session.windowManaged) fail(403, 'FORBIDDEN')
      return {authenticated:true, entry:'items', continuation:true, windowManaged:true, csrfToken:session.csrfToken,
        expiresAt:session.expiresAt, locale, theme:['light','dark','system'].includes(theme) ? theme : 'system', hostMode, readOnly}
    }
    return {authenticated: true, ...(session.entry?{entry:session.entry}:{}), continuation: !!sessionAuthority, windowManaged:session.windowManaged===true, ...(session.entry!=='apiDevices'&&sessions.launch?.entry!=='apiDevices'&&sessions.launch?{openRequest:sessions.launch}:{}), csrfToken: session.csrfToken, expiresAt: session.expiresAt,
      locale, theme: ['light', 'dark', 'system'].includes(theme) ? theme : 'system', hostMode, readOnly,
      ...(session.initialScriptId?{initialScriptId:session.initialScriptId}:{}),...(session.initialFieldKey?{initialFieldKey:session.initialFieldKey}:{}),...(session.initialReviewIds?{initialReviewIds:session.initialReviewIds}:{}),
      capabilities: session.entry==='apiDevices' ? {apiDeviceTokens:service.host?.capabilities?.apiDeviceTokens===true,apiDeviceLinkScan:service.host?.capabilities?.apiDeviceLinkScan===true,apiDeviceLinkReconcile:service.host?.capabilities?.apiDeviceLinkReconcile===true,apiDevices:service.host?.capabilities?.apiDevices===true,apiDeviceCertificateFileCopy:service.host?.capabilities?.apiDeviceCertificateFileCopy===true,apiDevicePause:service.host?.capabilities?.apiDevicePause===true,apiDeviceScopeEdit:service.host?.capabilities?.apiDeviceScopeEdit===true,apiDeviceSingleSave:apiDeviceSingleSave && service.host?.capabilities?.apiDeviceSingleSave===true,apiDeviceInlineName:apiDeviceSingleSave && session.windowManaged===true && service.host?.capabilities?.apiDeviceSingleSave===true && service.host?.capabilities?.apiDeviceInlineName===true,apiDeviceInlineRevoke:apiDeviceSingleSave && session.windowManaged===true && service.host?.capabilities?.apiDeviceInlineRevoke===true,apiDeviceSingleState:apiDeviceSingleSave && session.windowManaged===true && service.host?.capabilities?.apiDeviceSingleState===true,apiDeviceZeroScope:service.host?.capabilities?.apiDeviceZeroScope===true,apiDeviceZeroRegistration:service.host?.capabilities?.apiDeviceZeroScope===true&&service.host?.capabilities?.apiDeviceZeroRegistration===true,apiDeviceLink:service.host?.capabilities?.apiDeviceLink===true,apiDeviceInlineLink:service.host?.capabilities?.apiDeviceInlineLink===true,apiDeviceCodePairing4:service.host?.capabilities?.apiDeviceCodePairing4===true,save:false,secretWrite:false,pickPath:false,backup:false,backupUnified:false,backupPasswordManagement:false,scriptPackage:false,production:service.host?.productionReady===true} : {apiDevices:false,save: service.host?.capabilities?.save === true, secretWrite: service.host?.capabilities?.secretWrite===true, pickPath:service.host?.capabilities?.pickPath===true,backup: service.host?.capabilities?.backup === true, backupUnified:service.host?.capabilities?.backupUnified===true, backupPasswordManagement: service.host?.capabilities?.backupPasswordManagement === true,scriptPackage:service.host?.capabilities?.scriptPackage===true, production: service.host?.productionReady === true},
      ...(readOnly ? {readOnlyReason: 'The production host bridge is not connected.'} : {})}

  }

  function events(ctx, token, origin, session) {
    if(clients.size >= 16) fail(429, 'TOO_MANY_REQUESTS')
    const stream = new PassThrough({highWaterMark: 8192})
    let closed = false
    let heartbeat
    let expiry
    const client = {
      device: session.entry==='apiDevices',
      expire() {
        if(!closed) stream.write('event: session-expired\ndata: {}\n\n')
        client.close()
      },
      close() {
        if(closed) return
        closed = true
        clients.delete(client)
        clearInterval(heartbeat)
        clearTimeout(expiry)
        ctx.res.removeListener('close', client.close)
        ctx.req.removeListener('aborted', client.close)
        stream.end()
      },
      send(line) {
        if(closed) return
        if(!sessions.authenticate(token, origin)) return client.expire()
        if(!stream.write(line)) {
          client.close()
          stream.destroy()
        }
      },
    }
    clients.add(client)
    ctx.status = 200
    ctx.set('Content-Type', 'text/event-stream; charset=utf-8')
    ctx.set('X-Accel-Buffering', 'no')
    ctx.body = stream
    ctx.res.once('close', client.close)
    ctx.req.once('aborted', client.close)
    stream.once('close', client.close)
    stream.once('error', client.close)
    heartbeat = setInterval(() => client.send(': keepalive\n\n'), 15000)
    const checkExpiry = () => {
      const current = sessions.authenticate(token, origin)
      if(!current) return client.expire()
      expiry = setTimeout(checkExpiry, Math.max(1, current.expiresAt - Date.now()))
    }
    expiry = setTimeout(checkExpiry, Math.max(1, session.expiresAt - Date.now()))
    heartbeat.unref?.()
    expiry.unref?.()
    client.send(': connected\n\n')
    // Snapshot after subscription closes the session-read / event-subscribe race.
    client.send(`data: ${JSON.stringify({type:'locale',locale:normalizeHostLocale(service.locale?.())})}\n\n`)
    const currentTheme = service.theme?.()
    if(['light','dark'].includes(currentTheme)) client.send(`data: ${JSON.stringify({type:'theme',theme:currentTheme})}\n\n`)
  }

  const middleware = async (ctx, next) => {
    const raw = ctx.req.url || ''
    if(raw.startsWith('/items/')) return itemMobileRequest(ctx, service, staticRoot)
    const externalPath = raw.split('?')[0]
    const deviceRoute = externalPath==='/api/device-authorization' || externalPath.startsWith('/api/device-authorization/')
    const devicePage = externalPath==='/config/api-device.html'
    const itemsRoute = externalPath === '/api/items' || externalPath.startsWith('/api/items/')
    const itemsPage = externalPath === '/config/items.html'
    const routeEntry = itemsRoute || itemsPage ? 'items' : deviceRoute || devicePage ? 'apiDevices' : undefined
    const rawPath = deviceRoute ? externalPath.replace('/api/device-authorization','/api/config')
      : itemsRoute ? externalPath.replace('/api/items','/api/config') : externalPath
    let cookieName = cookieFor(routeEntry)
    let decoded
    try { decoded = decodeURIComponent(rawPath) } catch { decoded = rawPath }
    const owns = value => /^\/(?:api\/config|api\/device-authorization|api\/items|config)(?:\/|$)/.test(value)
    let absolutePath = ''
    if(/^(?:https?:)?\/\//i.test(raw)) {
      try { absolutePath = new URL(raw, 'http://invalid.local').pathname } catch {}
    }
    const headers = ctx.req.rawHeaders || []
    const scheme = ctx.req.socket?.encrypted ? 'https' : 'http'
    const reserved = dedicatedOrigin && headers.some((name, index) => {
      if(index % 2 !== 0 || String(name).toLowerCase() !== 'host') return false
      // Reserve even noncanonical spellings, then reject them in requestOrigin().
      try { return allowed.has(new URL(`${scheme}://${headers[index + 1]}`).origin) } catch { return false }
    })
    const legacyRequest = !reserved && headers.length%2===0 && headers.filter((name,index)=>index%2===0&&String(name).toLowerCase()==='host').length===1 && headers.some((name,index)=>index%2===0&&String(name).toLowerCase()==='host'&&legacy.has(`${scheme}://${headers[index+1]}`))
    if(legacyRequest)return next()
    if(!owns(rawPath) && !owns(decoded) && !owns(absolutePath) && !reserved) return next()
    securityHeaders(ctx, itemsPage)
    let bootstrapOrigin
    let bootstrapEntry
    try {
      if(disposed) fail(503, 'UNAVAILABLE')
      if(raw.length > 8192 || !raw.startsWith('/') || rawPath.includes('\\') || /%2f|%5c|%00/i.test(rawPath)) fail(400, 'BAD_REQUEST')
      const origin = requestOrigin(ctx, allowed)
      const legacyRequest = !reserved && headers.length%2===0 && headers.filter((name,index)=>index%2===0&&String(name).toLowerCase()==='host').length===1 && headers.some((name,index)=>index%2===0&&String(name).toLowerCase()==='host'&&legacy.has(`${scheme}://${headers[index+1]}`))
    if(legacyRequest)return next()
    if(!owns(rawPath) && !owns(decoded)) fail(404, 'NOT_FOUND')
      const url = new URL(raw, origin)
      if(url.pathname !== externalPath || url.origin !== origin || rawPath.split('/').some(part => part === '.' || part === '..' || part.startsWith('%'))) fail(400, 'BAD_REQUEST')
      if(url.searchParams.has('ticket') || url.searchParams.has('token')) fail(400, 'BAD_REQUEST')
      if(ctx.method === 'OPTIONS') fail(405, 'METHOD_NOT_ALLOWED')
      if(itemsRoute && !['/api/config/session', '/api/config/session/continue', '/api/config/state', '/api/config/change', '/api/config/mobile'].includes(rawPath)) fail(404, 'NOT_FOUND')
      if(rawPath === '/config/bootstrap' || rawPath === '/config/bootstrap.js' || rawPath === '/config/startup.css') {
        if(!['GET', 'HEAD'].includes(ctx.method)) fail(405, 'METHOD_NOT_ALLOWED')
        queryFor(url, [])
        ctx.status = 200
        const startupStyles = rawPath === '/config/startup.css'
        ctx.set('Content-Type', startupStyles ? 'text/css; charset=utf-8' : rawPath.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8')
        ctx.body = startupStyles ? STARTUP_CSS : rawPath.endsWith('.js') ? BOOTSTRAP_SCRIPT : BOOTSTRAP_HTML
        return
      }
      if(rawPath === '/api/config/bootstrap') {
        if(deviceRoute)fail(404,'NOT_FOUND')
        if(ctx.method !== 'POST') fail(405, 'METHOD_NOT_ALLOWED')
        requireOrigin(ctx, origin)
        bootstrapOrigin = origin
        queryFor(url, [])
        const body = await readJson(ctx)
        if(Object.keys(body).length !== 1 || typeof body.ticket !== 'string') fail(400, 'BAD_REQUEST')
        const session = sessions.redeemBootstrapTicket(body.ticket, origin)
        if(!session) fail(401, 'INVALID_TICKET')
        bootstrapEntry=session.entry
        const response = await sessionData(session)
        if(!sessions.authenticate(session.token, origin)) fail(401, 'UNAUTHENTICATED')
        if(sessionAuthority) await sessionAuthority.enroll({token:session.token,csrfToken:session.csrfToken,origin,expiresAt:session.expiresAt,...(session.entry?{entry:session.entry}:{}),...(session.windowId?{windowId:session.windowId}:{})})
        if(!sessions.authenticate(session.token,origin)) fail(401,'UNAUTHENTICATED')
        setCookie(ctx, session, origin)
        ctx.status = 200
        ctx.body = response
        return
      }
      // Continuation proves the ORIGINAL cookie + CSRF to Host, never mints an
      // anonymous replacement. It cannot replay a save or grant script authority.
      if(rawPath === '/api/config/session/continue') {
        if(ctx.method !== 'POST') fail(405, 'METHOD_NOT_ALLOWED')
        queryFor(url, []); requireOrigin(ctx, origin)
        const generation = sessions.generation
        const body = await readJson(ctx, itemsRoute ? ITEMS_LIMIT : BODY_LIMIT)
        if(generation !== sessions.generation) fail(503, 'UNAVAILABLE')
        if(Object.keys(body).length) fail(400, 'BAD_REQUEST')
        const token = cookieToken(ctx.req,cookieName), csrfToken = rawHeader(ctx.req, 'x-csrf-token')
        if(!TOKEN.test(token || '') || !TOKEN.test(csrfToken || '')) fail(401, 'UNAUTHENTICATED')
        if(!sessionAuthority) fail(503, 'UNAVAILABLE')
        const lease = await sessionAuthority.continue({token,csrfToken,origin,...(routeEntry?{entry:routeEntry}:{})})
        if(generation !== sessions.generation) fail(503, 'UNAVAILABLE')
        if(!lease) { setCookie(ctx,null,origin,cookieName); fail(401, 'UNAUTHENTICATED') }
        if(lease.entry!==routeEntry)fail(403,'FORBIDDEN')
        const restored = sessions.restore(token,origin,csrfToken,lease.expiresAt,lease.windowManaged===true,lease.entry)
        if(!restored) fail(401, 'UNAUTHENTICATED')
        const response = await sessionData(restored,lease.apiDeviceSingleSave===true)
        if(generation !== sessions.generation || !sessions.authenticate(token,origin)) fail(503,'UNAVAILABLE')
        setCookie(ctx,restored,origin); ctx.body=response; return
      }
      if(externalPath.startsWith('/config/assets/')) {
        cookieName = [COOKIE, DEVICE_COOKIE, ITEMS_COOKIE].find(name=>sessions.authenticate(cookieToken(ctx.req,name),origin)) ?? COOKIE
      }
      const token = cookieToken(ctx.req,cookieName)
      const session = sessions.authenticate(token, origin)
      if(!session) {
        // Keep the original proof until Host has explicitly refused continuation.
        // HttpOnly/SameSite and expiry remain unchanged; this does not authorize it.
        fail(401, 'UNAUTHENTICATED')
      }
      if(cookieFor(session.entry)!==cookieName)fail(403,'FORBIDDEN')
      if(session.entry==='apiDevices' && rawPath.startsWith('/api/config/') && !['/api/config/session','/api/config/session/revoke','/api/config/events','/api/config/devices'].includes(rawPath) && !rawPath.startsWith('/api/config/devices/'))fail(403,'FORBIDDEN')
      if(session.entry!=='apiDevices' && (rawPath==='/api/config/devices'||rawPath.startsWith('/api/config/devices/')))fail(403,'FORBIDDEN')
      let apiDeviceSingleSave=false
      if(sessionAuthority) {
        const generation = sessions.generation
        const proof = {token,csrfToken:session.csrfToken,origin,...(session.entry?{entry:session.entry}:{})}
        const lease = await sessionAuthority.validate(proof)
        apiDeviceSingleSave=lease?.apiDeviceSingleSave===true
        if(generation !== sessions.generation || !sessions.authenticate(token,origin)) fail(503,'UNAVAILABLE')
        if(!lease) { sessions.revokeAll(); setCookie(ctx,null,origin,cookieName); fail(401,'UNAUTHENTICATED') }
        if(rawPath === '/api/config/session/revoke') {
          if(ctx.method !== 'POST') fail(405,'METHOD_NOT_ALLOWED')
          queryFor(url,[]); requireOrigin(ctx,origin)
          if(!equalToken(rawHeader(ctx.req,'x-csrf-token'),session.csrfToken)) fail(403,'INVALID_CSRF')
          const body=await readJson(ctx)
          if(Object.keys(body).length) fail(400,'BAD_REQUEST')
          if(!await sessionAuthority.revoke(proof)) fail(401,'UNAUTHENTICATED')
          sessions.revokeAll(); setCookie(ctx,null,origin,cookieName); ctx.body={revoked:true}; return
        }
      }
      if(rawPath === '/config' || rawPath.startsWith('/config/')) {
        if(!['GET', 'HEAD'].includes(ctx.method)) fail(405, 'METHOD_NOT_ALLOWED')
        queryFor(url, devicePage || itemsPage ? [] : ['id','idEncoding','fieldKey'])
        await serveStatic(ctx, staticRoot, rawPath)
        return
      }
      if(rawPath === '/api/config/session') {
        if(ctx.method !== 'GET') fail(405, 'METHOD_NOT_ALLOWED')
        queryFor(url, [])
        const response = await sessionData(session,apiDeviceSingleSave)
        if(itemsRoute && session.generation !== sessions.generation) fail(503, 'UNAVAILABLE')
        if(!sessions.authenticate(token, origin)) fail(401, 'UNAUTHENTICATED')
        ctx.body = response
        return
      }
      if(itemsRoute) {
        if(ctx.method !== 'POST') fail(405, 'METHOD_NOT_ALLOWED')
        if(!sessionAuthority || session.entry !== 'items' || !session.windowManaged) fail(403, 'FORBIDDEN')
        queryFor(url, [])
        requireOrigin(ctx, origin)
        if(!equalToken(rawHeader(ctx.req,'x-csrf-token'),session.csrfToken)) fail(403,'INVALID_CSRF')
        const change = rawPath === '/api/config/change'
        const mobile = rawPath === '/api/config/mobile'
        const request = await readJson(ctx, change ? ITEMS_LIMIT : 1024)
        if(mobile) {
          if(Object.keys(request).length !== 1 || !['status','https','http','off'].includes(request.action)) fail(400, 'BAD_REQUEST')
          if(!service.itemMobile) fail(503, 'UNAVAILABLE')
        } else if(change ? typeof request.revision !== 'string' || typeof request.action !== 'string' : Object.keys(request).length) fail(400, 'BAD_REQUEST')
        // Continuation can restore the same token in a new generation while a request is streaming.
        if(session.generation !== sessions.generation) fail(503, 'UNAVAILABLE')
        if(!sessions.authenticate(token,origin)) fail(401, 'UNAUTHENTICATED')
        if(typeof service.itemInventory !== 'function') fail(503, 'UNAVAILABLE')
        const result = mobile
          ? await service.itemMobile.control(request.action, {browserToken:token, origin, csrfToken:session.csrfToken, authorizationExpiresAt:session.expiresAt})
          : await service.itemInventory(change, request, {token, origin, csrfToken:session.csrfToken, expiresAt:session.expiresAt})
        if(session.generation !== sessions.generation || !sessions.authenticate(token,origin)) fail(503, 'UNAVAILABLE')
        ctx.body = mobile ? result : itemResponse(result, true)
        return
      }
      if(rawPath === '/api/config/events') {
        if(ctx.method !== 'GET') fail(405, 'METHOD_NOT_ALLOWED')
        queryFor(url, [])
        events(ctx, token, origin, session)
        return
      }
      if(rawPath === '/api/config/scripts') {
        if(ctx.method !== 'GET') fail(405, 'METHOD_NOT_ALLOWED')
        queryFor(url, ['q', 'query', 'cursor', 'limit'])
        if(url.searchParams.has('q') && url.searchParams.has('query')) fail(400, 'BAD_REQUEST')
        const query = url.searchParams.get('q') ?? url.searchParams.get('query') ?? ''
        const cursor = url.searchParams.get('cursor') ?? undefined
        const rawLimit = url.searchParams.get('limit') ?? '50'
        if(query.length > 256 || (cursor?.length ?? 0) > 2048 || !/^[1-9][0-9]{0,2}$/.test(rawLimit) || Number(rawLimit) > 100) fail(400, 'BAD_REQUEST')
        ctx.body = await service.list(query, cursor, Number(rawLimit))
        return
      }
      if(rawPath === '/api/config/locate') {
        if(ctx.method!=='GET')fail(405,'METHOD_NOT_ALLOWED')
        queryFor(url,['id','idEncoding','fieldKey'])
        ctx.body=await (typeof service.locateWithRefresh==='function'?service.locateWithRefresh.bind(service):service.locate.bind(service))({id:url.searchParams.get('id'),idEncoding:url.searchParams.get('idEncoding')||undefined,fieldKey:url.searchParams.get('fieldKey')||undefined})
        return
      }
      if(rawPath === '/api/config/devices' || rawPath.startsWith('/api/config/devices/')) {
        queryFor(url, [])
        if(!service.apiDevices || service.host?.capabilities?.apiDevices !== true) fail(503,'UNAVAILABLE')
        const action = rawPath === '/api/config/devices' ? 'list' : rawPath.slice('/api/config/devices/'.length)
        if(!['list','create','pair','link','rotate','revoke','rename','scopes','pause','resume','dropToken','tls','certificate'].includes(action)) fail(404,'NOT_FOUND')
        if(ctx.method !== (action === 'list' ? 'GET' : 'POST')) fail(405,'METHOD_NOT_ALLOWED')
        const authorization = Object.freeze({authorizationBinding:digest(token), apiDeviceWindow:session.entry === 'apiDevices' && session.windowManaged === true, manualChoice:true, authorizationExpiresAt:session.expiresAt,
          assertAuthorized:()=>{if(Date.now() >= session.expiresAt || !sessions.authenticate(token,origin)) fail(401,'UNAUTHENTICATED')}})
        if(action === 'list') {ctx.body=await service.apiDevices.list();authorization.assertAuthorized();return}
        requireOrigin(ctx,origin)
        if(!equalToken(rawHeader(ctx.req,'x-csrf-token'),session.csrfToken)) fail(403,'INVALID_CSRF')
        const body=await readJson(ctx)
        if(action==='certificate'){
          if(service.host?.capabilities?.apiDeviceCertificateFileCopy!==true || typeof service.apiDevices.copyCertificate!=='function')fail(503,'UNAVAILABLE')
          if(Object.keys(body).length!==1 || !['cer','crt'].includes(body.format))fail(400,'BAD_REQUEST')
          authorization.assertAuthorized();ctx.body=await service.apiDevices.copyCertificate(body,authorization);authorization.assertAuthorized();return
        }
        if(action==='tls'){if(Object.keys(body).length || typeof service.apiDevices.setupTls!=='function')fail(400,'BAD_REQUEST');authorization.assertAuthorized();ctx.body=await service.apiDevices.setupTls(authorization);authorization.assertAuthorized();return}
        if(action==='link'){
          if(service.host?.capabilities?.apiDeviceInlineLink!==true || service.host?.capabilities?.apiDeviceCodePairing4!==true || typeof service.apiDevices.link!=='function')fail(503,'UNAVAILABLE')
          const reconciliation=body.action==='reconcile'
          if(reconciliation && service.host?.capabilities?.apiDeviceLinkReconcile!==true)fail(503,'UNAVAILABLE')
          if(Object.hasOwn(body,'deviceId')){
            if(!authorization.apiDeviceWindow || service.host?.capabilities?.apiDeviceTokens!==true ||
              service.host?.capabilities?.apiDeviceLinkScan!==true)fail(403,'UNAVAILABLE')
            if(Object.keys(body).sort().join(',')!=='action,deviceId,operationId,revision,scan' || body.action!=='open' ||
              body.scan!==true || !isId(body.deviceId) || !isId(body.operationId) ||
              typeof body.revision!=='string' || !/^[0-9]{1,16}$/.test(body.revision))fail(400,'BAD_REQUEST')
            authorization.assertAuthorized();ctx.body=await service.apiDevices.link(body,authorization);authorization.assertAuthorized();return
          }
          const selection=['open','update'].includes(body.action)
          const required=selection?['action','operationId','revision','name','apis',...(body.action==='update'?['id']:[])]:reconciliation?['action','operationId']:['action','id']
          const allowed=selection?[...required,'autoName','zeroScope','registerOnly',...(body.action==='open'?['scan']:[])]:required
          if(!['open','update','lease','cancel','reconcile'].includes(body.action) || Object.keys(body).some(k=>!allowed.includes(k)) || required.some(k=>!(k in body)))fail(400,'BAD_REQUEST')
          if(Object.hasOwn(body,'zeroScope')) {
            if(body.zeroScope!==true)fail(400,'BAD_REQUEST')
            if(service.host?.capabilities?.apiDeviceZeroScope!==true)fail(503,'UNAVAILABLE')
          }
          if(Object.hasOwn(body,'registerOnly')) {
            if(body.registerOnly!==true || body.zeroScope!==true || !Array.isArray(body.apis) || body.apis.length!==0)fail(400,'BAD_REQUEST')
            if(service.host?.capabilities?.apiDeviceZeroRegistration!==true)fail(503,'UNAVAILABLE')
          }
          if(Object.hasOwn(body,'scan')){
            if(body.scan!==true || body.registerOnly!==true || body.zeroScope!==true || !Array.isArray(body.apis) || body.apis.length!==0)fail(400,'BAD_REQUEST')
            if(service.host?.capabilities?.apiDeviceLinkScan!==true)fail(503,'UNAVAILABLE')
          }
          if(reconciliation && !isId(body.operationId))fail(400,'BAD_REQUEST')
          if(body.action!=='open' && !reconciliation && (typeof body.id!=='string' || !/^[a-f0-9]{32}$/.test(body.id)))fail(400,'BAD_REQUEST')
          if(selection && (!isId(body.operationId) || typeof body.revision!=='string' || !/^[0-9]{1,16}$/.test(body.revision) ||
            typeof body.name!=='string' || !body.name.trim() || body.name.length>80 || !Array.isArray(body.apis) || body.apis.length>100 ||
            !body.apis.every(isId) || new Set(body.apis).size!==body.apis.length || 'autoName' in body && typeof body.autoName!=='boolean'))fail(400,'BAD_REQUEST')
          authorization.assertAuthorized();ctx.body=await service.apiDevices.link(body,authorization);authorization.assertAuthorized();return
        }
        if(action==='scopes' && service.host?.capabilities?.apiDeviceScopeEdit!==true) fail(503,'UNAVAILABLE')
        if(action==='dropToken' && (!authorization.apiDeviceWindow || service.host?.capabilities?.apiDeviceTokens!==true))fail(403,'UNAVAILABLE')
        if(['pause','resume'].includes(action) && service.host?.capabilities?.apiDevicePause!==true) fail(503,'UNAVAILABLE')
        const keys=['create','pair'].includes(action)?['operationId','revision','name','apis']:action==='rename'?['operationId','revision','id','name']:action==='scopes'?['operationId','revision','id','apis']:action==='dropToken'?['operationId','revision','id','tokenId']:['operationId','revision','id']
        const allowed=action==='pair'?[...keys,'autoName','flow']:action==='scopes'?[...keys,'zeroScope','name']:action==='revoke'?[...keys,'inlineConfirmed']:keys
        if(Object.keys(body).some(k=>!allowed.includes(k)) || keys.some(k=>!(k in body)) || !isId(body.operationId) || typeof body.revision!=='string' || !/^[0-9]{1,16}$/.test(body.revision)) fail(400,'BAD_REQUEST')
        if('autoName' in body && typeof body.autoName!=='boolean') fail(400,'BAD_REQUEST')
        if('flow' in body && body.flow!=='link') fail(400,'BAD_REQUEST')
        if(['create','pair'].includes(action) ? typeof body.name!=='string'||!body.name.trim()||body.name.length>80||!Array.isArray(body.apis)||!body.apis.length||body.apis.length>100||!body.apis.every(isId)||new Set(body.apis).size!==body.apis.length : !isId(body.id)) fail(400,'BAD_REQUEST')
        if(action==='rename' && (typeof body.name!=='string'||!body.name.trim()||body.name.length>80)) fail(400,'BAD_REQUEST')
        if(action==='dropToken' && !isId(body.tokenId))fail(400,'BAD_REQUEST')
        if(Object.hasOwn(body,'zeroScope')) {
          if(body.zeroScope!==true)fail(400,'BAD_REQUEST')
          if(service.host?.capabilities?.apiDeviceZeroScope!==true)fail(503,'UNAVAILABLE')
        }
        if(action==='scopes' && (!Array.isArray(body.apis)||(!body.apis.length&&body.zeroScope!==true)||body.apis.length>100||!body.apis.every(isId)||new Set(body.apis).size!==body.apis.length)) fail(400,'BAD_REQUEST')
        authorization.assertAuthorized()
        // Session credentials are internal to this proven management request, never taken from its JSON body.
        const singleSaveRequested = action==='scopes' && service.host?.capabilities?.apiDeviceSingleSave===true
        const singleStateRequested = ['pause','resume'].includes(action) && service.host?.capabilities?.apiDeviceSingleState===true
        if(action==='scopes' && Object.hasOwn(body,'name')) {
          if(!singleSaveRequested || service.host?.capabilities?.apiDeviceInlineName!==true)fail(503,'UNAVAILABLE')
          if(!apiDeviceSingleSave || session.entry!=='apiDevices' || session.windowManaged!==true)fail(401,'UNAUTHENTICATED')
          if(typeof body.name!=='string' || !body.name.trim() || body.name.trim().length>80 || /\p{Cc}/u.test(body.name))fail(400,'BAD_REQUEST')
          body.name=body.name.trim()
        }
        const inlineRevoke = action==='revoke' && Object.hasOwn(body,'inlineConfirmed')
        if(inlineRevoke) {
          if(body.inlineConfirmed!==true)fail(400,'BAD_REQUEST')
          if(service.host?.capabilities?.apiDeviceInlineRevoke!==true)fail(503,'UNAVAILABLE')
          // The flag selects the in-page UI path, not the Device or Host authorization.
          delete body.inlineConfirmed
        }
        if((singleSaveRequested || singleStateRequested || inlineRevoke) && (!apiDeviceSingleSave || session.entry!=='apiDevices' || session.windowManaged!==true))
          fail(401,'UNAUTHENTICATED')
        const scopeSave = (singleSaveRequested || singleStateRequested || inlineRevoke) ? Object.freeze({origin,token,csrfToken:session.csrfToken}) : undefined
        const effectAuthorization = scopeSave ? Object.freeze({...authorization,scopeSave,...(inlineRevoke?{inlineRevoke:true}:{})}) : authorization
        ctx.body=await service.apiDevices.change(action,body,effectAuthorization)
        authorization.assertAuthorized();return
      }
      if(rawPath.startsWith('/api/config/backup/')) {
        queryFor(url,[])
        const action=rawPath.slice('/api/config/backup/'.length)
        if(!['status','directory','directory-draft','settings','password','unlock','run','preview','confirm','cancel','resolve'].includes(action))fail(404,'NOT_FOUND')
        if(ctx.method!==(action==='status'?'GET':'POST'))fail(405,'METHOD_NOT_ALLOWED')
        if(!service.backup) {
          if(action==='status'){ctx.body={format:1,state:'unavailable',directorySelected:false,pending:false,defaultRetention:10};return}
          fail(503,'UNAVAILABLE')
        }
        if(action==='status'){ctx.body=await service.backup.status();return}
        requireOrigin(ctx,origin)
        if(!equalToken(rawHeader(ctx.req,'x-csrf-token'),session.csrfToken))fail(403,'INVALID_CSRF')
        const body=await readJson(ctx)
        const authorization=Object.freeze({authorizationBinding:digest(token),manualChoice:true,authorizationExpiresAt:session.expiresAt,assertAuthorized:()=>{if(Date.now() >= session.expiresAt || !sessions.authenticate(token,origin))fail(401,'UNAUTHENTICATED')}})
        authorization.assertAuthorized()
        if(action==='settings') {
            if(Object.keys(body).length!==1||typeof body.directoryDraftId!=='string'||! /^[0-9a-f-]{36}$/.test(body.directoryDraftId))fail(400,'BAD_REQUEST')
            ctx.body=await service.backup.saveSettings(body.directoryDraftId,authorization)
          } else if(action==='confirm') {
          if(Object.keys(body).length!==2||typeof body.previewId!=='string'||body.previewId.length>128||body.confirmed!==true)fail(400,'BAD_REQUEST')
          ctx.body=await service.backup.confirm(body,authorization)
        } else if(action==='cancel'||action==='resolve') {
          if(Object.keys(body).length!==1||typeof body.previewId!=='string'||body.previewId.length>128)fail(400,'BAD_REQUEST')
          ctx.body=action==='cancel'?await service.backup.cancel(body.previewId):await service.backup.resolve(body.previewId,authorization)
        } else {
          if(Object.keys(body).length)fail(400,'BAD_REQUEST')
          ctx.body=await service.backup[{directory:'chooseDirectory','directory-draft':'stageDirectory',password:'managePassword',unlock:'unlock',run:'flush',preview:'preview'}[action]](authorization)
        }
        return
      }
      if(rawPath === '/api/config/export') {
        if(ctx.method !== 'GET') fail(405, 'METHOD_NOT_ALLOWED')
        queryFor(url, [])
        ctx.body = service.exportConfiguration()
        return
      }
      if(rawPath === '/api/config/import/preview' || rawPath === '/api/config/batch') {
        if(ctx.method !== 'POST') fail(405, 'METHOD_NOT_ALLOWED')
        queryFor(url, [])
        requireOrigin(ctx, origin)
        if(!equalToken(rawHeader(ctx.req, 'x-csrf-token'), session.csrfToken)) fail(403, 'INVALID_CSRF')
        const body = await readJson(ctx)
        const authorization = Object.freeze({authorizationBinding:digest(token),manualChoice:true,authorizationExpiresAt:session.expiresAt,assertAuthorized: () => {
          if(Date.now() >= session.expiresAt || !sessions.authenticate(token, origin)) fail(401, 'UNAUTHENTICATED')
        }})
        authorization.assertAuthorized()
        if(rawPath.endsWith('/preview')) ctx.body = service.previewImport(body)
        else {
          if(Object.keys(body).length !== 1 || !Array.isArray(body.requests)) fail(400, 'BAD_REQUEST')
          ctx.body = {results: await service.saveBatch(body.requests, authorization)}
        }
        return
      }
      const match = /^\/api\/config\/scripts\/([^/]+)(?:\/(parse|yaml|open-editor|open-source|pick-path|package))?$/.exec(rawPath)
      if(!match || !(isId(match[1])||isFileViewReference(match[1])&&service.unidentified?.has(match[1]))) fail(404, 'NOT_FOUND')
      queryFor(url, [])
      const [, id, operation] = match
      if(!operation && ctx.method === 'GET') {
        ctx.body = await service.details(id)
        return
      }
      const expected = operation === 'parse' || operation === 'open-editor' || operation === 'open-source' || operation === 'pick-path' || operation === 'package' ? 'POST' : 'PUT'
      if(ctx.method !== expected) fail(405, 'METHOD_NOT_ALLOWED')
      requireOrigin(ctx, origin)
      if(!equalToken(rawHeader(ctx.req, 'x-csrf-token'), session.csrfToken)) fail(403, 'INVALID_CSRF')
      const body = await readJson(ctx)
      // A slow body must not retain authority after expiry or a host-generation change.
      if(!sessions.authenticate(token, origin)) fail(401, 'UNAUTHENTICATED')
      const authorization = Object.freeze({authorizationBinding:digest(token),manualChoice:true,authorizationExpiresAt:session.expiresAt,assertAuthorized: () => {
        if(Date.now() >= session.expiresAt || !sessions.authenticate(token, origin)) fail(401, 'UNAUTHENTICATED')
      }})
      if(operation === 'parse') ctx.body = await service.parseYaml(id, body, authorization)
      else if(operation === 'yaml') ctx.body = await service.saveYaml(id, body, authorization)
      else if(operation === 'package') {
        if(Object.keys(body).some(key => key !== 'requestId') || Object.hasOwn(body, 'requestId') && (typeof body.requestId !== 'string' || !/^[a-f0-9]{32}$/.test(body.requestId))) fail(400, 'BAD_REQUEST')
        if(typeof service.openScriptPackage !== 'function') fail(503, 'UNAVAILABLE')
        ctx.body = await service.openScriptPackage(id, authorization, body.requestId)
      }
      else if(operation === 'pick-path') {
        if(Object.keys(body).some(key=>!['key','revision','elementIndex','listLength'].includes(key)) || typeof body.key!=='string')fail(400,'BAD_REQUEST')
        if(typeof service.pickPath!=='function')fail(503,'UNAVAILABLE')
        const {key,...target}=body
        ctx.body=await service.pickPath(id,key,authorization,target)
      }
      else if(operation === 'open-source') {
        if(Object.keys(body).length) fail(400, 'BAD_REQUEST')
        if(typeof service.openScriptFile !== 'function') fail(503, 'EDITOR_UNAVAILABLE')
        ctx.body = await service.openScriptFile(id, authorization)
      }
      else if(operation === 'open-editor') {
        if(Object.keys(body).some(key => !['key', 'fieldKey'].includes(key))) fail(400, 'BAD_REQUEST')
        ctx.body = await service.openEditor(id, body, authorization) ?? {opened: true}
      } else ctx.body = await service.save(id, body, authorization)
    } catch(error) {
      if(bootstrapOrigin) setCookie(ctx, null, bootstrapOrigin,cookieFor(bootstrapEntry))
      const safe = scrubError(error)
      ctx.status = safe.status
      if((devicePage || itemsPage) && ['GET','HEAD'].includes(ctx.method) && [401,503].includes(safe.status)) {
        const recovery = itemsPage ? ITEMS_RECOVERY_HTML : DEVICE_RECOVERY_HTML
        ctx.set('Content-Type', 'text/html; charset=utf-8')
        if(ctx.method === 'HEAD') ctx.set('Content-Length', String(Buffer.byteLength(recovery)))
        ctx.body = ctx.method === 'HEAD' ? '' : recovery
        return
      }
      if(itemsRoute && safe.status === 413) safe.message = 'The item request exceeds the 160 KiB limit.'
      if(itemsRoute && ITEM_REJECTIONS.has(safe.code)) safe.message = 'The item operation was rejected.'
      ctx.set('Content-Type', 'application/json; charset=utf-8')
      ctx.body = {error: {code: safe.code, message: safe.message ?? ERROR_MESSAGES[safe.code]}}
    }
  }
  middleware.dispose = () => {
    if(disposed) return
    disposed = true
    service.itemMobile?.revoke()
    closeAll()
    sessions.removeListener('revoke', closeAll)
    if(typeof service.off === 'function') service.off('change', changed)
    else if(typeof service.removeListener === 'function') service.removeListener('change', changed)
  }
  return middleware
}
