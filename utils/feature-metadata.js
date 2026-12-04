/**
 * Static script metadata. Discovery never imports or executes a feature.
 *
 * Declare one simple binding beside each annotation block:
 *   // @config outputDir dir
 *   // @label Output folder
 *   // @desc Where generated files are written
 *   const outputDir = ''
 *
 * Configuration translations belong to config[field].label / .desc in the
 * adjacent i18n resource, never the general text namespace. Offsets are UTF-16
 * source offsets, end-exclusive, suitable for a loader's in-memory rewrite.
 */
import {canonicalFeatureId, canonicalBase62FeatureId, newFeatureId} from './feature-id.js'
import path from 'node:path'
import {parseConfigYaml} from './config-web/yaml.js'

export const featureDirectories = Object.freeze(['cmd', 'input', 'clipboard-cmd', 'hotkey', 'copy', 'code', 'request', 'api', 'timer', 'watch', 'focus-cmd', 'on-input', 'node-init', 'host-init', 'system-init', 'socket-browser'])

const primitiveTypes = new Set(['string', 'number', 'boolean', 'dir', 'file', 'date', 'datetime', 'time', 'password'])
const sensitiveTypes = new Set(['password'])
const unsafeKeys = new Set(['__proto__', 'prototype', 'constructor'])
const identifierStart = /[$_\p{ID_Start}]/u
const identifierPart = /[$\u200c\u200d_\p{ID_Continue}]/u
const newline = /[\r\n\u2028\u2029]/
const expressionKeywords = new Set(['return', 'throw', 'case', 'delete', 'void', 'typeof', 'new', 'in', 'instanceof', 'yield', 'await', 'else', 'do', 'break', 'continue', 'debugger'])
const controlKeywords = new Set(['if', 'while', 'for', 'with', 'switch', 'catch'])
const punctuators = ['>>>=', '===', '!==', '>>>', '**=', '&&=', '||=', '??=', '=>', '==', '!=', '<=', '>=', '++', '--', '&&', '||', '??', '?.', '**', '<<', '>>', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '...']

/** Whether an ID has the UUID syntax accepted by feature metadata/manifests. */
export function isFeatureId(value) { return canonicalFeatureId(value) !== null }

/** A constrained lexer: strings, templates and regex bodies are opaque tokens. */
function lex(source) {
  const tokens = []
  const comments = []
  const diagnostics = []
  let cursor = source.charCodeAt(0) === 0xfeff ? 1 : 0
  let line = 1
  const advance = end => {
    for(; cursor < end; cursor++) {
      if(source[cursor] === '\n' || source[cursor] === '\u2028' || source[cursor] === '\u2029' || source[cursor] === '\r' && source[cursor + 1] !== '\n') line++
    }
  }
  const fail = (code, message, at = line) => diagnostics.push({code, message, line: at})
  const quotedEnd = (start, quote) => {
    let i = start + 1
    for(; i < source.length; i++) {
      if(source[i] === '\\') {
        if(source[i + 1] === '\r' && source[i + 2] === '\n') i++
        i++
      } else if(source[i] === quote) return i + 1
      else if(newline.test(source[i])) return -1
    }
    return -1
  }
  const regexEnd = start => {
    let characterClass = false
    for(let i = start + 1; i < source.length; i++) {
      if(newline.test(source[i])) return -1
      if(source[i] === '\\') { i++; continue }
      if(source[i] === '[') characterClass = true
      else if(source[i] === ']') characterClass = false
      else if(source[i] === '/' && !characterClass) {
        i++
        while(i < source.length && identifierPart.test(source[i])) i++
        return i
      }
    }
    return -1
  }
  // Interpolation code is skipped too: comments inside a template cannot declare
  // feature metadata, even when interpolation itself contains nested templates.
  const templateEnd = (start, nesting = 0) => {
    if(nesting > 64) return -1
    let i = start + 1
    while(i < source.length) {
      if(source[i] === '\\') { i += 2; continue }
      if(source[i] === '`') return i + 1
      if(source[i] !== '$' || source[i + 1] !== '{') { i++; continue }
      i += 2
      let depth = 1
      let expectExpression = true
      let previousWord = ''
      let previousPunct = ''
      const parentheses = []
      while(i < source.length && depth) {
        const ch = source[i]
        if(/\s/.test(ch)) { i++; continue }
        if(ch === '"' || ch === "'") {
          i = quotedEnd(i, ch)
          if(i < 0) return -1
          expectExpression = false; previousWord = ''; previousPunct = ''
        } else if(ch === '`') {
          i = templateEnd(i, nesting + 1)
          if(i < 0) return -1
          expectExpression = false; previousWord = ''; previousPunct = ''
        } else if(ch === '/' && source[i + 1] === '/') {
          while(i < source.length && !newline.test(source[i])) i++
        } else if(ch === '/' && source[i + 1] === '*') {
          const end = source.indexOf('*/', i + 2)
          if(end < 0) return -1
          i = end + 2
        } else if(ch === '/' && previousPunct === '}') {
          // A complete parser is needed to distinguish block from expression.
          return -1
        } else if(ch === '/' && expectExpression) {
          i = regexEnd(i)
          if(i < 0) return -1
          expectExpression = false; previousWord = ''; previousPunct = ''
        } else if(identifierStart.test(ch)) {
          const begin = i++
          while(i < source.length && identifierPart.test(source[i])) i++
          const word = source.slice(begin, i)
          expectExpression = previousPunct !== '.' && expressionKeywords.has(word)
          previousWord = previousPunct === '.' ? '' : word
          previousPunct = ''
        } else if(ch === '(') {
          parentheses.push(controlKeywords.has(previousWord))
          i++; expectExpression = true; previousWord = ''; previousPunct = '('
        } else if(ch === ')') {
          i++; expectExpression = parentheses.pop() === true; previousWord = ''; previousPunct = ')'
        } else if(ch === '{') { depth++; i++; expectExpression = true; previousWord = ''; previousPunct = '{' }
        else if(ch === '}') { depth--; i++; expectExpression = false; previousWord = ''; previousPunct = '}' }
        else { expectExpression = !/[\d\]]/.test(ch); i++; previousWord = ''; previousPunct = ch }
      }
      if(depth) return -1
    }
    return -1
  }
  if(source.startsWith('#!', cursor)) {
    let end = cursor
    while(end < source.length && !newline.test(source[end])) end++
    comments.push({kind: 'hashbang', start: cursor, end, line, text: source.slice(cursor, end)})
    advance(end)
  }
  const stack = []
  let expectExpression = true
  while(cursor < source.length) {
    const ch = source[cursor]
    if(/\s/.test(ch)) { advance(cursor + 1); continue }
    const start = cursor
    const startLine = line
    const previous = tokens.at(-1)
    if(ch === '/' && source[cursor + 1] === '/') {
      let end = cursor + 2
      while(end < source.length && !newline.test(source[end])) end++
      comments.push({kind: 'line', start, end, line, text: source.slice(start + 2, end)})
      advance(end)
      continue
    }
    if(ch === '/' && source[cursor + 1] === '*') {
      const close = source.indexOf('*/', cursor + 2)
      if(close < 0) { fail('UNTERMINATED_COMMENT', 'Unterminated source comment'); break }
      const end = close + 2
      comments.push({kind: 'block', start, end, line, text: source.slice(start + 2, close)})
      advance(end)
      continue
    }
    let type = 'punct'
    let end = cursor + 1
    if(ch === '"' || ch === "'") {
      type = 'string'
      end = quotedEnd(cursor, ch)
      if(end < 0) { fail('UNTERMINATED_STRING', 'Unterminated source string'); break }
    } else if(ch === '`') {
      type = 'template'
      end = templateEnd(cursor)
      if(end < 0) { fail('UNTERMINATED_TEMPLATE', 'Unterminated or unsupported template literal'); break }
    } else if(ch === '/' && previous?.value === '}') {
      fail('AMBIGUOUS_SLASH', 'A slash directly after a closing brace requires an explicit statement separator')
      break
    } else if(ch === '/' && expectExpression) {
      type = 'regex'
      end = regexEnd(cursor)
      if(end < 0) { fail('AMBIGUOUS_SLASH', 'Cannot safely classify a source slash expression'); break }
    } else if(identifierStart.test(ch)) {
      type = 'identifier'
      while(end < source.length && identifierPart.test(source[end])) end++
    } else if(/[\d]/.test(ch) || ch === '.' && /\d/.test(source[cursor + 1] || '')) {
      type = 'number'
      while(end < source.length && /[\w.]/.test(source[end])) end++
      if(/[eE]$/.test(source.slice(start, end)) && /[+-]/.test(source[end] || '')) {
        end++
        while(end < source.length && /[\d_]/.test(source[end])) end++
      }
    } else {
      const operator = punctuators.find(value => source.startsWith(value, cursor))
      if(operator) end = cursor + operator.length
    }
    const value = source.slice(start, end)
    const token = {type, value, start, end, line: startLine, depth: stack.length}
    tokens.push(token)
    if(type === 'punct' && ['(', '[', '{'].includes(value)) {
      let kind = 'expression'
      if(value === '(' && previous?.type === 'identifier' && controlKeywords.has(previous.value) && !['.', '?.'].includes(tokens.at(-3)?.value)) kind = 'control'
      if(value === '{') {
        const before = previous?.value
        kind = !previous || [';', '{', '}', '=>', ')', 'else', 'try', 'finally', 'do'].includes(before) ? 'block' : 'object'
        // A declaration body may follow its name (class A { ... }).
        if(previous?.type === 'identifier' && tokens.slice(-4, -1).some(part => part.value === 'class')) kind = 'block'
      }
      stack.push({value, kind, index: tokens.length - 1})
      expectExpression = true
    } else if(type === 'punct' && [')', ']', '}'].includes(value)) {
      const open = stack.pop()
      if(!open || open.value !== {')': '(', ']': '[', '}': '{'}[value]) {
        fail('UNBALANCED_SOURCE', 'Unbalanced source delimiters', startLine)
        break
      }
      tokens[open.index].close = tokens.length - 1
      token.open = open.index
      token.context = open.kind
      expectExpression = open.kind === 'control' || value === '}' && open.kind === 'block'
    } else if(type === 'identifier') expectExpression = !['.', '?.'].includes(previous?.value) && expressionKeywords.has(value)
    else if(type !== 'punct') expectExpression = false
    else expectExpression = !['++', '--', '.', '?.'].includes(value)
    advance(end)
  }
  if(stack.length && !diagnostics.length) fail('UNBALANCED_SOURCE', 'Unbalanced source delimiters')
  return {tokens, comments, diagnostics}
}

