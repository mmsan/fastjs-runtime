import * as fs from "fs";
import * as zlib from "zlib";
import * as crypto from "crypto";
import {pipeline} from 'node:stream/promises'
import {contentCipher, encryptContent, decryptContent} from './password-cipher.js'


const getFileContent = function (filePath, cb) {
  fs.readFile(filePath, function (err, buf) {
    cb(err, buf)
  })
}

// Encryption and decryption--------------------------------------------------------------

let encryptionMaterial
let configurationOwner

/** Installs only a Host-derived content key; raw passwords are never accepted here. */
export function configureEncryption({contentPassword = ''} = {}) {
  const owner = Symbol('encryption configuration')
  configurationOwner = owner
  encryptionMaterial?.fill(0)
  encryptionMaterial = undefined
  if (contentPassword !== '') {
    if (typeof contentPassword !== 'string' || !contentPassword.startsWith('FGC1:')) {
      throw Object.assign(new Error('内容加密配置无效, 请重新保存内容加密密码'), {code: 'CONTENT_PASSWORD_INVALID'})
    }
    const encoded = contentPassword.slice(5)
    const material = Buffer.from(encoded, 'base64')
    if (material.length !== 32 || material.toString('base64') !== encoded) {
      material.fill(0)
      throw Object.assign(new Error('内容加密配置无效, 请重新保存内容加密密码'), {code: 'CONTENT_PASSWORD_INVALID'})
    }
    encryptionMaterial = material
  }
  return {
    /** Erases the active key only when this configuration still owns it. */
    dispose() {
      if (configurationOwner !== owner) return
      configurationOwner = undefined
      encryptionMaterial?.fill(0)
      encryptionMaterial = undefined
    },
  }
}

/** Reports whether content encryption has an active Host-derived key. */
export function isEncryptionConfigured() {
  return encryptionMaterial !== undefined
}

/** Requires the configured Host-derived key before persistent encryption. */
function requireEncryptionKey() {
  if (!encryptionMaterial) throw Object.assign(new Error('请先配置内容加密密码'), {code: 'CONTENT_PASSWORD_REQUIRED'})
  return encryptionMaterial
}

/**
 * Compute the MD5 digest of a string or buffer
 * @param {string|Buffer} str - Content to hash
 * @returns {string} Hexadecimal MD5 digest
 */
export function md5(str) {
  let md5sum = crypto.createHash('md5')
  md5sum.update(str)
  str = md5sum.digest('hex')
  return str
}

/**
 * Encrypt text and prepend the encoding marker
 * Example: abc ➞ ***XXXXXXXXXXXXX
 * @param {string} text - Text to encrypt
 * @returns {string} Base64 ciphertext with the encoding marker
 */
export function encode(text) {
  return '***' + encryptContent(Buffer.from(text, 'utf8'), requireEncryptionKey()).toString('base64')
}

/** Encodes a temporary string token without encryption, preserving UTF-16 code units. */
export function encodeToken(text) {
  return 'z' + Buffer.from(text, 'utf16le').toString('hex')
}

/** Restores a temporary token without decryption; ordinary text returns undefined. */
export function decodeToken(text) {
  if (!/^z(?:[a-f0-9]{4})*$/.test(text)) return
  return Buffer.from(text.slice(1), 'hex').toString('utf16le')
}

/** Encrypts compressed file bytes with the configured Host-derived key. */
function encodeBuf(text) {
  return encryptContent(text, requireEncryptionKey())
}

/** Decodes canonical marked ciphertext after authenticating it; ordinary text returns undefined. */
export function decode(text) {
  if (typeof text !== 'string' || !text.startsWith('***')) return
  const encoded = text.slice(3)
  const bytes = Buffer.from(encoded, 'base64')
  if (bytes.toString('base64') !== encoded) throw Object.assign(new Error('内容解密失败: 密码不匹配或密文无效'), {code: 'CONTENT_DECRYPT_FAILED'})
  return decryptContent(bytes, encryptionMaterial).toString('utf8')
}

/** Authenticates and decompresses file bytes before any destination write. */
function decodeBuf(text) {
  return unzip(decryptContent(text, encryptionMaterial))
}

/**
 * Decode Base64 text and compress the resulting bytes with Gzip
 * @param {string} strText - Base64 text
 * @returns {Buffer} Gzip data
 */
