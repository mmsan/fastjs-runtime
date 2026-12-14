/// db 数据库
// @i18n database
// @id 4Frjwqy9prayA8RBXt7i9w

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
            await dbManager.del(argStr)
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
            await dbManager.lset(k1, k2, '__delFlag__')
            await dbManager.lrem(k1, 1, '__delFlag__')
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
      let ks = []
      let ksColor = []
      let hasMatch = false
      if(lastK1 !== k1) {
        if(new Date() - timeKeys > 10_000) {
          timeKeys = new Date()
          let keysAllNow = await dbManager.keys('*')
          let countKeys = _.size(keysAllNow)
          if(countKeysLast !== countKeys) {
            countKeysLast = countKeys
            keysAll = keysAllNow
          }
        }
        if(_.includes(keysAll, k1)) {
          hasMatch = true
          ks.push(k1)
          ksColor.push(`//${k1}//`)
        }
        ks = await dbManager.keys(`*${_.first(k1) || ''}*`)
        let {colors: likesColor, list} = f.find(ks, k1)
        ks = list
        ks = _.take(ks, maxKeys)
        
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
        ksColor = _.map(_.zip(..._.chunk(ksColor, _.ceil(_.size(ksColor) / 2))), (v, k) => `| !!  !!${v[0]} │ ${v[1]}`)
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
          f.info(`//${await dbManager.alias(owner)}//`, true)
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
  if(/^(\[?\{.+\}\]?|\[.+\])$/g.test(v)) {
    return true
  }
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
  let ks = []
  let kvs = {}
  let similarities = {}
  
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
  v = v || (await dbManager.hget(key, k2))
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
    } while (idx !== '0')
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
  
  
  let arr = f.endsWithSpace ? await dbManager.zrange(key, 0, max, 'withscores') : await dbManager.zrevrange(key, 0, max, 'withscores')
  arr = _.chunk(arr, 2)
  arr = _.map(arr, ([kk, vv], k) => `//${kk}: //${fixScore(vv)}`)
  let len = await dbManager.zcard(key)
  if(_.size(arr) >= max && len > max) {
    arr = _.take(arr, max)
    arr.push(`//...//`)
  }
  
  if(len < 4) {
    len = ''
  } else {
    len = f.t("共 {count} 条").replace("{count}", len)
  }
  
  f.info(`
    **${displayKey(key)}**: //<sorted set> ${len}// ${delUi(key)}${await countdown(key)}
      ${_.join(arr, '\n__indent__  ')}
  `, true)
}


async function getHash(key) {
  let kvs = []
  let len = await dbManager.hlen(key)
  len = len > 4 ? ' ' + len : ''
  let [, arr] = await dbManager.hscan(key, 0, 'count', max)
  for(let [k, v] of _.chunk(arr, 2) || []) {
    v = clipStr(v)
    
    if(_.size(kvs) == max - 1) {
      kvs.push(`//...//`)
      break
    } else {
      kvs.push(`${k}: ${v}`)
    }
  }
  f.info(`
    **${displayKey(key)}**: //<hash>${len}// ${delUi(key)}${await countdown(key)}
      ${_.join(kvs, '\n__indent__  ')}
  `, true)
}

async function getList(key, k2) {
  let hasK2 = /^\d+$/g.test(k2) && k2
  
  let len = await dbManager.llen(key)
  let isReverse = f.endsWithSpace
  let list
  let start = 0
  let isStartDots = false
  let end = max
  if(hasK2) {
    start = parseInt(k2) - 3
    if(start + max > len - 1) start = len - max - 1
    if(start < 0) start = 0
    end = start + max
    list = await dbManager.lrange(key, start, end)
  } else {
    let spaces = _.first(f.argText.match(/(?<=\S*)\s+$/) || [''])
    let page = _.size(spaces)
    if(page > 1) {
      list = await dbManager.lrange(key, max * (page - 1), max * page)
      start = max * (page - 1)
      end = max * page
    } else {
      list = isReverse ? await dbManager.lrange(key, -max, -1) : await dbManager.lrange(key, 0, max)
      if(isReverse) {
        start = len - max
        end = len
      }
    }
  }
  if(_.size(list) >= max && len !== max) {
    if(start !== 0) {
      list.shift()
      list.unshift(`//...//`)
    }
    if(end < len - 1) {
      list.push(`//...//`)
    }
  }
  list = _.map(list, (v, k) => clipStr(v))
  let lenStr = ''
  if(len > max) lenStr = f.t("共 {count} 条").replace("{count}", len)
  
  if(hasK2) {
    let v = await dbManager.lindex(key, k2)
    if(!_.isNil(v)) {
      if(isJson(v)) {
        try {
          f.info(`
          ${displayKey(key)}[**${k2}**] ${delUi(key, k2)} ${await f.copyUi(getValue, 'list', key, k2)}
          'yml
          ${f.formatWithIndent(stringify(v))}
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
  let countIndexStrLast
  let isPadIndex = false
  list = _.map(list, (v, k) => {
    let isDots = v === '//...//'
    if(!isDots) {
      k += start
      let countKstr = _.size(k.toString())
      if(countIndexStrLast && countIndexStrLast !== countKstr) isPadIndex = true
      countIndexStrLast = countKstr
    }
    
    return isDots ? v : `//${k}// ${v}`
  })
  
  if(isPadIndex !== -1) {
    list = _.map(list, (v, k) => _.replace(v, /\d+/, v => {
      v = _.padStart(v, countIndexStrLast, _.repeat(' ', countIndexStrLast))
      return v
    }))
  }
  
  
  f.info(`
    **${displayKey(key)}**: //<list> ${lenStr}// ${delUi(key)}${await countdown(key)}
      ${_.join(list, '\n__indent__  ')}
  `, true)
}

async function getString(key) {
  let v = await dbManager.get(key)
  
  if(v) {
    if(isJson(v)) {
      f.info(`
        ${displayKey(key)} ${delUi(key)} ${editUi(key)}${await countdown(key)} ${await f.copyUi(getValue, 'string', key)}
        'yml
        ${f.formatWithIndent(stringify(JSON.parse(v)))}
        '
      `, true)
    } else {
      f.info(`
        ${displayKey(key)}  ${delUi(key)} ${editUi(key)}${await countdown(key)}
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
  let similarities = {}
  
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
    list = ls
    for(let i = 0; i < _.size(list); i++) {
      let v = list[i]
      list[i] = '//• //' + clipStr(colors[v]) + ' ' + delUi(key, v) + ' ' + (await f.copyUi(v))
    }
  } else {
    let [, arr] = await dbManager.sscan(key, 0, 'count', max)
    len = await dbManager.scard(key)
    if(len < 4) {
      len = ''
    } else {
      len = f.t("共 {count} 条").replace("{count}", len)
    }
    for(let i = 0; i < _.size(arr); i++) {
      let v = arr[i]
      arr[i] = '//• //' + clipStr(v) + ' ' + delUi(key, v) + ' ' + (await f.copyUi(v))
    }
    if(_.size(arr) === max && len !== max) {
      arr.pop()
      arr.push(`//...//`)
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
  return ownerLabel(key) + ':' + key.slice(key.indexOf(':') + 1)
}
