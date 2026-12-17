/// redis .r

// @id 2btlk1QSXqTGJBrkhjbsrn
let lastDelArgstr
let timeLastDelArgstr = 0

export async function onChanged() {
  await f.inputCmd('r fish_log ')
}


export async function main({argStr, child, cmdStr, isFromClick}) {
  let ks = f.args
  let k1 = ks[0]
  let k2 = ks[1]
  let k3 = _.trim(argStr.replace(k1, '').replace(k2, ''))
  let type = await getType(k1)

  switch(child) {
    case 'add .添加 - list1 hash2 sortedSet3 .zset3 set4 str5':
    case 'set .修改 - list1 hash2 sortedSet3 .zset3 set4 str5':
      let newType = getNewType()
      if(newType && (type && type !== newType)) {
        f.showToast(`[${k1}] ${f.t("已存在")}`, true)
        await refresh(cmdStr)
        return
      }
      type = type || newType
      if(!k3 && ['hash', 'sorted set', 'list'].includes(type)) {
        f.showToast(f.t("未指定值"), true)
        await refresh(cmdStr)
        break
      }

      switch(type) {
        case 'hash':
          await f.redis.hset(k1, k2, k3)
          f.showToast(f.t("已修改"), false)
          break
        case 'sorted set':
          if(!/^-?(0|[1-9]\d*)(\.\d+)?$/g.test(k3)) {
            f.error(`${f.t("score 异常")}: ${argStr}`, true)
            return
          }
          await f.redis.zadd(k1, k3, k2)
          f.showToast(f.t("已修改"), false)
          break
        case 'list':
          if(k2 === '+') {
            await f.redis.rpush(k1, k3)
            f.showToast(f.t("已添加"), false)
          } else {
            this.old = await f.redis.lindex(k1, k2)
            if(this.old) {
              await f.redis.lset(k1, k2, k3)
              f.showToast(f.t("已修改"), false)
            } else {
              await f.redis.rpush(k1, k3)
              f.showToast(f.t("已添加"), false)
            }
          }
        case 'set':
          k2 = _.trim(argStr.replace(k1, ''))
          if(_.isEmpty(_.trim(k2))) {
            f.showToast(f.t("未指定值"), true)
            break
          }
          await f.redis.sadd(k1, k2)
          f.showToast(f.t("已添加"), false)
          break
        case 'string':
          k2 = _.trim(argStr.replace(k1, ''))
          if(_.isEmpty(_.trim(k2))) {
            f.showToast(f.t("未指定值"), true)
            break
          }
          this.old = await f.redis.get(k1)
          await f.redis.set(k1, k2)
          f.showToast(this.old ? f.t("已修改") : f.t("已添加"), false)
          break
        default:
          break
      }
      await refresh(cmdStr)
      break
    case '取消过期 恢复删除':
      if(_.size(ks) > 1) {
        f.error(`${f.t("参数异常")}: ${argStr}`, true)
        return
      }

      if(await f.redis.persist(ks[0])) {
        f.showToast(f.t("已取消过期"), false)
        await refresh(cmdStr)
      }
      break
    case 'rename 改名 .重命名':
      if(k3) {
        switch(type) {
          case 'hash':
            this.old = await f.redis.hget(k1, k3)
            this.hasCase = true
          case 'sorted set':
            if(!this.hasCase) {
              this.hasCase = true
              this.old = await f.redis.zscore(k1, k3)
            }
            if(!_.isNil(this.old)) {
              f.error(`${k1}[${k3}] ${f.t("已存在")}`, true)
              return
            }
            if(type === 'hash') {
              await f.redis.hset(k1, k3, await f.redis.hget(k1, k2))
              await f.redis.hdel(k1, k2)
            } else {
              await f.redis.zadd(k1, await f.redis.zscore(k1, k2), k3)
              await f.redis.zrem(k1, k2)
            }
            break
          default:
            f.error(`${f.t("参数异常")}: ${argStr}`, true)
            break
        }
      } else if(k2) {
        if(await f.redis.exists(k2)) {
          f.error(`${k2} ${f.t("已经存在")}`, true)
          return
        }

        await f.redis.rename(k1, k2)
        f.showToast(f.t("已修改"), false)
      }


      break
    case 'remove 删除':
      let delayDel = 5000
      if(!isFromClick) {
        f.showToast(f.t("只能点击按钮删除"))
        return
      }

      if(f.decodeString(argStr) === argStr && _.size(ks) > 2) k2 = _.trimStart(argStr.replace(k1, ''))

      if(_.size(ks) === 1) {
        let expire = await f.redis.ttl(k1)
        if(lastDelArgstr !== argStr || new Date() - timeLastDelArgstr > delayDel) {
          if(expire > 0) {
            f.showToast(f.t("再次点击 彻底删除"))
          } else {
            f.showToast(f.t("再次点击 确定删除(3天后彻底删除)"))
          }

          lastDelArgstr = argStr
          timeLastDelArgstr = new Date()
          return
        }

        if(new Date() - timeLastDelArgstr < delayDel) {
          lastDelArgstr = null
          if(expire > 0) {
            await f.redis.del(argStr)
            f.showToast(f.t("已删除"), false)
            await refresh(cmdStr)
          } else {
            await f.redis.expire(k1, 3600 * 24 * 3)
            f.showToast(f.t("3天后 彻底删除"), false)
            await refresh(cmdStr)
          }
        }
        return
      }
      if(lastDelArgstr !== argStr || new Date() - timeLastDelArgstr > delayDel) {
        f.showToast(f.t("再次点击 确定删除(彻底删除)"))

        lastDelArgstr = argStr
        timeLastDelArgstr = new Date()
        return
      }

      if(new Date() - timeLastDelArgstr < delayDel) {
        let type = await getType(k1)
        if(!k2 && type !== 'string') {
          f.showToast(f.t("未指定 subkey"), true)
          return
        }
        switch(type) {
          case 'hash':
            await f.redis.hdel(k1, k2)
            break
          case 'sorted set':
            await f.redis.zrem(k1, k2)
            break
          case 'list':
            await f.redis.lset(k1, k2, '__delFlag__')
            await f.redis.lrem(k1, 1, '__delFlag__')
            break
          case 'set':
            k1 = _.replace(k1, /\\n/g, '\n')
            k2 = _.replace(k2, /\\n/g, '\n')
            await f.redis.srem(k1, k2)
            break
          case 'string':
            await f.redis.del(k1)
            break
          default:
            break
        }

        f.showToast(f.t("已删除"), false)
        await refresh(cmdStr)
      }

      break
    case 'backup 备份':
      // @tip key ➞ key_06250844

      if(!k1) {
        f.showToast(f.t("未指定 key"), true)
        return
      }

      if(!(await f.redis.exists(k1))) {
        f.showToast(f.t("不存在 key"), true)
        return
      }
      let keyBak = k1+'_'+f.moment().format('DDHHmmss')
      switch(type) {
        case 'hash':
        {
          let idx=0
          do {
            let [idx_, arr] = await f.redis.hscan(k1, idx, 'count', 100)
            idx = idx_
            for (let [k, v] of _.chunk(arr, 2) || []) {
              await f.redis.hset(keyBak, k, v)
            }
          } while (idx !== '0')
        }
          break
        case 'sorted set': {
          let idx = 0
          do {
            let [idx_, arr] = await f.redis.zscan(k1, idx, 'count', 1000)
            idx = idx_
            for(let [k, score] of _.chunk(arr, 2) || []) {
              await f.redis.zadd(keyBak, score, k)
            }
          } while (idx !== '0')
        }
          break
        case 'list':
          let pageSize = 1000
          let offset = 0
          let key = k1
          const totalLength = await await f.redis.llen(key)
          while (offset < totalLength) {
            const arr = await await f.redis.lrange(key, offset, offset + pageSize - 1)
            offset += arr.length
            await f.redis.rpush(keyBak, ...arr)
          }
          break
        case 'set':
          let idx=0
          do {
            let [idx_, arr] = await f.redis.sscan(k1, idx, 'count', 1000)
            idx = idx_
            await f.redis.sadd(keyBak, ...arr)
          } while (idx !== '0')
          break
        case 'string':
          await f.redis.set(keyBak, await f.redis.get(k1))
          break
        default:
          break
      }

      f.showToast(`${f.t("已备份")} ${k1} ➞ ${keyBak}`, false)
      await refresh(cmdStr)

      break
    case 'r':
      if(_.size(ks) > 2) k2 = _.trimStart(argStr.replace(k1, ''))

      if(!k2 && type !== 'string') {
        f.showToast(f.t("未指定 subkey"), true)
        return
      }

      let nameFile = 'redis---' + type + '---'
      let suffix = '.txt'
      switch(type) {
        case 'hash':
          this.old = await f.redis.hget(k1, k2)
          this.md5 = f.md5(k2)
          f.setNameByMd5(this.md5, k2)
          k2 = this.md5
          nameFile += k1 + '---' + k2
          break
        case 'list':
          this.old = await f.redis.lindex(k1, k2)
          nameFile += k1 + '---' + k2
          break
        case 'string':
          this.old = await f.redis.get(k1)
          nameFile += k1
          break
        default:
          f.showToast(`[${type}] ${f.t("类型不支持单独编辑")}`)
          return
          break
      }
      if(isJson(this.old)) {
        suffix = '.yml'
        this.old = stringify(JSON.parse(this.old))
      }

      let dir = f.path.join(f.tempDir(), 'edit')
      if(!f.fs.existsSync(dir)) f.fs.mkdirsSync(dir)
      let file = f.path.join(dir, nameFile + suffix)
      f.fs.writeFileSync(file, this.old)
      f.editWithCode(file)
      break
    default:
      break
  }
}