/**
 * Return unique literal static import/export-from specifiers in source order.
 * Dynamic imports and import.meta are excluded; ambiguous syntax fails closed.
 * This constrained scan never evaluates source or resolves module locations.
 */
export function staticModuleSpecifiers(source) {
  if(typeof source !== 'string') throw new TypeError('Module source must be a string')
  const {tokens, diagnostics} = lex(source)
  if(diagnostics.length) throw new Error('Cannot safely scan module dependencies')
  const result = new Set()
  for(let index = 0; index < tokens.length; index++) {
    const token = tokens[index]
    if(token.depth !== 0 || token.type !== 'identifier' || !['import', 'export'].includes(token.value) ||
      ['.', '?.'].includes(tokens[index - 1]?.value)) continue
    let next = index + 1
    const isImport = token.value === 'import'
    if(isImport && ['(', '.'].includes(tokens[next]?.value)) continue
    if(tokens[next]?.type !== 'string' || !isImport) {
      if(isImport && tokens[next]?.type === 'identifier') {
        next++
        if(tokens[next]?.value === ',') {
          next++
          if(!['*', '{'].includes(tokens[next]?.value)) throw new Error('Unsupported static import bindings')
        }
        else if(tokens[next]?.value !== 'from') throw new Error('Unsupported static import syntax')
      }
      if(tokens[next]?.value === '*') {
        next++
        if(tokens[next]?.value === 'as') {
          if(tokens[++next]?.type !== 'identifier') throw new Error('Unsupported module namespace syntax')
          next++
        } else if(isImport) throw new Error('Unsupported module namespace syntax')
      } else if(tokens[next]?.value === '{') {
        const close = tokens[next].close
        for(let binding = next + 1; binding < close;) {
          const name = tokens[binding++]
          if(!['identifier', 'string'].includes(name?.type)) throw new Error('Unsupported static module bindings')
          const renamed = tokens[binding]?.value === 'as'
          if(renamed) {
            const alias = tokens[++binding]
            if(alias?.type !== 'identifier' && (isImport || alias?.type !== 'string'))
              throw new Error('Unsupported static module binding alias')
            binding++
          } else if(isImport && name.type === 'string') throw new Error('A string import name requires an alias')
          if(binding < close && tokens[binding++]?.value !== ',') throw new Error('Unsupported static module bindings')
        }
        next = close + 1
        if(!isImport && tokens[next]?.value !== 'from') continue
      } else if(!isImport) continue
      if(tokens[next]?.value !== 'from') throw new Error('Missing static module specifier')
      next++
    }
    const specifier = tokens[next]
    const literal = specifier?.type === 'string' ? parseLiteral(specifier.value) : {ok: false}
    if(!literal.ok || typeof literal.value !== 'string') throw new Error('Invalid static module specifier')
    next++
    if(['with', 'assert'].includes(tokens[next]?.value)) {
      const attributes = tokens[next + 1]
      if(attributes?.value !== '{' || attributes.close === undefined) throw new Error('Unsupported module attributes')
      next = attributes.close + 1
    }
    const following = tokens[next]
    if(following && following.value !== ';' && following.line <= tokens[next - 1].line)
      throw new Error('Unsupported static module declaration boundary')
    result.add(literal.value)
    index = next - 1
  }
  return [...result]
}

