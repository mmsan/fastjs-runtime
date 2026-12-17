/// db 数据库
// @i18n database
// @id 4Frjwqy9prayA8RBXt7i9w

import {isDictionary} from '../utils/dictionary-fields.js'
import {dbManager, registerDatabaseEdit} from '../utils/script-db-manager.js'
import {featureForId} from '../utils/feature-runtime.js'

let lastDelArgstr
let timeLastDelArgstr = 0

export async function onChanged() {
}


export async function main({argStr, child, cmdStr, isFromClick}) {
  let ks = f.args
  let k1 = ks[0]
  if(!k1) return
  const owners = await dbManager.owners(k1)
  if(owners.length !== 1) {
    f.showToast(owners.length ? '请选择具体值所属的脚本 ID: ' + owners.join(', ') : '请选择已有的键, 不能新增数据.', true)
    return
  }
  const inputKey = k1
  k1 = owners[0]
  argStr = k1 + argStr.slice(inputKey.length)
  let k2 = ks[1]
  let k3 = _.trim(argStr.replace(k1, '').replace(k2, ''))
  let type = await getType(k1)
  
  switch(child) {
    case 'add .添加 - list1 hash2 sortedSet3 .zset3 set4 str5':
    case 'set .修改 - list1 hash2 sortedSet3 .zset3 set4 str5':
      if(!type) {
        f.showToast('Select an existing namespace-qualified key.', true)
        return
      }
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
          await dbManager.hset(k1, k2, k3)
          f.showToast(f.t("已修改"), false)
          break
        case 'sorted set':
          if(!/^-?(0|[1-9]\d*)(\.\d+)?$/g.test(k3)) {
            f.error(`${f.t("score 异常")}: ${argStr}`, true)
            return
          }
          await dbManager.zadd(k1, k3, k2)
          f.showToast(f.t("已修改"), false)
          break
        case 'list':
          if(k2 === '+') {
            await dbManager.rpush(k1, k3)
            f.showToast(f.t("已添加"), false)
          } else {
            this.old = await dbManager.lindex(k1, k2)
            if(!_.isNil(this.old)) {
              await dbManager.lset(k1, k2, k3)
              f.showToast(f.t("已修改"), false)
            } else {
              await dbManager.rpush(k1, k3)
              f.showToast(f.t("已添加"), false)
            }
          }
          break
        case 'set':
          k2 = _.trim(argStr.replace(k1, ''))
          if(_.isEmpty(_.trim(k2))) {
            f.showToast(f.t("未指定值"), true)
            break
          }
          await dbManager.sadd(k1, k2)
          f.showToast(f.t("已添加"), false)
          break
        case 'string':
          k2 = _.trim(argStr.replace(k1, ''))
          if(_.isEmpty(_.trim(k2))) {
            f.showToast(f.t("未指定值"), true)
            break
          }
          this.old = await dbManager.get(k1)
          await dbManager.set(k1, k2)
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
      
      if(await dbManager.persist(k1)) {
        f.showToast(f.t("已取消过期"), false)
        await refresh(cmdStr)
      }
      break
    case 'rename 改名 .重命名':
      f.showToast('Database management cannot rename or create keys.', true)
      return
    case 'remove 删除':
      let delayDel = 5000
      if(!isFromClick) {
        f.showToast(f.t("只能点击按钮删除"))
        return
      }
      
      if(f.decodeString(argStr) === argStr && _.size(ks) > 2) k2 = _.trimStart(argStr.replace(k1, ''))
      
      if(_.size(ks) === 1) {
        let expire = await dbManager.ttl(k1)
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
            await dbManager.del(k1)
            f.showToast(f.t("已删除"), false)
            await refresh(cmdStr)
          } else {
            await dbManager.expire(k1, 3600 * 24 * 3)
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
            await dbManager.hdel(k1, k2)
            break
          case 'sorted set':
            await dbManager.zrem(k1, k2)
            break
          case 'list':
            await dbManager.removeListIndex(k1, k2)
            break
          case 'set':
            k1 = _.replace(k1, /\\n/g, '\n')
            k2 = _.replace(k2, /\\n/g, '\n')
            await dbManager.srem(k1, k2)
            break
          case 'string':
            await dbManager.del(k1)
            break
          default:
            break
        }
        
        f.showToast(f.t("已删除"), false)
        await refresh(cmdStr)
      }
      
      break
    case 'db':
    case 'd':
      if(_.size(ks) > 2) k2 = _.trimStart(argStr.replace(k1, ''))
      
      if(!k2 && type !== 'string') {
        f.showToast(f.t("未指定 subkey"), true)
        return
      }
      
      let suffix = '.txt'
      switch(type) {
        case 'hash':
          this.old = await dbManager.hget(k1, k2)
          break
        case 'list':
          this.old = await dbManager.lindex(k1, k2)
          break
        case 'string':
          this.old = await dbManager.get(k1)
          break
        default:
          f.showToast(`[${type}] ${f.t("类型不支持单独编辑")}`)
          return
          break
      }
      if(_.isNil(this.old)) {
        f.showToast('Select an existing value.', true)
        return
      }
      if(isJson(this.old)) {
        suffix = '.yml'
        this.old = stringify(JSON.parse(this.old))
      }
      
      let dir = f.path.join(f.tempDir(), 'edit')
      if(!f.fs.existsSync(dir)) f.fs.mkdirsSync(dir)
      let file = f.path.join(dir, 'db-manager---' + registerDatabaseEdit(type, k1, k2) + suffix)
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


const max = 20
const maxKeys = 10

/** Start on the first page and advance with trailing spaces, bounded by the last page. */
function pageStart(length) {
  const spaces = (f.argText || '').match(/ *$/)[0].length
  return Math.min(spaces, Math.max(0, Math.ceil(length / max) - 1)) * max
}

/** Include the displayed interval only for multi-page results. */
function pageRange(start, length) {
  return length > max ? ` ${start + 1}–${Math.min(length, start + max)} / ${length}` : length > 4 ? ' ' + length : ''
}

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
      f.funName = 'set'
    case 'set':
    case 'rename':
    case 'remove':
    case 'backup':
    case 'db':
      f.funName = 'r'
    case 'd':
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
      const names = await dbManager.keys('*')
      const {colors, list} = f.find(names, k1)
      const ks = _.take(list.filter(name => colors[name]), maxKeys)
      if(names.includes(k1)) {
        _.pull(ks, k1)
        ks.unshift(k1)
      }
      let ksColor = []
      for(const name of ks) ksColor.push((colors[name] || name) + ` //<${await getType(name)}>//`)
      if(!_.size(ksColor)) {
        ksColor.push('//none//')
      }
      
      
      if(_.size(ksColor) > 6) {
        ksColor = _.map(_.zip(..._.chunk(ksColor, _.ceil(_.size(ksColor) / 2))), (v, k) => `| !!  !!${v[0]} │ ${v[1]}`)
      }
      
      f.info(`
        //keys://
          ${_.join(ksColor, '\n__indent__  ')}
      `, true, {tag: 'keysLike'})
      
      const hasMatch = _.size(ks) > 0
      let k2 = keys[1]
      let k3
      if(k2) {
        k3 = _.trim(argStr.replace(k1, '').replace(k2, ''))
      }
      
      let key = ks[0]
      let isAllKey = key === k1
      let type = (isAllKey || f.funName === 'r') && key && (await dbManager.exists(key)) && (await getType(key))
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
      // Match and complete names only; resolve owners when rendering concrete values.
      if(hasMatch && type) {
        const owners = await dbManager.owners(key)
        for(const owner of owners) {
          if(owners.length !== 1 || displayKey(owner) !== key) f.info(`//${await dbManager.alias(owner)}//`, true)
          const children = await showValue(owner, k2)
          if(owners.length === 1) keysChildren = children || []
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
      if(type === 'multiple') return
      switch(f.funName) {
        case 'd':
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
            let spaces = _.first(argStr.match(/\s*$/) || [''])
            
            if(_.size(spaces) === 1) {
              f.tip(f.t(" index 空格翻页(当前最后一页)"))
            } else if(_.size(spaces) > 1) {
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
              (isSortedSet && !_.isNil(await dbManager.zscore(k1, k3))) ||
              (isHash && !_.isNil(await dbManager.hget(k1, k3)))
            )) {
              f.tip(f.t(" 已存在！"), true)
              return
            }
            if(k2 && !k3) {
              if(await dbManager.exists(k2)) {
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
              if(await dbManager.exists(k2)) {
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
                old = await dbManager.zscore(k1, k2)
              } else if(isHash) {
                old = await dbManager.hget(k1, k2)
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
              if(await dbManager.sismember(k1, k2)) {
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
                this.old = await dbManager.lindex(k1, k2)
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
            this.old = await dbManager.get(k1)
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
  return `[//${f.icon.edit}//](@d db  ${key}${k2 ? ` ${k2}` : ''})(${f.t("编辑")})`
}

async function countdown(key) {
  let ex = await dbManager.ttl(key)
  if(ex <= 0) return ''
  let moment = f.moment(f.moment().add(ex, 'seconds'))
  let expireTime = moment.format('YYYY-MM-DD HH:mm:ss')
  if(!expireTime) return ''
  let shortTime = f.moment.duration(moment - new Date()).humanize(true)
  
  return ` [//${f.icon.countdown}//](@取消过期 db  ${key})(${f.t("过期时间")}\\(${f.t("点击取消")}\\): ${shortTime} ${expireTime})`
}

async function getType(key) {
  let type = await dbManager.type(key)
  if(type === 'zset') return 'sorted set'
  if(type === 'none') return
  return type
}


function isJson(v) {
  if(typeof v !== 'string' || !/^\s*[\[{]/.test(v)) return false
  try { return JSON.parse(v) !== null } catch { return false }
}

function stringify(j) {
  if(j.__date__) {
    j = _.cloneDeep(j)
    j.__date__ = undefined
  }
  let str = JSON.stringify(j)
  str = _.replace(str, /(?<=")[1-9]\d{3}-(0?[1-9]|1[0-2])-(((1|2)[0-9])|30|31|(0?[1-9]))T([01]\d|2[0-3]):[0-5]\d:[0-5]\d\.\d{3}Z(?=")/g, v => {
    return f.moment(v).format('YYYY-MM-DD HH:mm:ss')
  })
  
  return f.yml.stringify(JSON.parse(str))
}

async function getChildValue(ks, k2, v, key, kvs) {
  let priority = {}
  let {colors: ksColor, list} = f.find(ks, k2, {similarities: priority})
  ks = _.take(list, max)
  let type = await getType(key)
  if(v) {
    if(isJson(v)) {
      f.info(`
        ${k2} ${delUi(key, k2)} ${editUi(key, k2)} ${await f.copyUi(getValue, type, key, k2)}
        'yml
        ${f.formatWithIndent(stringify(JSON.parse(v)))}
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
  
  if(ks.length && ks[0] !== k2 && priority[ks[0]] >= _.size(k2) - 1) {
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
  if(_.size(ks) >= max) {
    ks = _.take(ks, max)
    ksColor[ks[max - 1]] = ''
    kvs[ks[max - 1]] = '...'
  }
  
  f.info(`
    **${displayKey(key)}**: //<${type}>// ${delUi(key)}${await countdown(key)}
      ${_.join(_.map(ks, (key, k) => {
    if(kvs[key] == '...') return '//...//'
    return ksColor[key] + ': ' + clipStr(kvs[key])
  }), '\n__indent__  ')}
  `, true)
}

async function getHashHash(key, k2) {
  const exact = await dbManager.hget(key, k2)
  if(exact !== null && isDictionary(...key.split(':'))) {
    await getChildValue([k2], k2, exact, key, {[k2]: exact})
    return [k2]
  }
  let ks = []
  let kvs = Object.create(null)
  let similarities = Object.create(null)
  
  let idx = 0
  do {
    let [idx_, arr] = await dbManager.hscan(key, idx, 'count', max * 10, 'match', `*${k2[0]}*`)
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
  } while (idx !== '0' && ks.length < max * 10)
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
  v = v || exact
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
    let kvs = Object.create(null)
    let similarities = Object.create(null)
    
    let idx = 0
    do {
      let [idx_, arr] = await dbManager.zscan(key, idx, 'count', max * 10, 'match', `*${k2[0]}*`)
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
    } while (idx !== '0' && ks.length < max * 10)
    ks.sort((a, b) => similarities[b] - similarities[a])
    let v = await dbManager.zscore(key, k2)
    await getChildValue(ks, k2, v, key, kvs)
    if(!_.isNil(v)) {
      if(!_.includes(ks, k2)) {
        ks.unshift(k2)
      }
    }
    return ks
  }
  
  
  const total = await dbManager.zcard(key)
  const spaces = (f.argText || '').match(/ *$/)[0].length
  const start = Math.min(Math.floor(spaces / 2), Math.max(0, Math.ceil(total / max) - 1)) * max
  const range = spaces % 2 ? dbManager.zrange : dbManager.zrevrange
  const pairs = await range(key, start, start + max - 1, 'withscores')
  const arr = _.chunk(pairs, 2).map(([member, score]) => `//${member}: //${fixScore(score)}`)
  const len = pageRange(start, total)
  f.info(`
    **${displayKey(key)}**: //<sorted set> ${len}// ${delUi(key)}${await countdown(key)}
      ${_.join(arr, '\n__indent__  ')}
  `, true)
}


async function getHash(key) {
  const total = await dbManager.hlen(key)
  const start = pageStart(total)
  const len = pageRange(start, total)
  const [, arr] = await dbManager.hscan(key, start, 'count', max)
  const kvs = _.chunk(arr, 2).map(([field, value]) => `${field}: ${clipStr(value)}`)
  f.info(`
    **${displayKey(key)}**: //<hash>${len}// ${delUi(key)}${await countdown(key)}
      ${_.join(kvs, '\n__indent__  ')}
  `, true)
}

async function getList(key, k2) {
  let hasK2 = /^\d+$/g.test(k2) && k2
  
  let len = await dbManager.llen(key)
  const spaces = (f.argText || '').match(/ *$/)[0].length
  const start = hasK2 ? Math.max(0, Math.min(Number(k2) - 3, len - max))
    : spaces === 1 ? Math.max(0, len - max)
    : Math.min(Math.max(0, spaces - 1), Math.max(0, Math.ceil(len / max) - 1)) * max
  const values = await dbManager.lrange(key, start, start + max - 1)
  const lenStr = pageRange(start, len)

  if(hasK2) {
    let v = await dbManager.lindex(key, k2)
    if(!_.isNil(v)) {
      if(isJson(v)) {
        try {
          f.info(`
          ${displayKey(key)}[**${k2}**] ${delUi(key, k2)} ${await f.copyUi(getValue, 'list', key, k2)}
          'yml
          ${f.formatWithIndent(stringify(JSON.parse(v)))}
          '
        `, true)
        } catch (e) {
        }
      } else {
        f.info(`
          ${displayKey(key)}[**${k2}**] ${delUi(key, k2)}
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
    **${displayKey(key)}**: //<list> ${lenStr}// ${delUi(key)}${await countdown(key)}
      ${_.join(list, '\n__indent__  ')}
  `, true)
}

/** Page the top-level JSON entries for display only. Keep copy and edit bound to the original key. */
function previewJson(value, pageIndex) {
  const array = Array.isArray(value)
  const keys = array ? null : Object.keys(value)
  const total = array ? value.length : keys.length
  if(total <= max) return {value, range: ''}
  const start = Math.min(pageIndex, Math.floor((total - 1) / max)) * max
  const end = Math.min(start + max, total)
  const page = array ? value.slice(start, end) : Object.fromEntries(keys.slice(start, end).map(k => [k, value[k]]))
  return {value: page, range: ` //${start + 1}–${end} / ${total}//`}
}

async function getString(key) {
  let v = await dbManager.get(key)
  
  if(v) {
    if(isJson(v)) {
      const preview = previewJson(JSON.parse(v), (f.argText || '').match(/ *$/)[0].length)
      f.info(`
        ${displayKey(key)}${preview.range} ${delUi(key)} ${editUi(key)}${await countdown(key)} ${await f.copyUi(getValue, 'string', key)}
        'yml
        ${f.formatWithIndent(stringify(preview.value))}
        '
      `, true)
    } else {
      f.info(`
        ${displayKey(key)}  ${delUi(key)} ${editUi(key)}${await countdown(key)}
        'xx
        ${v.length > 4096 ? v.slice(0, 4096) + '…' : v}
        '
      `, true)
    }
  }
}

async function getValue(type, k1, k2) {
  switch(type) {
    case 'hash':
      return await dbManager.hget(k1, k2)
    case 'sorted set':
      return await dbManager.zscore(k1, k2)
    case 'list':
      return await dbManager.lindex(k1, k2)
    case 'string':
      return await dbManager.get(k1)
    default:
      break
  }
}

async function getSet(key, k2) {
  let list = []
  let similarities = Object.create(null)
  
  let len = ''
  if(k2) {
    k2 = k2.substring(0, 15)
    let idx = 0
    do {
      let [idx_, arr] = await dbManager.sscan(key, idx, 'count', max, 'match', `*${k2[0]}*`)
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
    list = _.take(ls, max)
    for(let i = 0; i < _.size(list); i++) {
      let v = list[i]
      list[i] = '//• //' + clipStr(colors[v]) + ' ' + delUi(key, v) + ' ' + (await f.copyUi(v))
    }
  } else {
    const total = await dbManager.scard(key)
    const start = pageStart(total)
    const [, arr] = await dbManager.sscan(key, start, 'count', max)
    len = pageRange(start, total)
    for(let i = 0; i < _.size(arr); i++) {
      let v = arr[i]
      arr[i] = '//• //' + clipStr(v) + ' ' + delUi(key, v) + ' ' + (await f.copyUi(v))
    }
    list = arr
  }
  
  f.info(`
    **${displayKey(key)}**: //<set> ${len}// ${delUi(key)}${await countdown(key)}
      ${_.join(list, '\n__indent__  ')}
  `, true)
}

/** Render one explicitly owned value while keeping search and completion name-only. */
async function showValue(key, member) {
  switch(await getType(key)) {
    case 'string': return getString(key)
    case 'list': return getList(key, member)
    case 'hash': return member ? getHashHash(key, member) : getHash(key)
    case 'set': return getSet(key, member)
    case 'sorted set': return getSortedSet(key, member)
    default: return []
  }
}

/** Resolve the physical filename from the live inventory, preserving IDs for unknown owners. */
function ownerLabel(key) {
  const id = key.slice(0, key.indexOf(':'))
  const feature = featureForId(id)
  return feature ? f.path.basename(feature.file).replace(/\.(?:c?js|mjs)$/i, '') : id
}

/** Change presentation only; storage operations and editor bindings retain the original ID. */
function displayKey(key) {
  const separator = key.indexOf(':')
  const name = key.slice(separator + 1)
  return isDictionary(key.slice(0, separator), name) ? name : ownerLabel(key) + ':' + name
}