async function refresh(cmdStr, isImediately) {
  if(!isImediately) {
    await f.sleep(800)
  }
  await f.inputCmd(cmdStr)
}


let timeKeys = new Date(0)
let countKeysLast = 0
let keysAll = null
const max = 20
const maxKeys = 10


let lastK1 = ''
let lastKs = ''
let lastKsColor = ''

function tipChildKey(keysChildren, k2) {
  if(f.endsWithSpace) return
  if(keysChildren[0] !== k2) {
    if(_.startsWith(keysChildren[0], k2)) {
      f.tip(keysChildren[0].replace(k2, ''))
      return true
    }

    if(keysChildren[0]) {
      f.tip(' ➞ ' + keysChildren[0])
      return true
    }
  }
}

function fixScore(score) {
  if(/\.\d{14,}/g.test(score)) {
    score = _.round(parseFloat(score), 2)
  }
  return score + ''
}

function getNewType() {
  let newType = ''
  if(f.has1) {
    newType = 'list'
  } else if(f.has2) {
    newType = 'hash'
  } else if(f.has3) {
    newType = 'sorted set'
  } else if(f.has4) {
    newType = 'set'
  } else if(f.has5) {
    newType = 'string'
  }
  return newType
}

async function initOld(old, isSepSpace, newValue, cmdStr) {
  if(old && isSepSpace && !newValue && _.size(old) < 50 && !_.includes(old, '\n')) {
    await refresh(cmdStr + old, true)
    // language=HTML
    await f.scriptSync(`
      shift left (${_.size(old)})
    `)
    return true
  }
}

