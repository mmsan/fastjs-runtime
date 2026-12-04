import {environmentDefaults} from './environment-defaults.js'
import _ from 'lodash'
import f from './f.js'
import {hasChinese} from './regexp.js'
import {Key} from './channel.js'
import {dictionary} from './dictionary.js'


// const salt = new Date().getTime()
const salt = 1111


/**
 * Translate text and cache the result
 * @param {string} query - Text to translate
 * @param {boolean} [isFromLink=false] - Whether the call comes from a link
 * @param {{pronunciationAudioDirectory?: string, isCurrent?: () => boolean}} [options] Optional audio folder and deferred-result freshness check
 * @returns {Promise<*>} Translation result
 */
export async function translate(query, isFromLink, options = {}) {
  if (!query) return
  // Return when the text contains both Chinese and English
  let hasZh = hasChinese(query)
  if(hasZh && /[A-Za-z]+/.exec(query)) {
    return ''
  }
  
  if(!hasZh) {
    const variants = [query, _.lowerFirst(query), _.upperFirst(query), _.toUpper(query)]
    const words = await dictionary.hgetMany('dictionary', variants)
    const matchIndex = words.findIndex(Boolean)
    let word = words[matchIndex]
    let en = matchIndex < 2 ? query : variants[matchIndex]
    if(!word) {
      if(!word && _.size(query) > 2) {
        let query_ = query
        if(/^[A-Z][A-Za-z0-9]+$/g.test(query)) {
          query_ = _.lowerFirst(query_)
        }
        let ls = []
        let size = _.size(query) - 1
        if(size > 4) size = 4
        // Read one corpus snapshot instead of reloading and sorting it for every candidate page.
        let [, arr] = await dictionary.hscan('dictionary', 0, 'count', Number.MAX_SAFE_INTEGER, 'match', `*${query_[0]}${_.repeat('?', size)}*`)
        for(let [k, v] of _.chunk(arr, 2) || []) {
          let similarity = f.similarity(query_, k)
          if(similarity > 0.4) {
            ls.push({k, v, similarity})
            if(_.size(ls) > 1000) break
          }
        }
        if(_.size(ls)) {
          ls = _.orderBy(ls, 'similarity', 'desc')
          
          let infos = []
          _.map(ls, (l, k) => {
            let word = JSON.parse(l.v)
            let w = {
              en: l.k,
              level: word[0],
              pronunciation: word[1],
              zhs: [..._.map(word[2], (v, k) => {
                return {zh: v[0], rate: v[1]}
              })]
            }
            
            let {info} = formatTranslate(w, options)
            infos.push(_.trim(_.replace(info, /(?<=\r?\n)(\s*\r?\n)+/g, '')))
          })
          if(_.size(infos)) {
            infos = _.take(infos, 8)
            let other = ''
            _.forEach(infos, (info, i) => {
              if(i > 4) {
                return
              }
              
              info = _.replace(info, /(?<=^\s*)[A-Za-z]+/g, v => {
                return f.differFromKey(v, query)
              })
              if(i === 0) {
                other = info
                return
              }
              let lines = _.split(other, /\r?\n/g)
              let lines2 = _.split(info, /\r?\n/g)
              
              _.forEach(lines, (line, i) => {
                if(_.size(lines) > 1 && !_.startsWith(line, '|')) {
                  lines[i] = '|' + lines[i]
                }
                lines[i] += ' | ' + lines2[i]
              })
              other = _.join(lines, '\n')
            })
            
            if(!isFromLink && (!options.isCurrent || options.isCurrent())) {
              f.info(other, false, {tag: 'otherDic'})
            }
          }
        }
      }
    }
    if(word) {
      word = JSON.parse(word)
      let w = {
        en,
        level: word[0],
        pronunciation: word[1],
        zhs: [..._.map(word[2], (v, k) => {
          return {zh: v[0], rate: v[1]}
        })]
      }
      return w
    }
  } else { // Chinese
    let word = await dictionary.hget('dictionary_en', query)
    if(word) return JSON.parse(word)
    if(!query.includes('的')) {
      let keyNew = query + '的'
      word = await dictionary.hget('dictionary_en', keyNew)
      if(word) {
        let j = JSON.parse(word)
        j.unshift(keyNew)
        return j
      }
    }
  }
  
  
  
  
  if(options.isCurrent && !options.isCurrent()) return
  let oldResult = await f.db.hget(Key.TranslateDic, query) // Cache
  
  let from = 'en'
  let to = 'zh'
  if(/[\u4e00-\u9fa5]+/.exec(query)) {
    from = 'zh'
    to = 'en'
  } else {
    // Return when a single word is longer than 30 characters
    if(query.split(/[,\s.;()'"]+/g).some((e) => {
      return e.length > 30
    })) {
      return
    }
  }
  
  if(oldResult === 'undefined') {
    oldResult = null
  }
  try {
    let result = oldResult || (await translateBing(query))
    
    if(_.toLower(result) === _.toLower(query) + '公司') {
      return ''
    }
    
    if(!oldResult && !(hasZh && query.length > 4) && result) {
      await f.db.hset(Key.TranslateDic, query, result) // Persist the cache locally
    }
    
    return result
  } catch (e) {
  
  }
  
}

/**
 * Format a dictionary translation result
 * @param {Object} result - Original translation result
 * @param {{pronunciationAudioDirectory?: string}} [options] Optional local audio folder
 * @returns {Object|string} Formatted text and an existing audio path, or the original non-dictionary result
 */
