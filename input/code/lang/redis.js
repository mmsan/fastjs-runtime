/// redis db29 ↓
// @id 0d2zVWUvuc8xpsafNcf5qM
// >>> js|cs|py

import {fileURLToPath} from 'node:url'
import {matchesCommandOption} from '../../../utils/command-option-i18n.js'

const commandSourceFile = fileURLToPath(import.meta.url)
const hasLocalizedCommandOption = option => matchesCommandOption(commandSourceFile, option, f.search, f.locale)

export async function main({child, argStr}) {


  let redis = 'await f.redis'
  if(f.isJs() && f.isEditFast()) redis = 'await f.redis'
  if(f.isPy()) redis = 'f.redis'
  if(f.has29 && f.isEditFast()) redis='f.db'
  if(f.isCs()) {
    redis = 'redis'
    if(!_.isObject(csMap)) {
      csMap = f.yml.parse(csMap)
    }
    f.funName = csMap[f.funName]

    if(f.isEditFast()) {
      redis=`__indent__using var redis = F.GetRedisClient();\n__indent__`+redis
    } else {
      // language=Text
      f.info(`
        ${f.t("使用 redis client 获取客户端")}:
        using (var redis = F.GetRedisClient())
      `)
    }
  }
  let q = f.quoteChar
  let key = `${q}${f.n1}${q}`
  if(!_.trim(f.argStrEncode).includes(' ')) key = f.argStrTrim
  if(/^[a-zA-Z$_][a-zA-Z$0-9_]*$/g.test(f.lastExpression)) {
    if(_.includes(_.toLower(f.lastExpression), 'key') || /^k\d+/g.test(f.lastExpression)) {
      key = f.lastExpression
    } else {
      key = `${q}${f.lastExpression}${q}`
    }
  }
  if(!key) key = `${q}${f.n1}${q}`
  switch(child) {
    case 'client 客户端':
      // >>> cs
      // language=text
      if(f.argStrTrim) f.argStrTrim += f.endSemicolon
      await f.inputSync(`
        using (var redis = F.GetRedisClient()){
          ${f.argStrTrim||f.end}
        }
      `)
      break
    case 'INFO':
      // language=HTML
      await f.inputSync(f.argStr + `
        ${redis}.${f.funName}()
      `)
      break
    case 'set ↑':
    case 'setx 存在时 - x':
    case 'setnx 不存在时 - nx':
    case 'append 追加字符串':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, ${f.dStr || f.end})
      `)
      break
    case 'sadd 增 .增加|添加 set 元素':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, [[...values]])
      `)
      break
    case 'zadd 增加|添加 有序set|sort - /d':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, ${f.dStr || '[[score]]'}, ${q}${f.n2}${q})
      `)
      break
    case 'get':
    case 'ttl *获取 *剩余 过期时间':
    case 'pttl *获取 *剩余 过期时间 毫秒|ms':
    case 'persist *移除 过期时间 不过期':
      // @i18n removeExpiry
    case 'type 获取类型':
    case 'exists 是否-存在':
    case 'del 删除 .remove':
    case 'incr 递增':
    case 'decr 递减':
    case 'hgetall 所有(键值对|字典|hash)':
    case 'hkeys 获取-所有键 字典|hash|键值对 - keys':
    case 'hvals 获取-所有值 字典|hash|键值对 - values':
    case 'rpop 右边-弹出 列表|list - pop':
    case 'lpop 左边-弹出 列表|list':
    case 'llen 列表|list-长度 - len':
    case 'hlen (字典|hash键值对)长度 - len':
    case 'scard *长度 set len':
    case 'zcard  有序 zset|sort *长度 - len':
    case 'strlen 字符串 长度 - len':
    case 'srandmember 随机 获取一个元素 set':
    case 'spop 随机 弹出一个元素 set':
    case 'smembers 所有 .all get set':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key})
      `)
      break
    case 'lindex get 索引 .index 列表|list - /d':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, ${f.dStr || '[[index]]'})
      `)
      break

    case 'zscore 分数 get 有序 zset|sort':
      // @i18n getSortedSetScore
      // 返回 字符串|null

      if(f.isJs() && !f.surplusNoLastExpression) {
        this.def = `let [[str|null]] = `
      }

      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${this.def}${redis}.${f.funName}(${key}, ${q}${f.n2}${q})
      `)
      break
    case 'sismember 包含|存在 set 中':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, ${f.dStr || f.end})
      `)
      break
    case 'getrange 截取-字符串 - 偏移 start /d end /d2':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, ${f.dStr || '[[start]]'}, ${f.d2Str || f.end})
      `)
      break
    case 'setrange 覆盖-字符串 - 偏移-位置 /d':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, ${f.dStr || '[[offset]]'}, ${q}${f.n2}${q})
      `)
      break
    case 'keys 查询':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${q}[[ match * ]]${q})
      `)
      break

    case 'incrby *递增|增加 - /d':
    case 'incrbyfloat  *递增|增加 浮点 - /d':
    case 'decrby 递减|减少 - /d':
    case 'hincrby *递增|增加 字典|hash|键值对 - /d':
    case 'hincrbyfloat *递增|增加 字典|hash|键值对 浮点 - /d':
      if(/\d+\.\d+/g.test(f.dStr)) {
        if(f.funName === 'incrby') {
          f.funName = 'incrbyfloat'
        } else if(f.funName === 'hincrby') {
          f.funName = 'hincrbyfloat'
        }
      }
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, ${q}${f.n2}${q}, ${f.dStr || '[[num]]'})
      `)
      break

    case 'lset 改 .修改 .set 索引位置 *列表 *list - /d':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, ${f.dStr || '[[index]]'}, ${f.end})
      `)
      break

    case 'ltrim 删除 *索引|index 列表|list - trim /d /d2':
      // @i18n removeListIndex
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${redis}.lset(${key}, [[index]], '__delFlag__')
        ${redis}.lrem(${key}, 1, '__delFlag__')
      `)
      break
    case 'lrange 查询 索引-范围|index 列表|list - 所有1 /d /d2':
    case 'ltrim 删除之外 保留范围 *索引-范围|index 列表|list - trim /d /d2':
      // @i18n trimListRange
    case 'zremrangebyrank 删 .删除 .del .remove *范围 有序 zset|sort - 所有1 - /d /d2':
    case 'zremrangebyscore 删 .删除 .del .remove *分数 有序 zset|sort - /d /d2':
    case 'zcount 数量 *分数 有序 zset|sort - /d /d2':
    case 'zrangebyscore 查询 *分数 有序 zset|sort - 分数2 limit /d /d2':
    case 'zrange *排名 查询 *索引-范围|index *从小到大|排序 有序 zset|sort - 所有1 分数2 /d /d2':
    case 'zrevrange *排名 查询 *索引-范围|index *从大到小|倒序 .逆序 有序 zset|sort - 所有1 分数2 /d /d2':
      this.start = '0'
      this.end = '[[(-1) endIndex]]'
      if(f.dStr && f.d2Str) {
        this.start = f.dStr
        this.end = f.d2Str
      } else if(f.dStr) {
        this.end = f.dStr
      }
      if(f.funName === 'zremrangebyscore' ||
        f.funName === 'zrangebyscore' ||
        f.funName === 'zcount'
      ) {
        this.start = f.dStr || '[[startScore]]'
        this.end = f.d2Str || '[[(endScore]]'
      } else if(f.has1) {
        this.start = 0
        this.end = -1
      }
      this.arr.push(key, this.start, this.end)
      if(f.has2) this.arr.push(`${q}withscores${q}`)

      if(f.hasChildWord('limit')) this.arr.push(`${q}limit${q}`, '[[(0) index]]', '[[len]]')
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'zlexcount 查 .查询 数量 *前缀 有序 zset|sort':
    case 'zrangebylex 查 .查询 *前缀 有序 zset|sort':
    case 'zremrangebylex 删 .删除 .del .remove *前缀 有序 zset|sort':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, [[ [|( prefixStart ]], [[ [|( prefixEnd ]] )
      `)
      // language=HTML
      f.info(`
        [a (b  ${f.t("以 a 开头的")}  (:${f.t("不含")}  [${f.t(":含")}
        - +    ${f.t("所有")}
      `)
      break
    case 'zrevrank *排名|名次 - 从大到小 有序 zset|sort':
    case 'zrank *排名|名次 - 从小到大 有序 zset|sort':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, ${q}[[key2 0:${f.t("第一")}]]${q})
      `)
      break
    case 'rpoplpush 弹出到 列表|list - pop to':
    case 'sdiff 差集':
    case 'sinter 交集':
    case 'sunion 并集':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, ${q}${f.n2}${q})
      `)
      break
    case 'brpoplpush 弹出到 阻塞 为空-等待 列表|list - pop to /d':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, ${q}[[dest]]${q}, ${f.dStr || '[[delay s]]'})
      `)
      break
    case 'smove 指定元素 移动到 set - move to':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, ${q}[[dest]]${q}, ${q}[[el]]${q})
      `)
      break
    case 'sinterstore 交集 存到一个 set - to':
    case 'sdiffstore 差集 存到一个 set - to':
    case 'sunionstore 并集 存到一个 set - to':
    case 'zinterstore 交集 存到一个 有序 zset|sort - to':
    case 'zunionstore 并集 存到一个 有序 zset|sort - to':
      this.arr.push(`${q}[[destSet]]${q}`)
      if(f.funName === 'zinterstore') this.arr.push(`2`)
      this.arr.push(key, `${q}${f.n2}${q}`)
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'sscan 迭代1|遍历1 分批 set - match|匹配 所有1':
    case 'zscan 迭代1|遍历1 分批 有序 zset|sort - match|匹配 所有1':
      if(f.isJs()) {
        this.arr.push(key, `idx`)
      } else {
        this.arr.push(key, `[[${f.t("游标(0) ➞ 上一次结果[0]")}]]`)
      }
      this.arr.push(`${q}count${q}`, f.dStr || '1000')

      if(f.hasChildWord('match') || ((await f.matchPinyinInSearch('匹配') || hasLocalizedCommandOption('match')))) {
        this.arr.push(`${q}match${q}`, `${q}[[ match *|? ]]${q}`)
      }

      if(f.funName === 'zscan') {
        this.itemsZ = `
          __indent__  for(let [k, score] of _.chunk(arr, 2) || []) {
            __indent__  ${f.end}
          __indent__  }
        `
      }

      if(f.isJs()) {
        f.inputCode(f.surplusNoLastExpression + `
          let idx=0
          do {
            let [idx_, arr] = ${redis}.${f.funName}(${_.join(this.arr, ', ')})
            idx = idx_
            ${_.trim(this.itemsZ) || f.end}
          } while (idx !== '0')
        `)
        break
      }
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        let [idx, arr] = ${redis}.${f.funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'hscan 迭代1|遍历1 分批 hash|字典|键值对 - match|匹配 所有1':
      if(f.isJs()) {
        this.arr.push(key, `idx`)
      } else {
        this.arr.push(key, `[[${f.t("游标(0) ➞ 上一次结果[0]")}]]`)
      }
      this.arr.push(`${q}count${q}`, f.dStr || 100)
      if(f.hasChildWord('match') || ((await f.matchPinyinInSearch('匹配') || hasLocalizedCommandOption('match')))) {
        this.arr.push(`${q}match${q}`, `${q}[[ match *|? ]]${q}`)
      }

      if(f.isJs()) {
        f.inputCode(f.surplusNoLastExpression + `
          let idx=0
          do {
            let [idx_, arr] = ${redis}.${f.funName}(${_.join(this.arr, ', ')})
            idx = idx_
            for (let [k, v] of _.chunk(arr, 2) || []) {
              ${f.end}
            }
          } while (idx !== '0')
        `)
        break
      }
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${_.join(this.arr, ', ')})
      `)
      break

    case '迭代1|遍历1 分批 list|列表':
      // >>> js
      f.inputCode(f.surplusNoLastExpression + `
        let pageSize = ${f.dStr || 1000}
        let offset = 0
        let key = ${key}
        const totalLength = await ${redis}.llen(key)
        while (offset < totalLength) {
          const arr = await ${redis}.lrange(key, offset, offset + pageSize - 1)
          offset += arr.length
          ${f.end}
        }
      `)
      break
    case 'rpush add .增 增加 右边 列表|list':
    case 'lpush .增 增加 左边 列表|list - push':
    case 'rpushx 增 .增加 右边 *存在时 列表|list':
    case 'lpushx 增 .增加 左边 *存在时 列表|list':
    case 'srem 删 .删除 .del .remove set 元素':
    case 'zrem 删 .删除 .del .remove 有序 zset|sort 元素':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, [[...values]])
      `)
      break

    case 'expire 过期-时间 秒 - /d':
      this.tip = '[[time s]]'
    case 'pexpire 过期-时间 毫秒|ms - /d':
      if(!this.tip) this.tip = '[[time ms]]'
    case 'expireat 过期-时间 时间戳 秒 - /d':
      if(!this.tip) this.tip = f.t("[[time 时间戳 s]]")
    case 'pexpireat 过期-时间 时间戳 毫秒|ms - /d':
      if(!this.tip) this.tip = f.t("[[time 时间戳 ms]]")
      if(f.d) {
        this.ex = f.dStr + f.end
      } else if(_.first(f.searchArgs)) {
        this.ex = _.first(f.searchArgs) + f.end
      } else {
        this.ex = this.tip
      }

      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, ${this.ex})
      `)
      break
    case 'persist 取消-过期':
      // @i18n cancelExpiry
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key})
      `)
      break
    case 'setex 增|改 .修改|增加|添加 +过期时间 - 一天1 /d':
      this.hasCase = true
      if(f.has1) {
        f.dStr = '3600*24'
      }
    case 'psetex 增|改 .修改|增加|添加 +过期时间 毫秒|ms - /d':
      if(!this.hasCase) {
        this.unit = '[[ms]]'
        this.hasCase = true
      }


      if(f.isCs()) {
        // language=text
        await f.inputSync(f.surplusNoLastExpression + `
          using (var redis = F.GetRedisClient()){
            redis.Set(${key}, ${f.end},TimeSpan.FromSeconds(${f.dStr || this.unit || '[[s]]'}));
          }
        `)
        break
        break
      }

      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, ${f.dStr || this.unit || '[[s]]'}, ${f.end})
      `)
      break

    case 'hget get|获取 (字典|hash|键值对)':
    case 'hdel 删除(字典|hash|键值对)':
    case 'hexists 是否-存在 字典|hash 键值对xx':
    case 'zscore 获取分数':
      // @i18n getMemberScore
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, ${q}${f.n2}${q})
      `)
      break
    case 'hset set 增|改 *字典|hash|键值对 .修改|增加|添加':
    case 'hsetnx 增|改 字典|hash|键值对 .修改|增加|添加 不存在时 - nx':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, ${q}${f.n2}${q}, ${f.end})
      `)
      break
    case 'mget 批量 get':
    case 'hmget *批量 (get|获取)(字典|hash|键值对)':
      if(f.funName === 'hmget') this.arr.push(key)
      this.arr.push(`[[k1, k2, ...]]`)
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'mset 批量(增|改) .修改|增加|添加':
    case 'msetnx 批量(增|改) .修改|增加|添加 不存在时 - nx':
    case 'hmset 批量(增|改) .修改|增加|添加 字典|hash|键值对':
      if(f.funName === 'hmset') this.arr.push(key)
      this.arr.push(`[[k1, v1, k2, v2, ...]]`)
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${_.join(this.arr, ', ')})
      `)
      break

    case 'lrem 列表|list .删除元素 删除值 - 所有1 从右边2 .右边2 从左边3 .左边3 /d':
      this.count = f.dStr || f.t("[[countDel 负值从右边 所有(0)]]")
      this.value = '[[value]]'
      if(f.has1) this.count = 0
      if(f.has2) {
        this.count = _.replace(this.count, /^-+/g, '')
        this.count = '-' + this.count
      } else {
        this.count = _.replace(this.count, /^-+/g, '')
      }
      if(this.count === '-0') this.count = '0'

      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, ${this.count}, ${this.value})
      `)
      break

    case 'linsert 插入 增 .增加 索引位置 列表|list - 前1|后2':
      this.positon = '[[(before) | after)]]'
      if(this.has1) {
        this.positon = 'before'
      } else if(f.has2) {
        this.positon = 'after'
      }
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, '${this.positon}', [[fromEl]], ${f.end})
      `)
      break
    case 'zincrby *增加分数 *加分 有序set|sort - /d':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, ${f.dStr || '[[score]]'}, ${q}${f.n2}${q})
      `)
      break

    case 'rename 改名':
    case 'renamenx 改名 新名不存在时 - nx':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}(${key}, ${q}${f.end}${q})
      `)
      break
    case 'multi 开启事务':
    case 'exec 执行事务 提交':
    case 'discard 回滚事务':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        ${redis}.${f.funName}()
      `)
      break
    case 'subscribe 订阅':
      this.arr.push(`${q}[[channel1, c2, ...]]${q}`)
    case 'psubscribe 订阅 匹配':
    case 'unsubscribe 退订':
    case 'punsubscribe 退订 匹配':
      if(_.size(this.arr) === 0) this.arr.push(`${q}[[pattern1, p2, ... ${f.t("匹配符")} *]]${q}`)
      if(_.size(f.args) > 0) {
        this.arr.length = 0
        this.arr.push(...f.args)
      }
      // language=HTML
      f.inputCode(f.surplusNoArgs + `
        ${redis}.${f.funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'publish 发布|发送|广播':
      // language=HTML
      f.inputCode(f.surplusNoArgs + `
        ${redis}.${f.funName}(${q}[[channel]]${q}, ${q}[[msg]]${q})
      `)
      break
    case 'pubsub 查看|查询 订阅':
      // language=HTML
      f.inputCode(f.surplusNoArgs + `
        ${redis}.${f.funName}(${q}channels${q})
      `)
      break
    case 'on 监听':
      // >>> js
      // language=JavaScript
      f.inputCode(f.startSpaceStr + `
        // ${f.t("监听")}
        redisListener.on('message', function(channel, msg) {
          ${f.argStrTrim || f.end}
        })
      `)
      break

    default:
      break
  }
}