export async function onInput({argStr, child, cmdStr}) {
  switch(f.funName) {
    case 'add':
      f.funName='set'
    case 'set':
    case 'rename':
    case 'remove':
    case 'backup':
    case 'r':
      f.tip('')
      if(_.isEmpty(_.trim(argStr))) {
        f.tip((f.funName === 'r' || _.includes(cmdStr, '.')) ? ' key' : '  key')
        return
      }
      let isSepSpace = f.endsWithSpace && !f.endsWithDoubleSpace
      let keys = _.split(argStr, /\s+/g)
      keys = _.compact(keys)
      let k1 = keys[0]

      // ks
      let ks = []
      let ksColor = []
      let hasMatch = false
      if(lastK1 !== k1) {
        if(new Date() - timeKeys > 10_000) {
          timeKeys = new Date()
          let countKeys = _.first((await f.redis.INFO()).match(/(?<=:keys=)\d+/) || [])
          if(countKeysLast !== countKeys) {
            countKeysLast = countKeys
            keysAll = await f.redis.keys('*')
          }
        }
        if(_.includes(keysAll, k1)) {
          hasMatch = true
          ks.push(k1)
          ksColor.push(`//${k1}//`)
        }
        ks = await f.redis.keys(`*${_.first(k1)}*`)
        let {colors: likesColor, list} = f.find(ks, k1)
        ks = list
        ks = _.take(ks, maxKeys)
        // exclude uuid key
        _.remove(ks, (v, i) => /(\d+\D+){3,}/g.test(v))

        let types = {}
        for(let k of ks || []) {
          let t = await getType(k)
          types[k] = t
        }

        _.remove(ks, (v, i) => !likesColor[v])
        lastKs = ks
        ksColor = _.map(ks, (like, k) => likesColor[like] + ` //<${types[like]}>//`)

        lastKsColor = ksColor
      } else {
        ks = lastKs
        ksColor = lastKsColor
      }

      ksColor = _.map(ksColor, (v, k) => `${v}`)
      if(!_.size(ksColor)) {
        ksColor.push('//none//')
      }


      if(_.size(ksColor) > 6) {
        ksColor = _.map(_.zip(..._.chunk(ksColor, _.ceil(_.size(ksColor) / 2))), (v, k) => `| !!  !!${v[0]} │ ${v[1] ?? ''}`)
      }

      f.info(`
        //keys://
          ${_.join(ksColor, '\n__indent__  ')}
      `, true, {tag: 'keysLike'})

      hasMatch = _.size(ks) > 0
      let k2 = keys[1]
      let k3
      if(k2) {
        k3 = _.trim(argStr.replace(k1, '').replace(k2, ''))
      }

      let key = ks[0]
      let isAllKey = key === k1
      let type = (isAllKey || f.funName === 'r') && key && (await f.redis.exists(key)) && (await getType(key))
      let isString = type === 'string'
      let isList = type === 'list'
      let isHash = type === 'hash'
      let isSet = type === 'set'
      let isSortedSet = type === 'sorted set'

      let newType = getNewType()
      let isForHash = newType === 'hash'
      let isForSet = newType === 'set'
      let isForString = newType === 'string'
      let isForList = newType === 'list'
      let isForSortedSet = newType === 'sorted set'
      let keysChildren = []
      // value
      if(hasMatch) {
        if(isString) {
          await getString(key)
        } else if(isList) {
          await getList(key, k2)
        } else if(isHash) {
          if(!k2) {
            await getHash(key)
          } else {
            // hashhash
            keysChildren = await getHashHash(key, k2)
          }
        } else if(isSet) {
          await getSet(key, k2)
        } else if(isSortedSet) {
          keysChildren = await getSortedSet(key, k2)
        }
      }
      // tip
      let isNew = f.endsWithSpace && key !== k1
      let isMatchkey = false
      if(!k2 && (!newType || newType === type)) {
        if(_.startsWith(key, k1) && !f.endsWithSpace) {
          f.tip(key.replace(k1, ''))
          isMatchkey = true
        } else if(key && !f.endsWithSpace) {
          f.tip(' ➞ ' + key)
          isMatchkey = true
        }
      }
      switch(f.funName) {
        case 'r':
          if(isHash || isSortedSet) {
            if(k2 && _.size(keys) == 2) {
              if(tipChildKey(keysChildren, k2)) return
            }
            if(k1 && !k2) {
              if(key === k1) {
                f.tip(' subkey')
              } else {
                f.tip(f.t(" {key} 的 subkey").replace("{key}", () => key))
              }
              return
            }
          }
          if(isList && !k2) {
            let spaces = _.first(argStr.match(/\s*$/)||[''])

            if(_.size(spaces) === 1) {
              f.tip(f.t(" index 空格翻页(当前最后一页)"))
            } else if(_.size(spaces)>1) {
              f.tip(f.t(" index 空格翻页(当前 {page} 页)").replace("{page}", _.size(spaces)))
            } else {
              f.tip(f.t(" index 空格翻页(当前第一页)"))
            }
            return
          }
          break
        case 'rename':
          if((!isAllKey || !_.size(ks)) && (k2 || f.endsWithSpace) && k1) {
            f.tip(f.t(" 找不到 key！"), true)
            return
          }
          if(!(isAllKey || isNew)) break
          if(isHash || isSortedSet) {
            if(k3 && (
              (isSortedSet && !_.isNil(await f.redis.zscore(k1, k3))) ||
              (isHash && !_.isNil(await f.redis.hget(k1, k3)))
            )) {
              f.tip(f.t(" 已存在！"), true)
              return
            }
            if(k2 && !k3) {
              if(await f.redis.exists(k2)) {
                f.tip(f.t(" 已存在！"))
                return
              }
              if(_.includes(keysChildren, k2)) {
                f.tip(f.t(" 新名称"))
                return
              }
              if(tipChildKey(keysChildren, k2)) return
            }
            if(!k2) {
              f.tip(f.t(" subkey | 新名称"))
              return
            }
          } else {
            if(k2) {
              if(await f.redis.exists(k2)) {
                f.tip(f.t(" 已存在！"), true)
                return
              }
            } else {
              f.tip(f.t(" 新名称"))
              return
            }
          }
          break
        case 'set':
          if(newType && isAllKey && (type && type !== newType)) {
            f.tip(f.t(" 已存在！"), true)
            return
          }
          if(k1 && !isAllKey && (f.endsWithSpace || k2) && !newType) {
            f.tip(f.t(" 找不到 key！"), true)
            return
          }
          if(!(isAllKey || isNew) && !newType) break

          isHash = isHash || isForHash
          isSet = isSet || isForSet
          isList = isList || isForList
          isString = isString || isForString
          isSortedSet = isSortedSet || isForSortedSet

          if(!(isHash || isSet || isList || isSortedSet)) {
            f.tip(' value')
          }

          if(isHash || isSortedSet) {
            if(k3 && isSortedSet && !/^-?(0|[1-9]\d*)(\.\d+)?$/g.test(k3)) {
              f.tip(f.t(" 需要数字！"), true)
              return
            }

            let old
            if(!k2 && key !== k1 && !f.endsWithSpace) {
              f.tip(' ➞ ' + key)
              return
            }
            if(k2) {
              if(isSortedSet) {
                old = await f.redis.zscore(k1, k2)
              } else if(isHash) {
                old = await f.redis.hget(k1, k2)
              }
            }
            if(k3 && newType && !type && !old) {
              f.tip(' + ')
              return
            }
            if(k2 && /\S $/g.test(cmdStr)) {
              if(isSortedSet) {
                if(old) {
                  old = fixScore(old)
                  await refresh(cmdStr + old, true)

                  // language=HTML
                  await f.scriptSync(`
                    shift left (${_.size(old)})
                    shift f24
                  `)
                  return
                }
              } else if(isHash) {
                if(await initOld(old, isSepSpace, k3, cmdStr)) return
              }
            }
            if(k3 && !old) {
              f.tip(' +')
              return
            }
            if(old && k3 && old !== k3) {
              f.tip(` ←— ${clipStr(old, true)}`)
              return
            }
            if(k1 && !k2 && isMatchkey) {
              f.tip(' subkey')
              return
            }
            if(isAllKey && k2 && _.size(keys) == 2) {
              if(tipChildKey(keysChildren, k2)) return
              f.tip(isSortedSet ? ' score' : ' value')
              return
            }
            return
          }

          if(isSet) {
            if(!k2 && !isAllKey) {
              if(f.endsWithSpace) {
                f.tip(' value')
                return
              }
              f.tip(' +')
              return
            }
            if(!k2 && isAllKey && isSepSpace) {
              f.tip(' value')
              return
            }
            if(k2) {
              if(await f.redis.sismember(k1, k2)) {
                f.tip(f.t(" 已存在！"), true)
                return
              }
              f.tip(' +')
              return
            }

            return
          }

          if(isList) {
            if(k2) {
              let isAdd = k2 === '+'
              if(!isAdd && !/^\d+$/g.test(k2)) {
                f.tip(f.t(" 需要数字！"), true)
                return
              }
              if(!isAdd) {
                this.old = await f.redis.lindex(k1, k2)
              }

              if(await initOld(this.old, isSepSpace, k3, cmdStr)) return
              if(this.old && k3 && this.old !== k3) {
                f.tip(` ←— ${clipStr(this.old, true)}`)
                return
              }

              if(_.size(keys) == 2 && isSepSpace) {
                f.tip(' value')
                return
              }
              if(!this.old && k3) {
                f.tip(' +')
                return
              }
            } else if(isSepSpace) {
              f.tip(' index | +')
              return
            }
            return
          }
          if(isString) {
            this.old = await f.redis.get(k1)
            if(k2) {
              k2 = _.trim(argStr.replace(k1, ''))
            }
            if(await initOld(this.old, isSepSpace, k2, cmdStr)) return
            if(!this.old && k2) {
              f.tip(' +')
              return
            }
            if(this.old && k2 && this.old !== k2) {
              f.tip(` ←— ${clipStr(this.old, true)}`)
              return
            }
            return
          }


          break
        case 'remove':

          break
        default:
          break
      }
      break
    default:
      break
  }

}