/** Literal require/import calls add package ownership edges without evaluating source. */
export function packageModuleSpecifiers(source) {
  const result=new Set(staticModuleSpecifiers(source))
  const {tokens,diagnostics}=lex(source)
  if(diagnostics.length) throw new Error('Cannot safely scan package dependencies')
  for(let index=0;index<tokens.length;index++) {
    const token=tokens[index]
    if(token.type!=='identifier' || !['require','import'].includes(token.value) || ['.','?.'].includes(tokens[index-1]?.value) || tokens[index+1]?.value!=='(') continue
    const literal=tokens[index+2],close=tokens[index+3]
    if(literal?.type!=='string' || close?.value!==')') continue
    const value=parseLiteral(literal.value)
    if(value.ok && typeof value.value==='string') result.add(value.value)
  }
  return [...result]
}

/** Find literal facade members without treating comments, strings or regex bodies as executable code. */
export function packageFacadeMembers(source) {
  const {tokens, diagnostics} = lex(source), result = new Set()
  if(diagnostics.length) throw new Error('Cannot safely scan package facade members')
  for(let index = 0; index < tokens.length; index++) {
    if(tokens[index].type !== 'identifier' || tokens[index].value !== 'f' || ['.', '?.'].includes(tokens[index - 1]?.value)) continue
    let next = index + 1
    if(tokens[next]?.value === '?.') next++
    else if(tokens[next]?.value === '.') {
      if(tokens[next + 1]?.type === 'identifier') result.add(tokens[next + 1].value)
      continue
    }
    if(tokens[next]?.type === 'identifier' && tokens[index + 1]?.value === '?.') result.add(tokens[next].value)
    if(tokens[next]?.value === '[' && tokens[next + 1]?.type === 'string' && tokens[next + 2]?.value === ']') {
      const literal = parseLiteral(tokens[next + 1].value)
      if(literal.ok && typeof literal.value === 'string') result.add(literal.value)
    }
  }
  return [...result]
}

/** Resolve direct named facade reexports and aliases as bounded static declarations. */
export function packageFacadeReexports(source) {
  staticModuleSpecifiers(source)
  const {tokens, diagnostics} = lex(source), result = []
  if(diagnostics.length) throw new Error('Cannot safely scan package facade exports')
  for(let index = 0; index < tokens.length; index++) {
    const token = tokens[index], open = tokens[index + 1]
    if(token.depth !== 0 || token.value !== 'export' || open?.value !== '{') continue
    const close = open.close
    if(tokens[close + 1]?.value !== 'from') continue
    const specifier = parseLiteral(tokens[close + 2].value)
    for(let next = index + 2; next < close;) {
      const exported = tokens[next++]
      let name = exported
      if(tokens[next]?.value === 'as') { name = tokens[next + 1]; next += 2 }
      if(exported.type === 'identifier' && name.type === 'identifier') result.push({name: name.value, export: exported.value, specifier: specifier.value})
      if(result.length > 1024) throw new Error('Too many private facade reexports')
      if(tokens[next]?.value === ',') next++
    }
    index = close + 2
  }
  return result
}

