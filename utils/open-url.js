/** Open an explicitly selected ordinary URL without command-shell interpolation. */
import {execFile} from 'node:child_process'

export function openUrl(value) {
  // Do not let URL parsing silently discard control characters or accept objects.
  if(typeof value !== 'string' || /[\u0000-\u001f\u007f]/.test(value)) {
    throw new TypeError('Expected an ordinary URL without control characters')
  }
  // The existing nested-link extractor also returns bare www. addresses.
  const input = value.trim()
  const url = new URL(/^www\./i.test(input) ? `http://${input}` : input)
  if(!['http:', 'https:', 'ftp:', 'file:'].includes(url.protocol)) {
    throw new Error('Only HTTP(S), FTP and file URLs can be opened')
  }
  // Keep file/FTP associations and credentials supported by the existing extractor.
  // This dispatches an explicit user action; it does not probe or fetch the target.
  const executable = process.platform === 'win32' ? 'rundll32.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open'
  const args = process.platform === 'win32' ? ['url.dll,FileProtocolHandler', url.href] : [url.href]
  return new Promise((resolve, reject) => execFile(executable, args, {shell: false, windowsHide: true, timeout: 5000}, error => error ? reject(error) : resolve()))
}