function clipStr(v, withoutColor) {
  let max = 57
  v = _.replace(v, /\r?\n/g, '\\n')
  if(_.size(v) > max) {
    v = v.substring(0, max - 10) + (withoutColor ? ' ... ' : ' //...// ') + v.substring(_.size(v) - 7)
  }
  return v
}

function delUi(key, k2) {
  key = _.replace(key, /\r?\n/g, '\\n')
  k2 = _.replace(k2, /\r?\n/g, '\\n')
  if(key.includes(' ')) key = f.replaceEncode(key)
  if(k2.includes(' ')) k2 = f.replaceEncode(k2)
  return `[//${f.icon.delete}//](@remove  ${key}${k2 ? ` ${k2}` : ''})(${f.t("删除")})`
}

function editUi(key, k2) {
  key = _.replace(key, /\r?\n/g, '\\n')
  k2 = _.replace(k2, /\r?\n/g, '\\n')
  if(key.includes(' ')) key = f.replaceEncode(key)
  if(k2.includes(' ')) k2 = f.replaceEncode(k2)
  return `[//${f.icon.edit}//](@r redis  ${key}${k2 ? ` ${k2}` : ''})(${f.t("编辑")})`
}

async function countdown(key) {
  let ex = await f.redis.ttl(key)
  if(ex <= 0) return ''
  let moment = f.moment(f.moment().add(ex, 'seconds'))
  let expireTime = moment.format('YYYY-MM-DD HH:mm:ss')
  if(!expireTime) return ''
  let shortTime = f.moment.duration(moment - new Date()).humanize(true)

  return ` [//${f.icon.countdown}//](@取消过期 redis  ${key})(${f.t("过期时间")}\\(${f.t("点击取消")}\\): ${shortTime} ${expireTime})`
}