/** Decode a JavaScript string without eval, including static template strings. */
function decodeString(raw) {
  const quote = raw[0]
  if(!['"', "'", '`'].includes(quote) || raw.at(-1) !== quote) throw new Error('Expected a quoted literal')
  let value = ''
  for(let i = 1; i < raw.length - 1; i++) {
    let ch = raw[i]
    if(quote === '`' && ch === '$' && raw[i + 1] === '{') throw new Error('Template interpolation is not static')
    if(ch !== '\\') {
      if(ch === quote || quote !== '`' && newline.test(ch)) throw new Error('Invalid string literal')
      value += ch === '\r' ? (raw[i + 1] === '\n' ? (i++, '\n') : '\n') : ch
      continue
    }
    ch = raw[++i]
    if(i >= raw.length - 1) throw new Error('Incomplete string escape')
    const escapes = {n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', v: '\v', '0': '\0'}
    if(Object.hasOwn(escapes, ch)) {
      if(ch === '0' && /\d/.test(raw[i + 1])) throw new Error('Legacy octal escapes are unsupported')
      value += escapes[ch]
    } else if(newline.test(ch)) {
      if(ch === '\r' && raw[i + 1] === '\n') i++
    } else if(ch === 'x' || ch === 'u') {
      const braced = ch === 'u' && raw[i + 1] === '{'
      let digits
      if(braced) {
        const close = raw.indexOf('}', i + 2)
        if(close < 0) throw new Error('Invalid Unicode escape')
        digits = raw.slice(i + 2, close)
        if(!/^[\da-fA-F]{1,6}$/.test(digits) || parseInt(digits, 16) > 0x10ffff) throw new Error('Invalid Unicode escape')
        i = close
      } else {
        const length = ch === 'x' ? 2 : 4
        digits = raw.slice(i + 1, i + 1 + length)
        if(digits.length !== length || !/^[\da-fA-F]+$/.test(digits)) throw new Error('Invalid hexadecimal escape')
        i += length
      }
      value += String.fromCodePoint(parseInt(digits, 16))
    } else {
      if(/[1-9]/.test(ch)) throw new Error('Legacy numeric escapes are unsupported')
      value += ch
    }
  }
  return value
}

/**
 * Parse only data literals. Returns {ok:true,value} or {ok:false,error}; never
 * evaluates calls, references, operators, getters, interpolation or spreads.
 * Arrays/maps are supported here; schema validation rejects nested containers.
 */
export function parseLiteral(expression) {
  if(typeof expression !== 'string') return {ok: false, error: 'Expected a source expression'}
  try {
    const {tokens, diagnostics} = lex(expression)
    if(diagnostics.length) throw new Error('Invalid literal syntax')
    let index = 0
    const read = (depth = 0) => {
      if(depth > 64) throw new Error('Literal nesting limit exceeded')
      const token = tokens[index++]
      if(!token) throw new Error('Missing literal')
      if(token.type === 'string' || token.type === 'template') return decodeString(token.value)
      if(token.type === 'number' || ['-', '+'].includes(token.value)) {
        let sign = 1
        let number = token
        if(token.type !== 'number') {
          sign = token.value === '-' ? -1 : 1
          number = tokens[index++]
          if(number?.type !== 'number') throw new Error('Expected a numeric literal')
        }
        const raw = number.value
        if(!/^(?:0[xX][\da-fA-F](?:_?[\da-fA-F])*|0[bB][01](?:_?[01])*|0[oO][0-7](?:_?[0-7])*|(?:(?:0|[1-9](?:_?\d)*)(?:\.(?:\d(?:_?\d)*)?)?|\.\d(?:_?\d)*)(?:[eE][+-]?\d(?:_?\d)*)?)$/.test(raw)) throw new Error('Unsupported numeric literal')
        const value = sign * Number(raw.replaceAll('_', ''))
        if(!Number.isFinite(value)) throw new Error('A numeric literal must be finite')
        return value
      }
      if(token.type === 'identifier') {
        if(token.value === 'true') return true
        if(token.value === 'false') return false
        if(token.value === 'null') return null
        throw new Error('References are not static literals')
      }
      if(token.value === '[') {
        const result = []
        while(tokens[index]?.value !== ']') {
          result.push(read(depth + 1))
          if(tokens[index]?.value !== ',') break
          index++
        }
        if(tokens[index++]?.value !== ']') throw new Error('Invalid array literal')
        return result
      }
      if(token.value === '{') {
        const result = {}
        while(tokens[index]?.value !== '}') {
          const keyToken = tokens[index++]
          if(!keyToken || !['identifier', 'string', 'number'].includes(keyToken.type)) throw new Error('Expected a static map key')
          const numericKey = keyToken.type === 'number' ? parseLiteral(keyToken.value) : null
          if(numericKey && !numericKey.ok) throw new Error('Invalid numeric map key')
          const key = keyToken.type === 'string' ? decodeString(keyToken.value) : numericKey ? String(numericKey.value) : keyToken.value
          if(unsafeKeys.has(key) || Object.hasOwn(result, key)) throw new Error('Unsafe or duplicate map key')
          if(tokens[index++]?.value !== ':') throw new Error('Map shorthand and methods are unsupported')
          result[key] = read(depth + 1)
          if(tokens[index]?.value !== ',') break
          index++
        }
        if(tokens[index++]?.value !== '}') throw new Error('Invalid map literal')
        return result
      }
      throw new Error('Expression is not a supported static literal')
    }
    const value = read()
    if(index !== tokens.length) throw new Error('Expression contains non-literal syntax')
    return {ok: true, value}
  } catch(error) { return {ok: false, error: error.message} }
}

/** Keep the persisted boolean spelling stable while accepting the shorter declaration. */
export function normalizeConfigTypeName(type) {
  return type.replace(/^bool$/, 'boolean').replace(/^list<bool>$/, 'list<boolean>')
}

/** Normalize primitives/lists; text aliases string and passwords are scalar-only. */
export function parseConfigType(type) {
  if(typeof type !== 'string') return null
  const value = normalizeConfigTypeName(type.trim().toLowerCase().replace(/\s*([<>])\s*/g, '$1'))
    .replace(/^text$/, 'string').replace(/^list<text>$/, 'list<string>')
  if(value === 'yaml') return {type: 'yaml', kind: 'yaml', valueType: null, sensitive: false}
  if(primitiveTypes.has(value)) return {type: value, kind: 'primitive', valueType: value, sensitive: sensitiveTypes.has(value)}
  const match = /^list<([a-z]+)>$/.exec(value)
  if(!match || !primitiveTypes.has(match[1]) || sensitiveTypes.has(match[1])) return null
  return {type: 'yaml', kind: 'yaml', valueType: null, sensitive: false}
}

/** Presence only after existing validation. Trim tests emptiness without rewriting stored strings; empty containers exist. */
export function isConfigValuePresent(type, value) {
  return value !== undefined && value !== null && (typeof value !== 'string' || value.trim().length > 0) && validateConfigValue(type, value)
}

function validDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if(!match) return false
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3])
  const days = [31, year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  return year >= 1 && year <= 9999 && month >= 1 && month <= 12 && day >= 1 && day <= days[month - 1]
}

function validTime(value) { return /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?$/.test(value) }

function validPrimitive(type, value) {
  if(type === 'number') return typeof value === 'number' && Number.isFinite(value)
  if(type === 'boolean') return typeof value === 'boolean'
  if(typeof value !== 'string') return false
  if(type === 'date') return value === '' || validDate(value)
  if(type === 'time') return value === '' || validTime(value)
  if(type === 'datetime') {
    if(value === '') return true
    const match = /^(\d{4}-\d{2}-\d{2})T(.+?)(Z|[+-](?:(?:0\d|1[0-3]):[0-5]\d|14:00))?$/.exec(value)
    return Boolean(match && validDate(match[1]) && validTime(match[2]))
  }
  return (type !== 'dir' && type !== 'file') || !value.includes('\0')
}

function validYamlValue(value) {
  const seen = new Set()
  let nodes = 0
  const visit = (current, depth) => {
    if(depth > 32 || ++nodes > 10000) return false
    if(current === null || typeof current === 'boolean') return true
    if(typeof current === 'number') return Number.isFinite(current)
    if(typeof current === 'string') return current.length <= 32768 && !current.includes('\0')
    if(!current || typeof current !== 'object' || seen.has(current)) return false
    if(!Array.isArray(current) && ![null, Object.prototype].includes(Object.getPrototypeOf(current))) return false
    seen.add(current)
    const keys = Reflect.ownKeys(current)
    if(Array.isArray(current) && (current.length > 10000 || keys.length !== current.length + 1)) return false
    for(const key of keys) {
      if(Array.isArray(current) && key === 'length') continue
      const property = Object.getOwnPropertyDescriptor(current, key)
      if(typeof key !== 'string' || key.length > 32768 || key.includes('\0') || unsafeKeys.has(key) ||
        !property || !Object.hasOwn(property, 'value') || !property.enumerable ||
        Array.isArray(current) && (!/^(?:0|[1-9]\d*)$/.test(key) || Number(key) >= current.length) ||
        !visit(property.value, depth + 1)) return false
    }
    seen.delete(current)
    return true
  }
  try { return visit(value, 0) && Buffer.byteLength(JSON.stringify(value), 'utf8') <= 128 * 1024 }
  catch { return false }
}

/** Scalar types retain their controls; yaml (including list declarations) has storage limits only. */
export function validateConfigValue(type, value) {
  const schema = parseConfigType(type)
  if(!schema) return false
  return schema.kind === 'yaml' ? validYamlValue(value) : validPrimitive(schema.valueType, value)
}

