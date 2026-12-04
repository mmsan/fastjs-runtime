/// lodash
// >> (idea64|Code)
// >>> js
// @id 4ck580DU7zzMtNEsqoWc43
import _ from "lodash";
import {fileURLToPath} from 'node:url'
import {matchesCommandOption} from '../../utils/command-option-i18n.js'


const chainableFuns = 'after, ary, assign, assignIn, assignInWith, assignWith, at, before, bind, bindAll, bindKey, castArr, chain, chunk, commit, compact, concat, conforms, constant, countBy, create, curry, debounce, defaults, defaultsDeep, defer, delay, difference, differenceBy, differenceWith, drop, dropRight, dropRightWhile, dropWhile, extend, extendWith, fill, filter, flatMap, flatMapDeep, flatMapDepth, flatten, flattenDeep, flattenDepth, flip, flow, flowRight, fromPairs, functions, functionsIn, groupBy, initial, intersection, intersectionBy, intersectionWith, invert, invertBy, invokeMap, iteratee, keyBy, keys, keysIn, map, mapKeys, mapValues, matches, matchesProperty, memoize, merge, mergeWith, method, methodOf, mixin, negate, nthArg, omit, omitBy, once, orderBy, over, overArgs, overEvery, overSome, partial, partialRight, partition, pick, pickBy, plant, property, propertyOf, pull, pullAll, pullAllBy, pullAllWith, pullAt, push, range, rangeRight, rearg, reject, remove, rest, reverse, sampleSize, set, setWith, shuffle, slice, sort, sortBy, splice, spread, tail, take, takeRight, takeRightWhile, takeWhile, tap, throttle, thru, toArr, toPairs, toPairsIn, toPath, toPlainObj, transform, unary, union, unionBy, unionWith, uniq, uniqBy, uniqWith, unset, unshift, unzip, unzipWith, update, updateWith, values, valuesIn, without, wrap, xor, xorBy, xorWith, zip, zipObj, zipObjDeep, zipWith'.split(/\s*,\s*/)

const commandSourceFile = fileURLToPath(import.meta.url)
const hasLocalizedOption = option => matchesCommandOption(commandSourceFile, option, f.search, f.locale)

