// @id 4VHBQk5KT2yGk9UGQDsaJu
// @config allowedIPs list<string>
// @label 允许访问的 IP
// @desc 留空仅本机；支持完整 IP、192.168.*.*；单独 * 允许所有来源（含公网）。
const allowedIPs = []

export function main({text}, transport) {
  if (!text) return
  if (f.isSleep()) return

  f.show(text)
  if (transport?.channel === 'https') f.showOk()
}