async function getType(key) {
  let type = await f.redis.type(key)
  if(type === 'zset') return 'sorted set'
  if(type === 'none') return
  return type
}


function isJson(v) {
  if(/^(\[?\{.+\}\]?|\[.+\])$/g.test(v)) {
    return true
  }
}

function stringify(j) {
  if(j.__date__) {
    j = _.cloneDeep(j)
    j.__date__= undefined
  }
  let str = JSON.stringify(j)
  str = _.replace(str, /(?<=")[1-9]\d{3}-(0?[1-9]|1[0-2])-(((1|2)[0-9])|30|31|(0?[1-9]))T([01]\d|2[0-3]):[0-5]\d:[0-5]\d\.\d{3}Z(?=")/g, v => {
    return f.moment(v).format('YYYY-MM-DD HH:mm:ss')
  })

  return f.yml.stringify(JSON.parse(str))
}

/** Count trailing spaces without interpreting a Redis scan cursor as a row number. */
function pageSpaces() {
  return (f.argText || '').match(/ *$/)[0].length
}

/** Clamp the requested page to the last non-empty page. */
function pageOffset(total, page = pageSpaces()) {
  return max * Math.min(page, Math.max(0, Math.ceil(total / max) - 1))
}

/** Show one-based positions in display order, keeping actual list indices zero-based. */
function rangeLabel(start, count, total) {
  return count ? `${start + 1}–${start + count} / ${total}` : `0 / ${total}`
}

