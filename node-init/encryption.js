// 本地加解密配置
// @title 本地加解密配置
// @id 0lkcTRxCaLdhg1Bq4H4hyA
// @desc 选中文字后按 F24，选择“加密”将其替换为密文；选中密文后按 F24，即可查看解密内容，也可复制或替换原文。适用于笔记、代码等文本。
import {configureEncryption} from '../utils/encoder.js'

// @config contentPassword password
// @label 加密密码
// @desc 用于本地加密和解密，不保存原始密码。换电脑后使用同一密码，也能解密之前的内容。更换密码后，旧内容仍需原密码，请妥善保管。
const contentPassword = ''
/** Installs vault configuration and participates in existing reload/disable cleanup. */
export function main() {
  return configureEncryption({contentPassword})
}
