// @id 6xC3KTkzERoDeXXmOrxcIb
export function onMessage(msg, ws) {
  const currentWindow = f.fast.currentWindow || {}
  const hwnd = String(currentWindow.process || '').toLowerCase() === 'chrome'
    ? currentWindow.hwnd || ''
    : ''
  ws.send(JSON.stringify({tid: msg.tid, hwnd}))
}
