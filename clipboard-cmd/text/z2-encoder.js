// 加密 解密
// @id 2EOSK9bTsa320XH9f2Dy9w

const fullCipherPattern = /^\*\*\*([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{4}|[A-Za-z0-9+/]{3}=|[A-Za-z0-9+/]{2}==)$/
const embeddedCipherPattern = /\*\*\*.*?(?=[\s'"`@;,\)\]]|$)/
const embeddedCipherReplacePattern = /\*\*\*.*?(?=[\s'"`@;,\)\]]|$)/g

export const getCmds = async ({isForCode, text}) => {
  if(isForCode) return
  if(!f.encoder.isEncryptionConfigured()) {
    if(_.size(text)>10000 || text.startsWith('***') || embeddedCipherPattern.test(text)) return
    return {cmds: [{name: ` ➞ ${f.t("加密")}`, isDefault: true, needsEncryptionPassword: true}]}
  }
  let result = {
    cmds: [],
    cmdsHigh: [],
  }
  if(fullCipherPattern.test(text)) {
    const plaintext = f.encoder.decode(text)
    if(plaintext === undefined) throw new Error(f.t("密文无法解密"))
    await f.info(plaintext, true, {tag: '__temp'})
    result.cmdsHigh.push({
      name: ` ➞ ${f.t("解密并复制")}`,
      text_: text,
      isCopy: true,
      isDecode: true,
    })
  } else if(embeddedCipherPattern.test(text)) {
    const plaintext = _.replace(text, embeddedCipherReplacePattern, cipher => {
      const decoded = f.encoder.decode(cipher)
      if(decoded === undefined) throw new Error(f.t("密文无法解密"))
      return decoded
    })
    await f.info(plaintext, true, {tag: '__temp'})
    result.cmdsHigh.push({
      name: ` ➞ ${f.t("解密")} ➞ ${f.t("复制")}`,
      text_: text,
      isCopy: true,
      isDecode: true,
    })
  } else if(text.startsWith('***')) {
    return result
  } else {
    if (_.size(text)>10000) return
    let text_ = f.encoder.encode(text)
    result.cmds.push({name: ` ➞ ${f.t("加密")}`, text_})
  }

  return result

};

export const run = async ({text_, isCopy, isDecode, needsEncryptionPassword}) => {
  // A setup-only candidate never carries a replacement, including on older Hosts.
  if(needsEncryptionPassword) return
  let text = text_
  if(isDecode) {
    if(fullCipherPattern.test(text_)) {
      text = f.encoder.decode(text_)
      if(text === undefined) throw new Error(f.t("密文无法解密"))
    } else {
      let decoded = false
      text = _.replace(text_, embeddedCipherReplacePattern, cipher => {
        const plaintext = f.encoder.decode(cipher)
        if(plaintext === undefined) return cipher
        decoded = true
        return plaintext
      })
      if(!decoded) throw new Error(f.t("密文无法解密"))
    }
  }
  if(isCopy) {
    f.copyText(text)
  } else {
    await f.pasteWithoutPosition(text)
  }
};