export async function main({child, argStr}) {
  let {lastArg, surplusNoLastArg, lastExpression, surplusNoLastExpression} = f.getArg(argStr)
  
  let isShowChain = _.includes(lastExpression, '.chain(')
  let isHideChain = !isShowChain && /(?<![^a-zA-Z$_])_\(/g.test(argStr)
  let isChain = isShowChain || isHideChain
  let lamBody= f.isEndSpace ? `{[[<return>]]}` : ''
  
  // 自动链式
  let isAutoChain
  // if(!isChain && /^_\.[A-Za-z]+\(/g.test(lastExpression.trim())) {
  //   lastExpression = lastExpression.trim()
  //   let regex = /^_\.(?<firstFun>[A-Za-z]+)\((?<firstFunArg>.*)\)/g
  //   let matchArr
  //   let firstFunArg = ''
  //   let firstFun = ''
  //   while ((matchArr = regex.exec(lastExpression)) != null) {
  //     firstFun = matchArr.groups.firstFun
  //     firstFunArg = matchArr.groups.firstFunArg || ''
  //   }
  //
  //   if(firstFun) {
  //     if(_.includes(chainableFuns, firstFun)) {
  //       let {expression, surplus} = f.getFirstExpression(firstFunArg)
  //       lastExpression = `_.chain(${expression}).${firstFun}(${surplus.replace(/^\s*,\s*/g, '')})`
  //
  //       if(_.startsWith(firstFunArg, '_.')) {
  //         surplus = _.replace(firstFunArg, /^_\.[a-zA-Z$_][a-zA-Z$\d_]*\((.+?,\s*)?(.+?)\)\s*,\s*/g, (v, a1) => {
  //           let r = '.' + firstFun + '('
  //           firstFun = _.replace(v.substring(2).replace(a1, ''), /\s*,\s*/g, '')
  //           expression = _.replace(a1, /\s*,\s*/g, '')
  //           return r
  //         })
  //
  //
  //         if(surplus === expression) {
  //           surplus = '('
  //         }
  //
  //         lastExpression = `_.chain(${expression}).${firstFun}${surplus.replace(/^\s*,\s*/g, '')})`
  //       }
  //
  //       isAutoChain = true
  //       isShowChain = _.includes(lastExpression, '.chain(')
  //       isChain = isShowChain
  //     }
  //   }
  // }
  
  let beforeFunNames = []
  let isNotChainableOld
  let isWillNotChainable
  let funName = _.first(_.split(child, /\s+/))
  if(isChain) {
    beforeFunNames = lastExpression.split(/\(.*\)\s*\.\s*/g)
    isNotChainableOld = isHideChain && _.some(_.drop(beforeFunNames), e => !chainableFuns.includes(e))
    
    let isChainableFun = chainableFuns.includes(funName)
    if(isNotChainableOld && isChainableFun) {
      // language=HTML
      f.show(`
        ${f.t("[已解链] 不能再使用该链式方法")} .${funName}()
      `)
      return
    }
    
    isWillNotChainable = (isHideChain && isNotChainableOld) || funName === 'value'
    
    surplusNoLastExpression += lastExpression
    lastExpression = ''
  }
  
  let dotSuffix = isChain && !isNotChainableOld && !isWillNotChainable ? `${isAutoChain ? '.value()' : ''}` : ''
  let _prefix = isChain ? '' : '_'
  if(isHideChain) {
    // language=HTML
    f.info(`
      ${f.t("检索唯一值 (head) 或 返回原始值, 自动解链返回计算结果")}
    `)
  }
  
  function getLastExpression() {
    return lastExpression ? (lastExpression + ', ') : ''
  }
  
  function addArg(arg) {
    if(arg && lastExpression) {
      if(_.startsWith(arg, ',') || _.startsWith(arg, '[[,')) {
        return lastExpression + arg
      }
      return lastExpression + ', ' + arg
    }
    if(arg && !lastExpression) {
      return isChain ? arg : '[[1]]' + (arg.startsWith('[[[') ? '' : ', ') + arg
    }
    
    if(!arg && lastExpression) {
      return isChain ? '' : lastExpression
    }
    
    if(!arg && !lastExpression) {
      return isChain ? '' : '[[1]]'
    }
    
  }
  
  
  function inputReplace(arg, isSure) {
    if(!isSure &&
      (!/^\s*$/g.test(surplusNoLastExpression) && !f.isEndSpace)) {
      input(arg)
      return true
    }
    
    let isNum = /^(\-)?\d+(\.\d+)?$/g.test(lastExpression)
    let isStr = /^(['"`]).*\1$/g.test(lastExpression)
    let hasVar = /^\s*(let|var|count)\b/g.test(argStr)
    
    if(hasVar || isNum || isStr || _.includes(lastExpression, ')') ||
      !_.isEmpty(_.trim(surplusNoLastExpression))) {
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        ${_prefix}.${funName}(${addArg(arg)})${dotSuffix}
      `)
    } else {
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression} = ${_prefix}.${funName}(${addArg(arg)})${dotSuffix}
      `)
    }
    
    let _e = new Error()
      let files = f.getFilesFromException(new Error())
      let firstRow = parseInt(_.first(files[0].match(/(?<=:)\d+(?=:)/g)))
      files.shift()
      _.forEach(files, (file, i) => {
        let row = parseInt(_.first(file.match(/(?<=:)\d+(?=:)/g)))
        if(row > firstRow) {
          f.lastRunnedJs = file
          return false
        }
      })
    
    return true
  }
  
  function input(arg, hasNot = '') {
    if(_.includes(surplusNoLastExpression, 'chain')) {
      let r = _.replace(surplusNoLastExpression, /\.value\(\)$/g, '')
      if(r !== surplusNoLastExpression) {
        surplusNoLastExpression = r
        if(!_.endsWith(dotSuffix, 'value()')) {
          dotSuffix += '.value()'
        }
      }
    }
    
    
    // language=HTML
    f.inputCode(surplusNoLastExpression + `
      ${hasNot && '!'}${_prefix}.${funName}(${addArg(arg)})${dotSuffix}
    `)
    let _e = new Error()
      let files = f.getFilesFromException(new Error())
      let firstRow = parseInt(_.first(files[0].match(/(?<=:)\d+(?=:)/g)))
      files.shift()
      _.forEach(files, (file, i) => {
        let row = parseInt(_.first(file.match(/(?<=:)\d+(?=:)/g)))
        if(row > firstRow) {
          f.lastRunnedJs = file
          return false
        }
      })
  }
  
  
  let singular = f.getSingular(lastExpression)
  if(singular === 'k') singular = 'v'
  switch(child) {
    // region Seq ------------------------------------------------------
    case 'chain 链式':
    case 'commit 执行链式队列':
    case 'plant 使用已有链':
      input()
      break
    case 'tap 修改链':
      // language=HTML
      f.inputCode(_.trimEnd(argStr) + `
        .tap(arr => {${f.end}})
      `)
      // language=JavaScript
      f.info(`
        _([1, 2, 3])
          .tap(function(array) {
            // ${f.t("修改输入数组。")}
            array.pop();
          })
          .reverse()
          .value();
        // => [2, 1]
        // ${f.t("替换链 使用 thru")}
      `)
      break
    case 'thru 替换链':
      // language=HTML
      f.inputCode(_.trimEnd(argStr) + `
        .tap(arr => {
        ${f.n1}
        return ${f.end}
        })
      `)
      // language=JavaScript
      f.info(`
        _('  abc  ')
          .chain()
          .trim()
          .thru(function(value) {
            return [value]
          })
          .value()
        // => ['abc']
        // ${f.t("修改链 使用 tap")}
      `)
      break
    case 'value 解链':
      if((isShowChain && beforeFunNames.includes(funName)) || (isHideChain && (isNotChainableOld || beforeFunNames.includes(funName)))) {
        // language=HTML
        f.show(`
          ${f.t("[已解链] 不能再该方法")} .${funName}()
        `)
        return
      }
      input()
      break
    // endregion
    
    // region Arr ----------------------------------------------------
    case 'chunk (拆分|分割)数组 分批':
      input(f.dStr || '[[childSize]]')
      break
    case 'compact 过滤假值 真值':
    case 'flattenDeep 扁平化 展平':
    case 'flattenDepth 扁平化 深度':
    case 'initial 头':
    case 'tail 尾':
      inputReplace() || input()
      f.info(f.t("返回 新数组"))
      break
    case 'fromPairs 键值对':
      input()
      break
    case 'concat 组合 连接':
      input('[[*|Arr...]]')
      break
    case 'difference 排除数组':
      input('[[Arr...]]')
      f.info(f.t("返回 新数组"))
      break
    case 'differenceBy 排除数组':
      input(`[[Arr...]], [[Arr|(${singular} => )|Obj|str]]`)
      f.info(f.t("返回 新数组"))
      break
    case 'differenceWith 排除数组':
      input('[[Arr...]], [[((a,b) => )]]')
      f.info(f.t("返回 新数组"))
      break
    case 'pullAll 移除数组':
      input('[[[Arr...]]]')
      f.info(f.t("返回 原数组 改变原数组"))
      break
    case 'pullAllBy 移除数组':
      input(`[[Arr...]], [[Arr|(${singular} => )|Obj|str]]`)
      f.info(f.t("返回 原数组 改变原数组"))
      break
    case 'pullAllWith 移除数组':
      input('[[Arr...]], [[((a,b) => )]]')
      f.info(f.t("返回 原数组 改变原数组"))
      break
    case 'pull 移除指定元素':
      input('[[e1, e2, ...]]')
      f.info(f.t("返回 原数组 改变原数组"))
      break
    case 'pullAt 移除指定索引的元素':
      input('[[index|index[]...]]')
      f.info(f.t("返回 移除元素组成的数组 改变原数组"))
      break
    case 'without 排除指定元素':
      inputReplace('[[e1, e2, ...]]') || input('[[e1, e2, ...]]')
      f.info(f.t("返回 新数组"))
      break
    case 'remove 移除元素 by':
      if(f.searchArgStr === 'v') {
        singular = 'vv'
      }
      this.predicate=f.dStr||f.searchArgStr
      if(this.predicate) {
        this.predicate = `${singular} === ${this.predicate}`
      }
      input(`(${singular}, i) => ${this.predicate||f.end}`)
      f.info(f.t("返回 移除元素组成的数组 改变原数组"))
      break
    case 'slice 裁剪-数组 剪切数组':
      this.arg = `[[[start=0]${f.t("含")}]], [[[end=array.length]${f.t("不含")}]]`
      inputReplace(this.arg) || input(this.arg)
      f.info(f.t("返回 新数组"))
      break
    case 'drop 排除前n个元素':
      this.arg = f.dStr || '[[[n=(1)] number]]'
      inputReplace(this.arg) || input(this.arg)
      f.info(f.t("返回 新数组"))
      break
    case 'dropWhile 排除前面满足条件的元素':
      this.arg = `[[((${singular}, i) => )]]`
      inputReplace(this.arg) || input(this.arg)
      f.info(f.t("返回 新数组"))
      break
    case 'dropRight 排除后n个元素':
      this.arg = f.dStr || '[[[n=(1)] number]]'
      inputReplace(this.arg) || input(this.arg)
      f.info(f.t("返回 新数组"))
      break
    case 'dropRightWhile 排除后面满足条件的元素':
      this.arg = `[[((${singular}, i) => )]]`
      inputReplace(this.arg) || input(this.arg)
      f.info(f.t("返回 新数组"))
      break
    case 'take 取前n个元素':
      this.arg = f.dStr || '[[[n=(1)] number]]'
      inputReplace(this.arg) || input(this.arg)
      f.info(f.t("返回 新数组"))
      break
    case 'takeWhile 取前面满足条件的元素':
      this.arg = `[[((${singular}, i) => )]]`
      inputReplace(this.arg) || input(this.arg)
      f.info(f.t("返回 新数组"))
      break
    case 'takeRight 取后n个元素':
      this.arg = f.dStr || '[[[n=(1)] number]]'
      inputReplace(this.arg) || input(this.arg)
      f.info(f.t("返回 新数组"))
      break
    case 'takeRightWhile 取后面满足条件的元素':
      this.arg = `[[((${singular}, i) => )]]`
      inputReplace(this.arg) || input(this.arg)
      f.info(f.t("返回 新数组"))
      break
    case 'fill 填充':
      input(`[[value*]], [[[startIndex=0] ${f.t("含")}; [endIndex=array.length] ${f.t("不含")}]]`)
      f.info(f.t("返回 原数组 改变原数组"))
      break
    case 'findIndex 查找索引':
      input(`[[Arr|((${singular}, i) => )|Obj|str, fromIndex=0]]`)
      break
    case 'findLastIndex 查找索引':
      input(`[[Arr|((${singular}, i) => )|Obj|str, fromIndex=array.length-1]]`)
      break
    case 'indexOf 查找索引':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        let index = _.indexOf(${lastExpression || f.n1}, ${f.n2})
        if (index !== -1) {
        ${f.end}
        }
      `)
      break
    case 'lastIndexOf 查找索引':
      input(`'[[value, [fromIndex=array.length-1] ]]'`)
      break
    case 'first head 第一个':
    case 'last 最后一个':
      input()
      break
    case 'nth 第n个':
      input('[[ [n=0] ]]')
      break
    case 'intersection 交集':
    case 'union 并集':
    case 'xor 异或 非交集':
      input('[[Arr...]]')
      break
    case 'intersectionBy 交集':
    case 'unionBy 并集':
    case 'xorBy 异或 非交集':
      input(`[[Arr...]], [[Arr|(${singular} => )|Obj|str]]`)
      break
    case 'intersectionWith 交集':
    case 'unionWith 并集':
    case 'xorWith 异或 非交集':
      input('[[Arr...]], [[((a,b) => )]]')
      break
    case 'join 指定 - 换行1 逗号2 空格3':
      if(!/[A-Za-z0-9_)\]]$/g.test(f.argStr) && f.isEditFast()) {
        f.inputCode(f.argStr + `
          \${_.join(this.arr, ', ')}
        `)
        break
      }
      
      if(f.isEndSpace) {
        input(`'[[(, )]]'`)
        break
      }
      
      this.sep = f.end
      if(f.has1) {
        this.sep = '\\n'
      } else if(f.has2) {
        this.sep = ','
      } else if(f.has3) {
        this.sep = ' '
      }
      
      if(!(await f.matchPinyinInSearch('指定')) && !hasLocalizedOption('specify')) {
        input(`'${this.sep}'`)
        break
      }
      
      input(`'[[(, )]]'`)
      break
    case 'reverse 反转':
      // @i18n reverseArray
      input()
      break
    case 'reverse 反转 颠倒 str':
      // @i18n reverseString
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        _.chain(_.toArray(${lastExpression})).reverse().join('').value()
      `)
      break
    case 'uniq 去重':
      // language=HTML
      inputReplace() || input()
      f.info(f.t("返回 新数组"))
      break
    case 'duplicates 重复值':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        _.difference(${lastExpression}, _.uniq(${lastExpression}))
      `)
      break
    case 'uniqBy 去重':
      this.arg = `[[Arr|(${singular} => )|Obj|str]]`
      inputReplace(this.arg) || input(this.arg)
      f.info(f.t("返回 新数组"))
      break
    case 'uniqWith 去重':
      this.arg = `(a, b) => ${f.end}`
      inputReplace(this.arg) || input(this.arg)
      f.info(f.t("返回 新数组"))
      break
   
    case 'zip 压缩数组':
      // _.zip([k1, k2, k3], [v1, v2, v3]) ➞ [[k1, v1], [k2, v2], [k3, v3]]
      lastExpression=lastExpression||'[[keyArr, valueArr]]'
      input()
      break
    case 'unzip 解压数组':
      // _.unzip([[k1, v1], [k2, v2], [k3, v3]]) ➞ [[k1, k2, k3], [v1, v2, v3]]
      
      f.lastExpression = f.lastExpression || `[[Arr... ${f.t("键值对")}]]`
      input(`[[Arr ${f.t("值数组")}]]`)
      break
    case 'zipObject 压缩为对象':
      input(`[[Arr ${f.t("键数组")}]], [[Arr ${f.t("值数组")}]]`)
      break
    case 'zipObjectDeep 压缩为对象':
      input(`[[Arr ${f.t("path数组")}]], [[Arr ${f.t("值数组")}]]`)
      break
    case 'zipWith 压缩数组':
      input('[[((v1, v2) => ) Fun<arr1[i], arr2[i]...>]]')
      break
    // endregion
    // region Collection -----------------------------------------------
    case 'countBy 分类统计':
    case 'groupBy 分类汇总':
      input(`[[[iteratee=_.identity] Arr|(${singular} => )|Obj|str]]`)
      f.info(f.t("key 由迭代器返回"))
      break
    case 'partition 真假汇总':
      input(`[[Arr|(${singular} => )|Obj|str]]`)
      f.info(f.t("第一组真 第二组假"))
      break
    case 'forEach each 遍历':
      
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        ${_prefix}.${funName}(${getLastExpression()}(${singular}, i) => {
        ${f.end}
        })${dotSuffix.replace('.[[end2' + ']]', '')}
      `)
      // language=HTML
      f.info(`
        return false ${f.t("提前退出")}
      `)
      break
    case 'forZip - right':
      this.arr.push(...f.args)
      
      if(_.size(this.arr) === 1) {
        this.arr.unshift('[[iter]]')
        f.args.push(1)
      }
      this.els = ['v1', 'v2', 'v3', 'v4', 'v5', 'v6', 'v7', 'v8']
      if(_.size(f.args) < 4) {
        this.els = ['x', 'y', 'z']
      }
      
      this.els_ = []
      _.forEach(this.arr, (v, i) => {
        let v_ = f.singular(v)
        if(v_ !== v) {
          this.els_.push(v_)
        }
      })
      
      if(_.size(this.els_) === _.size(this.arr)) {
        this.els = this.els_
      }
      
      if(f.hasChildWord('right')) {
        f.inputCode(f.surplusNoArgs + `
          _.forInRight(_.zip(${_.join(this.arr, ', ')}), ([${_.join(this.els, ', ')}]) => {
            ${f.end}
          })
        `)
        return
      }
      
      f.inputCode(f.surplusNoArgs + `
          for (let [${_.join(this.els, ', ')}] of _.zip(${_.join(this.arr, ', ')})) {
            ${f.end}
          }
      `)
      break
    case 'forEachRight .forer 反向遍历 反方向':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        ${_prefix}.${funName}(${getLastExpression()}(${singular}, i) => {
        ${f.end}
        })${dotSuffix.replace('.[[end2' + ']]', '')}
      `)
      
      // language=HTML
      f.info(`
        return false ${f.t("提前退出")}
      `)
      break
    case 'reduce 积累 累加器':
    case 'reduceRight 积累 累加器':
      f.inputCode(surplusNoLastExpression + `
        ${_prefix}.${funName}(${getLastExpression()}(result, ${singular}, k) => {
          ${f.end}
        }, [[${f.t("初始值")}]])${dotSuffix}
      `)
      break
    
    case 'map .m - lambda1 fun1':
      if(_.startsWith(f.search, 'm ') && f.searchArgStr) {
        input(`'${f.searchArgStr}'`)
        break
      }
      if(f.has1 || f.isEndSpace) {
        inputReplace(`(${singular}, k) => {[[<enter � "return ${singular}" � shift enter>]]}`)
      } else if(_.isEmpty(_.trim(f.surplusNoLastExpression))) {
        inputReplace(`[[Arr|((${singular}, k) => )|Obj|str]]`)
      } else {
        input(`[[Arr|((${singular}, k) => )|Obj|str]]`)
      }
      break

    case 'invokeMap 映射调用':
      input(`[[Arr|Fun|str]], [[arg1, arg2, ...]]`)
      break
    case 'keyBy 创建映射':
      input(lamBody ? `${singular} => ${lamBody}` : `[[Arr|(${singular} => )|Obj|str]]`)
      break
    case 'every all 都':
    case 'some any 有':
      input(lamBody ? `(${singular}, i) => ${lamBody}` : `[[Arr|((${singular}, i) => )|Obj|str]]`)
      break
    case 'filter 过滤':
      f.info(f.t("得到不满足条件的 使用 reject"))
    case 'reject 过滤':
      inputReplace(lamBody ? `${singular} => ${lamBody}` : `[[(e => )|Obj]]`)
      break
    
    case 'find 查找元素':
    case 'findLast 查找元素':
      input(lamBody ? `(${singular}, k) => ${lamBody}` : `[[Arr|((${singular}, k) => )|Obj|str, fromIndex=0]]`)
      break
    case 'flatMap 扁平化':
    case 'flatMapDeep 深度扁平化':
      input()
      break
    case 'includes 包含 - 换行1 逗号2 分号3':
      if(f.has1) {
        this.dest = `\\n`
      } else if(f.has2) {
        this.dest = `,`
      } else if(f.has3) {
        this.dest = `;`
      }
      
      input(`\'${this.dest || '[[value, fromIndex=0]]'}\'`, f.isEndSpace)
      break
    case 'sortBy 排序':
      inputReplace(lamBody ? `${singular} => ${lamBody}` : `[[Arr|Arr[]|(${singular} => )|Fun[]|Obj|Obj[]|str|str[]...]]`) ||
      input(lamBody ? `${singular} => ${lamBody}` : `[[Arr|Arr[]|(${singular} => ))|Fun[]|Obj|Obj[]|str|str[]...]]`)
      // language=HTML
      f.info(`
        ${f.t("返回排序后的数组")}
      `)
      break
    case 'orderBy .sortBy 排序 - 倒序1':
      inputReplace(`[[Arr[]|Fun[]|Obj[]|str[] ]],${f.has1 ? `['desc']` : `[[orders[] ('asc')|'desc']]`}`)
      break
    case 'sortedIndex 排序后的位置':
    case 'sortedIndexOf 排序后的位置':
    case 'sortedLastIndexOf 排序后的位置':
      input('[[v]]')
      break
    case 'sortedIndexBy 排序后的位置':
    case 'sortedLastIndexBy 排序后的位置':
      input(`[[v]], [[Arr|(${singular} => )|Obj|str]]`)
      break
    case 'sortedUniq 排序后去重':
      input()
      break
    case 'sortedUniqBy 排序后去重':
      input(`v => ${f.end}`)
      break
    case 'sample 抽样 取样':
      input()
      break
    case 'sampleSize 抽样 取样':
      input('[[[n=1] ]]')
      break
    case 'shuffle 打乱 洗牌':
    case 'size .len 长度':
      input()
      break
    // endregion
    
    // region Fun ------------------------------------------------------
    case 'once 只能调用一次':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        _.${funName}(${lastExpression || '() => {[[end]]}'})
      `)
      break
    case 'after n次后才执行':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        _.${funName}([[n]], ${lastExpression})
      `)
      break
    case 'before 限制调用次数':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        _.${funName}([[n]], ${lastExpression})
      `)
      break
    case 'bind 绑定':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        _.${funName}(${lastExpression || '[[Fun]]'}, [[thisObj, args... [_:${f.t("占位符")}] ]])
      `)
      break
    case 'partial 绑定 不绑定this':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        _.${funName}(${lastExpression || '[[Fun]]'}, [[args... [_:${f.t("占位符")}] ]])
      `)
      break
    case 'partialRight 绑定 不绑定this 参数反转':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        _.${funName}(${lastExpression || '[[Fun]]'}, [[args... ${f.t("参数反转")} [_:${f.t("占位符")}] ]])
      `)
      break
    case 'bindKey 绑定 obj[key](args)':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        _.${funName}(${lastExpression || '[[thisObj]]'}, '[[key]]', [[args... [_:${f.t("占位符")}] ]])
      `)
      break
    case 'bindAll 绑定对象的方法到对象本身':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        _.${funName}(${lastExpression || '[[thisObj]]'}, ['[[funName...]]'])
      `)
      break
    case 'curry 柯里化':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        _.${funName}(${lastExpression || '[[Fun]]'}, [[[arity=func.length] ${f.t("默认函数参数数量")}]])
      `)
      break
    case 'debounce 防抖':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        _.${funName}(${lastExpression || '[[Fun]]'}, [[wait=0 ${f.t("延迟毫秒")}, options]])
      `)
      
      // language=YAML
      f.info(`
        options: {
          leading: false, // ${f.t("延迟前调用")}
          maxWait: , // ${f.t("延迟最大值")}
          trailing: true, // ${f.t("延迟结束后调用")}
        }
      `)
      break
    case 'curryRight 柯里化 参数反转':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        _.${funName}(${lastExpression || '[[Fun]]'}, [[[arity=func.length] ${f.t("参数数量")}: ${f.t("默认函数参数数量")}]])
      `)
      break
    case 'throttle 节流':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        _.${funName}(${lastExpression || '[[Fun]]'}, [[wait=0, ${f.t("延迟毫秒")}]], [[options]])
      `)
      
      // language=yaml
      f.info(`
        options: {
          leading: true, // ${f.t("调用在节流开始前")}
          trailing: true, // ${f.t("调用在节流结束后")}
        }
      `)
      break
    case 'delay sleep 延迟':
      this.isZero = false
      if(/^\d+$/g.test(lastExpression)) {
        if(lastExpression === '0') {
          this.isZero = true
        } else if(parseInt(lastExpression) < 10) {
          lastExpression += '000'
        }
      }
      
      if(f.isEndSpace) {
        lastExpression = lastExpression ? ', ' + lastExpression : `[[, wait=0, ${f.t("延迟毫秒")}, args...]]`
        if(this.isZero) {
          lastExpression = ''
        }
        
        
        f.inputCode(surplusNoLastExpression + `
        _.${funName}(() => {
          ${f.end}
        }${lastExpression})
      `)
        return
      }
      
      if(_.isEmpty(_.trim(f.surplusNoLastExpression))) {
        // language=HTML
        f.inputCode(f.surplusNoLastExpression + `
          await f.sleep(${lastExpression})
        `)
        await f.sleep(100)
        _.delay(() => {
          // language=HTML
          f.input.script(`
            home
          `)
        }, 100)
        return
      }
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        await${f.end} f.sleep(${lastExpression})
      `)
      
      break
    case 'defer 推迟':
      f.inputCode(surplusNoLastExpression + `
        _.${funName}(() => {
          ${f.end}
        })
      `)
      f.info(`
        _.defer(function(args...) {
          console.log(text);
        }, args...);
      `)
      break
    case 'flip 反转参数':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        _.${funName}(${lastExpression || '[[Fun]]'})
      `)
      // language=JavaScript
      f.info(`
        var flipped = _.flip(function() {
          return _.toArray(arguments)
        })
        
        flipped('a', 'b', 'c', 'd')
        // => ['d', 'c', 'b', 'a']
      `)
      break
    case 'rearg 指定参数顺序':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        _.${funName}(${lastExpression || '[[Fun]]'}, [[indexs]])
      `)
      // language=JavaScript
      f.info(`
        var rearged = _.rearg(function(a, b, c) {
          return [a, b, c]
        }, [2, 0, 1])
        
        rearged('a', 'b', 'c')
        // => ['b', 'c', 'a']
      `)
      break
    case 'overArgs 处理参数':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        _.${funName}(${lastExpression || '[[Fun]]'}, [[[[transforms=[_.identity] ]]])
      `)
      // language=JavaScript
      f.info(`
        function doubled(n) {
          return n * 2;
        }
        
        function square(n) {
          return n * n;
        }
        
        let func = _.overArgs(function(x, y) {
          return [x, y];
        }, [square, doubled]);
        
        func(9, 3);
        // => [81, 6]
      `)
      break
    case 'spread 数组方式传参':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        _.${funName}(${lastExpression || '[[Fun]]'}[[, [start=0] ${f.t("参数的开始位置")}]])
      `)
      break
    case 'rest 普通方式传参':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        _.${funName}(${lastExpression || '[[Fun]]'}[[, [start=func.length-1] ${f.t("参数的开始位置")}]])
      `)
      break
    case 'unary 最多接受一个参数':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        _.${funName}(${lastExpression || '[[Fun]]'})
      `)
      break
    case 'ary 最多接受n个参数':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        _.${funName}(${lastExpression || '[[Fun]]'}, [[[n=func.length] ]])
      `)
      break
    case 'negate 取反':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        _.${funName}(${lastExpression || '[[Fun]]'})
      `)
      // language=JavaScript
      f.info(`
        function isEven(n) {
          return n % 2 == 0;
        }
        
        _.filter([1, 2, 3, 4, 5, 6], _.negate(isEven));
        // => [1, 3, 5]
      `)
      break
    
    
    // endregion
    
    // region Lang -----------------------------------------------------
    case 'toArray 转为数组':
    case 'castArray 强转为数组':
      inputReplace() || input()
      // language=JavaScript
      f.info(`
        _.toArray({'a': 1, 'b': 2}) // => [1, 2]
        _.toArray('abc') // => ['a', 'b', 'c']
        _.toArray(1) // => []
        _.toArray(null) // => []
        
        _.castArray({'a': 1}) // => [{ 'a': 1 }]
        _.castArray('abc') // => ['abc']
        _.castArray(null) // => [null]
        _.castArray(undefined) // => [undefined]
        _.castArray() // => []
      `)
      break
    case 'toPlainObject 转为普通对象':
    case 'toFinite 转为有限数字':
    case 'toSafeInteger 转为安全整数':
    case 'toInteger 转为整数':
    case 'toNumber 转为数字':
    case 'toLength 转为长度 正整数':
    case 'clone 浅拷贝':
    case 'cloneDeep 深拷贝':
      input()
      break
    case 'toString 转为字符串':
      inputReplace()
      break
    case 'cloneWith 浅拷贝':
    case 'cloneDeepWith 深拷贝':
      input(f.end)
      break
    case 'isMatch 深度比较对象':
      input(f.end)
      // language=JavaScript
      f.info(`
        let object = {'a': 1, 'b': 2};
        _.isMatch(object, {'b': 2});
        // => true
        
        _.isMatch(object, {'b': 1});
        // => false
      `)
      break
    case 'isMatchWith 深度比较对象':
      input(`${f.n1}, [[((v1,v2,k,c1,c2,s) => )]]`)
      // language=JavaScript
      f.info(`
        function isGreeting(value) {
          return /^h(?:i|ello)$/.test(value);
        }
        
        function customizer(objValue, srcValue) {
          if(isGreeting(objValue) && isGreeting(srcValue)) {
            return true;
          }
        }
        
        let object = {'greeting': 'hello'};
        let source = {'greeting': 'hi'};
        
        _.isMatchWith(object, source, customizer);
        // => true
      `)
      break
    case 'isEqual 是否相等':
    case 'eq 是否相等':
      input(f.end)
      // language=JavaScript
      f.info(`
        let object = {'a': 1};
        let other = {'a': 1};
        
        _.isEqual(object, other); // => true
        object === other; // => false
        
        _.eq(object, object); // => true
        _.eq(object, other); // => false
        _.eq('a', 'a'); // => true
      `)
      break
    case 'isEqualWith 是否相等':
      input(`${f.n1}, [[((v1,v2,k,c1,c2,s) => )]]`)
      // language=JavaScript
      f.info(`
        function isGreeting(value) {
          return /^h(?:i|ello)$/.test(value);
        }
        
        function customizer(objValue, othValue) {
          if(isGreeting(objValue) && isGreeting(othValue)) {
            return true;
          }
        }
        
        let array = ['hello', 'goodbye'];
        let other = ['hi', 'goodbye'];
        
        _.isEqualWith(array, other, customizer);
        // => true
      `)
      break
    case 'conformsTo is 是否符合':
      input(f.end)
      // language=JavaScript
      f.info(`
        let object = {'a': 1, 'b': 2};
        
        _.conformsTo(object, {
          'b': function(n) {
            return n > 1;
          }
        });
        // => true
        
        _.conformsTo(object, {
          'b': function(n) {
            return n > 2;
          }
        });
        // => false
      `)
      break
    case 'gt 大于':
    case 'gte 大于等于':
    case 'lt 小于':
    case 'lte 小于等于':
      input(f.end)
      break
    case 'isArguments 是否参数':
    case 'isArray 是否数组':
    case 'isArrayBuffer 是否数组':
    case 'isArrayLike 是否数组':
    case 'isArrayLikeObject 是否数组':
    case 'isTypedArray 是否数组':
      input()
      break
    case 'isObject 是否对象':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        ${_prefix}.${funName}(${addArg()})${dotSuffix}[[( && !${_prefix}.isArray(${addArg()})${dotSuffix})]]
      `)
      break
    case 'isObjectLike是否类对象':
    case 'isPlainObject 是否普通对象':
      input()
      // language=JavaScript
      f.info(`
        _.isObject({}) // ${f.t("数组、函数、对象、正则表达式")}, new Number(0), new String('')
        
        _.isPlainObject(new Foo) // => false
        _.isPlainObject([1, 2, 3]) // => false
        _.isPlainObject({'x': 0, 'y': 0}) // => true
        _.isPlainObject(Object.create(null)) // => true
      `)
      break
    case 'isNil':
    case 'isNull':
    case 'isUndefined':
      input(null, f.isEndSpace)
      // language=JavaScript
      f.info(`
        _.isNil(undefined) // true
        _.isNil(null) // true
      `)
      break
    case 'isBoolean 是布尔型':
    case 'isBuffer 是缓冲器':
    case 'isDate 是时间':
    case 'isElement 是 dom 元素':
    case 'isError 是错误':
    case 'isFunction 是方法':
    case 'isNative 是原生函数':
    case 'isSymbol 是唯一标识':
    case 'isNaN 不是数值':
    case 'isNumber 是数值':
    case 'isFinite 是有限数值':
    case 'isInteger 是整数':
    case 'isSafeInteger 是安全整数':
    case 'isLength 是长度':
    case 'isMap':
    case 'isWeakMap':
    case 'isSet':
    case 'isWeakSet':
    case 'isString 是字符串':
    case 'isRegExp 是正则':
      input()
      break
    case 'isLower 是小写':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        _.toLower(${f.lastExpression}) === ${f.lastExpression}
      `)
      break
    case 'isUpper 是大写':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        _.toUpper(${f.lastExpression}) === ${f.lastExpression}
      `)
      break
    case 'isEmpty 是否空':
      input()
      // language=JavaScript
      f.info(`
        // ${f.t("针对容器")} arguments | array | buffer | string | jQuery ${f.t("集合")} | Map | Set
        _.isEmpty(null) // => true
        _.isEmpty(true) // => true
        _.isEmpty('11') // => false
        _.isEmpty([1, 2, 3]) // => false
      `)
      break
    case 'isBlank 是否空':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        ${f.isEndSpace && '!'}_.isEmpty(_.trim(${lastExpression}))
      `)
      break
    // endregion
    
    // region Math Number ----------------------------------------------
    case 'add 加':
    case 'subtract 减':
    case 'multiply 乘':
    case 'divide 除':
      inputReplace(f.end)
      break
    case 'round 四舍五入 精度':
    case 'ceil 向上取整 精度':
    case 'floor 向下取整 精度':
      if(f.dStr) {
        this.arr.push(f.dStr)
      } else if(await f.matchPinyinInSearch('精度') || hasLocalizedOption('precision')) {
        this.arr.push(`[[(2) ${f.t("精度")}]]`)
      }
      
      inputReplace(`${_.join(this.arr, ', ')}`)
      // language=HTML
      f.info(`
        ${f.t("参数2: 精度(0)")}
      `)
      break
    case 'max 最大值':
    case 'min 最小值':
    case 'sum 和 合计':
    case 'mean 平均值/均值 avg':
      input()
      break
    case 'maxBy 最大值':
    case 'minBy 最小值':
    case 'sumBy 和 合计':
    case 'meanBy 平均值/均值 avg':
      input(`[[((${singular}) => )|${f.t("属性名")}]]`)
      break
    case 'clamp 限制范围 最接近的值':
      input(`[[[${f.t("下限")}] ${f.t("可以无下限")}]], [[${f.t("上限")}]]`)
      break
    case 'inRange 是否在区域中 在区间':
      input(`[[[${f.t("下限")}=0] ${f.t("含")}]], [[${f.t("上限")} ${f.t("不含")}]]`)
      break
    case 'random 随机数':
      if(f.dStr && f.d2Str) {
        f.inputCode(argStr + `
          _.${funName}(${f.dStr}, ${f.d2Str})
        `)
        return
      }
      
      if(f.dStr) {
        f.inputCode(argStr + `
          _.${funName}(0, ${f.dStr})
        `)
        return
      }
      
      
      f.inputCode(argStr + `
        _.${funName}([[[${f.t("下限")}=0] ${f.t("含")}]], [[[${f.t("上限")}=1] ${f.t("含")}, ${f.t("是否小数")}]])
      `)
      break
    // endregion
    
    // region Obj ------------------------------------------------------
    
    case 'assign 合并 分配 属性':
    case 'defaults 合并 分配 属性':
    case 'defaultsDeep 合并 分配 属性':
    case 'create 合并 分配 类属性':
    case 'merge 合并对象数组 分配':
    case 'assignIn 合并对象 分配 含类属性':
      input(`[[Obj... ${f.t("改变源对象")}]]`)
      // language=HTML
      f.info(`
        ${f.t("返回 原对象 改变源对象")}

        assign: ${f.t("新增+覆盖")}
        defaults: ${f.t("新增")}
        defaultsDeep: ${f.t("新增")}
        create: ${f.t("针对类属性 ➞ 返回新对象 (子类属性必须使用create)")}
        merge: ${f.t("数组 按位置合并(新增+覆盖)")}

        'js
        let object = {
          'a': [{ 'b': 2 }, { 'd': 4 }]
        };

        let other = {
          'a': [{ 'c': 3 }, { 'd': 5 }]
        };

        _.merge(object, other);
        // => { 'a': [{ 'b': 2, 'c': 3 }, { 'd': 5}] }
        '
      `)
      break
    case 'assignWith 合并 分配 属性':
    case 'assignInWith 合并 分配 属性 含类属性':
    case 'mergeWith 合并 分配 属性 含类属性':
      input(`[[Obj... ${f.t("改变源对象")}]], [[Fun<v1,v2,k,o,s>]]`)
      // language=HTML
      f.info(`
        ${f.t("返回 原对象 改变源对象")}
      `)
      
      if(funName === 'mergWith') {
        // language=JavaScript
        f.info(`
          function customizer(objValue, srcValue) {
            if(_.isArray(objValue)) {
              return objValue.concat(srcValue);
            }
          }
          
          let object = {'a': [1], 'b': [2]};
          let other = {'a': [3], 'b': [4]};
          
            _.mergeWith(object, other, customizer);
          // => { 'a': [1, 3], 'b': [2, 4] }
        `)
      }
      break
    case 'get':
    case 'result 获取':
      input(`\'${f.end}\'`)
      // language=JavaScript
      f.info(`
        // ${f.t("get 是函数, 得到函数")}
        // ${f.t("result 是函数, 执行后获取结果")}
        let object = {'a': [{'b': {'c1': 3, 'c2': _.constant(4)}}]}
        _.result(object, 'a[0].b.c1') // => 3
        _.result(object, 'a[0].b.c2') // => 4
      `)
      break
    case 'unset':
      input(`\'${f.end}\'`)
      break
    case 'toPairs 键值对':
      input()
      break
    case 'at 批量获取':
      input('[[paths str|str[]...]]')
      break
    case 'has 是否 有属性 ↑↑↑↑↑↑':
    case 'hasIn 是否 有属性 含类属性':
      input(`\'[[path str|Arr]]\'`)
      break
    case 'set 修改':
      input(`\'${f.n1}\', ${f.end}`)
      break
    case 'setWith 修改':
      input(`'[[path str|Arr]]', [[v]], [[Fun<v,k,o>]]`)
      break
    case 'update 修改':
      input(`'[[path str|Arr]]', [[Fun<v>]]`)
      // language=JavaScript
      f.info(`
        let object = {'a': [{'b': {'c': 3}}]};
        
        _.update(object, 'a[0].b.c', n => n * n);
        console.log(object.a[0].b.c); // => 9
        
        _.update(object, 'x[0].y.z', n => n ? n + 1 : 0);
        console.log(object.x[0].y.z); // => 0
      `)
      break
    case 'updateWith 修改':
      input(`'[[path str|Arr]]', [[Fun<v>]], [[Fun<v,k,o> ${f.t("分配值")}]]}`)
      // language=JavaScript
      f.info(`
        let object = {};
        
        _.updateWith(object, '[0][1]', _.constant('a'), Object);
        // => { '0': { '1': 'a' } }
      `)
      break
    case 'omit 省略 忽略 属性':
    case 'pick 挑选 属性':
      inputReplace(`[[props str|str[]...]]`) || input(`[[props str|str[]...]]`)
      f.info(f.t("返回新对象 排除忽略的属性"))
      // language=HTML
      f.info(`
        ${f.t("返回 新对象")}
        omit ${f.t("排除忽略的属性")}
        pick ${f.t("挑选属性")}
      `)
      break
    case 'omitBy 省略 忽略 属性':
    case 'pickBy 省略 忽略 属性':
      inputReplace(`[[((${singular}, k, o) => ) ]]`) || input(`[[((${singular}, k, o) => ) ]]`)
      // language=JavaScript
      f.info(`
        // ${f.t("返回新对象")}
        // omitBy ${f.t("排除忽略的属性")}
        // pickBy ${f.t("排除忽略的属性")}
        
        let object = {'a': 1, 'b': '2', 'c': 3};
        _.omitBy(object, _.isNumber);
        // => { 'b': '2' }
        
        _.pickBy(object, _.isNumber);
        // => { 'a': 1, 'c': 3 }
      `)
      break
    case 'keys 属性名':
    case 'keysIn 属性名 含类属性':
    case 'values 所有值 所有属性值':
    case 'valuesIn 所有属性值 含类属性':
    case 'entries 键值对':
    case 'entriesIn 键值对 含类属性':
      input()
      break
    case 'findKey 查找属性名':
    case 'findLastKey 查找属性名 反方向':
      input('[[Fun<v>]]')
      f.info(f.t("返回 属性名"))
      break
    case 'forOwn forkv 遍历对象':
    case 'forOwnRight 遍历对象 反方向':
    case 'forIn 遍历对象 含类属性':
    case 'forInRight 遍历对象 反方向 含类属性':
      f.inputCode(surplusNoLastExpression + `
        ${_prefix}.${funName}(${getLastExpression()}(v, k) => {
          ${f.end}
        })${dotSuffix}
      `)
      break
    case 'functions 对象方法':
    case 'functionsIn 对象方法 含类属性':
      input()
      f.info(f.t("返回 属性名"))
      break
    case 'invert 键值颠倒':
      inputReplace() || input()
      
      f.info(f.t("返回 新对象"))
      // language=HTML
      f.info(`
        ${f.t("返回 新对象")}
        invert ${f.t("值相同, 键会被后面替换")}
        invertBy ${f.t("值相同, 键会放到一个数组")}

        var object = { 'a': 1, 'b': 2, 'c': 1 };
        _.invert(object);
        // => { '1': 'c', '2': 'b' }
      `)
    case 'invertBy 键值颠倒':
      inputReplace('[[[Fun<v>] ]]') || input('[[[Fun<v>] ]]')
      
      // language=JavaScript
      f.info(`
        // ${f.t("返回 新对象")}
        
        let object = {'a': 1, 'b': 2, 'c': 1};
        _.invertBy(object);
        // => { '1': ['a', 'c'], '2': ['b'] }
        _.invertBy(object, function(value) {
          return 'group' + value;
        });
        // => { 'group1': ['a', 'c'], 'group2': ['b'] }
      `)
      break
    case 'invoke 调用 执行 path 值上的方法':
      input('[[path Arr|str]], [[args...]]')
      // language=JavaScript
      f.info(`
        let object = {'a': [{'b': {'c': [1, 2, 3, 4]}}]};
        
        _.invoke(object, 'a[0].b.c.slice', 1, 3);
        // => [2, 3]
      `)
      break
    case 'mapKeys 改变 修改 属性名':
      // @i18n mapPropertyKeys
      inputReplace(`[[((${singular}, k, o) => )]]`) || input(`[[((${singular}, k, o) => )]]`)
      // language=JavaScript
      f.info(`
        // ${f.t("返回 新对象")}
        _.mapKeys({'a': 1, 'b': 2}, function(value, key) {
          return key + value;
        });
        // => { 'a1': 1, 'b2': 2 }
      `)
      break
    case 'mapKeys 改变 修改 属性值':
      // @i18n mapPropertyKeysLegacy
      inputReplace(`[[((${singular}, k, o) => )|path str]]`) || input(`[[((${singular}, k, o) => )|path str]]`)
      // language=JavaScript
      f.info(`
        // ${f.t("返回 新对象")}
        var users = {
          'fred': {'user': 'fred', 'age': 40}, 'pebbles': {'user': 'pebbles', 'age': 1}
        };
        
        _.mapValues(users, function(o) {
          return o.age;
        });
        // => { 'fred': 40, 'pebbles': 1 } (${f.t("迭代顺序不保证")})
        
        // ${f.t("使用 _.property 迭代器简写。")}
        _.mapValues(users, 'age');
        // => { 'fred': 40, 'pebbles': 1 } (${f.t("迭代顺序不保证")})
      `)
      break
    case '去重 对象 obj':
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression} = ${_prefix}.uniqWith(${getLastExpression()}_.isEqual)${dotSuffix}
      `)
      break
    // endregion
    
    // region Str ------------------------------------------------------
    case 'camelCase 驼峰命名':
    case 'kebabCase 中划线命名':
    case 'toLower lower 小写 全部小写 .↑↑↑':
    case 'toUpper upper 大写 全部大写 .↑↑↑':
    case 'lowerCase 小写 - 空格替换特殊字符':
    case 'upperCase 大写 - 空格替换特殊字符':
    case 'snakeCase 下划线 命名':
    case 'upperFirst 首字母大写':
    case 'lowerFirst 首字母小写':
    case 'capitalize 仅首字母大写':
    case 'deburr 去除音调':
    case 'escapeRegExp 正则 特殊字符 转义':
    case 'escape html 特殊字符 转义':
    case 'unescape html 特殊字符 反转义':
      inputReplace()
      break
    case '大写 *命名 *下划线':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        _.toUpper(_.snakeCase(${f.lastExpression}))
      `)
      break
    case '大驼峰':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        _.upperFirst(_.camelCase(${f.lastExpression}))
      `)
      break
    case '小驼峰':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        _.camelCase(${f.lastExpression})
      `)
      break
    case 'pad 左右填充':
    case 'padStart 左填充':
    case 'padEnd 右填充':
      // language=HTML
      f.info(`
        _.padStart('29', 10, '2021-10-28')
      `)
      inputReplace(`[[[length=0] ${f.t("填充后长度")}]], [[${f.t("填充字符")}: 2021-10-28]]`)
      break
    case 'trim 去除首尾空格 .去除空格 - 指定字符1':
    case 'trimStart 去除 (左|开始)空格 - 指定字符1':
    case 'trimEnd 去除 (右|尾部)空格 - 指定字符1':
      inputReplace(f.has1 ? `'[[${f.t("字符")}...]]'` : undefined)
      // language=HTML
      f.info(`
        // ${f.t("参数2 指定去除的字符串")}
        _.trim(str, '-')
      `)
      break
    case 'repeat 重复':
      input('[[[n=1] ]]')
      break
    case 'replace 替换 - 单个1 .一个1 是否-修改2 .is2 .has2 str3|字符串3 换行4 正则5 全部6 命名7 la':
      this.from = `/${f.n1}/${f.has1 ? '' : 'g'}`
      this.to = `'${f.end}'`
      if(f.has7){
        if(f.argStrTrim === f.lastExpression) {
          f.surplusNoLastExpression = `${f.lastExpression} = `
        }
        // language=text
        await f.inputSync(f.surplusNoLastExpression + `
          _.${f.funName}(${f.lastExpression}, ${this.from}, (v, ...args) => {
            let {[[name]]} = _.last(args)
            return v
          })
        `)
        break
      }
      if(f.has3) {
        if(_.isEmpty(_.trim(f.surplusNoLastExpression))) {
          this.pre = f.lastExpression + ' = '
        }
        
        f.funName = f.has1 ? f.funName : `replace[[(All)]]`
        if(f.has6) f.funName = 'replaceAll'
        
        // language=HTML
        await f.inputSync(f.surplusNoLastExpression + `
          ${this.pre}${f.lastExpression}.${f.funName}('[[from]]', '${f.end}')
        `)
        return
      } else if(f.has4) {
        this.from = `/\\r?\\n/${f.has1 ? '' : 'g'}`
        
        this.to = `'${f.end}'`
      }
      if(f.hasChildWord('fun', 'la')) {
        f.info(`
          'js
            xx = _.replace(xx, /xxx/g, (v, ...args) => {
              let {x} = _.last(args) // ${f.t("命名分组")}
              return v
            })
          '
        `)
        
        this.to = `v => {[[<enter \ufffd "return v" \ufffd left>]]}`
      }
      if(f.has2) {
        if(_.isEmpty(_.trim(f.surplusNoLastExpression))) {
          this.pre = f.lastExpression + ' = '
        }
        await f.inputSync(f.surplusNoLastExpression + `
          let isChanged = false
          ${this.pre}_.replace(${f.lastExpression}, ${this.from}, v => {
            isChanged = true
            return ${this.to}
          })
        `)
        return
      }
      if(_.isEmpty(_.trim(surplusNoLastExpression))) {
        inputReplace(`${this.from}, ${this.to}`, true)
      } else {
        input(`${this.from}, ${this.to}`)
      }
      break
    
    case 'replaceLast 替换 *最后-一个':
      this.from = `/${f.n1}/g`
      // language=JavaScript
      f.inputCode(f.surplusNoLastExpression + `
        let _re = ${this.from}
        ${f.lastExpression} = _.replace(${f.lastExpression}, _re, (v, ...a) => {
          if(_.isObject(a)) a.pop()
          let reg = new RegExp(_re.source, _re.flags)
          if(reg.test(a[a.length - 1].substring(a[a.length - 2] + v.length))) return v
         
          return '[[to]]'
        })
      `)
      break
    
    case 'split 分割 拆分 正则 - 换行1 逗号2 空格3':
      // @i18n splitByRegex
      this.sep = `/${f.end}/g`
      if(f.has3) {
        this.sep = `/\\s+/g`
      } else if(f.has1) {
        this.sep = `/\\r?\\n/g`
      } else if(f.has2) {
        this.sep = `/\\s*,\\s*/g`
      }
      
      input(this.sep)
      break
    case 'split 分割 拆分 字符串 str':
      // @i18n splitByString
      input(`'[[pattern RegExp|str, [limit] ${f.t("限制结果数量")}]]'`)
      break
    case 'words 分割 拆分 为单词':
      input()
      break
    case 'lines':
      f.inputCode(surplusNoLastExpression + `
        ${_.isEmpty(_.trim(surplusNoLastExpression)) ? 'let lines = ' : ''}_.split(${lastExpression}, /\\r?\\n/g)
      `)
      break
    case 'parseInt 进制 toInt 转整数':
      input(`[[[radix=10] ${f.t("进制 基数")}]]`)
      break
    case 'startsWith 以开头':
    case 'endsWith .ends 以结尾 .↑↑↑ - 空格1':
      this.arg = `[[[target] str, [position=0] ${f.t("检索位置")}]]`
      if(f.has1) this.arg = ' '
      input(`\'${this.arg}\'`, f.isEndSpace)
      break
    case 'template 模板方法':
      input(`[[[options={}]] ]`)
      f.addRun({
        name: f.t("查看详情 template"), isDefault: true, isShowLater: true,
        run: () => {
          // language=HTML
          f.cmd(`
            start http://byteshelper.com:8630/lodash/#template
          `)
        }
      })
      break
    case 'truncate 截断 省略 字符串':
      input(`{length:[[{length=30, omission=..., separator RegExp|str ${f.t("截断点")}}]]}`)
      // language=JavaScript
      f.info(`
        _.truncate('hi-diddly-ho there, neighborino', {
          'length': 24, 'separator': /,? +/, 'omission': '..'
        });
        // => 'hi-diddly-ho there..'
      `)
      break
    // endregion
    
    // region Util -----------------------------------------------------
    case 'attempt 尝试执行 函数':
      input(`[[[args]... ]]`)
      // language=JavaScript
      f.info(`
        // ${f.t("返回 结果|错误对象")}
        var elements = _.attempt(function(selector) {
          return document.querySelectorAll(selector)
        }, '>_>')
        
        if(_.isError(elements)) {
          elements = []
        }
      `)
      
      break
    
    case 'now 时间戳':
      if(/^[a-zA-Z$_][a-zA-Z$0-9_.]*$/g.test(f.argStrTrim)) {
        // language=HTML
        await f.inputSync(f.surplusNoLastExpression + `
          ${f.lastExpression}.valueOf()
        `)
        break
      }
      // language=HTML
      f.inputCode(`
        ${argStr}_.now()
      `)
      break
    case 'Unix 时间戳':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.lastExpression}.unix()
      `)
      break
    
    case 'cond 断言函数对':
      input()
      // language=JavaScript
      f.info(`
        var func = _.cond([[_.matches({'a': 1}), _.constant('matches A')], [_.conforms({'b': _.isNumber}), _.constant('matches B')], [_.stubTrue, _.constant('no match')]]);
        
        func({'a': 1, 'b': 2});
        // => 'matches A'
        
        func({'a': 0, 'b': 1});
        // => 'matches B'
        
        func({'a': '1', 'b': '2'});
        // => 'no match'
      `)
      break
    case 'constant 构造 返回值 函数':
      input()
      // language=JavaScript
      f.info(`
        let func = _.constant({a: 1})
        func()
        // ➞ {a: 1}
      `)
      break
    case 'defaultTo 若空则 默认值':
      input('[[defaultValue]]')
      break
    case 'flow 连续调用':
    case 'flowRight 连续调用 反方向':
      input('[[Fun|Fun[]...]]')
      // language=JavaScript
      f.info(`
        function square(n) {
          return n * n;
        }
        
        var addSquare = _.flow([_.add, square]);
        addSquare(1, 2);
        // => 9
      `)
      break
    
    case 'identity 首个参数 第一个参数':
      input('')
      break
    case 'nthArg 第n个参数':
      // language=HTML
      f.inputCode(`
        _.${funName}([[[n=0] ${f.t("索引")}]])
      `)
      // language=JavaScript
      f.info(`
        var func = _.nthArg(1);
        func('a', 'b', 'c', 'd');
        // => 'b'
        
        var func = _.nthArg(-2);
        func('a', 'b', 'c', 'd');
        // => 'c'
      `)
      break
    case 'iteratee 迭代器':
      input('[[Obj|Arr2|str]]')
      // language=JavaScript
      f.info(`
        // ${f.t("传入对象或键值对数组，判断是否匹配")}
        // ${f.t("传入字符串作为属性，提取属性值数组")}
        
        var users = [{'user': 'barney', 'age': 36, 'active': true}, {'user': 'fred', 'age': 40, 'active': false}]
        
        _.filter(users, _.iteratee({'user': 'barney', 'active': true})) // ${f.t("对象 ➞ 判断")}
        // => [{ 'user': 'barney', 'age': 36, 'active': true }]
        
        _.filter(users, _.iteratee(['user', 'fred'])) // ${f.t("键值对 ➞ 判断")}
        // => [{ 'user': 'fred', 'age': 40, 'active': false }]
        
        _.map(users, _.iteratee('user')) // ${f.t("字符串 ➞ 提取属性值")}
        // => ['barney', 'fred']
      `)
      break
    case 'property 属性函数':
      input('[[Arr|str]]')
      // language=JavaScript
      f.info(`
        var objects = [{'a': {'b': 2}}, {'a': {'b': 1}}]
        
        _.map(objects, _.property('a.b'))
        // => [2, 1]
      `)
      break
    case 'propertyOf 属性函数':
      input('[[Obj]]')
      // language=JavaScript
      f.info(`
        var array = [0, 1, 2], object = {'a': array, 'b': array, 'c': array}
        
        _.map(['a[3]', 'c[0]'], _.propertyOf(object))
        // => [2, 0]
      `)
      break
    case 'conforms 属性断言函数':
      input('[[Obj]]')
      // language=JavaScript
      f.info(`
        var objects = [{'a': 2, 'b': 1}, {'a': 1, 'b': 2}]
        
        _.filter(objects, _.conforms({
          'b': function(n) {
            return n > 1
          }
        }))
        // => [{ 'a': 1, 'b': 2 }]
      `)
      break
    case 'matches 匹配函数':
      input('[[Obj]]')
      // language=JavaScript
      f.info(`
        var objects = [{'a': 2, 'b': 1}, {'a': 1, 'b': 2}]
        
        _.filter(objects, _.conforms({
          'b': function(n) {
            return n > 1
          }
        }))
        // => [{ 'a': 1, 'b': 2 }]
      `)
      break
    case 'matchesProperty 属性匹配函数':
      input('[[path Arr|str]], [[v]]')
      // language=JavaScript
      f.info(`
        var objects = [{'a': 1, 'b': 2, 'c': 3}, {'a': 4, 'b': 5, 'c': 6}];
        
        _.find(objects, _.matchesProperty('a', 4));
        // => { 'a': 4, 'b': 5, 'c': 6 }
      `)
      break
    case 'method 调用 path 上的方法':
      input('[[path Arr|str]], [[args...]]')
      // language=JavaScript
      f.info(`
        var objects = [{'a': {'b': _.constant(2)}}, {'a': {'b': _.constant(1)}}]
        
        _.map(objects, _.method('a.b'))
        // => [2, 1]
        
        _.map(objects, _.method(['a', 'b']))
        // => [2, 1]
      `)
      break
    case 'methodOf 调用 path 上的方法':
      input('[[Obj]], [[args...]]')
      // language=JavaScript
      f.info(`
        var array = _.times(3, _.constant), object = {'a': array, 'b': array, 'c': array};
        
        _.map(['a[3]', 'c[0]'], _.methodOf(object));
        // => [2, 0]
        
        _.map([['a', '2'], ['c', '0']], _.methodOf(object));
        // => [2, 0]
      `)
      break
    case 'runInContext 创建 *上下文':
      input()
      // language=JavaScript
      f.info(`
        let __ = _.runInContext()
        __.uniqueId() //  ➞ 1
      `)
      break
    case 'mixin 添加属性到 上下文':
      input('[[Obj]]')
      // language=JavaScript
      f.info(`
        _.mixin({'vowels': _.constant('hello')})
        _.vowels() //  ➞ hello
      `)
      break
    case 'over 批量 调用':
      // language=HTML
      f.inputCode(`
        _.${funName}([[Fun|Fun[]...]])
      `)
      // language=JavaScript
      f.info(`
        var func = _.over([Math.max, Math.min], Math.min);
        
        func(1, 2, 3, 4);
        // => [4, 1, 1]
      `)
      break
    case 'overEvery 批量 判断 全部为真 都为真':
      // language=HTML
      f.inputCode(`
        _.${funName}([[Fun|Fun[]...]])
      `)
      // language=JavaScript
      f.info(`
        var func = _.overEvery([Boolean, isFinite]);
        
        func('1');
        // => true
        
        func(null);
        // => false
        
        func(NaN);
        // => false
      `)
      break
    case 'overSome 批量 判断 有真值':
      // language=HTML
      f.inputCode(`
        _.${funName}([[Fun|Fun[]...]])
      `)
      // language=JavaScript
      f.info(`
        var func = _.overSome([Boolean, isFinite]);
        
        func('1');
        // => true
        
        func(null);
        // => true
        
        func(NaN);
        // => false
      `)
      break
    case 'range 范围 区域':
      // language=HTML
      f.inputCode(`
        _.${funName}([[[start=0] ]], [[end ${f.t("不含")}, [step=1] ${f.t("增量")}]])
      `)
      // language=JavaScript
      f.info(`
        _.range(4);
        // => [0, 1, 2, 3]
        
        _.range(-4);
        // => [0, -1, -2, -3]
        
        _.range(0, 20, 5);
        // => [0, 5, 10, 15]
        
        _.range(0, -4, -1);
        // => [0, -1, -2, -3]
      `)
      break
    case 'rangeRight 范围 区域 降序':
      // language=HTML
      f.inputCode(`
        _.${funName}([[[start=0] ]], [[end ${f.t("不含")}, [step=1] ${f.t("增量")}]])
      `)
      // language=JavaScript
      f.info(`
        _.rangeRight(4)
        // => [3, 2, 1, 0]
        
        _.rangeRight(-4)
        // => [-3, -2, -1, 0]
        
        _.rangeRight(1, 5)
        // => [4, 3, 2, 1]
        
        _.rangeRight(0, 20, 5)
        // => [15, 10, 5, 0]
        
        _.rangeRight(0, -4, -1)
        // => [-3, -2, -1, 0]
      `)
      break
    case 'times 执行 调用 n 次':
      // language=HTML
      f.inputCode(`
        _.${funName}([[n]], [[Fun<i>]])
      `)
      // language=JavaScript
      f.info(`
        ${f.t("返回调用结果的数组")}
        
        _.times(3, String)
        // => [0, 1, 2]
        
        _.times(3, String)
        // => ['0', '1', '2']
        
        _.times(4, _.constant(0))
        // => [0, 0, 0, 0]
      `)
      break
    case 'toPath 路径数组':
      input()
      // language=JavaScript
      f.info(`
        _.toPath('a[0].b.c')
        // => ['a', '0', 'b', 'c']
      `)
      break
    case 'uniqueId 唯一id':
      // language=JavaScript
      f.info(`
        _.uniqueId('contact_')
        // => 'contact_1'
        
        _.uniqueId()
        // => '1'
      `)
      if(/^[a-zA-Z$_][a-zA-Z$0-9_.]*$/g.test(f.argStrTrim)) {
        // language=HTML
        f.inputCode(`
          ${f.lastExpression} = _.${funName}(${f.searchArgStr ? `'${f.searchArgStr}'` : ''})
        `)
        break
      }
      
      if(/:\s*$/g.test(surplusNoLastExpression) && !/^\s*,/g.test(f.argStrEnd)) {
        surplusNoLastExpression = _.replace(surplusNoLastExpression, /:\s*$/g, ': ')
        this.end=','
      }
      // language=HTML
      f.inputCode(surplusNoLastExpression + `
        ${f.keepSpace}_.${funName}(${lastExpression ? `'${f.util.unQuotes(lastExpression)}'` : ''})${this.end}
      `)
      
      break
    // endregion
    default:
      break
  }
  
}








