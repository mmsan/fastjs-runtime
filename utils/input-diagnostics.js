import {appendFileSync, existsSync, statSync} from 'node:fs'
import {join} from 'node:path'

/** Writes bounded local diagnostics directly, without opening or queuing application UI. */
export function writeInputDiagnostic(record) {
  try {
    if(!process.env.LOCALAPPDATA) return
    const file = join(process.env.LOCALAPPDATA, 'FastGoTo', 'Logs', 'codex-input-diagnostic.jsonl')
    if(existsSync(file) && statSync(file).size >= 1024 * 1024) return
    appendFileSync(file, JSON.stringify({at: new Date().toISOString(), ...record}) + '\n', 'utf8')
  } catch {
    // Diagnostics must not change the command result when logging is unavailable.
  }
}
