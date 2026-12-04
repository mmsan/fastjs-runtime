// @id 1mi6SeuHDGqKkHiXttHwjx
function buildRangeStr(search) {
  d`,a-c ➞ 'a', 'b', 'c'`
  d`,a-c ] ➞ 'abc'`
  d`,a-3 ➞ 'a', 'b', 'c'`
  d``
  d`,1-3 ➞ 1, 2, 3`
  d`,1-3 ] ➞ '1', '2', '3'`
  d`,1-3  ] ➞ 123`
  search = _.trim(search)
  if (!(
    /^[^*]+\s*\*\s*\d{1,2}$/g.test(search) ||
    /^[A-Z]+\s*-\s*(\d{1,2}|[A-Z])$/g.test(search) ||
    /^AB\s*-\s*(\d{1,2}|[A-Z])$/g.test(search) ||
    /^ab\s*-\s*(\d{1,2}|[a-z])$/g.test(search) ||
    /^\d{1,3}\s*-\s*\d{1,3}$/g.test(search) ||
    /^[a-z]+\s*-\s*(\d{1,2}|[a-z])$/g.test(search)
  )) {
    return
  }
  let isMultiple = _.includes(search, '*')
  search = _.trim(search)
  if (isMultiple) {
    search = _.replace(search, '*', ' ')
  }
  search = _.replace(search, '-', ' ')
  let [from, to] = _.compact(_.split(search, /\s+/g))
  let isOne = false
  if (['ab', 'AB', '12', '01'].includes(from)) {
    isOne = true
    from = from[0]
  }

  if (from !== to) {
    // a-c ➞ 'a', 'b', 'c'
    // [a-c ] ➞ 'abc'
    // a-3 ➞ 'a', 'b', 'c'
    if (
      (/^[a-z]$/g.test(from) && /^[a-z]$/g.test(to)) ||
      (/^[A-Z]$/g.test(from) && /^[A-Z]$/g.test(to)) ||
      (/^[A-Z]$/g.test(from) && /^\d{1,2}$/g.test(to)) ||
      (/^[a-z]$/g.test(from) && /^\d{1,2}$/g.test(to))
    ) {
      let fromInt = from.charCodeAt(0)
      let toInt = to.charCodeAt(0)
      if (/^\d+$/g.test(to)) {
        toInt = from.charCodeAt(0) + _.toInteger(to) - 1
      }
      let step = 1
      if (fromInt > toInt) {
        step = -1
      }

      let i = fromInt
      let arr = [i]
      while (i !== toInt) {
        i = i + step
        if (/^([a-z][a-z]|[A-Z][A-Z])$/g.test(String.fromCharCode(i) + from)) {
          arr.push(i)
        }
      }

      if(_.endsWith(f.search, ' ')) {
        isOne = true
      }

      if (!isOne) {
        arr = _.map(arr, (v, k) => `'${String.fromCharCode(v)}'`)
      } else {
        arr = _.map(arr, (v, k) => `${String.fromCharCode(v)}`)
      }

      return _.join(arr, isOne ? '' : ', ')
    }
  }
  // 1-3 ➞ 1, 2, 3
  // [1-3 ] ➞ '1', '2', '3'
  // [1-3  ] ➞ 123
  if (/^\d{1,3}$/g.test(from) && /^\d{1,3}$/g.test(to)) {
    let fromInt = _.toInteger(from)
    let toInt = _.toInteger(to)
    let step = 1
    if (fromInt > toInt) {
      step = -1
    }
    let i = fromInt
    let arr = [i]
    while (i !== toInt) {
      i = i + step
      arr.push(i)
    }

    if (_.endsWith(f.search, '  ')) {
      isOne = true
    } else if (_.endsWith(f.search, ' ')) {
      arr = _.map(arr, (v, k) => `${f.quoteChar}${v.toString()}${f.quoteChar}`)
    } else {
      arr = _.map(arr, (v, k) => `${v.toString()}`)
    }
    return _.join(arr, isOne ? '' : ', ')
  }


}

export function main({argStr, child, search}) {
  let str = buildRangeStr(search)
  if (str) {
    f.inputCode(argStr + `
      ${f.isJava() ? _.replace(str, /'/g, '"') : str}
    `)
  }
}