/** HSCAN and SSCAN may return empty, oversized or overlapping batches. */
async function scanPreview(key, start, hash) {
  const seen = new Set()
  const items = []
  let cursor = '0'
  do {
    const [next, batch] = hash
      ? await f.redis.hscan(key, cursor, 'count', max)
      : await f.redis.sscan(key, cursor, 'count', max)
    cursor = String(next)
    for(let i = 0; i < batch.length; i += hash ? 2 : 1) {
      const member = batch[i]
      if(seen.has(member)) continue
      seen.add(member)
      if(seen.size <= start) continue
      items.push(hash ? [member, batch[i + 1]] : member)
      if(items.length === max) return items
    }
  } while(cursor !== '0')
  return items
}

async function getChildValue(ks, k2, v, key, kvs) {
  let priority = {}
  let {colors: ksColor, list} = f.find(ks, k2, {similarities: priority})
  const start = pageOffset(list.length)
  ks = list.slice(start, start + max)
  let type = await getType(key)
  if(v) {
    if(isJson(v)) {
      f.info(`
        ${k2} ${delUi(key, k2)} ${editUi(key, k2)} ${await f.copyUi(getValue, type, key, k2)}
        'yml
        ${f.formatWithIndent(stringify(v))}
        '
      `, true)
    } else {
      f.info(`
        ${k2} ${delUi(key, k2)} ${editUi(key, k2)}
        'xx
        ${v}
        '
      `, true)
    }
  }

  if(ks[0] !== k2 && priority[ks[0]] >= _.size(k2) - 1) {
    if(isJson(kvs[ks[0]])) {
      try {
        f.info(`
          ${ks[0]} ${delUi(key, ks[0])}${await countdown(key)} ${editUi(key, ks[0])} ${await f.copyUi(getValue, type, key, ks[0])}
          'yml
          ${f.formatWithIndent(stringify(JSON.parse(kvs[ks[0]])))}
          '
        `, true)
      } catch (e) {
      }
    } else {
      f.info(`
        ${ks[0]} ${delUi(key, ks[0])} ${editUi(key, ks[0])}
        'xx
        ${kvs[ks[0]]}
        '
      `, true)
    }
  }
  const range = rangeLabel(start, ks.length, list.length)
  f.info(`
    **${key}**: //<${type}> ${range}// ${delUi(key)}${await countdown(key)}
      ${_.join(ks.map(field => ksColor[field] + ': ' + clipStr(kvs[field])), '\n__indent__  ')}
  `, true)
}

