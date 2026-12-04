//  ➞ baf54c4e46c743d1947afee43312b81e


/**
 * Convert a name to kebab case
 * @param {string} name - Name
 * @returns {string} Kebab-case name
 */
export function middleLineName (name) {
  return humpName(name).replace(/([A-Z])/g, '-$1').toLowerCase();
}
/**
 * Convert a name to snake case
 * @param {string} name - Name
 * @returns {string} Snake-case name
 */
export function underlineName (name) {
  return humpName(name).replace(/([A-Z])/g, '_$1').toLowerCase();
}

/**
 * Convert a name to space-separated words
 * @param {string} name - Name
 * @returns {string} Space-separated name
 */
export function spaceName (name) {
  return humpName(name).replace(/([A-Z])/g, ' $1').toLowerCase();
}

/**
 * Convert a name to lower camel case
 * @param {string} name - Name
 * @returns {string} Lower-camel-case name
 */
export function humpName (name) {

  let hump = name

  if (/(\w+[-]{1}\w+)+/.test(hump)) {
    hump = hump.replace(/-(\w)/g, x => x.slice(1).toUpperCase())
  }

  if (/(\w+[_]{1}\w+)+/.test(hump)) {
    hump = hump.replace(/_(\w)/g, x => x.slice(1).toUpperCase())
  }

  if (/(\w+ \w+)+/.test(hump)) {
    hump = hump.replace(/ (\w)/g, x => x.slice(1).toUpperCase())
  }

  // Lowercase the first letter
  if (/^[A-Z]/.test(hump)) {
    hump = hump.replace(/^[A-Z]/g, x => x.toLowerCase())
  }
  return hump
}