/** Metadata annotations are recognized only on their own comment line. */
function annotations(comments) {
  const result = []
  for(const comment of comments) {
    if(comment.kind === 'hashbang') continue
    const lines = comment.text.split(/\r\n|[\n\r\u2028\u2029]/)
    lines.forEach((text, index) => {
      const normalized = text.replace(/^\s*\*?\s*/, '').replace(/^\/\s*/, '')
      const match = /^@(\w+)\b(?:\s+(.*?))?\s*$/.exec(normalized)
      if(match) result.push({tag: match[1], value: match[2] || '', line: comment.line + index, comment})
    })
  }
  return result
}


function sourceIdentityEncoding(tags) {
  const markers = tags.filter(item => item.tag.toLowerCase() === 'idencoding')
  if(markers.length === 0) return 'base62'
  return markers.length === 1 && markers[0].value === 'base62' ? 'base62' : null
}

function canonicalSourceIdentity(value, encoding) {
  if(encoding !== 'base62' || typeof value !== 'string') return null
  return value.length === 22 ? canonicalBase62FeatureId(value) :
    [32, 36].includes(value.length) ? canonicalFeatureId(value) : null
}

/**
 * Insert a UUID beneath the initial /// or other functional comment header.
 * Existing IDs are never rewritten, including malformed IDs: validation belongs
 * to parseFeatureSource/the caller. Duplicate IDs throw rather than guessing.
 * This function only returns source; the caller owns any authorized file write.
 */
export function ensureFeatureId(source, newId) {
  if(typeof source !== 'string') throw new TypeError('Feature source must be a string')
  const scan = lex(source)
  const tags = annotations(scan.comments)
  const ids = tags.filter(item => item.tag === 'id')
  const encoding = sourceIdentityEncoding(tags)
  if(ids.length > 1) throw new Error('Duplicate feature @id annotations')
  if(ids.length === 1) return {source, id: canonicalSourceIdentity(ids[0].value, encoding) ?? ids[0].value, changed: false}
  if(scan.diagnostics.length) throw new Error('Cannot safely insert an ID into lexically ambiguous source')
  const firstToken = scan.tokens[0]?.start ?? source.length
  const markers = tags.filter(item => item.tag.toLowerCase() === 'idencoding')
  if(encoding === null || markers.some(item => item.comment.end > firstToken)) throw new Error('Invalid feature ID encoding annotation')
  const id = newId ?? newFeatureId()
  if(!canonicalBase62FeatureId(id)) throw new TypeError('A new Base62 feature ID is required')
  const eol = source.includes('\r\n') ? '\r\n' : source.includes('\r') && !source.includes('\n') ? '\r' : '\n'
  const leading = scan.comments.filter(comment => comment.end <= firstToken)
  const command = leading.find(comment => comment.kind === 'line' && /^\/[^/]/.test(comment.text) && !/^\/\s*@/.test(comment.text))
  const functional = leading.filter(comment => comment.kind === 'line' && /^\s*(?:\/{1,2}|>>|@(?:tip|process|title|match)\b)/.test(comment.text))
  const anchor = command || functional.at(-1) || leading.at(-1)
  let offset = anchor?.end ?? (source.charCodeAt(0) === 0xfeff ? 1 : 0)
  if(source.slice(offset, offset + 2) === '\r\n') offset += 2
  else if(newline.test(source[offset] || '')) offset++
  const separator = offset > 0 && !newline.test(source[offset - 1]) && source.charCodeAt(offset - 1) !== 0xfeff ? eol : ''
  const annotation = '// @id ' + id + eol
  return {source: source.slice(0, offset) + separator + annotation + source.slice(offset), id: canonicalBase62FeatureId(id), changed: true}
}

/**
 * Replaces one validated leading identity annotation after the caller proves a new copy.
 * Other comments, literals and code stay unchanged; no encoding annotation is added.
 */
export function replaceFeatureId(source, id) {
  if(typeof source !== 'string' || !canonicalBase62FeatureId(id)) throw new TypeError('A source and new Base62 feature ID are required')
  const scan = lex(source)
  const tags = annotations(scan.comments)
  const ids = tags.filter(item => item.tag === 'id')
  const encoding = sourceIdentityEncoding(tags)
  const firstToken = scan.tokens[0]?.start ?? source.length
  if(scan.diagnostics.length || ids.length !== 1 || encoding === null ||
    ids[0].comment.end > firstToken || !canonicalSourceIdentity(ids[0].value, encoding)) {
    throw new Error('Cannot safely replace an ambiguous feature identity')
  }
  const annotation = ids[0]
  const raw = source.slice(annotation.comment.start, annotation.comment.end)
  const parts = raw.split(/(\r\n|[\n\r\u2028\u2029])/)
  const index = (annotation.line - annotation.comment.line) * 2
  const line = parts[index]
  const tagStart = line.indexOf('@id')
  const valueStart = line.indexOf(annotation.value, tagStart + 3)
  if(tagStart < 0 || valueStart < 0) throw new Error('Cannot locate feature identity annotation')
  let offset = annotation.comment.start + valueStart
  for(let i = 0; i < index; i++) offset += parts[i].length
  const edits = [{start: offset, end: offset + annotation.value.length, value: id}]
  let result = source
  for(const edit of edits.sort((a, b) => b.start - a.start)) result = result.slice(0, edit.start) + edit.value + result.slice(edit.end)
  return {source: result, id: canonicalBase62FeatureId(id), changed: result !== source}
}

/** Identity-only adapter for a proven NEW copy. Ownership and file writes belong
 * to the caller. Reuse the normal Base62 insertion writer rather than editing
 * look-alike strings, regex bodies, business code, or configuration values.
 */