// region csMap
// language=yaml
let csMap = `
  incr: 'incr-todo'
  incrby: 'incrby-todo'
  incrbyfloat: 'incrbyfloat-todo'
  keys: 'keys-todo'
  append: 'append-todo'
  brpoplpush: 'brpoplpush-todo'
  decr: 'decr-todo'
  decrby: 'decrby-todo'
  del: 'Remove'
  discard: 'discard-todo'
  exec: 'exec-todo'
  exists: 'exists-todo'
  expire: 'expire-todo'
  expireat: 'expireat-todo'
  get: 'Get<string>'
  getrange: 'getrange-todo'
  set: 'Set'
  strlen: 'strlen-todo'
  subscribe: 'subscribe-todo'
  sunion: 'sunion-todo'
  sunionstore: 'sunionstore-todo'
  ttl: 'ttl-todo'
  type: 'type-todo'
  unsubscribe: 'unsubscribe-todo'
  mget: 'mget-todo'
  mset: 'mset-todo'
  msetnx: 'msetnx-todo'
  multi: 'multi-todo'
  hdel: 'hdel-todo'
  hexists: 'HashContainsEntry'
  hget: 'GetValueFromHash'
  hgetall: 'hgetall-todo'
  hincrby: 'hincrby-todo'
  hincrbyfloat: 'hincrbyfloat-todo'
  hkeys: 'hkeys-todo'
  hlen: 'hlen-todo'
  hmget: 'hmget-todo'
  hmset: 'hmset-todo'
  hscan: 'hscan-todo'
  hset: 'SetEntryInHash'
  hsetnx: 'hsetnx-todo'
  hvals: 'hvals-todo'
  lindex: 'lindex-todo'
  linsert: 'linsert-todo'
  llen: 'llen-todo'
  lpop: 'lpop-todo'
  lpush: 'lpush-todo'
  lpushx: 'lpushx-todo'
  lrange: 'lrange-todo'
  lrem: 'lrem-todo'
  lset: 'lset-todo'
  ltrim: 'ltrim-todo'
  on: 'on-todo'
  persist: 'persist-todo'
  pexpire: 'pexpire-todo'
  pexpireat: 'pexpireat-todo'
  psetex: 'psetex-todo'
  psubscribe: 'psubscribe-todo'
  pttl: 'pttl-todo'
  publish: 'publish-todo'
  pubsub: 'pubsub-todo'
  punsubscribe: 'punsubscribe-todo'
  rename: 'rename-todo'
  renamenx: 'renamenx-todo'
  rpop: 'rpop-todo'
  rpoplpush: 'rpoplpush-todo'
  rpush: 'rpush-todo'
  rpushx: 'rpushx-todo'
  sadd: 'AddItemToSet'
  scard: 'scard-todo'
  sdiff: 'sdiff-todo'
  sdiffstore: 'sdiffstore-todo'
  setex: 'Set'
  setnx: 'setnx-todo'
  setrange: 'setrange-todo'
  setx: 'setx-todo'
  sinter: 'sinter-todo'
  sinterstore: 'sinterstore-todo'
  sismember: 'sismember-todo'
  smembers: 'GetAllItemsFromSet'
  smove: 'smove-todo'
  spop: 'spop-todo'
  srandmember: 'srandmember-todo'
  srem: 'RemoveItemFromSet'
  sscan: 'sscan-todo'
  zadd: 'zadd-todo'
  zcard: 'zcard-todo'
  zcount: 'zcount-todo'
  zincrby: 'zincrby-todo'
  zinterstore: 'zinterstore-todo'
  zlexcount: 'zlexcount-todo'
  zrange: 'zrange-todo'
  zrangebylex: 'zrangebylex-todo'
  zrangebyscore: 'zrangebyscore-todo'
  zrank: 'zrank-todo'
  zrem: 'zrem-todo'
  zremrangebylex: 'zremrangebylex-todo'
  zremrangebyrank: 'zremrangebyrank-todo'
  zremrangebyscore: 'zremrangebyscore-todo'
  zrevrange: 'zrevrange-todo'
  zrevrank: 'zrevrank-todo'
  zscan: 'zscan-todo'
  zscore: 'zscore-todo'
  zunionstore: 'zunionstore-todo'
`