export function gzip(strText) {
  return zlib.gzipSync(Buffer.from(strText, 'base64'))
}

/**
 * Decompress a Gzip buffer
 * @param {Buffer|Uint8Array} buffer - Gzip data
 * @returns {Buffer} Decompressed data
 */
export function unzip(buffer) {
  return zlib.unzipSync(buffer)
}

/**
 * Compress and encrypt a file into its .m companion file
 * @param {string} filePath - Path of the file to encrypt
 */
export function encodeFile(filePath) {
  requireEncryptionKey()
  if (!fs.existsSync(filePath)) {
    return
  }

  let mPath = filePath + '.m'

  // An up-to-date encrypted file already exists
  let sourceFileTime = fs.statSync(filePath).mtime
  let isOld = fs.existsSync(mPath) &&
    sourceFileTime.getTime() < fs.statSync(mPath).mtime.getTime()
  if (isOld) {
    return
  }
  try {
    let buf = fs.readFileSync(filePath)
    let bpstr = Buffer.from(buf)
    let encodeBuffer = encodeBuf(zlib.gzipSync(bpstr))
    fs.writeFileSync(mPath, encodeBuffer)
    fs.utimesSync(mPath, sourceFileTime, sourceFileTime)
  } catch (e) {
    console.error(e)
  }

}

/**
 * Compress and encrypt a file asynchronously, replace its .m companion when complete, and preserve the source timestamp.
 * @param {string} filePath - Path of the file to encrypt
 * @returns {Promise<void>} Resolves when encryption completes; rejects on failure while preserving the previous encrypted file
 */
export async function encodeFileAsync(filePath) {
  const material = Buffer.from(requireEncryptionKey())
  let temporaryPath
  try {
    let source
    try {
      source = await fs.promises.stat(filePath)
    } catch (error) {
      if (error.code === 'ENOENT') return
      throw error
    }
    const mPath = filePath + '.m'
    const encoded = await fs.promises.stat(mPath).catch(error => {
      if (error.code !== 'ENOENT') throw error
    })
    if (encoded && source.mtimeMs < encoded.mtimeMs) return

    const {header, cipher} = contentCipher(material)
    temporaryPath = mPath + '.' + crypto.randomUUID() + '.tmp'
    await fs.promises.writeFile(temporaryPath, header, {flag: 'wx'})
    await pipeline(fs.createReadStream(filePath), zlib.createGzip(), cipher,
      fs.createWriteStream(temporaryPath, {flags: 'a'}))
    await fs.promises.appendFile(temporaryPath, cipher.getAuthTag())
    await fs.promises.utimes(temporaryPath, source.mtime, source.mtime)
    await fs.promises.rename(temporaryPath, mPath)
  } finally {
    material?.fill(0)
    if (temporaryPath) await fs.promises.rm(temporaryPath, {force: true})
  }
}

/**
 * Decrypt and decompress a file into the path with its final two characters removed
 * @param {string} filePath - Path of the file to decrypt
 */
export function decodeFile(filePath) {
  getFileContent(filePath, function (err, buf) {
    if (err) {
      console.error('decode file error:', err.message)
      return
    }
    try {
      const decoded = decodeBuf(buf)
      if (!decoded) return
      const plaintext = decoded
      const sourceFileTime = fs.statSync(filePath).mtime
      const resultPath = filePath.slice(0, -2)
      fs.writeFileSync(resultPath, plaintext)
      fs.utimesSync(resultPath, sourceFileTime, sourceFileTime)
    } catch (error) {
      console.error('decode file error:', error.message)
    }
  })
}


/**
 * Decode a .m file when its decoded companion is absent or no newer than the encoded file
 * @param {string} filePath - Path of the file to decrypt
 * @returns {void} Starts decoding when needed; no content is returned
 */
export function decodeFileSafe(filePath) {
  if (filePath.endsWith('.m')) {
    let unCodeFile = filePath.substr(0, filePath.length - 2)

    let isOld = fs.existsSync(unCodeFile) &&
      fs.statSync(filePath).mtime.getTime() <
      fs.statSync(unCodeFile).mtime.getTime()

    if (!isOld) {
      decodeFile(filePath)
    }

  }
}



































