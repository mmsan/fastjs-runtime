/** Explicit application adapter defaults; this module never reads or persists settings. */
let current
const allowed = new Set(['speechEndpoint', 'restartScript', 'editorExecutable', 'activationScript',
  'additionalProjectRoots', 'pronunciationAudioDirectory', 'csharpProjectRoot',
  'resolveWorkDirectory', 'developmentWindowMatcher'])
export function configureEnvironmentDefaults(options) {
  if (!options || typeof options !== 'object' || Array.isArray(options) ||
      Object.keys(options).some(key => !allowed.has(key))) throw new TypeError('Invalid environment defaults')
  for (const [key,value] of Object.entries(options)) {
    if (['resolveWorkDirectory','developmentWindowMatcher'].includes(key)) {
      if (typeof value !== 'function') throw new TypeError('Environment adapter callback must be a function')
    } else if (key === 'additionalProjectRoots') {
      if (!Array.isArray(value) || value.some(root => typeof root !== 'string')) throw new TypeError('Project roots must be strings')
    } else if (typeof value !== 'string') throw new TypeError('Environment paths and endpoints must be strings')
  }
  if (current) throw new Error('An environment adapter is already active')
  const value = Object.freeze({...options,
    ...(options.additionalProjectRoots ? {additionalProjectRoots: Object.freeze([...options.additionalProjectRoots])} : {})})
  const registration = {value}
  current = registration
  return {dispose() { if (current === registration) current = undefined }}
}
export function environmentDefaults() { return current?.value || {} }
