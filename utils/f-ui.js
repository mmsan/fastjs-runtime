import _ from 'lodash'
import md5 from 'md5'
import {bindScriptCallback} from './script-identity.js'

/**
 * Generate a UI command link for copying text or invoking a callback
 * @param {string|Function} textOrCb - Text or callback
 * @param {...*} args - Callback arguments
 * @returns {Promise<string>} Copy command link
 */
export async function copyUi(textOrCb, ...args) {
  if(_.isString(textOrCb) && /^[\u4E00-\u9FA5A-Za-z0-9_ ,;@#$%^&*+/\\?<>`~|'".?!-]{1,50}$/g.test(textOrCb)) {
    return `[//${f.icon.copy}//](@copy ${textOrCb})(${f.tLong({"zh-CN": "复制", "en": "Copy", "zh-TW": "複製", "ja": "コピー", "es": "Copiar", "de": "Kopieren", "fr": "Copier", ko: "복사"})})`
  }
  
  if(_.isFunction(textOrCb)) {
    f.__copyCbs = f.__copyCbs || {}
    let id = _.uniqueId('__cb')
    f.__copyCbs[id] = bindScriptCallback(textOrCb)
    return `[//${f.icon.copy}//](@copy ${id} ${_.join(args, ' ')})(${f.tLong({"zh-CN": "复制", "en": "Copy", "zh-TW": "複製", "ja": "コピー", "es": "Copiar", "de": "Kopieren", "fr": "Copier", ko: "복사"})})`
  }
  
  let id = md5(textOrCb)
  if(!(await f.db.hexists('temp', id))) {
    await f.db.hset('temp', id, textOrCb)
  }
  return `[//${f.icon.copy}//](@copy ${id})(${f.tLong({"zh-CN": "复制", "en": "Copy", "zh-TW": "複製", "ja": "コピー", "es": "Copiar", "de": "Kopieren", "fr": "Copier", ko: "복사"})})`
}
