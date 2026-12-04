/**
 * Validate the host's five-field cron + optional year without scheduling or evaluating code.
 * Compatibility reference: NCrontab 3.3 (the host uses NuGet ncrontab 3.3.0),
 * commit db14025ea41762a26a4e6381be7a85f90fb6cc0d, CrontabFieldImpl.cs and CrontabField.cs:
 * https://github.com/atifaziz/NCrontab/tree/db14025ea41762a26a4e6381be7a85f90fb6cc0d/NCrontab
 *
 * NCrontab - Crontab for .NET
 * Copyright (c) 2008 Atif Aziz. All rights reserved.
 * Portions Copyright (c) 2001 The OpenSymphony Group. All rights reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at https://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF
 * ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 *
 * This JavaScript validation-only adaptation does not copy NCrontab's scheduler or
 * bitset. Names support the ASCII English prefixes used by the grammar; platform-specific
 * .NET linguistic collation of non-ASCII names is deliberately not approximated.
 */
import {ConfigError} from './errors.js'

const INT32_MIN = -2147483648
const INT32_MAX = 2147483647
const FIELDS = [
  {min: 0, max: 59},
  {min: 0, max: 23},
  {min: 1, max: 31},
  {min: 1, max: 12, names: ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']},
  {min: 0, max: 6, names: ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']},
]
// Char.IsWhiteSpace includes U+0085 and excludes U+FEFF, unlike JavaScript's \s/trim.
const WHITE_SPACE = /[\u0009-\u000d\u0020\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+/
const ERROR_MESSAGE = 'Invalid schedule string. Use the existing five-field cron format with an optional year.'

function invalid() {
  throw new ConfigError('CRON_INVALID', ERROR_MESSAGE, 422)
}

function int32(text) {
  if(!/^[+-]?[0-9]+$/.test(text)) invalid()
  const value = Number(text)
  if(!Number.isInteger(value) || value < INT32_MIN || value > INT32_MAX) invalid()
  return value
}

function endpoint(text, field) {
  let value
  if(/^[0-9]+$/.test(text)) value = int32(text)
  else {
    if(!field.names || !/^[a-z]+$/i.test(text)) invalid()
    const index = field.names.findIndex(name => name.startsWith(text.toLowerCase()))
    if(index === -1) invalid()
    value = index + field.min
  }
  if(value < field.min || value > field.max) invalid()
  return value
}

function validateField(text, field) {
  for(const element of text.split(',')) {
    const parts = element.split('/')
    if(parts.length > 2 || !parts[0]) invalid()
    const step = parts.length === 2 ? Math.max(1, int32(parts[1])) : 1
    let start, end
    if(parts[0] === '*') {
      start = field.min
      end = field.max
    } else {
      const bounds = parts[0].split('-')
      if(bounds.length > 2) invalid()
      start = endpoint(bounds[0], field)
      end = bounds.length === 2 ? endpoint(bounds[1], field) : parts.length === 2 ? field.max : start
      // The existing parser accepts reversed ranges and swaps their endpoints.
      if(start > end) [start, end] = [end, start]
    }
    // NCrontab's Int32 bitset loop throws if its final increment overflows. Check
    // that boundary arithmetically, without allocating a bitset or iterating a schedule.
    const lastIndex = start - field.min + Math.floor((end - start) / step) * step
    if(lastIndex + step > INT32_MAX) invalid()
  }
}

/** Return the original valid string; whitespace-only means disabled and becomes ''. */
export function validateSchedule(value) {
  if(typeof value !== 'string') invalid()
  const parts = value.split(WHITE_SPACE).filter(Boolean)
  // Preserve the host's ordering: even long whitespace-only strings disable scheduling.
  if(parts.length === 0) return ''
  if(value.length > 256 || parts.length !== 5 && parts.length !== 6) invalid()
  if(parts.length === 6 && parts[5] !== '*') {
    const year = int32(parts[5])
    if(year < 1 || year > 9999) invalid()
  }
  for(let index = 0; index < FIELDS.length; index++) validateField(parts[index], FIELDS[index])
  return value
}
