// Existing FastJS channels and keys; field names match their C# counterparts

export const Listen = {
  ToContext: 'context',
  ToRunJsCmd: 'runJsCmd',
  ToIsJsServerStart: 'isJsServerStart',
  ToRefreshJsServer: 'refreshJsServer',
  ToCliipboardContent: 'clipboardContent',
  ToCliipboardRun: 'clipboardRun',
  ToFocusCmdContent: 'focusCmdContent',
  ToWindowLocationChanged: 'windowLocationChanged',
  ToFocusCmdCancel: 'focusCmdCancel',
  ToFocusCmdRun: 'focusCmdRun',
  ToStopJsServer: 'stopJsServer',
  ToOnInput: 'onInput',
  CtrlAltI: 'ctrlAltI',
  CtrlAltK: 'ctrlAltK',
  CtrlAltJ: 'ctrlAltJ',
  CtrlAltL: 'ctrlAltL',
  RequestCommon: 'requestCommon',
  Ctrl3: 'ctrl3',
  Ctrl4: 'ctrl4',
  Ctrl5: 'ctrl5',
  Ctrl6: 'ctrl6',
  OnClipboardChange: 'onClipboardChange',
  PythonToJs: 'pythonToJs',
}

export const To = {
  ListenCmdResult: 'result',
  ListenCopyText: 'copyText',
  ListenClipboardReturnCmd: 'clipboardReturntCmd',
  ListenFocusReturnCmd: 'focusReturnCmd',
  HotkeyFromJs: 'hotkeyFromJs',
  JsToPython: 'jsToPython',
}

export const Key = {
  TranslateDic: 'translateDic',
}
