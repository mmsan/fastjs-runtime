/** Create an independent window placeholder before the host has supplied a handle. */
export function emptyWindow() {
  return {
    title: '', process: '', hwnd: '', className: '', filePath: '', dir: '', clipboard: '',
    x: 0, y: 0, width: 0, height: 0, monitor: null, screens: [],
  }
}

/** Restore host history on reconnect and advance it only for a distinct foreground window. */
export function updateWindowHistory(state, current) {
  const previous = state.currentWindow
  if(current.skipFocusCommands && Object.hasOwn(current, 'lastFocusContent')) {
    state.lastWindow = current.lastFocusContent ?? {}
  } else if(previous?.hwnd && (previous.hwnd !== current.hwnd || previous.process !== current.process)) {
    delete previous.lastFocusContent
    state.lastWindow = previous
  }
  current.lastFocusContent = state.lastWindow
  state.currentWindow = current
}
