/**
 * Expose readable names without copying mutable state. Parser aliases stay
 * non-enumerable to preserve existing object spreads and serialized results.
 * @template {object} T
 * @template {Record<string, string>} A
 * @param {T} target
 * @param {A} aliases
 * @param {boolean} enumerable
 * @returns {T & {[K in keyof A]: T[A[K] & keyof T]}}
 */
export function withAliases(target, aliases, enumerable = false) {
  for(const [name, original] of Object.entries(aliases)) {
    if(name in target) throw new Error('Duplicate utility name: ' + name)
    Object.defineProperty(target, name, {
      configurable: true,
      enumerable,
      get() { return this[original] },
      set(value) { this[original] = value }
    })
  }
  return /** @type {any} */ (target)
}