async function getHashHash(key, k2) {
  let ks = []
  let kvs = {}
  let similarities = {}

  let idx = 0
  do {
    let [idx_, arr] = await f.redis.hscan(key, idx, 'count', max * 10, 'match', `*${k2[0]}*`)
    idx = idx_
    for(let [k, v] of _.chunk(arr, 2) || []) {
      if(_.size(ks) >= max * 10) break
      let similarity = f.similarity(k, k2)
      if(similarity > 0.2) {
        ks.push(k)
        kvs[k] = v
        similarities[k] = similarity
      }
    }
  } while (idx !== '0')
  ks.sort((a, b) => {
    return similarities[b] - similarities[a]
  })

  let v
  if(_.size(ks)) {
    if(_.size(ks) === 1 || _.toLower(_.trim(_.trim(ks[0]))) === _.toLower(k2)) {
      v = kvs[ks[0]]
      k2 = ks[0]
    }
  }
  v = v || (await f.redis.hget(key, k2))
  await getChildValue(ks, k2, v, key, kvs)
  if(!_.isNil(v)) {
    if(!_.includes(ks, k2)) {
      ks.unshift(k2)
    }
  }
  return ks
}

async function getSortedSet(key, k2) {
  if(k2) {
    let ks = []
    let kvs = {}
    let similarities = {}

    let idx = 0
    do {
      let [idx_, arr] = await f.redis.zscan(key, idx, 'count', max * 10, 'match', `*${k2[0]}*`)
      idx = idx_
      for(let [k, v] of _.chunk(arr, 2) || []) {
        if(_.size(ks) >= max * 10) break
        let similarity = f.similarity(k, k2)
        if(similarity > 0.2) {
          ks.push(k)
          kvs[k] = fixScore(v)
          similarities[k] = similarity
        }
      }
    } while (idx !== '0')
    ks.sort((a, b) => similarities[b] - similarities[a])
    let v = await f.redis.zscore(key, k2)
    await getChildValue(ks, k2, v, key, kvs)
    if(!_.isNil(v)) {
      if(!_.includes(ks, k2)) {
        ks.unshift(k2)
      }
    }
    return ks
  }


  const total = Number(await f.redis.zcard(key))
  const spaces = pageSpaces()
  const start = pageOffset(total, Math.floor(spaces / 2))
  const pairs = spaces % 2
    ? await f.redis.zrange(key, start, start + max - 1, 'withscores')
    : await f.redis.zrevrange(key, start, start + max - 1, 'withscores')
  const arr = _.chunk(pairs, 2).map(([member, score]) => `//${member}: //${fixScore(score)}`)
  f.info(`
    **${key}**: //<sorted set> ${rangeLabel(start, arr.length, total)}// ${delUi(key)}${await countdown(key)}
      ${_.join(arr, '\n__indent__  ')}
  `, true)
}

