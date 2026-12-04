import * as crypto from 'node:crypto'

// COMPATIBILITY WARNING: format 1 is a persistent recovery contract, not tunable defaults.
// Freeze AES-256-GCM, version/AAD bytes, 12-byte nonce, 16-byte tag and envelope order.
// Its key uses open Host NFC/UTF-8 and PBKDF2-SHA256/600000/salt FastGoTo.LocalContent.v1/32 bytes.
// Changing any of these in place can strand user ciphertext. Introduce a new format, retain old
// derivation/decryption and plan explicit migration; never overwrite the format-1 rules.
// Every encryption still needs a fresh random nonce: a fixed derived key NEVER means a fixed GCM IV.
const version = 1
const headerLength = 13
const tagLength = 16
const aad = Buffer.concat([Buffer.from('FastGoTo.LocalContent.v1', 'ascii'), Buffer.from([version])])

/** Creates authenticated encryption with a fresh random nonce for every operation. */
export function contentCipher(key) {
  if (!Buffer.isBuffer(key) || key.length !== 32) throw Object.assign(new Error('请先配置内容加密密码'), {code: 'CONTENT_PASSWORD_REQUIRED'})
  const header = Buffer.concat([Buffer.from([version]), crypto.randomBytes(12)])
  const cipher = crypto.createCipheriv('aes-256-gcm', key, header.subarray(1), {authTagLength: tagLength})
  cipher.setAAD(aad)
  return {header, cipher}
}

/** Encrypts bytes as version, random nonce, ciphertext and authentication tag. */
export function encryptContent(data, key) {
  const {header, cipher} = contentCipher(key)
  return Buffer.concat([header, cipher.update(data), cipher.final(), cipher.getAuthTag()])
}

/** Authenticates the complete envelope before returning any plaintext. */
export function decryptContent(data, key) {
  try {
    if (!Buffer.isBuffer(key) || key.length !== 32 || data.length < headerLength + tagLength || data[0] !== version) {
      throw new Error()
    }
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, data.subarray(1, headerLength), {authTagLength: tagLength})
    decipher.setAAD(aad)
    decipher.setAuthTag(data.subarray(-tagLength))
    const plaintext = decipher.update(data.subarray(headerLength, -tagLength))
    try {
      return Buffer.concat([plaintext, decipher.final()])
    } finally {
      plaintext.fill(0)
    }
  } catch {
    throw Object.assign(new Error('内容解密失败: 密码不匹配或密文无效'), {code: 'CONTENT_DECRYPT_FAILED'})
  }
}
