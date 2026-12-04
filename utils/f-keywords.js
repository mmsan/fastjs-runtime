const _keywords = ['true', 'false', 'if', 'else', 'return', 'for', 'case', 'switch', 'break', 'continue', 'const', 'yield', 'async', 'await', 'while', '_', 'this', 'do', 'f']
const commonKeys = ['f', '_', ..._keywords]
const jsKeys = ['case', 'catch', 'char', 'class', 'const', 'continue', 'debugger', 'default', 'delete', 'do', 'double', 'else', 'enum', 'eval', 'export', 'extends', 'false', 'final', 'finally', 'float', 'for', 'function', 'goto', 'if', 'implements', 'import', 'in', 'instanceof', 'int', 'interface', 'let', 'long', 'native', 'new', 'null', 'package', 'private', 'protected', 'public', 'return', 'short', 'static', 'super', 'switch', 'synchronized', 'this', 'throw', 'throws', 'transient', 'true', 'try', 'typeof', 'var', 'void', 'volatile', 'while', 'with', 'yield', ...commonKeys]
const pyKeys = ['and', 'as', 'assert', 'break', 'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'False', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not', 'None', 'or', 'pass', 'raise', 'return', 'try', 'True', 'while', 'with', 'yield', ...commonKeys]
const csKeys = ['abstract', 'as', 'base', 'bool', 'break', 'byte', 'case', 'catch', 'char', 'checked', 'class', 'const', 'continue', 'decimal', 'default', 'delegate', 'do', 'double', 'else', 'enum', 'event', 'explicit', 'extern', 'false', 'finally', 'fixed', 'float', 'for', 'foreach', 'goto', 'if', 'implicit', 'in', 'int', 'interface', 'internal', 'is', 'lock', 'long', 'namespace', 'new', 'null', 'object', 'operator', 'out', 'override', 'params', 'private', 'protected', 'public', 'readonly', 'ref', 'return', 'sbyte', 'sealed', 'short', 'sizeof', 'stackalloc', 'static', 'string', 'struct', 'switch', 'this', 'throw', 'true', 'try', 'typeof', 'uint', 'ulong', 'unchecked', 'unsafe', 'ushort', 'using', 'virtual', 'void', 'volatile', 'while', 'var', ...commonKeys]
const javaKeys = ['boolean', 'int', 'long', 'short', 'byte', 'float', 'double', 'char', 'class', 'interface', 'if', 'else', 'do', 'while', 'for', 'switch', 'case', 'default', 'break', 'continue', 'return', 'try', 'catch', 'finally', 'public', 'protected', 'private', 'final', 'void', 'static', 'strict', 'abstract', 'transient', 'synchronized', 'volatile', 'native', 'package', 'import', 'throw', 'throws', 'extends', 'implements', 'this', 'super', 'instanceof', 'new', 'true', 'false', 'null', 'goto', 'const', ...commonKeys]
const cKeys = ['auto', 'break', 'case', 'char', 'const', 'continue', 'default', 'do', 'double', 'else', 'enum', 'extern',
  'float', 'for', 'goto', 'if', 'int', 'long', 'register', 'return', 'short', 'signed', 'sizeof', 'static',
  'struct', 'switch', 'typedef', 'union', 'unsigned', 'void', 'volatile', 'while', 'inline', ...commonKeys]
const rsKeys = ['as', 'async', 'await', 'break', 'const', 'continue', 'crate', 'dyn', 'else', 'enum', 'extern', 'false', 'fn', 'for', 'if', 'impl', 'in', 'let', 'loop', 'match', 'mod', 'move', 'mut', 'pub', 'ref', 'return', 'Self', 'self', 'static', 'struct', 'super', 'trait', 'true', 'type', 'union', 'unsafe', 'use', 'where', 'while', 'abstract', 'alignof', 'become', 'box', 'do', 'final', 'macro', 'offsetof', 'override', 'priv', 'proc', 'pure', 'sizeof', 'typeof', 'unsized', 'virtual', 'yield', ...commonKeys]

/**
 * Return keywords for the current editor language
 * @returns {string[]} Language keyword list
 */
export function keywords() {
  switch(f.editCodeType) {
    case 'py':
      return pyKeys
    case 'js':
      return jsKeys
    case 'cs':
      return csKeys
    case 'java':
      return javaKeys
    case 'c':
      return cKeys
    case 'rs':
      return rsKeys
    default:
      return _keywords
  }
}