async function getHash(key) {
  const total = Number(await f.redis.hlen(key))
  const start = pageOffset(total)
  const items = await scanPreview(key, start, true)
  const kvs = items.map(([field, value]) => `${field}: ${clipStr(value)}`)
  f.info(`
    **${key}**: //<hash> ${rangeLabel(start, kvs.length, total)}// ${delUi(key)}${await countdown(key)}
      ${_.join(kvs, '\n__indent__  ')}
  `, true)
}

async function getList(key, k2) {
  const hasK2 = /^\d+$/.test(k2)
  const total = Number(await f.redis.llen(key))
  const spaces = pageSpaces()
  const last = Math.max(0, total - max)
  const start = hasK2 ? Math.max(0, Math.min(Number(k2) - 3, last))
    : spaces === 1 ? last : pageOffset(total, Math.max(0, spaces - 1))
  const values = await f.redis.lrange(key, start, start + max - 1)

  if(hasK2) {
    let v = await f.redis.lindex(key, k2)
    if(!_.isNil(v)) {
      if(isJson(v)) {
        try {
          f.info(`
          ${key}[**${k2}**] ${delUi(key, k2)} ${await f.copyUi(getValue, 'list', key, k2)}
          'yml
          ${f.formatWithIndent(stringify(v))}
          '
        `, true)
        } catch (e) {
        }
      } else {
        f.info(`
          ${key}[**${k2}**] ${delUi(key, k2)}
          'txt
          ${v}
          '
        `, true)
      }
    }
  }
  const width = String(start + values.length - 1).length
  const list = values.map((value, index) => `//${String(start + index).padStart(width)}// ${clipStr(value)}`)
  f.info(`
    **${key}**: //<list> ${rangeLabel(start, list.length, total)}// ${delUi(key)}${await countdown(key)}
      ${_.join(list, '\n__indent__  ')}
  `, true)
}

async function getString(key) {
  let v = await f.redis.get(key)

  if(v) {
    if(isJson(v)) {
      f.info(`
        ${key} ${delUi(key)} ${editUi(key)}${await countdown(key)} ${await f.copyUi(getValue, 'string', key)}
        'yml
        ${f.formatWithIndent(stringify(JSON.parse(v)))}
        '
      `, true)
    } else {
      f.info(`
        ${key}  ${delUi(key)} ${editUi(key)}${await countdown(key)}
        'xx
        ${v}
        '
      `, true)
    }
  }
}

async function getValue(type, k1, k2) {
  switch(type) {
    case 'hash':
      return await f.redis.hget(k1, k2)
    case 'sorted set':
      return await f.redis.zscore(k1, k2)
    case 'list':
      return await f.redis.lindex(k1, k2)
    case 'string':
      return await f.redis.get(k1)
    default:
      break
  }
}

async function getSet(key, k2) {
  let list = []
  let similarities = {}

  let len = ''
  if(k2) {
    k2 = k2.substring(0, 15)
    let idx = 0
    do {
      let [idx_, arr] = await f.redis.sscan(key, idx, 'count', max, 'match', `*${k2[0]}*`)
      idx = idx_

      for(let k of arr || []) {
        let similarity = f.similarity(k, k2)
        if(similarity > 0.2) {
          list.push(k)
          similarities[k] = similarity
        }
      }
      if(_.size(list) > 10 * max) break
    } while (idx !== '0')

    let {colors, list: ls} = f.find(list, k2, {similarities})
    const start = pageOffset(ls.length)
    list = ls.slice(start, start + max)
    len = rangeLabel(start, list.length, ls.length)
    for(let i = 0; i < _.size(list); i++) {
      let v = list[i]
      list[i] = '//• //' + clipStr(colors[v]) + ' ' + delUi(key, v) + ' ' + (await f.copyUi(v))
    }
  } else {
    const total = Number(await f.redis.scard(key))
    const start = pageOffset(total)
    const arr = await scanPreview(key, start, false)
    len = rangeLabel(start, arr.length, total)
    for(let i = 0; i < _.size(arr); i++) {
      let v = arr[i]
      arr[i] = '//• //' + clipStr(v) + ' ' + delUi(key, v) + ' ' + (await f.copyUi(v))
    }
    list = arr
  }

  f.info(`
    **${key}**: //<set> ${len}// ${delUi(key)}${await countdown(key)}
      ${_.join(list, '\n__indent__  ')}
  `, true)
}
