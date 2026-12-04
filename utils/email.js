import Imap from 'imap'
import mailparser from 'mailparser'
import {execFileSync} from 'node:child_process'
import {decode} from './encoder.js'

const {simpleParser} = mailparser

const resUntagged = Imap.prototype._resUntagged
Imap.prototype._resUntagged = function(info) {
  if(info.type === 'fetch' && !this._curReq) return this.emit('update', info.num, info.text)
  return resUntagged.call(this, info)
}

const connect = Imap.prototype.connect
Imap.prototype.connect = function(...args) {
  const result = connect.apply(this, args)
  const parser = this._parser
  const [onBody] = parser.listeners('body')
  parser.removeListener('body', onBody)
  parser.on('body', (stream, info) => !this._curReq ? stream.resume() : onBody(stream, info))
  return result
}

/** Reads the shared mailbox configuration from the process environment */
export function emailConfig() {
  const user = environmentValue('FAST_EMAIL_USER')?.trim()
  const encodedPass = environmentValue('FAST_EMAIL_PASS')
  if(!user && !encodedPass) return
  const password = decode(encodedPass) || encodedPass
  if(!user || !password) throw new Error('FAST_EMAIL_USER and FAST_EMAIL_PASS must both be set')
  return {
    user,
    password,
    host: process.env.FAST_EMAIL_IMAP_HOST || 'imap.126.com',
    port: Number(process.env.FAST_EMAIL_IMAP_PORT || 993),
    tls: true,
  }
}

/** Reads a process variable, or the Windows user value when Fast started before it was set */
function environmentValue(name) {
  if(process.platform !== 'win32') return process.env[name]
  try {
    const value = execFileSync('powershell.exe', ['-NoProfile', '-Command', `[Environment]::GetEnvironmentVariable('${name}', 'User')`], {encoding: 'utf8', windowsHide: true}).trim()
    return process.env[name] = value || process.env[name]
  } catch {
    return process.env[name]
  }
}

/** Creates a reusable IMAP client with search, fetch, and IDLE subscriptions */
export function createImapClient(config) {
  return new ImapClient(config)
}

/** Identifies temporary transport failures without hiding authentication errors */
export function isEmailConnectionError(error) {
  if(isAuthenticationError(error)) return false
  return ['ENETDOWN', 'ENETUNREACH', 'EHOSTUNREACH', 'ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ECONNRESET', 'EPIPE', 'ETIMEDOUT'].includes(error?.code)
    || error?.source === 'timeout' || error?.source === 'socket-timeout'
}

class ImapClient {
  #config
  #imap
  #mailbox = 'INBOX'
  #ready
  #reconnectTimer
  #stopped = false
  #refreshing = false
  #refreshAgain = false
  #subscriptions = new Set()

  constructor(config) {
    this.#config = config
  }

  /** Connects and opens a mailbox so the server can deliver IDLE events */
  start(mailbox = 'INBOX') {
    this.#stopped = false
    this.#mailbox = mailbox
    if(this.#imap) return this.#ready
    const imap = this.#imap = new Imap(this.#config)
    this.#ready = new Promise((resolve, reject) => {
      const disconnected = error => {
        if(this.#imap !== imap) return
        this.#disconnect(imap, error)
        reject(error)
      }
      imap.once('ready', async () => {
        try {
          if(this.#config.id) imap.id(this.#config.id)
          await new Promise((resolve, reject) => imap.openBox(this.#mailbox, false, error => error ? reject(error) : resolve()))
          resolve()
          this.#refresh().catch(this.#report)
        } catch(error) {
          disconnected(error)
        }
      })
      imap.once('error', disconnected)
      imap.once('end', () => disconnected(Object.assign(new Error('IMAP connection ended'), {code: 'ECONNRESET'})))
      imap.on('mail', () => this.#refresh().catch(this.#report))
      imap.connect()
    })
    return this.#ready
  }

  /** Stops the connection and its reconnect timer */
  stop() {
    this.#stopped = true
    clearTimeout(this.#reconnectTimer)
    this.#imap?.destroy()
    this.#imap = null
    this.#ready = null
  }

  /** Searches the selected mailbox and returns message UIDs */
  async search(criteria) {
    await this.start(this.#mailbox)
    const imap = this.#imap
    return new Promise((resolve, reject) => imap.search(criteria, (error, uids) => error ? reject(error) : resolve(uids || [])))
  }

  /** Fetches and parses messages by UID */
  async fetch(uids) {
    if(!uids?.length) return []
    await this.start(this.#mailbox)
    const imap = this.#imap
    return new Promise((resolve, reject) => {
      const messages = []
      const fetcher = imap.fetch(uids, {bodies: ''})
      fetcher.once('error', reject)
      fetcher.on('message', message => {
        let attributes = {}
        let parsed = Promise.resolve({})
        message.once('attributes', value => attributes = value)
        message.once('body', stream => parsed = simpleParser(stream))
        message.once('end', () => messages.push(parsed.then(mail => toMessage(attributes, mail))))
      })
      fetcher.once('end', () => Promise.all(messages).then(resolve, reject))
    })
  }

  /** Adds IMAP flags to a message */
  async setFlags(uid, flags) {
    const values = (Array.isArray(flags) ? flags : [flags]).map(flag => `\\${String(flag).replace(/[^A-Za-z]/g, '')}`).filter(flag => flag !== '\\')
    if(!values.length) return
    await this.start(this.#mailbox)
    return new Promise((resolve, reject) => this.#imap.setFlags(uid, values, error => error ? reject(error) : resolve()))
  }

  /** Runs a handler once after connecting and whenever new mail arrives */
  subscribe(criteria, handler) {
    if(typeof handler !== 'function') throw new TypeError('Email subscription handler must be a function')
    const subscription = {criteria, handler}
    this.#subscriptions.add(subscription)
    return () => this.#subscriptions.delete(subscription)
  }

  async #refresh() {
    if(this.#refreshing) {
      this.#refreshAgain = true
      return
    }
    this.#refreshing = true
    try {
      do {
        this.#refreshAgain = false
        for(const {criteria, handler} of this.#subscriptions) {
          const uids = await this.search(typeof criteria === 'function' ? await criteria() : criteria)
          await handler(await this.fetch(uids))
        }
      } while(this.#refreshAgain)
    } finally {
      this.#refreshing = false
    }
  }

  #disconnect(imap, error) {
    if(this.#imap !== imap) return
    this.#imap = null
    this.#ready = null
    if(this.#stopped || isAuthenticationError(error)) return
    clearTimeout(this.#reconnectTimer)
    this.#reconnectTimer = setTimeout(() => this.start(this.#mailbox).catch(this.#report), 30_000)
  }

  #report(error) {
    if(isEmailConnectionError(error)) return
    f.error('Email subscription failed: ' + error?.message,  false, 'email')
  }
}

function isAuthenticationError(error) {
  return error?.source === 'authentication' || /auth|login|password|credential/i.test(error?.message || '')
}

function toMessage(attributes, mail) {
  const from = mail.from?.value?.[0] || {}
  const to = mail.to?.value?.[0] || {}
  return {
    uid: attributes.uid,
    flags: attributes.flags || [],
    subject: mail.subject || '',
    from: from.address || '',
    fromName: from.name || '',
    to: to.address || '',
    date: mail.date || null,
    text: mail.text || '',
    attachments: mail.attachments || [],
  }
}