export function formatTranslate(result, {pronunciationAudioDirectory = environmentDefaults().pronunciationAudioDirectory || ''} = {}) {
  if(!(_.isObject(result) && !_.isArray(result))) return result
  let {en, pronunciation, summary, zhs, level} = result
  if(level >= 10) {
    level = ''
  }
  if(1 <= level && level < 10) {
    if(level < 4) {
      level = `[//${f.icon.three}//](${f.tLong({en: "Top frequency rank: ", "zh-CN": "频率排前", "zh-TW": "頻率排名靠前：", es: "Mayor rango de frecuencia: ", ja: "頻度上位: ", de: "Höchster Häufigkeitsrang: ", fr: "Meilleur classement par fréquence : ", ko: "빈도 상위 순위: "})}${result.level * 1000})`
    } else if(level < 7) {
      level = `[//${f.icon.two}//](${f.tLong({en: "Top frequency rank: ", "zh-CN": "频率排前", "zh-TW": "頻率排名靠前：", es: "Mayor rango de frecuencia: ", ja: "頻度上位: ", de: "Höchster Häufigkeitsrang: ", fr: "Meilleur classement par fréquence : ", ko: "빈도 상위 순위: "})}${result.level * 1000})`
    } else
      level = `[//${f.icon.one}//](${f.tLong({en: "Top frequency rank: ", "zh-CN": "频率排前", "zh-TW": "頻率排名靠前：", es: "Mayor rango de frecuencia: ", ja: "頻度上位: ", de: "Höchster Häufigkeitsrang: ", fr: "Meilleur classement par fréquence : ", ko: "빈도 상위 순위: "})}${result.level * 1000})`
  }
  
  
  let sum = _.sumBy(zhs, 'rate')
  
  
  zhs = _.map(zhs, (v, k) => {
    if(_.size(zhs) === 1) {
      return v.zh
    }
    if(v.rate > 0.1) {
      if(v.rate > sum * 3 / 4) {
        return v.zh + `[//${f.icon.three}//](${_.round(v.rate * 100)}%)`
      }
      if(v.rate >= sum * 1 / 2) {
        return v.zh + `[//${f.icon.two}//](${_.round(v.rate * 100)}%)`
      }
      if(v.rate > sum * 1 / 4) {
        return v.zh + `[//${f.icon.one}//](${_.round(v.rate * 100)}%)`
      }
    }
    
    return v.zh
  })
  
  
  level = level || ''
  
  
  let mp3 = ''
  if(pronunciationAudioDirectory) {
    if(typeof pronunciationAudioDirectory !== 'string' ||
      !(f.path.isAbsolute(pronunciationAudioDirectory) || f.path.win32.isAbsolute(pronunciationAudioDirectory))) {
      throw new TypeError('pronunciationAudioDirectory must be an absolute directory path')
    }
    // Only look up a single dictionary filename inside the configured directory.
    if(typeof en === 'string' && en !== '' && !/[\\/:]/.test(en) && en !== '.' && en !== '..') {
      mp3 = ['.mp3', '.wav'].map(extension => f.path.join(pronunciationAudioDirectory, en + extension))
        .find(file => f.fs.existsSync(file)) || ''
    }
  }
  if(mp3) {
    pronunciation = `[//${pronunciation}//](@voice ${mp3})`
  }
  if(level) {
    level = `${level}`
  }
  // language=HTML
  let info = `
    ${en} ${pronunciation} ${level}

    ${_.join(zhs, ' ')}
  `
  info = _.replace(info, /(?<=(\r?\n|^)) *(?=\S*)/g, '')
  return {mp3, info}
}

/**
 * Translate text or retrieve pronunciation through Bing
 * @param {string} query - Text to translate
 * @param {boolean} [isForPronunciation=false] - Whether to retrieve pronunciation only
 * @returns {Promise<*>} Translation or pronunciation result
 */
export async function translateBing(query, isForPronunciation) {
  query = encodeURIComponent(query)
  let res = await f.axios.get(`https://www.bing.com/dict/search?q=${query}&cc=cn`)
  
  let content = _.first(res.data.match(/(?<=<meta name="description" content=").*?(?="\s*\/>)/) || [])
  if(isForPronunciation) {
    return _.first(content.match(/(?<=美\[).*?(?=\])/) || []) ||
      _.first(content.match(/(?<=英\[).*?(?=\])/) || []);
  }
  
  if(!_.isEmpty(_.trim(content))) {
    let lines = _.split(content, /\s*[,，]\s*/g)
    lines.shift()
    _.remove(lines, (line, i) => {
      line = f.toEnPunctuation(line)
      if(_.startsWith(line, '英[')) return true
      line = _.replace(line, /\s*[;；]\s*/g, ' ')
      if(_.startsWith(line, '美[')) {
        line = _.replace(line, /美\[/g, '| ')
        line = _.replace(line, /\]/g, '')
      }
      if(_.startsWith(line, '拼音[')) {
        line = _.replace(line, /(拼音\[|\])/g, '/')
      }
      
      line = _.replace(line, /([a-zA-Z]+\.\s+|网络释义:)/g, '\n$1')
      line = _.replace(line, /网络释义:\s*/g, f.tLong({en: "Web: ", "zh-CN": "网络: ", "zh-TW": "網路：", es: "Web: ", ja: "Web: ", de: "Web: ", fr: "Web : ", ko: "웹: "}))
      line = _.trim(line)
      lines[i] = line
    })
    
    return _.join(lines, '\n')
  }
}