export function reassignFeatureId(source, expectedId) {
  if(typeof source !== 'string') throw new TypeError('Feature source must be a string')
  const scan = lex(source), tags = annotations(scan.comments)
  const ids = tags.filter(item => item.tag === 'id'), encoding = sourceIdentityEncoding(tags)
  if(scan.diagnostics.length || ids.length !== 1 || !canonicalFeatureId(expectedId) ||
    canonicalSourceIdentity(ids[0]?.value, encoding) !== expectedId ||
    ids[0].comment.end > (scan.tokens[0]?.start ?? source.length)) throw new Error('A unique leading source identity is required for copy repair')
  // Annotation parsing already proves the exact comment and line. Keep its
  // delimiters and line endings, removing only the matching annotation text.
  const comment = ids[0].comment
  if(canonicalBase62FeatureId(ids[0].value)) {
    // The existing writer issues the UUID/Base62 representation. A source
    // already using it needs only one fixed-width token edit; every other byte
    // stays identical, suitable for a guarded handle-based Host writer.
    const issued = ensureFeatureId('')
    const token = /^\/\/ @id ([0-9A-Za-z]{22})\n/.exec(issued.source)?.[1]
    if(!token || issued.id === expectedId) throw new Error('Copy repair requires a fresh feature identity')
    let start, replacements = 0
    const text = comment.text.replace(/(^|\r\n|[\n\r\u2028\u2029])([ \t]*\*?[ \t]*\/?[ \t]*@id[ \t]+)([^\r\n\u2028\u2029]*)/g, (match, eol, prefix, value, offset) => {
      if(value.trim() !== ids[0].value) return match
      replacements++
      const leading = value.length - value.trimStart().length
      start = comment.start + 2 + offset + eol.length + prefix.length + leading
      return eol + prefix + value.slice(0, leading) + token + value.slice(leading + ids[0].value.length)
    })
    if(replacements !== 1 || !Number.isInteger(start)) throw new Error('The source identity annotation cannot be safely replaced')
    const rewritten = source.slice(0, comment.start + 2) + text + source.slice(comment.end - (comment.kind === 'block' ? 2 : 0))
    return {source: rewritten, id: issued.id, changed: true,
      identityEdit: {byteOffset: Buffer.byteLength(source.slice(0, start), 'utf8'), byteLength: 22, replacement: token}}
  }
  const expression = /(^|\r\n|[\n\r\u2028\u2029])([ \t]*\*?[ \t]*\/?[ \t]*)@id\b[ \t]+([^\r\n\u2028\u2029]*)/g
  let removed = 0
  const text = comment.text.replace(expression, (match, eol, prefix, value) => {
    if(value.trim() !== ids[0].value) return match
    removed++
    return eol + prefix
  })
  if(removed !== 1) throw new Error('The source identity annotation cannot be safely replaced')
  const stripped = source.slice(0, comment.start + 2) + text + source.slice(comment.end - (comment.kind === 'block' ? 2 : 0))
  const result = ensureFeatureId(stripped)
  if(!result.changed || result.id === expectedId) throw new Error('Copy repair requires a fresh feature identity')
  return result
}

function onlyCommentsBetween(source, comments, start, end) {
  let cursor = start
  for(const comment of comments) {
    if(comment.end <= start || comment.start >= end) continue
    if(comment.start < cursor || comment.end > end || source.slice(cursor, comment.start).trim()) return false
    cursor = comment.end
  }
  return !source.slice(cursor, end).trim()
}

/** Find simple declaration boundaries without interpreting their expressions. */
function declarations(source, tokens) {
  const result = []
  for(let index = 0; index < tokens.length; index++) {
    const token = tokens[index]
    if(token.type !== 'identifier' || !['const', 'let', 'var'].includes(token.value) || ['.', '?.'].includes(tokens[index - 1]?.value)) continue
    const name = tokens[index + 1]
    let next = index + 2
    let initializerStart = null
    let initializerEnd = null
    let end = name?.end ?? token.end
    let simple = name?.type === 'identifier'
    if(simple && tokens[next]?.value === '=') {
      const first = tokens[++next]
      initializerStart = first?.start ?? null
      let previous = tokens[next - 1]
      for(; next < tokens.length; next++) {
        const part = tokens[next]
        if([';', ',', '}'].includes(part.value)) break
        if(part.depth < token.depth) break
        if(part.line > previous.line && previous.value !== '=' && !canContinueExpression(previous, part)) break
        if(['(', '[', '{'].includes(part.value)) {
          if(part.close === undefined) { simple = false; break }
          next = part.close
        }
        previous = tokens[next]
        end = previous.end
        initializerEnd = end
      }
      if(initializerEnd === null) simple = false
    } else if(simple && tokens[next] && ![';', '}'].includes(tokens[next].value) && tokens[next].line === name.line) simple = false
    if(tokens[next]?.value === ',') simple = false
    if(tokens[next]?.value === ';') end = tokens[next].end
    const exportToken = tokens[index - 1]?.value === 'export' ? tokens[index - 1] : token
    result.push({depth: token.depth, variableName: simple ? name.value : null, variableStart: name?.start ?? null, variableEnd: name?.end ?? null, name: name?.value, start: exportToken.start, end, line: token.line, simple, initializerStart, initializerEnd, initializerExpression: initializerStart !== null && initializerEnd !== null ? source.slice(initializerStart, initializerEnd) : null})
  }
  return result
}

function canContinueExpression(previous, next) {
  if(next.type === 'punct') return ![';', '}', '{'].includes(next.value)
  if(previous.type === 'punct') return ![')', ']', '}', '++', '--'].includes(previous.value)
  return next.type === 'identifier' && ['in', 'instanceof', 'of'].includes(next.value)
}

/** Return direct case labels from the fixed main -> switch(child) structure. */
function commandCases(tokens) {
  const result = []
  for(let index = 0; index < tokens.length; index++) {
    if(tokens[index].depth !== 0 || tokens[index].value !== 'function') continue
    const nameIndex = tokens[index + 1]?.value === '*' ? index + 2 : index + 1
    if(tokens[nameIndex]?.value !== 'main' || tokens[nameIndex + 1]?.value !== '(') continue
    const parameterEnd = tokens[nameIndex + 1].close
    const mainBody = tokens[parameterEnd + 1]
    if(mainBody?.value !== '{' || mainBody.close === undefined) continue
    for(let commandIndex = parameterEnd + 2; commandIndex < mainBody.close; commandIndex++) {
      if(tokens[commandIndex].depth !== mainBody.depth + 1 || tokens[commandIndex].value !== 'switch' || tokens[commandIndex + 1]?.value !== '(' || tokens[commandIndex + 2]?.value !== 'child' || tokens[commandIndex + 3]?.value !== ')' || tokens[commandIndex + 4]?.value !== '{') continue
      const body = tokens[commandIndex + 4]
      const end = body.close ?? commandIndex + 4
      for(let i = commandIndex + 5; i < end; i++) {
        if(tokens[i].depth !== body.depth + 1 || tokens[i].value !== 'case' || tokens[i + 2]?.value !== ':') continue
        const value = parseLiteral(tokens[i + 1].value)
        if(value.ok && typeof value.value === 'string' && value.value.trim()) result.push(value.value.trim())
      }
    }
  }
  return [...new Set(result)]
}

/**
 * Read command titles using the Host loader's declaration/indentation contract.
 * Unlike feature metadata, the loader can reach a later callback when main only
 * delegates. Lexical tokens keep examples, regexes and comments out of cases.
 * Bare case fragments remain supported for the synchronizer's snippet callers.
 */
