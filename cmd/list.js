/// 清单 list
// @id 4lV0wWqQQHqC9jcVEzMpzz
// 参数: 过滤关键字

export async function main({child, argStr}) {

  switch (child) {
    case 'pandas':
    case 'numpy':
    case 'python ':
    case 'lodash':
    case 'fast':
    case 'redis':
      child = _.trim(child)
      let r = await f.findFunName({data: `${child}.js`})
      let list = []
      let list2 = []
      for (let name of JSON.parse(r.data) || []) {
        let funName = _.first(name.match(/(?<=^\[)[A-Za-z\_0-9]+/g))
        if (funName || argStr) {
          if (_.size(funName) === 1) continue

          if (argStr) {
            funName = _.first(name.match(/(?<=^\[).+?(?=\])/g))

            funName = _.replace(funName, f.types, '<types>')
            if(_.size(funName)===1) {
              continue
            }
            let keys = _.split(argStr, /\s+/g)

            let cns = name.match(/[\u4e00-\u9fa5]+/g)
            let words = name.match(/[A-Za-z0-9]+/g)
            let has = false
            for (let key of keys || []) {
              let match = false
              for (let cn of cns || []) {
                if ((await f.matchPinyin(cn, key, true)) || _.some(words, (word, k) => _.includes(word, key))) {
                  match = true
                  break
                }
              }

              if (match) {
                has = true
              } else {
                has = false
                break
              }
            }


            if (has) {
              list2.unshift(funName)
            }
            if (!_.every(keys, (key, k) => _.includes(funName, key))) continue
            let isStartsWith = _.some(_.split(_.snakeCase(funName), /_/g), (v, k) => {
              return _.every(keys, (key, k) => _.startsWith(v, key))
            })

            if (isStartsWith) {
              list.push(funName)
            } else {
              list2.push(funName)
            }

            continue
          }


          if (_.includes(name, '❄')) {
            let regionName = _.last(_.split(name, /❄/g))
            regionName = '❄' + regionName
            if (!_.includes(list, regionName)) {
              if (_.size(list) > 0) {
                list.push(_.uniqueId('❄'))
              }
              list.push(regionName)
            }
          }
          list.push(funName)
        }
      }

      list.push(...list2)
      list = _.uniq(list)

      let colNum = argStr ? 1 : 5

      if (!_.isEmpty(list)) {
        let ls = []

        let lengths = []
        let chunks = _.chunk(list, _.ceil(_.size(list) / colNum))
        _.forEach(chunks, (chunk, i) => {
          if (i === _.size(chunks) - 1) return
          if (/^❄\d+$/g.test(chunk[0])) {
            _.pullAt(chunk, 0)
          } else if (_.last(chunk).startsWith('❄')) {
            let title = _.pullAt(chunk, _.size(chunk) - 1)
            chunks[i + 1].unshift(title)
          }
        })

        let chunkMax = chunks[0]
        _.forEach(chunks, (chunk, i) => {
          if (_.size(chunk) > _.size(chunkMax)) {
            chunkMax = chunk
          }
        })

        _.forEach(chunkMax, (v, i) => {
          _.forEach(chunks, (chunk, ii) => {
            if (!argStr) {
              if (_.endsWith(chunk[i], '_')) {
                ls.push(chunk[i])
              } else if (/^[A-Z]/g.test(chunk[i])) {
                ls.push(_.upperFirst(_.camelCase(chunk[i])))
              } else {
                ls.push(_.camelCase(chunk[i]))
              }
            } else {
              ls.push(chunk[i])
            }

            let len = _.get(lengths, `[${ii}]`) || 0
            let length = _.size(chunk[i])
            if (len < length) {
              _.set(lengths, `[${ii}]`, length)
            }
          })
        })

        let info = `## //${argStr ? '[' + argStr + '] ' : ''}${child} ${f.tLong({"zh-CN": "清单", "en": "List", "zh-TW": "清單", "ja": "一覧", "es": "Lista", "de": "Liste", "fr": "Liste", ko: "목록"})}//\n\n`
        _.chain(ls).chunk(colNum).forEach((c, ii) => {
          _.forEach(c, (v, i) => {
            let len = lengths[i] + 1
            if (_.startsWith(v, '❄')) {
              if (/^❄\d+$/g.test(v)) {
                info += _.padEnd(' ', len, _.repeat(' ', len - 1))+'  '
              } else {
                v = _.replace(v, '❄', '')

                v = _.lowerFirst(v)
                info += `//● ${_.padEnd(v, len)}//`
              }
            } else {
              let child = '  '+_.padEnd(v, len)
              if(!_.isEmpty(_.trim(child))) {
                child = _.replace(child, /([a-zA-Z$_][a-zA-Z$0-9_]*)/, `[$1](@clip $1)`)
              }
              info += child
            }
          })
          info += `\n`
        }).value()

        info = _.replace(info, /\.\S+ */g, '')

        f.show(info, _.size(list) < 11, {tag: child})
      }
      break
    default:
      break
  }
}


