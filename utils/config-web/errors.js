/** Public errors never contain source, secrets, authorization tickets, or raw parser input. */
export class ConfigError extends Error {
  constructor(code, message, status = 400, details) {
    super(message)
    this.code = code
    this.status = status
    if(details) this.details = details
  }
}
export function invariant(ok, code, message, status = 400) {
  if(!ok) throw new ConfigError(code, message, status)
}