export function scriptCommandTitles(source) {
  return commandTitlesFromScan(source, lex(source))
}

/** Extract command titles from an existing lexical scan. */
function commandTitlesFromScan(source, scan) {
  const {tokens, comments} = scan
  const titles = []
  const commands = []
  const lines = source.split(/\r\n|\n|\r/)
  const commentsAt = new Map(comments.map(comment => [comment.start, comment]))
  /** Associate metadata comments before the next code token or command header. */
  function addCommand(title, line, end) {
    const block = []
    let cursor = end
    while(cursor < source.length) {
      while(cursor < source.length && /\s/u.test(source[cursor])) cursor++
      const comment = commentsAt.get(cursor)
      if(!comment || (comment.kind === 'line' && comment.text.startsWith('/'))) break
      if(comment.kind === 'line' && comment.line > line && /^\s*\/\//.test(lines[comment.line - 1] || '') && /^\s*@i18n(?:\s|$)/.test(comment.text)) block.push(comment)
      cursor = comment.end
    }
    let id = title.trim().split(/\s+/)[0]
    if(block.length) {
      const value = block[0].text.replace(/^\s*@i18n\s*/, '').trim()
      if(!/^\S+$/.test(value) || unsafeKeys.has(value))
        scan.diagnostics.push({code: 'INVALID_COMMAND_I18N', line: block[0].line, message: 'Expected one safe command i18n ID'})
      else id = value
      if(block.length > 1) scan.diagnostics.push({code: 'DUPLICATE_COMMAND_I18N', line: block[1].line, message: 'More than one command i18n ID is declared'})
    }
    const existing = commands.find(item => item.title === title && item.id !== id)
    if(existing) scan.diagnostics.push({code: 'CONFLICTING_COMMAND_I18N', line, message: 'The same command title has conflicting i18n IDs'})
    titles.push(title.trim())
    commands.push({title, id})
  }
  for(const comment of comments) {
    if(comment.kind !== 'line' || !comment.text.startsWith('/') || comment.text.startsWith('//')) continue
    const title = comment.text.slice(1).trim()
    if(title && !/^(?:@|>)/.test(title)) addCommand(title, comment.line, comment.end)
  }
  const hasMain = tokens.some((token, index) => token.value === 'function' && tokens[index + 1]?.value === 'main')
  const fragment = !hasMain && tokens[0]?.value === 'case'
  let started = fragment
  let children = fragment
  let ended = false
  let indentation
  for(let index = 0; index < tokens.length; index++) {
    const token = tokens[index]
    const line = lines[token.line - 1] || ''
    if(token.value === 'function') {
      if(ended) break
      if(tokens[index + 1]?.value === 'main') started = true
    }
    if(!started) continue
    if(children && token.value === '}' && line.trimEnd() === '}') ended = true
    if(!children && token.value === 'switch' && tokens[index + 1]?.value === '(') {
      const end = tokens[index + 1].close
      const selector = tokens.slice(index + 2, end).map(part => part.value).join('')
      if(selector === 'child' || selector === 'f.child') children = true
    }
    if(!children || token.value !== 'case') continue
    const prefix = line.slice(0, token.start - Math.max(source.lastIndexOf('\n', token.start - 1), source.lastIndexOf('\r', token.start - 1)) - 1)
    if(!/^\s*$/.test(prefix)) continue
    if(indentation === undefined) indentation = prefix
    if(prefix !== indentation || tokens[index + 2]?.value !== ':') continue
    const literal = tokens[index + 1]
    const value = parseLiteral(literal?.value || '')
    if(value.ok && typeof value.value === 'string' && value.value.trim()) {
      addCommand(value.value, tokens[index + 2].line, tokens[index + 2].end)
    } else if(literal?.type === 'template') {
      // Only a complete static first token is needed for the resource key.
      // Keep interpolation as source text; never evaluate template expressions.
      const raw = literal.value
      let interpolation = -1
      for(let offset = 1; offset < raw.length - 1; offset++) {
        if(raw[offset] === '\\') { offset++; continue }
        if(raw[offset] === '$' && raw[offset + 1] === '{') { interpolation = offset; break }
      }
      const prefix = interpolation < 0 ? {ok: false} : parseLiteral(raw.slice(0, interpolation) + '`')
      if(prefix.ok && typeof prefix.value === 'string' && /^\s*\S+\s/u.test(prefix.value)) {
        addCommand(prefix.value + raw.slice(interpolation, -1), tokens[index + 2].line, tokens[index + 2].end)
      } else {
        scan.diagnostics.push({code: 'DYNAMIC_COMMAND_ID', line: literal.line,
          message: 'A command template must have a complete static first token before interpolation'})
      }
    }
  }
  return {titles: [...new Set(titles)], commands, diagnostics: scan.diagnostics}
}

/**
 * Parse feature identity, command source labels and declaration-local schemas.
 * Returns {id,file,category,rootKey,relativePath,title,description,commands,
 * subcommands,config,diagnostics}. A default is present ONLY when hasDefault is
 * true; false, 0 and '' are preserved. Non-static defaults remain runtime code.
 * Sensitive fields always omit defaultValue and report hasDefault:false.
 * Diagnostics contain locations/reasons, never source/default/secret values.
 */
export function parseFeatureSource(source, {file = '', category = '', rootKey = '', relativePath = ''} = {}) {
  if(typeof source !== 'string') throw new TypeError('Feature source must be a string')
  const scan = lex(source)
  const tags = annotations(scan.comments)
  const diagnostics = [...scan.diagnostics]
  const addDiagnostic = (code, message, line) => diagnostics.push({code, message, line})
  const encoding = sourceIdentityEncoding(tags)
  const markers = tags.filter(item => item.tag.toLowerCase() === 'idencoding')
  const firstIdentityToken = scan.tokens[0]?.start ?? source.length
  if(markers.length > 1) addDiagnostic('DUPLICATE_ID_ENCODING', 'More than one feature ID encoding is declared', markers[1].line)
  if(markers.length === 1 && encoding === null) addDiagnostic('INVALID_ID_ENCODING', 'Unsupported feature ID encoding', markers[0].line)
  if(markers.some(item => item.comment.end > firstIdentityToken)) addDiagnostic('MISPLACED_ID_ENCODING', 'Feature ID encoding must be in leading comments', markers[0].line)
  const ids = tags.filter(item => item.tag === 'id')
  if(ids.length > 1) addDiagnostic('DUPLICATE_ID', 'More than one feature ID is declared', ids[1].line)
  if(ids.length === 1 && !canonicalSourceIdentity(ids[0].value, encoding)) addDiagnostic('INVALID_ID', 'Feature ID must be a Base62 short ID or UUID', ids[0].line)
  const id = ids.length === 1 ? (canonicalSourceIdentity(ids[0].value, encoding) ?? ids[0].value) : null
  const commands = [...new Set(scan.comments.filter(comment => comment.kind === 'line' && comment.text.startsWith('/') && !comment.text.startsWith('//')).map(comment => comment.text.slice(1).trim()).filter(value => value && !/^(?:@|>)/.test(value)))]
  const required = new Set()
  for(const tag of tags.filter(item => item.tag === 'configRequired')) {
    if(!/^[$\p{ID_Start}_][$\u200c\u200d_\p{ID_Continue}]*$/u.test(tag.value) || unsafeKeys.has(tag.value))
      addDiagnostic('INVALID_CONFIG_REQUIRED', 'Expected @configRequired followed by one declared field name', tag.line)
    else if(required.has(tag.value)) addDiagnostic('DUPLICATE_CONFIG_REQUIRED', 'Required field is marked more than once', tag.line)
    else required.add(tag.value)
  }
  const config = []
  const bindings = declarations(source, scan.tokens)
  const fields = new Set()
  const usedBindings = new Set()
  for(let i = 0; i < tags.length; i++) {
    const tag = tags[i]
    if(tag.tag !== 'config') continue
    const match = /^([$\p{ID_Start}_][$\u200c\u200d_\p{ID_Continue}]*)\s+(.+)$/u.exec(tag.value)
    if(!match || unsafeKeys.has(match[1])) { addDiagnostic('INVALID_CONFIG', 'Expected @config field type with a safe binding name', tag.line); continue }
    const field = match[1]
    const schema = parseConfigType(match[2])
    if(!schema) { addDiagnostic('INVALID_CONFIG_TYPE', 'Unsupported or recursive configuration type', tag.line); continue }
    if(fields.has(field)) { addDiagnostic('DUPLICATE_CONFIG', 'Configuration field is declared more than once', tag.line); continue }
    fields.add(field)
    let label = field
    let desc = ''
    let annotationEnd = tag.comment.end
    let previousComment = tag.comment
    for(let j = i + 1; j < tags.length; j++) {
      const next = tags[j]
      if(!['label', 'desc', 'configRequired'].includes(next.tag) || !onlyCommentsBetween(source, scan.comments, previousComment.end, next.comment.start)) break
      if(next.tag === 'label') label = next.value || field
      else if(next.tag === 'desc') desc = next.value
      annotationEnd = next.comment.end
      previousComment = next.comment
    }
    let binding = bindings.find(item => item.end <= tag.comment.start && !newline.test(source.slice(item.end, tag.comment.start)) && !source.slice(item.end, tag.comment.start).trim())
    if(!binding) binding = bindings.find(item => item.start >= annotationEnd && onlyCommentsBetween(source, scan.comments, annotationEnd, item.start))
    if(!binding || !binding.simple || binding.variableName !== field || usedBindings.has(binding)) {
      addDiagnostic('INVALID_CONFIG_BINDING', 'Configuration requires one adjacent, matching simple variable declaration', tag.line)
      continue
    }
    usedBindings.add(binding)
    const entry = {field, required: required.has(field), hasDefaultValue: false, type: schema.type, declaredType: normalizeConfigTypeName(match[2].trim().toLowerCase().replace(/\s*([<>])\s*/g, '$1')), label, desc, sensitive: schema.sensitive, hasDefault: false, line: tag.line, variableName: binding.variableName, variableStart: binding.variableStart, variableEnd: binding.variableEnd, declarationStart: binding.start, declarationEnd: binding.end, initializerStart: binding.initializerStart, initializerEnd: binding.initializerEnd, initializerExpression: binding.initializerExpression, i18n: {label: ['config', field, 'label'], desc: ['config', field, 'desc']}}
    if(binding.initializerExpression !== null) {
      const literal = parseLiteral(binding.initializerExpression)
      if(literal.ok && schema.type === 'yaml' && typeof literal.value === 'string') {
        try {
          literal.value = parseConfigYaml(literal.value)
        } catch {
          addDiagnostic('INVALID_CONFIG_DEFAULT', 'Static YAML configuration default is invalid', tag.line)
          config.push(entry)
          continue
        }
      }
      if(literal.ok && validateConfigValue(schema.type, literal.value)) {
        entry.hasDefaultValue = isConfigValuePresent(schema.type, literal.value) && (!schema.sensitive || literal.value.trim().length > 0)
        if(!schema.sensitive) { entry.hasDefault = true; entry.defaultValue = literal.value }
      }
      else if(literal.ok) addDiagnostic('INVALID_CONFIG_DEFAULT', 'Static configuration default does not match its declared type', tag.line)
    }
    config.push(entry)
  }
  for(const field of required) if(!config.some(item => item.field === field)) addDiagnostic('UNKNOWN_CONFIG_REQUIRED', 'Required marker must name an adjacent declared configuration field', tags.find(item => item.tag === 'configRequired' && item.value === field)?.line)
  const firstToken = scan.tokens[0]?.start ?? source.length
  const headerTags = tags.filter(tag => tag.comment.end <= firstToken)
  const title = headerTags.find(tag => tag.tag === 'name' || tag.tag === 'title')?.value || commands[0] || path.basename(relativePath || file || category || 'Feature').replace(/\.[^.]+$/, '')
  const commandScan = commandTitlesFromScan(source, scan)
  diagnostics.push(...commandScan.diagnostics.filter(item => item.code.endsWith('_COMMAND_I18N')))
  const commandI18nId = commandScan.commands.find(command => command.title === title)?.id
  const featureDesc = headerTags.find((tag, index) => tag.tag === 'desc' && !headerTags.slice(0, index).some(previous => previous.tag === 'config'))?.value || ''
  // API access policy is static data: never execute a module to discover it.
  let apiAllowedIPs = []
  if(category === 'api') {
    const matches = bindings.filter(binding => binding.depth === 0 && binding.name === 'allowedIPs')
    if(matches.length) {
      const literal = matches.length === 1 && matches[0].simple ? parseLiteral(matches[0].initializerExpression || '') : {ok: false}
      apiAllowedIPs = literal.ok && Array.isArray(literal.value) && literal.value.every(value => typeof value === 'string') ? literal.value : null
    }
  }
  return {apiAllowedIPs, id, sourceId: ids.length === 1 && canonicalSourceIdentity(ids[0].value, encoding) ? ids[0].value : undefined, file, category, rootKey, relativePath, title, commandI18nId, description: featureDesc, commands, subcommands: commandCases(scan.tokens), config, diagnostics}
}
