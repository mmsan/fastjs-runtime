/// pd
// @id 59Nwgs5yUkoum3sLEowpc1
// >> (idea64|Code)
// >>> py

import {fileURLToPath} from 'node:url'
import {matchesCommandOption} from '../../../utils/command-option-i18n.js'

const commandSourceFile = fileURLToPath(import.meta.url)
const hasLocalizedOption = option => matchesCommandOption(commandSourceFile, option, f.search, f.locale)

let fileReader = {
  xml: 'xml',
  csv: 'csv',
  txt: 'csv',
  xlsx: 'excel',
  xls: 'excel',
  json: 'json',
  html: 'html',
  sql: 'sql',
  pkl: 'pickle', // 速度快
}


export async function main({child, argStr, search}) {

  let {
    lastArg, surplusNoLastArg, lastExpression, surplusNoLastExpression, args, surplusNoArgs, argStrTrim
  } = f.getArg(argStr)
  let [arg1, arg2, arg3] = args || []

  let funName = f.funName
  funName = _.replace(funName, /_+$/g, '')
  if(!/^[A-Z]/g.test(funName)) {
    funName = _.replace(funName, /(?<!^)[A-Z]/g, v => `_${_.toLower(v)}`)
  }

  let funName2 = _.get(_.split(child, /\s+/g), `[1]`)
  this.funName2 = funName2
  let propArgStr = f.getPropArgStr(f.argStr)


  let dtype = f.getInType('pandas') || f.getInType('numpy')

  let dtypeProp = _.isEmpty(dtype) ? '' : `, dtype=${dtype}`

  if(!lastExpression) {
    lastExpression = f.n1
  }

  let varName = '[[df2]] = '
  if(f.lastExpression && _.isEmpty(_.trim(surplusNoLastExpression)) && /[a-zA-Z$_][a-zA-Z$\d_]*/g.test(f.lastExpression)) {
    varName = `${f.lastExpression} = `
  }
  let isDfLastExp = _.includes(f.lastExpression, 'df') && !_.includes(f.lastExpression, '[')

  f.currentImport = 'import pandas as pd'
  switch(child) {
    // region import
    case '引入 import *pandas *pd':
      // @i18n importPandas
      f.inputCode(`
          import pandas as pd
          [[(import numpy as np)]]
      `)
      break
    case '引入 StringIO ':
      // @i18n importStringIo
      // language=Python
      f.inputCode(`
          from io import StringIO
      `)
      break
    // endregion
    // region prop
    case `dtype 类型 - ${f.types}`:
      if(dtype) {
        f.inputCode(propArgStr + `
            dtype=${dtype}
        `)
        break
      }
      funName = 'dtypes'
    case 'dtypes types type':
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}
      `)
      break
    case 'axis 列':
      f.inputCode(propArgStr + `
          axis=1
      `)
      break
    case 'ascending 升序|倒序':
      if((await f.matchPinyinInSearch('升序') || hasLocalizedOption('ascending'))) {
        this.tf = `True`
      }
      if((await f.matchPinyinInSearch('倒序') || hasLocalizedOption('descending'))) {
        this.tf = `False`
      }
      f.inputCode(propArgStr + `
          ${funName}=${this.tf}
      `)
      break
    case 'parseDates index to datetime 索引为(日期|时间)':
      // @i18n parseDateIndex
      f.inputCode(propArgStr + `
          ${funName}=True
      `)
      break
    case 'parseDates 指定(日期列|时间列)':
      // @i18n parseDateColumns
      f.inputCode(propArgStr + `
          ${funName}=['[[col]]']
      `)
      break
    case 'inplace 修改源 原地':
      f.inputCode(propArgStr + `
          ${funName}=True
      `)
      break
    case 'fillValue 填充nan':
      f.inputCode(propArgStr + `
          ${funName}=0
      `)
      break
    case '可重复 重复 replace':
      f.inputCode(propArgStr + `
          replace=True
      `)
      break
    case 'freq 频率':
      // @i18n frequencyValue
      f.inputCode(propArgStr + `
          ${funName}='[[(D)]]'
      `)

      break
    case 'expand 扩大 不扩大':
      f.inputCode(propArgStr + `
          ${funName}=${((await f.matchPinyinInSearch('不扩大') || hasLocalizedOption('noExpand'))) ? 'False' : 'True'}
      `)
      break
    case 'ignoreIndex 忽略索引':
      f.inputCode(propArgStr + `
          ${funName}=True
      `)
      break
    case 'subset 指定列':
      f.inputCode(propArgStr + `
          ${funName}=[${f.end}]
      `)
      break
    case 'numericOnly (只统计/仅)数值':
      f.inputCode(propArgStr + `
          ${funName}=True
      `)
      break
    case 'freq 频率 - 年/月/周/日/时/分/秒':
      // @i18n frequencyUnits
      propArgStr = getPropArgStr(f.surplusNoLastExpression)

      if((await f.matchPinyinInSearch('年') || hasLocalizedOption('year'))) {
        this.arr.push(`Y`)
      } else if((await f.matchPinyinInSearch('月') || hasLocalizedOption('month'))) {
        this.arr.push(`M`)
      } else if((await f.matchPinyinInSearch('周') || hasLocalizedOption('week'))) {
        this.arr.push(`W`)
      } else if((await f.matchPinyinInSearch('日') || hasLocalizedOption('day'))) {
        this.arr.push(`D`)
      } else if((await f.matchPinyinInSearch('时') || hasLocalizedOption('hour'))) {
        this.arr.push(`H`)
      } else if((await f.matchPinyinInSearch('分') || hasLocalizedOption('minute'))) {
        this.arr.push(`T`)
      } else if((await f.matchPinyinInSearch('秒') || hasLocalizedOption('second'))) {
        this.arr.push(`S`)
      }
      f.inputCode(propArgStr + `
          ${funName}='${f.lastExpression}${_.join(this.arr, ', ')}'
      `)
      break
    // endregion
    // region object
    case 'Series':
      // @i18n createSeries
    case 'Series index':
      // @i18n createIndexedSeries
      this.index = ''

      if(child.includes('index') || /^(\-)?\d+(\.\d+)?$/g.test(lastExpression)) {
        this.index = `, index=${f.end}`
      }

      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.${funName}(${lastExpression}${this.index})
      `)
      break
    case 'date_range 日期 时间 范围':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.${funName}('[[(${f.getDateStr()})]]', periods=[[size]], freq='D')
      `)
      break
    case 'period_range 日期 时间 周期 频率':
      this.start = f.moment().subtract(1, 'months').startOf('month').format('YYYY-MM-DD')
      this.end = f.moment().subtract(1, 'months').endOf('month').format('YYYY-MM-DD')
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.${funName}(start='[[(${this.start})]]', end='[[(${this.end})]]', freq='D')
      `)
      break

    case 'Timestamp new 时间|日期 时间戳|num|字符串|str':
      if(f.lastExpression) {
        this.arr.push(f.lastExpression)
      } else {
        this.arr.push(`'[[(${f.getDateStr()})]]'`)
      }
      if(((await f.matchPinyinInSearch('时间戳') || hasLocalizedOption('timestamp'))) || f.matchChildWord('num')) {
        this.arr.length = 0
        this.arr.push(` `)
        if(f.lastExpression) {
          this.arr.push(f.lastExpression)
        } else {
          this.arr.push(f.end)
        }
        this.arr.push(`unit='ms'`)

      }
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          pd.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'fromtimestamp 时间戳➞Timestamp':
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          pd.Timestamp.fromtimestamp(${f.lastExpression})
      `)
      break
    case 'now':
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          pd.Timestamp.now()
      `)
      break
    case 'Index new 索引':
      this.arr.push(`${f.lastExpression || f.end}`)
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.Index(${_.join(this.arr, ', ')})
      `)
      break
    case 'RangeIndex new|from 范围索引 - step|步进':
      this.arr.push(`start=${f.n1}`)
      this.arr.push(`stop=${f.n2}`)
      if(f.hasChildWord('step') || ((await f.matchPinyinInSearch('步进') || hasLocalizedOption('step')))) {
        this.arr.push(`step=${f.n3}`)
      }
      let isFrom = f.hasChildWord('from')
      if(isFrom) {
        this.arr.length = 0
        this.arr.push(f.end)
      }
      if(/^\d+$/g.test(f.arg1) && /^\d+$/g.test(f.arg2) && /^\d+$/g.test(f.arg3)) {
        this.arr.push(`start=${f.arg1}`)
        this.arr.push(`stop=${f.arg2}`)
        this.arr.push(`step=${f.arg3}`)
      } else if(/^\d+$/g.test(f.arg1) && /^\d+$/g.test(f.arg2)) {
        this.arr.push(`start=${f.arg1}`)
        this.arr.push(`stop=${f.arg2}`)
      } else if(f.lastExpression) {
        isFrom = true
        this.arr.length = 0
        this.arr.push(f.lastExpression)
      }


      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.${funName}${isFrom ? '.from_range' : ''}(${_.join(this.arr, ', ')})
      `)
      break


    case 'Period new 周期|时期':
      this.arr.push(`'[[(${f.getDateStr()})]]'`)
      this.arr.push(`freq='[[(D)]]'`)

      // language=Python
      f.inputCode(argStrTrim + `
          pd.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'Interval new 间隔|区间 时间(间隔|区间) 开闭(right|left|both|neither)':
      if((await f.matchPinyinInSearch('时间间隔') || hasLocalizedOption('timeInterval'))) {
        this.arr.push(`pd.Timestamp('[[(${f.moment().subtract(1, 'days').format('YYYY-MM-DD')})]]')`)
        this.arr.push(`pd.Timestamp('[[(${f.getDateStr()})]]')`)
      } else {
        this.arr.push(`[[left]]`)
        this.arr.push(`[[right]]`)
      }

      if(f.hasChildWord('right')) {
        this.arr.push(`closed='right'`)
      } else if(f.hasChildWord('left')) {
        this.arr.push(`closed='left'`)
      } else if(f.hasChildWord('both')) {
        this.arr.push(`closed='both'`)
      } else if(f.hasChildWord('neither')) {
        this.arr.push(`closed='neither'`)
      } else if((await f.matchPinyinInSearch('开闭') || hasLocalizedOption('closure'))) {
        this.arr.push(`closed='right'`)
      }

      // language=Python
      f.inputCode(argStrTrim + `
          pd.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'timedelta_range 时间差 时间增量 范围':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.${funName}(start='1 day', periods=${f.end})
      `)
      // language=HTML
      f.info(`
        pd.timedelta_range(start='1 day', end='2 days', freq='6H')
      `)
      break

    case 'interval_range 等间隔':
      // @i18n createEqualIntervals
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.${funName}(start=0, periods=4, freq=1.5)
      `)
      f.info(`
          pd.interval_range(start=0, end=5)
          IntervalIndex([(0, 1], (1, 2], (2, 3], (3, 4], (4, 5]],
                        dtype='interval[int64, right]')
      `)
      break
    case 'interval_range 等间隔 每个月':
      // @i18n createMonthlyIntervals
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.${f.lastExpression}(start=pd.Timestamp('[[(${f.getDateStr()})]]'),
                                 periods=3, freq='MS', closed='left')
      `)
      // language=HTML
      f.info(`
        pd.infer_freq(idx)
      `)
      break
    case 'ts':
      f.inputCode(surplusNoLastExpression + `
          ts = pd.Series(np.random.randn(365), index=pd.date_range('${f.moment(f.moment().subtract(1, 'year').format('YYYY') + '-01-01').format('YYYY-MM-DD')}', periods=365))
      `)
      break
    case 'df DataFrame - 指定(列|行)':
      // @i18n createDataFrame
    case 'read from file - 指定(列|行)':
      // @i18n readDataFile
      let isUsecols = (await f.matchPinyinInSearch('指定列') || hasLocalizedOption('specifiedColumns'))
      let usecols = ''
      if(isUsecols) {
        usecols = `, usecols=[${f.end}]`
      }

      let isNrows = (await f.matchPinyinInSearch('指定行') || hasLocalizedOption('specifiedRows'))
      let nrows = ''
      if(isNrows) {
        nrows = `, nrows=${f.end}`
      }

      has = false
      _.forOwn(fileReader, (v, k) => {
        if(_.includes(f.lastExpression, `.${k}`)) {
          has = true
          if(!_.includes(f.lastExpression, '\'')) {
            f.lastExpression = `'${f.lastExpression}'`
          }

          if(f.lastExpression === '[[df]]') {
            f.lastExpression = null
          }

          if(['csv', 'txt', 'xls', 'xlsx'].includes(k)) {
            this.indexCol = `, index_col=0`
          }
          // language=Python
          f.inputCode(f.surplusNoLastExpression + `
              df = pd.read_${v}(${f.lastExpression || '\'[[file]]\''}${usecols}${nrows}${this.indexCol})
          `)
          return false
        }
      })
      if(has) return


      let columns = `, columns=[${f.n1}]`

      if(!f.lastExpression) {
        f.lastExpression = `{${f.end}}`
        columns = ``
      }

      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.DataFrame(${f.lastExpression}${columns})
      `)
      break
    case 'df kv dict':
      // @i18n createDataFrameFromDict
      f.lastExpression = `{${f.end}}`
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.DataFrame(${f.lastExpression})
      `)
      break

    case 'df sheet 工作表':
      // @i18n createDataFrameFromSheet
    case 'read sheet 工作表':
      // @i18n readWorksheet
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          with pd.ExcelFile(${/\.xlsx?$/g.test(f.lastExpression) ? f.lastExpression : '${f.end}'}) as xls:
              data['Sheet1'] = pd.read_excel(xls, 'Sheet1', index_col=None, na_values=['NA'])
              data['Sheet2'] = pd.read_excel(xls, 'Sheet2', index_col=None, na_values=['NA'])
      `)
      break
    case 'to sheet 工作表':
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          with pd.ExcelWriter('{f.end}.xlsx') as writer:
              [[df1]].to_excel(writer, sheet_name='Sheet1')
              [[df2]].to_excel(writer, sheet_name='Sheet2')
      `)
      break

    case 'toFile to file':
      // @i18n writeDataFile
    case 'toFile to file 追加模式':
      // @i18n appendDataFile
      this.df = '[[df]]'
      let suffix = f.arg2?.match(/(?<=\.)[A-Za-z]+$/g)
      if(suffix) {
        if(_.has(fileReader, suffix)) {
          this.file = f.arg2
          this.df = f.arg1
        }
      }

      if(!this.file) {
        suffix = f.arg1?.match(/(?<=\.)[A-Za-z]+$/g)
        if(suffix) {
          if(_.has(fileReader, suffix)) {
            this.file = f.arg1
            this.df = f.arg2
          }
        }
      }
      this.type = '[[suffix]]'
      if(!this.file) {
        this.file = '[[file]]'
      } else {
        if(!_.includes(this.file, '\'')) {
          this.file = `'${this.file}'`
        }
        this.type = fileReader[suffix]
      }


      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          ${this.df}.to_${this.type}(${this.file}${_.includes(child, '追加') ? ', mode=\'a\', header=False' : ''})
      `)
      break
    case 'readClipboard read 剪切板':
      // language=Python
      f.inputCode(argStr + `
          pd.${funName}()
      `)
      break
    case 'toClipboard to 剪切板':
    case 'toMarkdown toMd':
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break
    case 'df text 时间 日期':
      // @i18n createDataFrameFromText
      this.arr.push(`${f.lastExpression}), header=0, index_col=0, sep='\\s+'[[(, dtype={0:'int32'})]]`)
      if((await f.matchPinyinInSearch('时间 日期') || hasLocalizedOption('timeOrDate'))) {
        this.arr.push(`parse_dates=['[[col|True${f.t("索引为时间")}]]']`)
      }
      f.currentImport = 'from io import StringIO'
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.read_csv(io.StringIO(${_.join(this.arr, ', ')})
      `)
      break
    case 'from_spmatrix df 矩阵':

      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.DataFrame.sparse.from_spmatrix(${f.lastExpression})
      `)
      break


    case 'toTimedelta 时间增量 时间差':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.${funName}(${f.lastExpression}, unit='d')
      `)

      // language=HTML
      f.info(`
        'w'
        'd' / 'days' / 'day'
        'hours' / 'hour' / 'hr' / 'h'
        'm' / 'minute' / 'min' / 'minutes' / 'T'
        's' / 'seconds' / 'sec' / 'second'
        'ms' / 'milliseconds' / 'millisecond' / 'milli' / 'millis' / 'L'
        'us' / 'microseconds' / 'microsecond' / 'micro' / 'micros' / 'U'
        'ns' / 'nanoseconds' / 'nano' / 'nanos' / 'nanosecond' / 'N'
      `)
      break
    case 'toFrame toDataFrame':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break
    case 'df 自由组合':
      // @i18n createDataFrameCombinations
      f.inputCode(`
          def expand_grid(data_dict):
              rows = itertools.product(*data_dict.values())
              return pd.DataFrame.from_records(rows, columns=data_dict.keys())


          df = expand_grid({
              '[[colName 1]]': [[[values]]],
          })
      `)

      f.info(`
          def expand_grid(data_dict):
              rows = itertools.product(*data_dict.values())
              return pd.DataFrame.from_records(rows, columns=data_dict.keys())


          df = expand_grid({'height': [60, 70],
                            'weight': [100, 140, 180],
                            'sex': ['Male', 'Female']})
      `)
      break
    case 'Categorical new 分类':
    case 'CategoricalIndex new 分类索引':
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          pd.${funName}(${f.lastExpression || '[[[end]]]'})
      `)
      break
    case 'toDict - dict|list|series|split|tight|records|index':
      if(f.hasChildWord('dict')) {
        this.arr.push(`'dict'`)
      } else if(f.hasChildWord('list')) {
        this.arr.push(`'list'`)
      } else if(f.hasChildWord('series')) {
        this.arr.push(`'series'`)
      } else if(f.hasChildWord('split')) {
        this.arr.push(`'split'`)
      } else if(f.hasChildWord('tight')) {
        this.arr.push(`'tight'`)
      } else if(f.hasChildWord('records')) {
        this.arr.push(`'records'`)
      } else if(f.hasChildWord('index')) {
        this.arr.push(`'index'`)
      }
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        dict ➞ {col: {index: value}}
        index ➞ {index: {col: value}}

        list ➞ {col: [values]}
        series ➞ {col: Series(values)}

        split ➞ {'index': [index], 'columns': [cols], 'data': [values]}
        tight ➞ {'index': [index], 'columns': [cols], 'data': [values],
                  'index_names': [index.names], 'column_names': [column.names]}

        records ➞ [{col: value}]
      `)
      break
    case 'toJson columns|index|split|values|records|table':
      if(f.hasChildWord('dict')) {
        this.arr.push(`orient='columns'`)
      } else if(f.hasChildWord('values')) {
        this.arr.push(`orient='values'`)
      } else if(f.hasChildWord('series')) {
        this.arr.push(`orient='series'`)
      } else if(f.hasChildWord('split')) {
        this.arr.push(`orient='split'`)
      } else if(f.hasChildWord('table')) {
        this.arr.push(`orient='table'`)
      } else if(f.hasChildWord('records')) {
        this.arr.push(`orient='records'`)
      } else if(f.hasChildWord('index')) {
        this.arr.push(`orient='index'`)
      }
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        columns ➞ {col: {index: value}}
        index ➞ {index: {col: value}}

        split ➞ {'index': [index], 'columns': [cols], 'data': [values]}
        table ➞ {'schema': {schema}, 'data': {data}}

        records ➞ [{col: value}]
        values ➞ [values]
      `)
      break
    case 'toRecords to a NumPy record array':
    case 'toString 表格样式 字符串':
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break
    // endregion
    // region attr
    case 'ndim 维度':
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}
      `)
      break

    // endregion
    // region fun
    case 'memory_usage 内存':
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break
    case 'squeeze 挤压 获取(标量/值)':
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break

    case 'get str':
      // @i18n getStringItem
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}([[index | key]])
      `)
      // language=HTML
      f.info(`
        >>> s = pd.Series(["String",
        ...               (1, 2, 3),
        ...               ["a", "b", "c"],
        ...               123,
        ...               -456,
        ...               {1: "Hello", "2": "World"}])
        >>> s
        0                        String
        1                     (1, 2, 3)
        2                     [a, b, c]
        3                           123
        4                          -456
        5    {1: 'Hello', '2': 'World'}
        dtype: object

        >>> s.str.get(1)
        0        t
        1        2
        2        b
        3      NaN
        4      NaN
        5    Hello
        dtype: object

      `)
      break
    case 'describe 概述性 统计':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break
    case 'info 简明摘要':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break
    case 'intersection 交集 - 不排序|排序':
    case 'union 并集 - 排序|不排序':
    case 'difference 差集 - 排序|不排序':
    case 'symmetric_difference 异或 - 排序|不排序':
      this.arr.push(`[[other]]`)
      if((await f.matchPinyinInSearch('不排序') || hasLocalizedOption('noSort'))) {
        this.arr.push(`sort=False`)
      } else if((await f.matchPinyinInSearch('排序') || hasLocalizedOption('sort'))) {
        this.arr.push(`sort=None`)
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)

      // language=HTML
      f.info(`
        a = pd.Index([1, 2, 3, 4])
        b = pd.Index([3, 4, 5, 6])
        a.intersection(b) # ➞ [3, 4]
        a.union(b) # [1, 2, 3, 4, 5, 6]
        a.difference(b) # ➞ [1, 2]
        a.symmetric_difference(b) # ➞ [1, 2, 5, 6]
      `)
      break
    // endregion
    // region is
    case 'isna 是空值':
    case 'isnull isna 是空值':
    case 'notna isnotna 不是空值':
    case 'notnull notna 不是空值':
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break
    case 'hasDuplicates 有重复':
    case 'isBoolean':
    case 'isFloating':
    case 'isInteger':
    case 'isNumeric':
    case 'isObject':
    case 'isInterval':
    case 'isMixed 混合数据':
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      // language=HTML
      f.info(`
        ${f.t("用于 Index")}
      `)
      break
    case 'empty isEmpty isEm':
    case 'hasnans 有空值':
    case 'isUnique 唯一':
    case 'isAllDates 都是(时间|日期)':
    case 'is_monotonic_increasing 递增 单调递增':
    case 'is_monotonic_decreasing 递减 单调递减':
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}
      `)
      break
    case 'bool isBool':
    case 'all isAll':
    case 'any isAny isSome':
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break
    case 'equals 等于 整个df':
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${f.n1})
      `)
      break
    case 'isin':
      // @i18n isInList
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([${f.end}])
      `)
      break
    case 'compare 比较 对比 指定名称 堆叠显示 (严格)':
      this.arr.push(`[[other]]`)
      if((await f.matchPinyinInSearch('指定名称') || hasLocalizedOption('specifiedNames'))) {
        this.arr.push(`result_names=('[[(left)]]', '[[(right)]]')`)
      }
      if((await f.matchPinyinInSearch('堆叠 堆叠显示') || hasLocalizedOption('stack'))) {
        this.arr.push(`align_axis=0`)
      }

    case 'isin 对比 比较':
      // @i18n isInOther
      if(funName === 'isin') {
        this.arr.push(`[[other]]`)
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      // language=HTML
      f.info(`
        isin ${f.t("对比 比较': 返回")} df(true|false)
        compare ${f.t("比较 对比 (行列一一对应)':")} df(value)
      `)
      break
    case 'between 之间':
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[left]], [[right]])
      `)
      break
    // endregion
    // region caculate
    case 'sum 求和':
    case 'min 最小':
    case 'max 最大':
    case 'rank 等级':
      // @i18n rankValues
    case 'prod product 积':
    case 'product 积':
    case 'mode 模式 最常出现的值':
    case 'median 中值 中位数':
    case 'pct_change (变化/相差)百分比 - 相对(前一个/前n个)':
    case 'var 方差':
    case 'std 标准差':
    case 'sem 标准误差 均值的标准差(多组)':
    case 'skew 偏度':
    case 'mean avg 平均':
    case 'abs 绝对值':
    case 'unique 去重':
    case 'nunique 唯一值数量':
    case 'kurt 峰度 ↓↓↓':
    case 'kurtosis 峰度 ↓↓↓':
    case 'mad 平均绝对偏差':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break
    case 'count 统计数量':
      // @i18n countWithArguments
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        ${f.t("不统计空值")}
      `)
      break
    case 'round 四舍五入 舍入 精度':
      if((await f.matchPinyinInSearch('精度') || hasLocalizedOption('precision'))) {
        this.arr.push(`[[${f.t("精度")}]]`)
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'valueCounts 值数量 - 升序/倒序 比例':
      if((await f.matchPinyinInSearch('升序') || hasLocalizedOption('ascending'))) {
        this.arr.push(`ascending=True`)
      } else if((await f.matchPinyinInSearch('倒序') || hasLocalizedOption('descending'))) {
        this.arr.push(`ascending=False`)
      }

      if((await f.matchPinyinInSearch('比例') || hasLocalizedOption('proportion'))) {
        this.arr.push(`normalize=True`)
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)

      f.info(`
        s = pd.Series([3, 1, 2, 3, 4, np.nan])
        s.value_counts(normalize=True) # count/sumCount
            3.0    0.4
            1.0    0.2
            2.0    0.2
            4.0    0.2
            dtype: float64


        s.value_counts(bins=3)
            (0.996, 2.0]    2
            (2.0, 3.0]      2
            (3.0, 4.0]      1
            dtype: int64

        s.value_counts(dropna=False) # ${f.t("包含 nan")}
      `)
      break
    case 'autocorr 自相关':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break
    case 'ewm 指数加权 - mean/平均/sum':
      if(f.hasChildWord('mean') || ((await f.matchPinyinInSearch('平均') || hasLocalizedOption('mean')))) {
        this.fun = '.mean()'
      } else if(f.hasChildWord('sum')) {
        this.fun = '.sum()'
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(com=[[(10)]])
          ${this.fun}
      `)

      // language=HTML
      f.info(`
        alpha ：  float，${f.t("可选")}
        ${f.t("直接指定平滑系数α，")} 0
        <α≤1

        com ：  float，${f.t("可选")}
        ${f.t("根据质心指定衰减，")} α=1/(1+com), ${f.t("当 com≥0")}

        span ：  float，${f.t("可选")}
        ${f.t("根据范围指定衰减，")} α=2/(span+1), ${f.t("当 span≥1")}

        halflife ：  float，${f.t("可选")}
        ${f.t("根据半衰期指定衰减，")} α=1−exp(log(0.5)/halflife),${f.t("当 halflife>0")}

        df = pd.DataFrame({'B': [0, 1, 2, 3, 4]})
        times = ['2020-01-01', '2020-01-03', '2020-01-10', '2020-01-15', '2020-01-17']
        df.ewm(halflife='4 days', times=pd.DatetimeIndex(times)).mean()
      `)
      break
    case 'quantile 等分 分位数':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[float | arr([0.25, 0.5, 0.75])]])
      `)
      break

    case 'dot 点积 积和':
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[other]])
      `)
      break
    case 'add 加 - r':
    case 'sub 减 - r':
    case 'mul 乘 - r':
    case 'div 除 - r':
    case 'mod 余 - r':
    case 'pow n次方 指数幂 - r':
    case 'truediv 批量除 a/b - r':
    case 'floordiv 批量除 a//b 向下取整(地除) - r':
      this.hasR = _.endsWith(f.search, 'r')
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${this.hasR ? 'r' : ''}${funName}([[other]])
      `)
      break
    case '~ 非 取反':
      f.inputCode(surplusNoLastExpression + `
          ${funName}${f.lastExpression}
      `)
      break
    case 'lt 小于':
    case 'gt 大于':
    case 'le 小于等于':
    case 'ge 大于等于':
    case 'eq 等于':
    case 'ne 不等':
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${f.n1}, fill_value=0)
      `)
      break
    case 'cut 按值 离散 分级':
    case 'qcut 按数量 离散 打分 分级':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.${funName}(${f.lastExpression || '[[df.xxx]]'}, [[${f.t("n个等级")}]], labels=[[False | arr]])
      `)
      break
    case 'clip 阈值':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${f.n1}, ${f.n2})
      `)
      break
    case 'corr 相关性 相关度':
    case 'corrwith 相关性 相关度 - 对应位置':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[?other]])
      `)

      // language=HTML
      f.info(`
        s1.corr(s2)
        df.corr() # ${f.t("df 列之间的相关性")}
        df1.corrwith(df2) # ${f.t("对应位置相关性")}
      `)
      break
    case 'cov 协方差 多个因子总体误差':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[?other]])
      `)
      break
    case 'count 数量':
      // @i18n countValues
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break

    case '最接近 指定值的行':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.loc[(${f.lastExpression}.${f.n1} - [[destValue]]).abs().argsort()]
      `)
      break

    case 'cumsum 累积总和':
    case 'cummax 累积最大值':
    case 'cummin 累积最小值':
    case 'cumprod 累积乘积':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break
    case 'reduce 累加器 Series':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.expanding().apply(lambda x: functools.reduce(lambda a, b: a + b, x, 0))
      `)
      break
    case 'diff 离散查分':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      f.info(`
        s = pd.Series([1, 1, 2, 3, 5])
        s.diff()  # ${f.t("后一个减前一个")}
            0    NaN
            1    0.0  1-1
            2    1.0  2-1
            3    1.0  3-2
            4    2.0  5-3


        s.diff(periods=3) # ${f.t("第四个减第一个")}
      `)
      break
    case 'rank 排名 - 所有/average/min/max/dense/first':
      // @i18n rankWithMethod
      if((await f.matchPinyinInSearch('所有') || hasLocalizedOption('all'))) {
        // language=Python
        f.inputCode(f.surplusNoLastExpression + `
            for method in ['average', 'min', 'max', 'dense', 'first']:
                ${f.lastExpression}[f'{method}'] = ${f.lastExpression}.groupby('[[col]]')['[[statisticsCol]]'].rank(
                    method)
        `)
        break
      }


      this.arr.push(`'dense'`)
      if(f.hasChildWord('average')) {
        this.arr.push(`'average'`)
      } else if(f.hasChildWord('min')) {
        this.arr.push(`'min'`)
      } else if(f.hasChildWord('max')) {
        this.arr.push(`'max'`)
      } else if(f.hasChildWord('dense')) {
        this.arr.push(`'dense'`)
      } else if(f.hasChildWord('first')) {
        this.arr.push(`'first'`)
      }

      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        dense ${f.t("并列第一")}
        first ${f.t("没有并列")}
      `)
      break
    case 'factorize 分解 编码 - 排序 包含空值':
      if((await f.matchPinyinInSearch('排序') || hasLocalizedOption('sort'))) {
        this.arr.push(`sort=True`)
      }
      if((await f.matchPinyinInSearch('包含空值') || hasLocalizedOption('includeNulls'))) {
        this.arr.push(`use_na_sentinel=False`)
      }

      // language=Python
      f.inputCode(surplusNoLastExpression + `
          codes, uniques = ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        codes, uniques = pd.factorize(['b', 'b', 'a', 'c', 'b'])
        codes
          [0, 0, 1, 2, 0]
        uniques
          ['b', 'a', 'c']
      `)
      break
    // endregion
    // region update
    case 'truncate 截取 截断 行/列/时间/日期':
      this.arr.push(`before=${f.n1}`)
      this.arr.push(`after=${f.n2}`)
      if((await f.matchPinyinInSearch('列') || hasLocalizedOption('columns'))) {
        this.arr.push(`before='${f.n1}'`)
        this.arr.push(`after='${f.n2}'`)
        this.arr.push(`axis=1`)
      } else if(((await f.matchPinyinInSearch('时间') || hasLocalizedOption('time'))) || ((await f.matchPinyinInSearch('日期') || hasLocalizedOption('date')))) {
        this.before = `'[[(${f.moment().subtract(1, 'months').startOf('month').format('YYYY-MM-DD')})]]'`
        this.after = `'[[(${f.moment().subtract(1, 'months').endOf('month').format('YYYY-MM-DD')})]]'`

        f.inputCode(surplusNoLastExpression + `
            ${f.lastExpression}.loc[${this.before}:${this.after}]
        `)

        break
      }
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break

    case 'append 追加 - dict|row|arr':
      if(f.hasChildWord('row') || f.hasChildWord('arr')) {
        // language=HTML
        f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.loc[len(${f.lastExpression})] = [[row]]
        `)
        return
      }
      this.other = f.end
      if(f.hasChildWord('dict')) {
        this.other = `{${f.end}}, ignore_index=True`
      }
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${this.other})
      `)
      break
    case 'combine 组合 合并 with fun la':
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[other]], [[fun]])
      `)
      // language=HTML
      f.info(`
        overwrite=False # ${f.t("other中没有对应值保留原值")}
      `)
      break
    case 'combine_first 组合 合并 默认值':
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[other ${f.t("默认")}]])
      `)
      break

    case 'apply la fun 逐列/逐行 相同形状 扩大':
      this.el = 's'
      if((await f.matchPinyinInSearch('逐行') || hasLocalizedOption('rowwise'))) {
        this.axis = `, axis=1`
        this.el = `row`
      }

      this.fun = `lambda ${this.el}: ${this.el}${f.end}`
      // language=Python
      this.funDefine = `
          def fn(${this.el}):
              return ${this.el}${f.end}
      `
      if(f.hasChildWord('fun')) {
        this.fun = `fn`
      } else {
        this.funDefine = ''
      }

      if((await f.matchPinyinInSearch('相同形状') || hasLocalizedOption('sameShape'))) {
        this.expand = `, result_type='broadcast'`
      } else if((await f.matchPinyinInSearch('扩大') || hasLocalizedOption('expand'))) {
        this.expand = `, result_type='expand'`
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + this.funDefine + `
          ${f.lastExpression}.${funName}(${this.fun}${this.axis}${this.expand})
      `)
      // language=HTML
      f.info(`
        ${f.t("返回 新df")}
      `)
      break
    case 'applymap 逐个元素 应用 排除空值':
      if((await f.matchPinyinInSearch('排除空值') || hasLocalizedOption('excludeNulls'))) {
        this.ignore = `, na_action='ignore'`
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(lambda x: x${f.end}${this.ignore})
      `)
      break

    case 'transform 改变/变化 - 行数不会变 列 la/fun':
      this.fun = `[[fun]]`

      if(f.hasChildWord('la')) {
        this.fun = `lambda s: s${f.end}`
      }
      // language=Python
      this.funDefine = `
          def fn(s):
              return s${f.end}
      `
      if(f.hasChildWord('fun')) {
        this.fun = `fn`
      } else {
        this.funDefine = ''
      }
      if((await f.matchPinyinInSearch('列') || hasLocalizedOption('columns'))) {
        this.axis = `, axis=1`
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + this.funDefine + `
          ${f.lastExpression}.${funName}(${this.fun}${this.axis})
      `)
      // language=HTML
      f.info(`
        s = pd.Series(range(3))
        s
        0    0
        1    1
        2    2
        dtype: int64

        s.transform([np.sqrt, np.exp])
        .      sqrt        exp
        0  0.000000   1.000000
        1  1.000000   2.718282
        2  1.414214   7.389056

        ----------------------------------
        .        Date  Data
        0  2015-05-08     5
        1  2015-05-07     8
        2  2015-05-06     6
        3  2015-05-05     1
        4  2015-05-08    50
        5  2015-05-07   100
        6  2015-05-06    60
        7  2015-05-05   120

        df['sum']=df.groupby('Date')['Data'].transform('sum')

        .        Date  Data  sum
        0  2015-05-08     5   55
        1  2015-05-07     8  108
        2  2015-05-06     6   66
        3  2015-05-05     1  121
        4  2015-05-08    50   55
        5  2015-05-07   100  108
        6  2015-05-06    60   66
        7  2015-05-05   120  121

        ----------------------------------
        ${f.t("分组时: 可用 聚合函数+变化函数")}

        grouped = df.groupby('A')[['C', 'D']]
        grouped.transform(lambda x: (x - x.mean()) / x.std())
      `)
      break
    case 'eval 运行脚本':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}('[[a+b]]')
      `)
      break
    case 'pipe 链式 管道':
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[(np.add)]], [[arg]])
      `)
      break
    case 'agg 聚合 - la/fun/funStr/arr/dict/prop':
    case 'aggregate 聚合 - la/fun/funStr/arr/dict/prop':
      if(f.hasChildWord('la')) {
        this.arr.push(`lambda x: x[[.min()]]`)
      } else if(f.hasChildWord('fun')) {
        this.arr.push(`[[fun]]`)
      } else if(f.hasChildWord('str')) {
        this.arr.push(`'[[(mean)]]'`)
      } else if(f.hasChildWord('arr')) {
        this.arr.push(`[[['sum', 'mean']]]`)
      } else if(f.hasChildWord('dict')) {
        this.arr.push(`{[['col|nameForSeries': min]]}`)
      } else if(f.hasChildWord('prop')) {
        this.arr.push(`[[xxx]]=('[[col]]', [[max]])`)
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      // language=HTML
      f.info(`
        s.agg(max)
        s.agg('max')
        s.agg([np.sqrt, np.exp])
        s.agg(fun)
        s.agg({'xx':min, 'yy':max})

        df.agg({'col1':min, 'col2':max})
        df.agg(x=('colA', max), y=('colB', 'min'), z=('colC', np.mean))
      `)
      break
    case 'map 映射 - la|fun':
      let isFun = false
      this.arr.push(`lambda x: x${f.end}`)
      if(f.hasChildWord('fun')) {
        this.arr.length = 0
        this.arr.push(await f.inputDefineFun('v', 'return v'))
        isFun = true
      }

      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'drop 删除(行|列|level)':
      // @i18n dropRowsColumnsOrLevels
      if((await f.matchPinyinInSearch('删除行') || hasLocalizedOption('dropRows'))) {
        this.arr.push(`index=[${f.end}]`)
      } else if((await f.matchPinyinInSearch('删除列') || hasLocalizedOption('dropColumns'))) {
        this.arr.push(`columns=[${f.end}]`)
      } else if((await f.matchPinyinInSearch('删除level') || hasLocalizedOption('dropLevel'))) {
        this.arr.push(`index=[${f.n1}]`)
        this.arr.push(`level=1${f.n2}`)
      }

      if(_.isEmpty(this.arr)) {
        this.arr.push(`index=[${f.end}]`)
      }

      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'droplevel 删除索引列':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}('[[level]]')
      `)
      break
    case 'drop 删除标签 删除属性':
      // @i18n dropLabelsOrProperties
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(labels=[${f.end}])
      `)
      break
    case 'pop 删除标签':
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[label]])
      `)
      break
    case 'duplicated 是否 重复值 指定列':
      this.arr.push(`keep=False`)
      if((await f.matchPinyinInSearch('指定列') || hasLocalizedOption('specifiedColumns'))) {
        this.arr.push(`subset=[${f.end}]`)
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        animals = pd.Series(['lama', 'cow', 'lama', 'beetle', 'lama'])
        animals.duplicated(keep='last') # ${f.t("重复值中 最后一个不算重复")}
            0     True
            1    False
            2     True
            3    False
            4    False
            dtype: bool

        animals.duplicated(keep=False) # ${f.t("重复的都算重复值")}
      `)
      break
    case '重复行':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}[${f.lastExpression}['[[col]]'].duplicated(keep=False)]
      `)
      break
    case 'dropDuplicates 删除重复值 指定列':
      this.arr.push(`keep='last'`)
      if((await f.matchPinyinInSearch('指定列') || hasLocalizedOption('specifiedColumns'))) {
        this.arr.push(`subset=[${f.end}]`)
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      // language=HTML
      f.info(`
        s.drop_duplicates(keep='last') # ${f.t("保留最后一条重复值")}
        s.drop_duplicates(keep=False) # ${f.t("重复值都不保留")}
      `)
      break
    case 'reindex 重排(行/列)':
      if((await f.matchPinyinInSearch('重排行') || hasLocalizedOption('reindexRows'))) {
        this.arr.push(`[[indexes]]`)
      } else if((await f.matchPinyinInSearch('重排列') || hasLocalizedOption('reindexColumns'))) {
        this.arr.push(`columns=[${f.end}]`)
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'reindex_like 重排行列':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[modeDf]])
      `)
      break
    case 'index 倒序':
      // @i18n reverseIndex
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.reindex(${f.lastExpression}.index[::-1])
      `)
      break
    case 'dropna 删除(缺失值/空值) 指定列/所有列':
      if((await f.matchPinyinInSearch('指定列') || hasLocalizedOption('specifiedColumns'))) {
        this.arr.push(`subset=[[[cols]]]`)
      } else if((await f.matchPinyinInSearch('所有列') || hasLocalizedOption('allColumns'))) {
        this.arr.push(`how='all'`)
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'ffill 就近 填充(上一个) 缺失值 空值':
    case 'pad 填充(上一个) 缺失值 空值':
      // @i18n padMissingValues
    case 'bfill backfill 就近 填充(下一个) 缺失值 空值':
    case 'backfill 就近 填充(下一个) 缺失值 空值':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break

    case 'fillna 填充(上一个|下一个|平均值|均值|mean|指定)  缺失值|空值':
      if((await f.matchPinyinInSearch('填充上一个 上一个') || hasLocalizedOption('previous'))) {
        this.arr.push(`method='ffill'`)
      } else if((await f.matchPinyinInSearch('填充下一个 下一个') || hasLocalizedOption('next'))) {
        this.arr.push(`method='bfill'`)
      } else if(((await f.matchPinyinInSearch('填充均值 填充平均值 平均值/均值') || hasLocalizedOption('fillMean'))) || f.hasChildWord('mean')) {
        this.arr.push(`${f.lastExpression}.mean()`)
      } else if((await f.matchPinyinInSearch('填充指定 指定') || hasLocalizedOption('specified'))) {
        this.arr.push(`[[value]]`)
      }


      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'interpolate 插值 - 线性|多项式|时间|最近':

      this.method = ''
      if((await f.matchPinyinInSearch('多项式') || hasLocalizedOption('polynomial'))) {
        this.method = `method='polynomial', order=2`
      } else if((await f.matchPinyinInSearch('时间') || hasLocalizedOption('time'))) {
        this.method = `method='time'`
      } else if((await f.matchPinyinInSearch('最近') || hasLocalizedOption('nearest'))) {
        this.method = `method='nearest'`
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${this.method})
      `)
      break
    case 'replace 替换 上一个/下一个/arr/dict/正则':
      // @i18n replaceDataValues
      this.from = '[[from v|arr]]'
      this.to = ', [[to v|arr]]'
      if(await f.matchPinyinInSearch('arr')) {
        this.from = '[[[from]]]'
        this.to = ', [[[to]]]'
      } else if(await f.matchPinyinInSearch('dict')) {
        this.from = '{[[dict]]}'
        this.to = ''
      }


      if((await f.matchPinyinInSearch('正则') || hasLocalizedOption('regex'))) {
        this.from = ''
        this.to = ''

        this.arr.push(`regex=r'${f.n1}'`)
        this.arr.push(`value='${f.n2}'`)
        if(await f.matchPinyinInSearch('arr')) {
          this.arr.push(`regex=[r'${f.n1}']`)
          this.arr.push(`value='${f.n2}'`)
        } else if(await f.matchPinyinInSearch('dict')) {
          this.arr.length = 0
          this.arr.push(`regex={r'${f.n1}': '${f.n2}'}`)
        }
      }


      if((await f.matchPinyinInSearch('上一个') || hasLocalizedOption('previous'))) {
        this.to = `, method='ffill'`
      } else if((await f.matchPinyinInSearch('下一个') || hasLocalizedOption('next'))) {
        this.to = `, method='bfill'`
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${this.from}${this.to}${_.join(this.arr, ', ')})
      `)
      break

    case 'update 修改 dict/arr':
      this.to = `[[dict | arr | series | df]]`
      if(f.hasChildWord('dict')) {
        this.to = `{${f.n1}}`
      } else if(f.hasChildWord('dict')) {
        this.to = `{${f.n1}}`
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${this.to})
      `)
      f.info(`
          s = pd.Series([1, 2])
          s.update(pd.Series([4, np.nan, 6]))  # ${f.t("基于索引 na不响应")}
          # 0    4
          # 1    2

          df = pd.DataFrame({'A': [1, 2],
                             'B': [400, 500]})
          df.update({'B': [4, np.nan, 6],  # ${f.t("基于列 na不响应")}
                     'C': [7, 8, 9]})
          #    A      B
          # 0  1    4.0
          # 1  2  500.0
      `)
      break
    case 'mask 修改 满足 条件的值':
    case 'where 修改 不满足 条件的值':
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[${f.lastExpression} > 0]], [[value]])
      `)
      f.info(`
        >>> s = pd.Series(range(5))
        >>> s.where(s > 1, 10) # ${f.t("不满足条件的值")}
            0    10
            1    10
            2    2
            dtype: int64
        >>> s.mask(s > 1, 10) # ${f.t("满足条件的值")}
            0     0
            1     1
            2    10
            dtype: int64
      `)
      break
    case 'explode 扁平':
    case 'ravel 扁平':
      if(isDfLastExp) {
        this.col = `'[[col]]`
      }
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${this.col})
      `)

      f.info(`
        explode: [1,[2,3]] ➞ [1, 2, 3]

        ravel(${f.t("子元素一致")}): [1,[2,3]] ➞ [1,[2,3]]
                          [[0, 1],[2,3]] ➞ [0, 1, 2, 3]
      `)
      break
    case 'repeat 重复 分别指定':
      // @i18n repeatDataValues
      this.n = '[[n]]'
      if((await f.matchPinyinInSearch('分别指定') || hasLocalizedOption('separately'))) {
        this.n = '[[[ns]]]'
      }
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${this.n})
      `)
      f.info(`
        >>> idx = pd.Index(['a', 'b', 'c'])
            Index(['a', 'b', 'c'], dtype='object')
        >>> idx.repeat(2)
            Index(['a', 'a', 'b', 'b', 'c', 'c'], dtype='object')
        >>> idx.repeat([1, 2, 3])
            Index(['a', 'b', 'b', 'c', 'c', 'c'], dtype='object')
      `)
      break

    case 'shift 移位 移动(行/列) - 时期/频率/推断频率':
      if((await f.matchPinyinInSearch('列 移动列') || hasLocalizedOption('columns'))) {
        this.asis = `, axis=1`
      } else if((await f.matchPinyinInSearch('推断频率') || hasLocalizedOption('inferFrequency'))) {
        this.freq = `, freq='infer'`
      } else if((await f.matchPinyinInSearch('频率') || hasLocalizedOption('frequency'))) {
        this.freq = `, freq='[[(D)]]'`
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(periods=${f.n1}${this.freq}${this.asis})
      `)
      // language=HTML
      f.info(`
        >>> df = pd.DataFrame({"Col1": [10, 20, 15, 30, 45],
        ...                    "Col2": [13, 23, 18, 33, 48],
        ...                    "Col3": [17, 27, 22, 37, 52]},
        ...                   index=pd.date_range("2020-01-01", "2020-01-05"))
        >>> df
        .           Col1  Col2  Col3
        2020-01-01    10    13    17
        2020-01-02    20    23    27
        2020-01-03    15    18    22
        2020-01-04    30    33    37
        2020-01-05    45    48    52

        >>> df.shift(periods=3) # ${f.t("不指定 freq, 数据往后移动")}
        Col1  Col2  Col3
        2020-01-01   NaN   NaN   NaN
        2020-01-02   NaN   NaN   NaN
        2020-01-03   NaN   NaN   NaN
        2020-01-04  10.0  13.0  17.0
        2020-01-05  20.0  23.0  27.0

        >>> df.shift(periods=3, freq="D") # ${f.t("指定了 freq，只是索引往后移动")}
        Col1  Col2  Col3
        2020-01-04    10    13    17
        2020-01-05    20    23    27
        2020-01-06    15    18    22
        2020-01-07    30    33    37
        2020-01-08    45    48    52
      `)
      break
    case 'tzConvert 时区转换 中国 美国 英国 UTC(标准时间)':
    case 'tzLocalize 时区转换(无➞有) 中国 美国 英国 UTC(标准时间)':
    case 'tz 属性 指定时区 中国 美国 英国 UTC(标准时间)':
      this.tz = 'Asia/Shanghai'
      if((await f.matchPinyinInSearch('美国') || hasLocalizedOption('unitedStates'))) {
        this.tz = 'US/Eastern'
      } else if((await f.matchPinyinInSearch('英国') || hasLocalizedOption('unitedKingdom'))) {
        this.tz = 'Europe/London'
      }
      if(f.hasChildWord('UTC') || ((await f.matchPinyinInSearch('标准时间') || hasLocalizedOption('standardTime')))) {
        this.tz = 'UTC'
      }

      if(funName === 'tz') {
        f.inputCode(propArgStr + `
          ${funName}='${this.tz}'
      `)
        break
      }

      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}('${this.tz}')
      `)
      // language=HTML
      f.info(`
        tz_convert: ${f.t("转换带时区的时间")}
        tz_localize: ${f.t("转换不带时区的时间(无➞有)")}
      `)
      break
    case 'normalize 时间转换为午夜(00:00:00)':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break
    case 'strftime format 格式化 时间':
      // @i18n formatTime
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}('%Y-%m-%d[[( %H:%M:%S)]]')
      `)
      break
    case 'round_ 舍入 *时间/time':
    case 'floor_ 向下取整 *时间/time':
    case 'ceil_ 向上取整 *时间/time':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(freq='[[(T)]]')
      `)
      break
    case 'toPeriod  ➞(时期/周期)':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}('[[freq]]')
      `)
      // language=HTML
      f.info(`
        DateTimeArr ➞ PeriodArr
        ${f.t("时间序列 ➞ (时期/周期)")}
      `)
      break
    case 'toTimestamp ➞时间序列':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      // language=HTML
      f.info(`
        ${f.t("周期 ➞ 时间序列")}
      `)
      break

    case 'asfreq 转为频率 按频率插值 to 频率 - 填充(指定/上一个/下一个)':
      if((await f.matchPinyinInSearch('指定') || hasLocalizedOption('specified'))) {
        this.fill = `, fill_value=${f.n2}`
      } else if((await f.matchPinyinInSearch('上一个') || hasLocalizedOption('previous'))) {
        this.fill = `, method='ffill'`
      } else if((await f.matchPinyinInSearch('下一个') || hasLocalizedOption('next'))) {
        this.fill = `, method='bfill'`
      }

      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(freq='${f.n1}'${this.fill})
      `)
      f.info(`
        ${f.t("时间序列 ➞ 频率")}
      `)
      break
    case 'renameCategories 重命名分类 - arr/dict/la':
      if(f.hasChildWord('arr')) {
        this.arr.push(`[[[list]]]`)
      } else if(f.hasChildWord('la')) {
        this.arr.push(`lambda x: x${f.end}`)
      }
      if(_.isEmpty(this.arr)) {
        this.arr.push(`{[[dict]]}`)
      }

      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'addCategories 添加分类':
    case 'removeCategories 删除分类':
    case 'removeUnusedCategories 删除没用到的分类':
      this.arr.push(`[${f.end}]`)
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    // endregion
    // region transform
    case 'setIndex 设置索引列':
      // @i18n setIndexColumns
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}('${f.end}')
      `)
      break
    case 'setIndex 第一列作为索引':
      // @i18n setFirstColumnAsIndex
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${f.lastExpression}.columns[0])
      `)
      break
    case 'insert 插入列 允许重复':
      if((await f.matchPinyinInSearch('允许重复') || hasLocalizedOption('allowDuplicates'))) {
        this.allow = `, allow_duplicates=True`
      }
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[index]], '[[colName]]', [[[value]]]
          ${this.allow})
      `)
      break
    case 'melt columns into rows 散 保留索引':
      this.arr.push(`id_vars=[[[idCols]]]`)
      this.arr.push(`value_vars=[[[valueCols]]]`)
      if((await f.matchPinyinInSearch('保留索引') || hasLocalizedOption('preserveIndex'))) {
        this.arr.push(`ignore_index=False`)
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'stack 堆叠':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)

      f.info(`
        >>> df_single_level_cols
             weight height
        cat       0      1
        dog       2      3

        >>> df_single_level_cols.stack()
        cat  weight    0
             height    1
        dog  weight    2
             height    3
        dtype: int64
      `)
      break
    case 'wide_to_long 散 枚举':
      // @i18n wideToLongEnumerated
      f.setDefaultLastExpression('[[df]]')
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.${funName}(${f.lastExpression}, [[['', 'B' ${f.t("列名中的枚举名")}]]], i='[[(id) ${f.t("index列名")}]]',
                        j='[[xxx ${f.t("除枚举名剩余列名")}]]',
                        sep='[[(-)]]')
      `)
      break
    case 'wide_to_long 散 枚举 sep':
      // @i18n wideToLongEnumeratedSeparator
      f.setDefaultLastExpression('[[df]]')
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.${funName}(${f.lastExpression}, [[['', 'B' ${f.t("列名中的枚举名")}]]], i='[[(id) ${f.t("index列名")}]]',
                        j='[[xxx ${f.t("除枚举名剩余列名")}]]')
      `)
      break
    case 'wide_to_long 散 stubnames 前缀':
      // @i18n wideToLongPrefix
      f.setDefaultLastExpression('[[df]]')
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.${funName}(${f.lastExpression}, stubnames='[[${f.t("前缀")}]]', i='[(id) ${f.t("index列名")}]]', j='[[xxx ${f.t("除前缀剩余列名")}]]')
      `)
      break
    case 'wide_to_long 散 stubnames 前缀 sep':
      // @i18n wideToLongPrefixSeparator
      f.setDefaultLastExpression('[[df]]')
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.${funName}(${f.lastExpression}, stubnames='[[${f.t("前缀")}]]', i='[(id) ${f.t("index列名")}]]', j='[[xxx ${f.t("除前缀剩余列名")}]]',
                        sep='[[(_)]]', suffix=r'[[(\\w+)]]')
      `)
      break
    case 'pivot 聚':
      // @i18n pivotValues
    case 'pivotTable 聚 有重复 指定聚合':
      this.arr.push(`index=${f.n1}`)
      this.arr.push(`columns=${f.n2}`)
      this.arr.push(`values=[[col | arr]]`)
      if((await f.matchPinyinInSearch('指定聚合') || hasLocalizedOption('specifiedAggregation'))) {
        this.arr.push(`aggfunc=[[(np.sum)]]`)
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      // language=HTML
      f.info(`
        pivot() # index+columns ${f.t("一个单元格只有一条数据")}
        pivot_table() # index+columns ${f.t("一个单元格有多条数据 (默认 mean 聚合)")}
      `)
      break
    case 'pivot 聚 重塑 聚合':
      // @i18n pivotReshape
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(index=${f.n1}, columns=${f.n2}, values=[[col | arr]])[[${f.t("默认聚合为 mean")}]]
      `)
      break
    case 'unstack 聚 from level':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(level=-1)
      `)
      break
    case 'crosstab 交叉表':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.${funName}(${f.lastExpression}, [[[s2, s3]]], rownames=['[[a]]'], colnames=[[['b', 'c']]])
      `)

      f.info(`
        a = np.array(["foo", "foo", "foo", "foo", "bar", "bar",
              "bar", "bar", "foo", "foo", "foo"], dtype=object)
        b = np.array(["one", "one", "one", "two", "one", "one",
                      "one", "two", "two", "two", "one"], dtype=object)
        c = np.array(["dull", "dull", "shiny", "dull", "dull", "shiny",
                      "shiny", "dull", "shiny", "shiny", "shiny"],
                     dtype=object)
        pd.crosstab(a, [b, c], rownames=['a'], colnames=['b', 'c'])

        ↓

        b   one        two
        c   dull shiny dull shiny
        a
        bar    1     2    1     0
        foo    2     2    1     2
      `)
      break
    case '时间列 ➞ 时间行':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          df = df.melt(id_vars=['Date'])
          df = df.rename(columns={
              'variable': 'hour',
          })
          df['hour'] = df['hour'].apply(lambda x: int(x.lstrip('h')) - 1)
          df['Date'] = df.apply(
              lambda x: pd.to_datetime(x['Date'], dayfirst=True) + datetime.timedelta(hours=int(x['hour'])), axis=1)
          del df['hour']
      `)

      f.info(`
                 Date  h1  h2  h3  h4  h24
        0  14.03.2013  60  50  52  49   73
        1  14.04.2013   5   6   7   8    9

        ↓

                         Date  value
        0 2013-03-14 00:00:00     60
        1 2013-04-14 00:00:00      5
        2 2013-03-14 01:00:00     50
        3 2013-04-14 01:00:00      6
        4 2013-03-14 02:00:00     52
        5 2013-04-14 02:00:00      7
        6 2013-03-14 03:00:00     49
        7 2013-04-14 03:00:00      8
        8 2013-03-14 23:00:00     73
        9 2013-04-14 23:00:00      9
      `)
      break
    case 'fromArrays 多级索引':
    case 'fromProduct 多级索引 自由组合':
      f.inputCode(argStrTrim + `
          pd.MultiIndex.${funName}([
              [[[arr1]]],
              [[[arr2]]],
          ], names=['[[name1]]', '[[name2]]'])
      `)

      f.info(`
        pd.MultiIndex.from_arrays(
            [
                ['a', 'b', 'b'],
                ['foo', 'foo', 'bar'],
            ],
            names=['letter' 'word'],
        )
      `)
      break
    case 'fromFrame 多级索引 - df 指定names':
      this.arr.push(f.lastExpression || '[[df]]')
      if((await f.matchPinyinInSearch('指定names') || hasLocalizedOption('names'))) {
        this.arr.push(`names=[${f.end}]`)
      }
      f.inputCode(f.surplusNoLastExpression + `
          pd.MultiIndex.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'IndexSlice 索引切片 - 多级':
      this.arr.push(`[[(:) 1]], [[(:) 2]]`)
      f.inputCode(argStrTrim + `
          pd.IndexSlice[${_.join(this.arr, ', ')}]
      `)

      // language=HTML
      f.info(`
        #         foo  bar
        #  A0 B0    0    1
        #     B1    2    3
        #     B2    4    5
        #     B3    6    7
        #  A1 B0    8    9
        #     B1   10   11
        #     B2   12   13
        #     B3   14   15

        df.loc[(slice(None), slice('B0', 'B1')), :]
        df.loc[pd.IndexSlice[:, 'B0':'B2'], :] # ${f.t("同上")}

        #        foo  bar
        # A0 B0    0    1
        #    B1    2    3
        #    B2    4    5
        # A1 B0    8    9
        #    B1   10   11
        #    B2   12   13
      `)
      break
    case `astype to - ${f.types}`:
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.astype(${dtype})
      `)
      break
    case 'convert_dtypes 自动 转换为 (最/更)匹配 (最/更)合适 类型':
    case 'infer_objects 自动 推断 类型':
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      // language=HTML
      f.info(`
        ${f.t("返回新 df")}
      `)
      break
    case 'toDateTime totime new Datetime 时间序列':
      f.inputCode(argStrTrim + `
          pd.to_datetime(${f.lastExpression || '[\'[[' + f.getDateStr() + ']]\']'})
      `)

      // language=yaml
      f.info(`
        df['Date'] = pd.to_datetime(df['Date'])
      `)
      break
    case 'toNumeric ton':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.${funName}(${f.lastExpression})
      `)
      break
    case 'toNumpy':
    case 'toList':
    case 'toXarray':
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break
    case 'xs get 获取多级索引的值':
      // @i18n crossSectionTuple
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(([[idx1, idx2...]]))
      `)
      break
    case 'copy':
      f.inputCode(f.surplusNoLastExpression + `
          ${/^[a-zA-Z$_][a-zA-Z$\d_]*$/g.test(f.lastExpression) ? (f.lastExpression + '2') : 'df2'} = ${f.lastExpression}.${funName}()
      `)
      // language=HTML
      f.info(`
        deep=False ${f.t("默认True")}
      `)
      break
    case 'resetIndex 重置索引 drop':
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${f.hasChildWord('drop') ? 'drop=True' : ''})
      `)
      // language=HTML
      f.info(`
        ${f.t("返回新 df")}
      `)
      break
    case 'setAxis 修改(索引/列名) arr':
      this.arr.push(`[${f.end}]`)
      if((await f.matchPinyinInSearch('修改索引') || hasLocalizedOption('modifyIndex'))) {
        this.arr.push(`axis=0`)
      } else if((await f.matchPinyinInSearch('修改列名') || hasLocalizedOption('modifyColumnNames'))) {
        this.arr.push(`axis=1`)
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break

    case 'rename 修改列名 dict':
      // @i18n renameColumns
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(columns={
              ${f.end}
          })
      `)
      break

    case 'swaplevel 交换索引列 指定':
      this.ij = ''
      if((await f.matchPinyinInSearch('指定') || hasLocalizedOption('specified'))) {
        this.ij = `[[i]], [[j]]`
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${this.ij})
      `)
      this.hasCase = true
    case 'reorder_levels 重排索引列 交换索引列(多个)':
      // language=HTML
      f.info(`
        swaplevel ${f.t("默认交换后两个")}
        reorder_levels ${f.t("重排索引列(多个)")}
      `)
      if(this.hasCase) {
        break
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[[[1, 0] ${f.t("前两列交换")}]]])
      `)
      break
    case 'swapaxes 轴交换 行列交换':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[axis1]], [[axis2]])
      `)
      break
    case 'transpose 转置':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.T
      `)
      break
    case 'rename 修改(标签名/label) la/dict':
      // @i18n renameLabels
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${f.end})
      `)
      // language=HTML
      f.info(`
        s = pd.Series([1, 2, 3])
        s
        0    1
        1    2
        2    3
        dtype: int64

        s.rename("my_name")  # ${f.t("标量，修改 Series.name")}
        0    1
        1    2
        2    3
        Name: my_name, dtype: int64

        s.rename(lambda x: x ** 2)  # ${f.t("函数，修改标签")}
        0    1
        1    2
        4    3
        dtype: int64

        s.rename({1: 3, 2: 5})  # ${f.t("映射，修改标签")}
        0    1
        3    2
        5    3
        dtype: int64

      `)
      break
    case 'rename_axis 重命名 索引列/列行':
      this.arr.push(`${f.end}`)
      if((await f.matchPinyinInSearch('列行') || hasLocalizedOption('columnAxis'))) {
        this.arr.push(`axis=1`)
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        df = df.rename_axis('__name__')
                    num_legs  num_arms
            __name__
            dog            4         0
            cat            4         0
            monkey         2         2



        df = df.rename_axis('__name__', axis="columns")
            __name__       num_legs  num_arms
            type   name
            mammal dog            4         0
                   cat            4         0
                   monkey         2         2
      `)
      break

    case '嵌入列表 ➞ 多层索引':
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          pd.concat({ind: row.apply(lambda x: pd.Series(x))
                     for ind, row in ${f.lastExpression}.iterrows()})
      `)
      f.info(`
                         A          B
        I    [2, 4, 8, 16]  [a, b, c]
        II      [100, 200]   [jj, kk]
        III   [10, 20, 30]      [ccc]


        ↓

                 0     1     2     3     4
        I   A    2     4     8  16.0  20.0
            B    a     b     c   NaN   NaN
        II  A  100   200   NaN   NaN   NaN
            B   jj    kk   NaN   NaN   NaN
        III A   10  20.0  30.0   NaN   NaN
            B  ccc   NaN   NaN   NaN   NaN
      `)
      break
    case 'addPrefix 加前缀':
    case 'addSuffix 加后缀':
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}('[[name]]')
      `)
      f.info(`
        s.add_prefix('item_')
            item_0    1
            item_1    2
            item_2    3
            item_3    4
            dtype: int64


        df.add_prefix('col_')
                 col_A  col_B
            0       1       3
            1       2       4
            2       3       5
            3       4       6
      `)
      break
    case 'assign 分配 新增列':
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[newCol]] = lambda x: x['${f.end}'])
      `)
      break
    case 'selectDtypes 保留列 只留列 只留 - 数值|number|bool|datetime|时间':
      if((await f.matchPinyinInSearch('数值') || hasLocalizedOption('numeric'))) {
        this.arr.push(`number`)
      }
      if(f.hasChildWord('number')) {
        this.arr.push(`number`)
      }
      if(f.hasChildWord('bool')) {
        this.arr.push(`bool`)
      }
      if(f.hasChildWord('datetime')) {
        this.arr.push(`datetime`)
      }
      if((await f.matchPinyinInSearch('时间') || hasLocalizedOption('time'))) {
        this.arr.push(`datetime`)
      }


      this.arr = _.uniq(this.arr)
      if(_.isEmpty(this.arr)) {
        this.arr.push('number')
      }

      this.arr = _.map(this.arr, (v, k) => `'${v}'`)
      this.include = _.size(this.arr) === 1 ? this.arr[0] : `[${_.join(this.arr, ', ')}]`
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.select_dtypes(include=${this.include})
      `)
      break
    // endregion
    // region to one
    case 'concat 连接 纵向':
      // @i18n concatRows
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.${funName}([${f.lastExpression}, [[pd2]]])
      `)
      break
    case 'concat outer/inner 基于索引 连接列 横向':
      // @i18n concatColumns
      this.join = ''
      if(f.hasChildWord('inner')) {
        this.join = `, join='inner'`
      } else if(f.hasChildWord('outer')) {
        this.join = `, join='outer'`
      }

      f.inputCode(surplusNoLastExpression + `
          pd.${funName}([${f.lastExpression}, [[pd2]]], axis=1${this.join})
      `)
      break
    case 'join 基于索引 连接列 - 指定(level/索引列) left/right/inner/outer 重名(处理/后缀)  ↓ ':
      // @i18n joinColumnsByIndex
      this.arr.push(`[[other]]`)

      if(f.hasChildWord('level') || ((await f.matchPinyinInSearch('指定索引列 索引列') || hasLocalizedOption('indexLevels')))) {
        this.arr.push(`on=[[level]]`)
      }
      if(f.hasChildWord('left')) {
        this.arr.push(`how='left'`)
      } else if(f.hasChildWord('right')) {
        this.arr.push(`how='right'`)
      } else if(f.hasChildWord('inner')) {
        this.arr.push(`how='inner'`)
      } else if(f.hasChildWord('outer')) {
        this.arr.push(`how='outer'`)
      }
      if((await f.matchPinyinInSearch('重名处理') || hasLocalizedOption('nameHandling'))) {
        this.arr.push(`lsuffix='[[_caller]]', rsuffix='[[_other]]'`)
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'merge 合并 分别指定/列名不同 重名后缀 left/right/inner/outer/cross 交叉组合':
      // @i18n mergeFrames
      this.arr.push(`[[other]]`)
      if((await f.matchPinyinInSearch('分别指定') || hasLocalizedOption('separately'))) {
        this.arr.push(`left_on='[[lkey]]', right_on='[[rkey]]'`)
      } else {
        this.arr.push(`on='[[key]]'`)
      }

      if((await f.matchPinyinInSearch('重名后缀') || hasLocalizedOption('nameSuffixes'))) {
        this.arr.push(`suffixes=('[[_left]]', '[[_right]]')`)
      }

      this.arr.push(`how='[[inner | outer | (left) | right | cross]]'`)
      if(f.hasChildWord('left')) {
        this.arr.push(`how='left'`)
      } else if(f.hasChildWord('right')) {
        this.arr.push(`how='right'`)
      } else if(f.hasChildWord('inner')) {
        this.arr.push(`how='inner'`)
      } else if(f.hasChildWord('outer')) {
        this.arr.push(`how='outer'`)
      } else if(f.hasChildWord('cross') || ((await f.matchPinyinInSearch('交叉组合') || hasLocalizedOption('cross')))) {
        _.remove(this.arr, v => _.startsWith(v, 'on='))
        this.arr.push(`how='cross'`)
      }

      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'merge 合并 only left/right (左/右)边独有':
      // @i18n mergeExclusiveRows
      this.lr = 'left'
      if(((await f.matchPinyinInSearch('右边独有') || hasLocalizedOption('rightOnly'))) || f.hasChildWord('right')) {
        this.lr = 'right'
      }
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[df2]], how='outer', indicator=True).query('_merge=="${this.lr}_only"').drop(columns=['_merge'])
      `)
      break
    case 'merge 时间范围':
      // @i18n mergeTimeRange
      f.currentImport = 'from io import StringIO'
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          t1 = '''
                  date  value
          0 2012-08-01     82
          1 2012-08-02     20
          2 2012-08-03     94
          3 2012-10-29     58
          4 2012-10-30     73
          5 2012-11-01      1
          6 2012-10-15      2
          7 2012-09-04      3
          8 2012-09-05      4
          '''

          t2 = '''
             start_date   end_date other_value
          1  2012-08-01 2012-09-04         bar
          0  2012-09-05 2012-10-15         foo
          2  2012-10-16 2012-11-01      foobar
          '''

          df1 = pd.read_csv(io.StringIO(t1), header=0, index_col=0, sep='\\s+', parse_dates=['date'],
                            dtype={0: 'int32'})
          df2 = pd.read_csv(io.StringIO(t2), header=0, index_col=0, sep='\\s+', parse_dates=['start_date', 'end_date'],
                            dtype={0: 'int32'})

          date_idx = pd.DatetimeIndex(df1['date'])
          start_date_idx = pd.DatetimeIndex(df2['start_date'])
          end_date_idx = pd.DatetimeIndex(df2['end_date']) + pd.DateOffset(days=1)

          start_idx = start_date_idx.searchsorted(date_idx, side='right') - 1
          end_idx = end_date_idx.searchsorted(date_idx, side='right')
          df1['idx'] = np.where(start_idx == end_idx, end_idx, np.nan)

          result = pd.merge(df1, df2, left_on=['idx'], right_index=True)
          result = result.reindex(columns=['idx', 'date', 'value', 'other_value'])
      `)

      if(!((await f.matchPinyinInSearch('时间范围') || hasLocalizedOption('range')))) {
        break
      }
      // language=yaml
      f.info(`
        .  idx       date  value other_value
        0  0.0 2012-08-01     82         foo
        1  0.0 2012-08-02     20         foo
        2  0.0 2012-08-03     94         foo
        7  0.0 2012-09-04      3         foo
        3  2.0 2012-10-29     58      foobar
        4  2.0 2012-10-30     73      foobar
        5  2.0 2012-11-01      1      foobar
        6  1.0 2012-10-15      2         bar
        8  1.0 2012-09-05      4         bar
      `)
      break
    case 'mergeAsof 相似合并':
      // @i18n mergeNearestKeys
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.${funName}([[left]], [[right]], on='[col]]', direction='[[(backward) | forward | nearest]]')
      `)
      break
    case 'mergeAsof 相似合并 时间':
      // @i18n mergeNearestTimes
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.merge_asof(
              [[trades]], [[quotes]], on='[[time]]', by='[[ticker]]', tolerance=pd.Timedelta('[[2ms]]')
          )
      `)
      break
    case 'align 排列 补齐 行/列/行列 inner/left/right/outer':
      this.arr.push(`[[other]]`)
      if(f.hasChildWord('inner')) {
        this.arr.push(`join='inner'`)
      } else if(f.hasChildWord('left')) {
        this.arr.push(`join='left'`)
      } else if(f.hasChildWord('right')) {
        this.arr.push(`join='right'`)
      } else if(f.hasChildWord('outer')) {
        this.arr.push(`join='outer'`)
      }
      if((await f.matchPinyinInSearch('行') || hasLocalizedOption('rows'))) {
        this.arr.push(`axis=0`)
      } else if((await f.matchPinyinInSearch('列') || hasLocalizedOption('columns'))) {
        this.arr.push(`axis=1`)
      } else if((await f.matchPinyinInSearch('行列') || hasLocalizedOption('bothAxes'))) {
        this.arr.push(`axis=None`)
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${_.isEmpty(_.trim(surplusNoLastExpression)) ? 'left_df, right_df = ' : ''}${f.lastExpression}.align(
              ${_.join(this.arr, ', ')})
      `)
      break
    // endregion
    // region find
    case 'loc 访问':
    case 'iloc 访问 - 通过数值索引':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}[${f.end}]
      `)
      break
    case 'head 前n行':
    case 'tail 后n行':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[n]])
      `)
      // language=HTML
      f.info(`
        df.head(3) # ${f.t("前面3行")}
        df.head(-3) # ${f.t("除后面3行")}
      `)
      break
    case 'nlargest 最大的几个 - 保留(first/last/all) series':
    case 'nsmallest 最小的几个 - 保留(first/last/all) series':
      this.arr.push(`[[n]]`)
      if(!f.hasChildWord('series')) {
        this.arr.push(`'[[col]]'`)
      }
      if((await f.matchPinyinInSearch('保留all') || hasLocalizedOption('keepAll'))) {
        this.arr.push(`keep='all'`)
      } else if((await f.matchPinyinInSearch('保留first') || hasLocalizedOption('keepFirst'))) {
        this.arr.push(`keep='first'`)
      } else if((await f.matchPinyinInSearch('保留last') || hasLocalizedOption('keepLast'))) {
        this.arr.push(`keep='last'`)
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'take 拿/取 - 行/列 from indexes':
      this.arr.push(`[[[indexes]]]`)
      if((await f.matchPinyinInSearch('列') || hasLocalizedOption('columns'))) {
        this.arr.push(`axis=1`)
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'sortValues 值排序/排序 - 倒序 原地 la series/df/指定列':
      if(f.hasChildWord('df') || ((await f.matchPinyinInSearch('指定-列') || hasLocalizedOption('specifiedColumns')))) {
        this.arr.push(`'[[colName | arr]]'`)
      }

      if((await f.matchPinyinInSearch('倒序') || hasLocalizedOption('descending'))) {
        this.arr.push(`ascending=False`)
      }
      if((await f.matchPinyinInSearch('原地') || hasLocalizedOption('inplace'))) {
        this.arr.push(`inplace=True`)
      }
      if(f.hasChildWord('la')) {
        this.arr.push(`key=lambda x:${f.end}`)
      }

      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'sortIndex 索引排序 - 倒序 原地 la 指定':
      this.ascending = ''
      if((await f.matchPinyinInSearch('倒序') || hasLocalizedOption('descending'))) {
        this.ascending = 'ascending=False'
      }
      this.inplace = ''
      if((await f.matchPinyinInSearch('原地') || hasLocalizedOption('inplace'))) {
        this.inplace = `inplace=True`
      }
      this.la = ''
      if(f.hasChildWord('la')) {
        this.la = `key=lambda x:${f.end}`
      }
      this.level = ''
      if(f.hasChildWord('指定')) {
        this.level = `level=1`
      }

      this.arr = [this.ascending, this.inplace, this.la, this.level]
      this.arr = _.compact(this.arr)

      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'items':
    case 'keys':
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break
    case 'for forRow':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          for row in ${f.lastExpression}.itertuples():
              ${f.end}
      `)
      this.hasCase = true
    case 'forIndex':
      if(!this.hasCase) {
        // language=Python
        f.inputCode(surplusNoLastExpression + `
            for row in ${f.lastExpression}.iterrows():
                ${f.end}
        `)
      }
      this.hasCase = true
    case 'forColumns':
      if(!this.hasCase) {
        // language=Python
        f.inputCode(surplusNoLastExpression + `
            for row in ${f.lastExpression}.iteritems():
                ${f.end}
        `)
      }
      this.hasCase = true
      // language=HTML
      f.info(`
        itertuples: [(col: value))] ${f.t("速度快")}
        iterrows: [index: Series(col: value)]
        iteritems: [col: Series(index: value)]
      `)
      break
    case 'forkv':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          for i, v in ${f.lastExpression}.items():
              ${f.end}
      `)
      break
    case 'fork':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          for k in ${f.lastExpression}.keys():
              ${f.end}
      `)
      break
    case 'get 获取标签(label)':
      // @i18n getLabels
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[[label]]])
      `)
      break
    case 'get 获取列':
      // @i18n getColumns
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[[cols]]])
      `)
      break
    case 'filter 过滤(行/列) 正则/指定(arr)':
      this.reg = ''
      if((await f.matchPinyinInSearch('正则') || hasLocalizedOption('regex'))) {
        this.arr.push(`regex='${f.end}'`)
      } else {
        this.arr.push(`items=[${f.end}]`)
      }

      if((await f.matchPinyinInSearch('过滤行') || hasLocalizedOption('filterRows'))) {
        this.arr.push(`axis=0`)
      } else if((await f.matchPinyinInSearch('过滤列') || hasLocalizedOption('filterColumns'))) {
        this.arr.push(`axis=1`)
      }

      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'query 查询':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}("[[a<b]]")
      `)
      break
    case 'lookup 查找值':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.lookup([[df2.xxx, ...]])
      `)
      // region info
      f.info(`
          text = """
                        AAPL    GOOG     IBM    XOM
          2011-01-10  339.44  614.21  142.78  71.57
          2011-01-13  342.64  616.69  143.92  73.08
          2011-01-26  340.82  616.50  155.74  75.89
          2011-02-02  341.29  612.00  157.93  79.46
          2011-02-10  351.42  616.44  159.32  79.68
          2011-03-03  356.40  609.56  158.73  82.19
          2011-05-03  345.14  533.89  167.84  82.00
          2011-06-03  340.42  523.08  160.97  78.19
          2011-06-10  323.03  509.51  159.14  76.84
          2011-08-01  393.26  606.77  176.28  76.67
          2011-12-20  392.46  630.37  184.14  79.97
          """

          prices = pd.read_csv(io.StringIO(text), header=0, index_col=0, sep='\\s+', parse_dates=True)

          text = """
                     direction  size ticker
          2011-01-10       Buy  1500   AAPL
          2011-01-13      Sell  1500   AAPL
          2011-01-13       Buy  4000    IBM
          2011-01-26       Buy  1000   GOOG
          2011-02-02      Sell  4000    XOM
          2011-02-10       Buy  4000    XOM
          2011-03-03      Sell  1000   GOOG
          2011-03-03      Sell  2200    IBM
          2011-06-03      Sell  3300    IBM
          2011-05-03       Buy  1500    IBM
          2011-06-10       Buy  1200   AAPL
          2011-08-01       Buy    55   GOOG
          2011-08-01      Sell    55   GOOG
          2011-12-20      Sell  1200   AAPL
          """

          orders = pd.read_csv(io.StringIO(text), header=0, index_col=0, sep='\\s+', parse_dates=True)

          orders['prices'] = prices.lookup(orders.index, orders.ticker)  # ★★★

          '''
                     direction  size ticker  prices
          2011-01-10       Buy  1500   AAPL  339.44
          2011-01-13      Sell  1500   AAPL  342.64
          2011-01-13       Buy  4000    IBM  143.92
          2011-01-26       Buy  1000   GOOG  616.50
          2011-02-02      Sell  4000    XOM   79.46
          2011-02-10       Buy  4000    XOM   79.68
          2011-03-03      Sell  1000   GOOG  609.56
          2011-03-03      Sell  2200    IBM  158.73
          2011-06-03      Sell  3300    IBM  160.97
          2011-05-03       Buy  1500    IBM  167.84
          2011-06-10       Buy  1200   AAPL  323.03
          2011-08-01       Buy    55   GOOG  606.77
          2011-08-01      Sell    55   GOOG  606.77
          2011-12-20      Sell  1200   AAPL  392.46
          '''
      `)
      // endregion

      break

    case 'searchsorted (查找/查询)(排位/排序/位置) 靠(左/右)':
      this.side = ''
      if((await f.matchPinyinInSearch('靠右 右') || hasLocalizedOption('right'))) {
        this.side = `, side='right'}`
      }
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[v | timeStr]]${this.side})
      `)
      break
    case 'view 视图(新类型 同字节数)':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[dtype]])
      `)
      break
    case 'asof 获取指定位置之前的有效值(大概位置)':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[where]])
      `)
      break
    case 'getIndexer 获取(索引/位置) - 批量/多个':
    case 'getIndexerFor 获取(索引/位置) -  批量/多个 允许重复':
    case 'getIndexerNonUnique 获取(索引/位置) - 批量/多个 允许重复 未匹配':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[[values]]])
      `)

      f.info(`
        getIndexer ${f.t("索引不唯一 报错")}

        getIndexerFor ${f.t("索引不唯一 不报错")}
        getIndexerNonUnique ${f.t("索引不唯一 不报错")}
        getLoc ${f.t("获取单个元素位置")}


        i = pd.Index(['c', 'a', 'b'])
        i.get_indexer(['a', 'b', 'x']) # ➞ [ 1,  2, -1]

        i = pd.Index(['a', 'a', 'b'])
        i.get_indexer_for(['a', 'x']) # ➞ [ 0,  1, -1]
        i.get_indexer_non_unique(['a', 'x']) # ➞ ([ 0,  1, -1], [1]) ${f.t("后一个为未匹配索引")}
      `)
      break
    case 'getLoc 获取(索引/位置) - 单个':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[value]])
      `)

      f.info(`
        unique_index = pd.Index(list('abc'))
        unique_index.get_loc("b") # ➞ [0 2]

        monotonic_index = pd.Index(list('abbc'))
        monotonic_index.get_loc("b") # ➞ slice(1, 3, None)

        non_monotonic_index = pd.Index(list('abcb'))
        non_monotonic_index.get_loc("b") # ➞ [False  True False  True]
      `)
      break
    case 'sliceIndexer 获取索引切片':
      this.arr.push(`start=${f.n1}`)
      this.arr.push(`end=${f.n2}`)
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'getLevelValues 获取索引列的值':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[(0)]])
      `)
      break
    case 'firstValidIndex 第一个有效值索引':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break
    case 'lastValidIndex 最后一个有效值索引':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break
    case 'atTime 选择一天中特定时间的值 特定时间':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}('[[(18:00)]]')
      `)
      break
    case 'between_time 选择一天中特定时间段的值 特定 时间段(内/外)':
      this.times = `'[[(09:00) ${f.t("小")}]]', '[[(18:00) ${f.t("大")}]]'`
      if((await f.matchPinyinInSearch('外 时间段外') || hasLocalizedOption('outside'))) {
        this.times = `'[[(18:00) ${f.t("大")}]]', '[[(09:00) ${f.t("小")}]]'`
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${this.times})
      `)
      // language=HTML
      f.info(`
        ts.between_time('0:15', '0:45') # ${f.t("时间段内")}
        ts.between_time('0:45', '0:15') # ${f.t("时间段外")}
      `)
      break
    case '过滤 - 工作日 不含周末':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}[${f.lastExpression}.weekday < 5]
      `)
      break
    case 'xs 横截面 获取指定索引 多个索引':
      // @i18n crossSectionIndexes
      this.names = `'[[indexName]]'`
      if((await f.matchPinyinInSearch('多个 多个索引') || hasLocalizedOption('multiple'))) {
        this.names = `([[indexNames]])`
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${this.names})
      `)
      break
    // endregion
    // region group
    case 'rolling window 滚动':
      // @i18n rollingWindow
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[windowSize]], min_periods=1)
      `)
      break
    case 'rolling window 滚动 窗口前移':
      // @i18n rollingForwardWindow
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(pd.api.indexers.FixedForwardWindowIndexer(window_size=[[windowSize]]),
                                         min_periods=1)
      `)
      break
    case 'rolling time 滚动 时间':
      // @i18n rollingTimeWindow
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}('[[2D]]', min_periods=1)${f.end}
      `)
      break
    case 'expanding window 窗口 扩大':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(1)
      `)
    case 'groupby 分组 - 列/索引列 col/level series(fun/la/arr/level)':
      // @i18n groupByColumns
    case 'groupby sum 分组求和':
      // @i18n groupBySum
    case 'groupby min 分组最小':
      // @i18n groupByMinimum
    case 'groupby max 分组最大':
      // @i18n groupByMaximum
    case 'groupby count 分组计数':
      // @i18n groupByCount
    case 'groupby median 分组中值':
      // @i18n groupByMedian
    case 'groupby var 分组方差':
      // @i18n groupByVariance
    case 'groupby std 分组标准差':
      // @i18n groupByStandardDeviation
    case 'groupby mean avg 分组平均':
      // @i18n groupByMean
    case 'groupby quantile 等分 分位数':
      // @i18n groupByQuantile
      this.arr.push(`'[[col | colArr]]'`)
      if(((await f.matchPinyinInSearch('索引列') || hasLocalizedOption('indexLevels'))) || f.hasChildWord('level)')) {
        this.arr.length = 0
        this.arr.push(`level=[[(0) levelName]]`)
      } else if(f.hasChildWord('fun', 'la')) {
        this.arr.length = 0
        this.arr.push(`lambda i: i${f.n1}`)
      } else if(f.hasChildWord('arr')) {
        this.arr.length = 0
        this.arr.push(`[[arr [1, 1, 2, 2]]]`)
      } else if(f.hasChildWord('series')) {
        this.arr.length = 0
        this.arr.push(`[[la | arr | level]]`)
      }


      if(/[\u4e00-\u9fa5]/g.test(this.funName2)) {
        this.funName2 = ''
      } else {
        this.statisticsCols = `['[[statisticsCols]]']`
        if(this.funName2 === 'quantile') {
          this.funName2 = `.${this.funName2}([[float|arr ([0.25, 0.5, 0.75])]])`
        } else {
          this.funName2 = `.${this.funName2}()`
        }
      }
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})${this.statisticsCols}${this.funName2}
      `)
      break
    case 'argsort 排序索引':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      // language=HTML
      f.info(`
        i = pd.Index([9, 7, 8])
        order = i.argsort() # ➞ [1, 2, 0]
        i[order] # ➞ [7, 8, 9]

        [9, 7, 8] ${f.t("原")}
        [1, 2, 0] ${f.t("排序索引")}
        [7, 8, 9] ${f.t("排序后")}
      `)
      break
    case 'argmin 最小值-索引':
    case 'argmax 最大值-索引':
    case 'idxmin 最小值-索引 min index - 行/列':
    case 'idxmax 最大值-索引 max index - 行/列':
      if((await f.matchPinyinInSearch('列') || hasLocalizedOption('columns'))) {
        this.axis = `axis=1`
      }

      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${this.axis})
      `)
      // language=HTML
      f.info(`
        idxmax() # ${f.t("返回索引(可能为字符串)")}
        argmax() # ${f.t("返回索引(数值)")}
      `)
      break
    case 'groupby 分组 最小行/最大行 - min/max':
      // @i18n groupByExtremeRows
      if(f.hasChildWord('min') || ((await f.matchPinyinInSearch('最小行') || hasLocalizedOption('minimumRow')))) {
        this.funName2 = 'min'
      } else if(f.hasChildWord('max') || ((await f.matchPinyinInSearch('最大行') || hasLocalizedOption('maximumRow')))) {
        this.funName2 = 'max'
      }
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.loc[${f.lastExpression}.${funName}('[[groupCol | arr]]')['[[statisticsCols]]'].idx${this.funName2}()]
      `)
      break
    case 'groupby apply - la/fun':
      // @i18n groupByApply
      this.arr.push(`lambda s: s${f.end}`)
      // language=Python
      this.funDefine = `
          def fn(${this.el}):
              return ${this.el}${f.end}
      `
      if(f.hasChildWord('la')) {
        this.funDefine = ''
      } else if(f.hasChildWord('fun')) {
        this.arr.length = 0
        this.arr.push(`fn`)
      }

      // language=Python
      f.inputCode(surplusNoLastExpression + this.funDefine + `
          ${f.lastExpression}.${funName}('[[groupCol | arr]]').${this.funName2}(${_.join(this.arr, ', ')})
      `)
      break
    case 'groupby first *分组 - 第一个':
      // @i18n groupByFirst
    case 'groupby last *分组 - 最后一个':
      // @i18n groupByLast
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}('[[groupCol | arr]]').${this.funName2}()
      `)
      break
    case 'nth groupby 分组 每个分组获取第n个值 - int/arr/slice':
      this.arr.push(`[[n 1/-1]]`)
      if(f.hasChildWord('arr')) {
        this.arr.push(`[[[arr]]]`)
      } else if(f.hasChildWord('slice')) {
        this.arr.push(`slice(${f.n1}, ${f.n2})`)
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'ngroup 分组编号':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
           A ➞ code
        0  a       0
        1  b       1
        2  b       1
        3  a       0
      `)
      break
    case 'ohlc 分组 开高低关':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break

    case 'getGroup 获取指定分组':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}('[[name]]')
      `)
      break
    case 'getDummies 特征提取':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.${funName}(${f.lastExpression})
      `)
      break

    case 'groupHander 分组处理 - 权重':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          def groupHander(df):
              df${f.n1}
              return pd.Series([${f.n2}],
                               index=[${f.end}])


          ${f.lastExpression}.groupby('[[groupCol | arr]]').apply(groupHander)
      `)

      f.info(`
              animal size  weight  adult
            0    cat    S       8  False
            1    dog    S      10  False
            2    cat    M      11  False
            3   fish    M       1  False
            4    dog    M      20  False
            5    cat    L      12   True
            6    cat    L      12   True
        ↓ -----------------------------------
                   size   weight  adult
            animal
            cat       L  12.4375   True
            dog       L  20.0000   True
            fish      L   1.2500   True
      `)
      f.info(`
          df = pd.DataFrame({'animal': 'cat dog cat fish dog cat cat'.split(),
                             'size': list('SSMMMLL'),
                             'weight': [8, 10, 11, 1, 20, 12, 12],
                             'adult': [False] * 5 + [True] * 2})


          def groupHander(x):
              avg_weight = sum(x[x['size'] == 'S'].weight * 1.5)
              avg_weight += sum(x[x['size'] == 'M'].weight * 1.25)
              avg_weight += sum(x[x['size'] == 'L'].weight)
              avg_weight /= len(x)
              return pd.Series(['L', avg_weight, True],
                               index=['size', 'weight', 'adult'])


          df.groupby('animal').apply(groupHander)
      `)
      break


    case 'groupSort 聚合排序':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          groups = ${f.lastExpression}.groupby('[[groupCol | arr]]')
          agg_sort_order = groups[['[[statisticsCols]]']].transform(sum).sort_values(by='[[statisticsCols]]')
          sorted_df = df.loc[agg_sort_order.index]
      `)
      break
    case 'sample 抽样 数量 比例 乱序 重复 权重':
      // @i18n sampleRows
      this.num = '[[n]]'
      if((await f.matchPinyinInSearch('比例') || hasLocalizedOption('proportion'))) {
        this.num = `frac=0.${f.end}`
        if((await f.matchPinyinInSearch('重复') || hasLocalizedOption('duplicates'))) {
          this.num = `frac=${f.end}`
        }
      }

      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${this.num}${((await f.matchPinyinInSearch('乱序') || hasLocalizedOption('randomOrder'))) ? ', random_state=1' : ''}${((await f.matchPinyinInSearch('重复') || hasLocalizedOption('duplicates'))) ? ', replace=True' : ''}${((await f.matchPinyinInSearch('权重') || hasLocalizedOption('weights'))) ? ', weights=\'[[col]]\'' : ''})
      `)
      break
    case 'sample 洗牌':
      // @i18n shuffleRows
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(frac=1.0, random_state=np.random.randint(99))
      `)
      break
    case 'resample 重采样 频率 sum/mean/min/max/la 指定(列/索引列) 起源(start|end)':
      this.stat = '[[(.asfreq())]]'
      if(f.hasChildWord('sum')) {
        this.stat = '.sum()'
      } else if(f.hasChildWord('min')) {
        this.stat = '.min()'
      } else if(f.hasChildWord('max')) {
        this.stat = '.max()'
      } else if(f.hasChildWord('mean')) {
        this.stat = '.mean()'
      } else if(f.hasChildWord('la')) {
        this.stat = '.apply(lambda arr: [[np.sum(arr)]])'
      }

      if((await f.matchPinyinInSearch('指定列') || hasLocalizedOption('specifiedColumns'))) {
        this.on = `, on='[[timeCol]]'`
        if(_.includes(this.stat, 'asfreq')) {
          this.stat = '.mean()'
        }
      } else if((await f.matchPinyinInSearch('指定索引列') || hasLocalizedOption('specifiedIndexLevels'))) {
        this.on = `, level=0${f.end}`
        if(_.includes(this.stat, 'asfreq')) {
          this.stat = '.mean()'
        }
      }


      if(f.hasChildWord('start')) {
        this.origin = `, origin='satrt'`
      } else if('end') {
        this.origin = `, origin='end'`
      } else if((await f.matchPinyinInSearch('起源') || hasLocalizedOption('origin'))) {
        this.origin = `, origin='[[start|end]]'`
      }
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}("[[5min]]"${this.on}${this.origin})${this.stat}
      `)
      f.info(`
          s.resample(Q, convention=end).asfreq()  # ${f.t("样本量 > 数据量, 值分配给后面的行")}

          # ${f.t("事件聚合")}
          ts = pd.Series(data=range(10), index=pd.date_range(start="2014-10-07", periods=10, freq='2min'))


          def MyCust(x):
              if len(x) > 2:
                  return x[1] * 1.234
              return pd.NaT


          ts.resample("5min").apply({'Mean': np.mean, 'Max': np.max, 'Custom': MyCust})
      `)
      break

    case 'nearest 最近值填充 *重采样':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break
    case 'groupby 分组 年|月 年份|月份':
      // @i18n groupByYearOrMonth
      if((await f.matchPinyinInSearch('年') || hasLocalizedOption('year'))) {
        this.arr.push(`year`)
      } else if((await f.matchPinyinInSearch('月') || hasLocalizedOption('month'))) {
        this.arr.push(`year*100+x.month`)
      }
      if((await f.matchPinyinInSearch('年份') || hasLocalizedOption('yearNumber'))) {
        this.arr.push(`year`)
      } else if((await f.matchPinyinInSearch('月份') || hasLocalizedOption('monthNumber'))) {
        this.arr.push(`year*100+x.month`)
      }

      this.arr = _.uniq(this.arr)

      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.groupby(${f.lastExpression}['[[col]]'].apply(lambda x: x.${this.arr[0]}))
      `)
      break
    case 'groupTime 时间/时间频率 分组- 指定列':
      if((await f.matchPinyinInSearch('指定列') || hasLocalizedOption('specifiedColumns'))) {
        this.arr.push(`key='[[col]]'`)
      }
      this.arr.push(`freq='${f.end}'`)
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.groupby(pd.Grouper(${_.join(this.arr, ', ')}))
      `)
      break
    case 'groupCount 分组计数':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.groupby('[[groupCol | arr]']).transform(len)
      `)
      break
    case 'groupShift 分组偏移':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}['newCol'] = ${f.lastExpression}.groupby(level=0)['[[groupCol | arr]'].shift(1)
      `)
      // language=yaml
      f.info(`
        ${f.t("取同分组上一条的值:")}
          .                 beyer  beyer_shifted
          Last Gunfighter      99            NaN
          Last Gunfighter     102           99.0
          Last Gunfighter     103          102.0
          Paynter             103            NaN
          Paynter              88          103.0
          Paynter             100           88.0
      `)
      break


    case 'groupNan 严格缺失值':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          grouped = df.groupby(pd.Grouper(level='Date', freq='Q'))
          df2 = grouped.sum()
          mask = (grouped['Value'].count() != 3).values
          df2.loc[mask, 'Value'] = np.nan
      `)

      f.info(`
                    Value
        Date
        2014-02-01  529.1
        2014-03-01   67.1
        2014-04-01    NaN
        2014-05-01  146.8
        2014-06-01  469.7
        2014-07-01   82.9
        2014-08-01  636.9
        2014-09-01  520.9
        2014-10-01  217.4
        2014-11-01  776.6
        2014-12-01   18.4
        2015-01-01  376.7
        2015-02-01  266.5
        2015-03-01    NaN
        2015-04-01  144.1
        2015-05-01  385.0
        2015-06-01  527.1
        2015-07-01  748.5
        2015-08-01  518.2


        ↓


                     Value
        Date
        2014-03-31     NaN
        2014-06-30     NaN
        2014-09-30  1240.7
        2014-12-31  1012.4
        2015-03-31     NaN
        2015-06-30  1056.2
        2015-09-30     NaN
      `)
      break


    case 'groupChange (变化/变动)分组 - 累加':
      this.agg = 'groups'
      if((await f.matchPinyinInSearch('累加') || hasLocalizedOption('accumulate'))) {
        this.agg = 'cumsum()'
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.A.groupby((${f.lastExpression}.A != ${f.lastExpression}.A.shift()).cumsum()).${this.agg}
      `)
      f.info(`
        ${f.t("以值变化的地方分组")}
      `)
      break
    case 'groupby (多/嵌套)分组':
      // @i18n groupByNested
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.groupby([pd.Grouper(freq='D', level='Time'),
                                       pd.Grouper(level='Group')])['Value'].mean()
      `)
      break
    case 'cumcount 累积计数 *分组':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break


    case 'groupSale 销售统计':
      f.inputCode(`
          from pandas import concat


          def handler(grouped):
              se = grouped.set_index('Date')['Sale'].sort_index()
              return concat(
                  {
                      'MeanToDate': se.expanding().mean(),  # cumulative mean
                      'MaxToDate': se.expanding().max(),  # cumulative max
                      'SaleCount': se.expanding().count(),  # cumulative count
                      'Sale': se,  # simple copy
                      'PrevSale': se.shift(1)  # previous sale
                  },
                  axis=1
              )


          ###########################
          from datetime import datetime

          df = pd.DataFrame({'Basket': [88, 88, 88, 123, 477, 477, 566],
                             'Sale': [15, 30, 16, 90, 77, 57, 90],
                             'Date': [datetime.strptime(ds, '%d/%m/%Y')
                                      for ds in ['3/01/2012', '11/02/2012', '16/08/2012', '18/06/2012',
                                                 '19/08/2012', '11/12/2012', '6/07/2012']]})
          #########
          new_df = df.groupby('Basket').apply(handler).reset_index()
      `)

      // language=yaml
      f.info(`
        .  Basket       Date  MeanToDate  MaxToDate  SaleCount  Sale  PrevSale
        0      88 2012-01-03   15.000000       15.0        1.0    15       NaN
        1      88 2012-02-11   22.500000       30.0        2.0    30      15.0
        2      88 2012-08-16   20.333333       30.0        3.0    16      30.0
        3     123 2012-06-18   90.000000       90.0        1.0    90       NaN
        4     477 2012-08-19   77.000000       77.0        1.0    77       NaN
        5     477 2012-12-11   67.000000       77.0        2.0    57      77.0
        6     566 2012-07-06   90.000000       90.0        1.0    90       NaN
      `)
      break
    case 'groupRolling 滚动映射统计 参照另一个滚动':
      f.currentImport = 'from io import StringIO'
      f.inputCode(`
          import io

          text = """
             RollBasis  ToRoll
          0          1       1
          1          1       4
          2          1      -5
          3          2       2
          4          3      -4
          5          5      -2
          6          8       0
          7         10     -13
          8         12      -2
          9         13      -5
          """
          df = read_csv(io.StringIO(text), header=0, index_col=0, sep='\\s+')


          def fn(x):
              ser = df.ToRoll[(df.RollBasis >= x) & (df.RollBasis < x + 5)]
              return ser.sum()


          # RollBasis in rolling ➞ sum(ToRoll)
          # group1: RollBasis in [1, 2, 3, 4, 5] ➞ index in [0, 1, 2, 3, 4, 5] ➞ -4
          # group2: RollBasis in [2, 3, 4, 5, 6] ➞ index in [3, 4, 5] ➞ -4
          # group3: RollBasis in [3, 4, 5, 6, 7] ➞ index in [4, 5] ➞ -6
          # group2: RollBasis in [4, 5, 6, 7, 8] ➞ index in [5, 6] ➞ -2
          df['Rolled'] = df.RollBasis.apply(fn)
      `)

      // language=yaml
      f.info(`
        .  RollBasis  ToRoll  Rolled
        0          1       1      -4
        1          1       4      -4
        2          1      -5      -4
        3          2       2      -4
        4          3      -4      -6
        5          5      -2      -2
        6          8       0     -15
        7         10     -13     -20
        8         12      -2      -7
        9         13      -5      -5
      `)
      break

    case '分割':
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          list(zip(*${f.lastExpression}.groupby((1 * (df['[[col]]'] == '${f.end}')).cumsum()
                                                .rolling(window=3, min_periods=1).median())))[-1]
      `)
      break
    case '透视表':
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          pd.pivot_table(${f.lastExpression}, values=['[[vCol]]'], index=['[[iCol]]'],
                         columns=['[[cols]]'], aggfunc=np.sum, margins=True)
      `)
      break

    case '频率表 透视表':
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.groupby('[[groupCol]]').agg({'[[${f.t("df 的列名 colName")}]]': lambda x: x)
      `)
      // language=Python
      f.info(`
          df.groupby('ExamYear').agg({'Participated': lambda x: x.value_counts()['yes'],
                                      'Passed': lambda x: sum(x == 'yes'),
                                      'Employed': lambda x: sum(x),
                                      'Grade': lambda x: sum(x) / len(x)})
      `)
      break
    case '按年月 透视表':
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          pd.pivot_table(${f.lastExpression}, index=df.index.month, columns=df.index.year,
                         values='value', aggfunc='sum')
      `)
      // language=yaml
      f.info(`
        ${f.translateCmd(commandSourceFile, child, f.locale)} ${f.t("前提: 索引为 Timestamp")}
      `)
      break

    // endregion
    // region date time
    case 'DatetimeIndex new 时间索引':
      if(!f.lastExpression) {
        f.lastExpression = `['[[${f.getDateStr()}]]']`
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.DatetimeIndex(${f.lastExpression})
      `)
      break
    case 'indexerAtTime (特定/指定)时间 索引':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}('[[18:00]]')
      `)
      // language=HTML
      f.info(`
        s.index.indexer_at_time('18:00') # ➞ [1, 2]
      `)
      break
    case 'indexerBetweenTime 时间段 - df/series/index/索引':
      if(f.hasChildWord('df') || f.hasChildWord('series')) {
        this.isForIndex = false
      } else if(f.hasChildWord('index') || ((await f.matchPinyinInSearch('索引') || hasLocalizedOption('index')))) {
        this.isForIndex = true
      }

      if(this.isForIndex) {
        // language=Python
        f.inputCode(surplusNoLastExpression + `
            ${f.lastExpression}.${funName}('[[09:00]]', '[[18:00]]')
        `)
      } else {
        f.inputCode(surplusNoLastExpression + `
            ${f.lastExpression}.loc[${f.lastExpression}.index[${f.lastExpression}.index.indexer_between_time('[[09:00]]', '[[18:00]]')]]
        `)
      }


      // language=HTML
      f.info(`
        s.index.indexer_between_time('09:00', '18:00') # ➞ [1, 2]
      `)
      break
    case 'infer_freq getFreq 推断频率 推断周期':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.${funName}(${f.lastExpression || '[[idx]]'})
      `)
      // language=HTML
      f.info(`
        pd.infer_freq(idx)
      `)
      break
    case 'year 年 - df/series/index/dt':
    case 'month 月 - df/series/index/dt':
    case 'day 日 - df/series/index/dt':
    case 'hour 时 - df/series/index/dt':
    case 'minute 分 - df/series/index/dt':
    case 'second 秒 - df/series/index/dt':
    case 'isYearStart 年初 - df/series/index/dt':
    case 'isYearEnd 年末 - df/series/index/dt':
    case 'isMonthStart 月初 - df/series/index/dt':
    case 'isMonthEnd 月末 - df/series/index/dt':
    case 'isLeapYear 闰年 - df/series/index/dt':
      if(!f.lastExpression) {
        f.lastExpression = f.n1
      }

      this.dt = '.dt'
      if(f.hasChildWord('index') || f.hasChildWord('dt')) {
        this.dt = ''
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}${this.dt}.${funName}
      `)
      break
    case '下个月一号':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${lastExpression} + pd.offsets.MonthBegin()
      `)
      break
    case 'first 前n天':
    case 'last 后n天':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${lastExpression}.${funName}('[[3D]]')
      `)
      break
    case 'week day':
      // language=Python
      f.inputCode(argStrTrim + `
          .dt.isocalendar()
      `)
      f.info(`
        ser.dt.isocalendar()

        idx.to_series().dt.isocalendar()
                    year  week  day
        2019-12-29  2019    52    7
        2019-12-30  2020     1    1
        2019-12-31  2020     1    2
        2020-01-01  2020     1    3
      `)
      break
    case 'replace 替换 *时间 - *year/day/hour/minute/second/microsecond':
      // @i18n replaceTimeFields
      if(f.hasChildWord('year')) {
        this.arr.push(`year=[[year]]`)
      }
      if(f.hasChildWord('month')) {
        this.arr.push(`month=[[month]]`)
      }
      if(f.hasChildWord('day')) {
        this.arr.push(`day=[[day]]`)
      }
      if(f.hasChildWord('hour')) {
        this.arr.push(`hour=[[hour]]`)
      }
      if(f.hasChildWord('minute')) {
        this.arr.push(`minute=[[minute]]`)
      }
      if(f.hasChildWord('second')) {
        this.arr.push(`second=[[second]]`)
      }
      if(f.hasChildWord('microsecond')) {
        this.arr.push(`microsecond=[[microsecond]]`)
      }
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.replace(${_.join(this.arr, ', ')})
      `)
      break
    case 'strftime format 格式化日期':
      // @i18n formatDate
      this.arr.push(`%Y-%m-%d[[( %H:%M:%S)]]`)
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'timestamp to 时间戳':
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'toPydatetime':
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'weekday 周几 星期几':
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      // language=HTML
      f.info(`
        Monday == 0 … Sunday == 6
      `)
      break
    case 'utcfromtimestamp to 标准时间':
      this.arr.push(`${f.lastExpression || f.end}`)
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          pd.Timestamp.${funName}(${_.join(this.arr, ', ')})
      `)
      // language=HTML
      f.info(`
        ${f.t("时间戳 ➞ 标准时间")}
      `)
      break
    case 'BusinessDay 工作日 - 时间偏移 跳过休息':
    case 'CDay 工作日 - 自定义 时间偏移 跳过休息':
    case 'BusinessHour 工作时间 - 时间偏移 跳过休息 指定':
    case 'CustomBusinessHour 工作时间 - 自定义 时间偏移 跳过休息':
    case 'MonthBegin 月初 - 时间偏移':
    case 'MonthEnd 月末 - 时间偏移':
    case 'YearBegin 年初 - 时间偏移':
    case 'YearEnd 年末 - 时间偏移':
    case 'SemiMonthBegin 半月初 - 时间偏移':
    case 'SemiMonthEnd 半月末 - 时间偏移':
    case 'BMonthBegin 月初 - 时间偏移 跳过休息':
    case 'BMonthEnd 月末 - 时间偏移 跳过休息':
    case 'CBMonthBegin 月初 - 自定义 时间偏移 跳过休息':
    case 'CBMonthEnd 月末 - 自定义 时间偏移 跳过休息':
    case 'Week 周 - 时间偏移':
    case 'Day 日 - 时间偏移':
    case 'Hour 时 - 时间偏移':
    case 'Minute 分 - 时间偏移':
    case 'Second 秒 - 时间偏移':
      this.arr.push(`[[n]]`)
      if(funName === 'CustomBusinessHour') {
        this.arr.push(`weekmask='Mon Tue Wed Thu Fri[[( Sat Sun)]]', start='[[(09:00)]]', end='[[(17:00)]]'`)
      } else if(['CustomBusinessDay', 'CustomBusinessMonthBegin', 'CustomBusinessMonthEnd'].includes(funName)) {
        this.arr.push(`weekmask='Mon Tue Wed Thu Fri[[( Sat Sun)]]'`)
      } else if(funName === 'BusinessHour' && ((await f.matchPinyinInSearch('指定') || hasLocalizedOption('specified')))) {
        this.arr.push(`start='[[(09:00)]]', end='[[(17:00)]]'`)
      }


      // language=Python
      f.inputCode(argStrTrim + `
          pd.offsets.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'Timedelta new 时间(差/增量) - 天/周/时/分/秒/毫秒 days/weeks/hours/minutes/seconds/milliseconds':
    case 'DateOffset new 时间(偏移/差/增量) - 年/月/天/周/时/分/秒/毫秒 years/months/days/weeks/hours/minutes/seconds/milliseconds':
      if((await f.matchPinyinInSearch('年') || hasLocalizedOption('year'))) {
        this.arr.push(`years=[[years]]`)
      }
      if((await f.matchPinyinInSearch('月') || hasLocalizedOption('month'))) {
        this.arr.push(`months=[[months]]`)
      }
      if((await f.matchPinyinInSearch('天') || hasLocalizedOption('days'))) {
        this.arr.push(`days=[[days]]`)
      }
      if((await f.matchPinyinInSearch('周') || hasLocalizedOption('week'))) {
        this.arr.push(`weeks=[[weeks]]`)
      }
      if((await f.matchPinyinInSearch('小时') || hasLocalizedOption('hour'))) {
        this.arr.push(`hours=[[hours]]`)
      }
      if((await f.matchPinyinInSearch('分钟') || hasLocalizedOption('minute'))) {
        this.arr.push(`minutes=[[minutes]]`)
      }
      if((await f.matchPinyinInSearch('秒') || hasLocalizedOption('second'))) {
        this.arr.push(`seconds=[[seconds]]`)
      }
      if((await f.matchPinyinInSearch('毫秒') || hasLocalizedOption('milliseconds'))) {
        this.arr.push(`milliseconds=[[milliseconds]]`)
      }

      if(f.hasChildWord('years')) {
        this.arr.push(`years=[[years]]`)
      }
      if(f.hasChildWord('months')) {
        this.arr.push(`months=[[months]]`)
      }
      if(f.hasChildWord('days')) {
        this.arr.push(`days=[[days]]`)
      }
      if(f.hasChildWord('weeks')) {
        this.arr.push(`weeks=[[weeks]]`)
      }
      if(f.hasChildWord('hours')) {
        this.arr.push(`hours=[[hours]]`)
      }
      if(f.hasChildWord('minutes')) {
        this.arr.push(`minutes=[[minutes]]`)
      }
      if(f.hasChildWord('seconds')) {
        this.arr.push(`seconds=[[seconds]]`)
      }
      if(f.hasChildWord('milliseconds')) {
        this.arr.push(`milliseconds=[[milliseconds]]`)
      }

      if(_.size(this.arr) === 0) {
        this.arr.push(`days=${f.end}`)
      }

      // language=Python
      f.inputCode(argStr + `
          pd.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    // endregion
    // region str
    case 'strip trim - 指定':
    case 'lstrip trimStart - 指定':
    case 'rstrip trimEnd - 指定':
      this.toStrip = ``
      if((await f.matchPinyinInSearch('指定') || hasLocalizedOption('specified'))) {
        this.toStrip = `'[[(\n\t )]]'`
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}(${this.toStrip})
      `)
      break
    case 'strlen 字符串长度':
    case 'strupper':
    case 'strlower':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${_.replace(funName, 'str', '')}()
      `)
      break
    case 'substr 字符串截取':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str[${f.end}]
      `)
      break

    case 'match str 匹配 不区分大小写':
    case 'fullmatch 完全匹配 不区分大小写':
      if((await f.matchPinyinInSearch('不区分', '大小写') || hasLocalizedOption('caseInsensitive'))) {
        this.case = `, case=False`
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}(r'${f.end}'
          ${this.case})
      `)
      // language=HTML
      f.info(`
        s = pd.Series(['Lion', 'Monkeyon', 'Rabbit'])
        s.str.fullmatch(r'Lio.')
        0     True
        1    False
        2    False
        dtype: bool
      `)
      break
    case 'contains str 包含 正则 (null/na)➞False 不区分大小写':
      this.str = `'[[str|regexp]]'`
      if((await f.matchPinyinInSearch('正则') || hasLocalizedOption('regex'))) {
        this.str = `r'[[reg]]'`
        this.regex = `, regex=True`
      }

      if((await f.matchPinyinInSearch('不区分', '大小写') || hasLocalizedOption('caseInsensitive'))) {
        this.case = `, case=False`
      }
      if(f.hasChildWord('null', 'na')) {
        this.na = `, na=False`
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}(${this.str}${this.regex}${this.na}${this.case})
      `)
      break
    case 'startswith str':
    case 'endswith str':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}('[[str|regexp]]')
      `)
      break
    case 'upper 大写':
    case 'lower 小写':
    case 'capitalize 首字母大写':
    case 'title 每个 单词首字母大写':
    case 'swapcase 交换大小写':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}()
      `)
      break
    case 'cat join str 缺失值(null/na) arr':
      if(((await f.matchPinyinInSearch('缺失值') || hasLocalizedOption('missing'))) || f.hasChildWord('null', 'na')) {
        this.naRep = `, na_rep='-'`
      }

      this.sep = `sep=', '`
      if(f.hasChildWord('arr')) {
        this.sep = `[${f.end}]`
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}(${this.sep}${this.naRep})
      `)
      break
    case 'count str 字符串出现次数':
      // @i18n countStringOccurrences
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}('${f.end}')
      `)
      break
    case 'decode 解码':
    case 'encode 编码':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}(encoding='UTF-8')
      `)
      break
    case 'extract 提取 摘录 挑选':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}(r'${f.end}')
      `)
      f.info(`
        ${f.t("按分组提取")}

        s = pd.Series(['a1', 'b2', 'c3'])
        s.str.extract(r'([ab])(\\d)')
             0    1
        0    a    1
        1    b    2
        2  NaN  NaN

        s.str.extract(r'(?P<letter>[ab])(?P<digit>\\d)')
          letter digit
        0      a     1
        1      b     2
        2    NaN   NaN
      `)
      break
    case 'extractall 提取 摘录 挑选 (所有)':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}(r'${f.end}')
      `)
      f.info(`
        ${f.t("按分组提取(所有)")}

        s = pd.Series(["a1a2", "b1", "c1"], index=["A", "B", "C"])
        s.str.extractall(r"[ab](\\d)")
                 0
          match
        A 0      1
          1      2
        B 0      1

        s.str.extractall(r"(?P<letter>[ab])?(?P<digit>\\d)")
                letter digit
        match
        A 0          a     1
          1          a     2
        B 0          b     1
        C 0        NaN     1
      `)
      break
    case 'find str 查找位置':
    case 'rfind str 查找位置':
    case 'index str 查找位置':
      // @i18n findStringIndex
    case 'rindex str 查找位置':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.find('${f.end}')
      `)
      break
    case 'findall str':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}(r'${f.end}')
      `)
      // language=HTML
      f.info(`
        s = pd.Series(['Lion', 'Monkeyon', 'Rabbit'])
        s.str.findall(r'.on')
        0         [ion]
        1    [Mon, yon]
        2            []
        dtype: object
      `)
      break
    case 'join str ↓':
      // @i18n joinStrings
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}('[[sep]]')
      `)
      // language=HTML
      f.info(`
        s = pd.Series([['a', 'b', 'c']]) # ${f.t("二维")}
        s.str.join('-') ➞ 0: a-b-c
      `)
      break
    case 'len str':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}()
      `)
      break
    case 'ljust str 左对齐':
    case 'rjust str 右对齐':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}([[width]])
      `)
      break
    case 'pad str 填充 (左/右/两边)填充 指定':
      // @i18n padStrings
      if((await f.matchPinyinInSearch('指定') || hasLocalizedOption('specified'))) {
        this.fill = `, fillchar='[[(-)]]'`
      }
      if((await f.matchPinyinInSearch('右填充') || hasLocalizedOption('padRight'))) {
        this.side = `, side='right'`
      } else if((await f.matchPinyinInSearch('两边填充') || hasLocalizedOption('padBoth'))) {
        this.side = `, side='both'`
      }

      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}([[width]]${this.side}${this.fill})
      `)
      break
    case 'split 分割 正则 限制 limit':
      this.pat = `pat='${f.n1}'`
      if((await f.matchPinyinInSearch('正则') || hasLocalizedOption('regex'))) {
        this.pat = `pat=r'${f.n1}'`
      }
      if(((await f.matchPinyinInSearch('限制') || hasLocalizedOption('limit'))) || f.hasChildWord('limit')) {
        this.limit = `, n=${f.end}`
      }

      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}(${this.pat}${this.limit})
      `)
      break
    case 'partition split 只分割一次 (含分隔符)':
    case 'rpartition split 只分割一次 (含分隔符) from right':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}('[[(-)]]')
      `)
      break
    case 'removeprefix 删除前缀':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}('[[prefix]]')
      `)
      break
    case 'removesuffix 删除后缀':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}('[[suffix]]')
      `)
      break

    case 'repeat str 重复 分别指定':
      // @i18n repeatStrings
      this.n = 'repeats=[[n]]'
      if((await f.matchPinyinInSearch('分别指定') || hasLocalizedOption('separately'))) {
        this.n = 'repeats=[[[ns]]]'
      }
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}(${this.n})
      `)
      break
    case 'replace str 替换 正则 la':
      // @i18n replaceStrings
      this.from = `'${f.n1}'`
      if((await f.matchPinyinInSearch('正则') || hasLocalizedOption('regex'))) {
        this.from = `r'${f.n1}'`
      }
      this.to = `, '[[to]]'`
      if(f.hasChildWord('la')) {
        this.from = `r'${f.n1}'`
        this.to = `, lambda m: m.group(0)${f.end}`
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}(${this.from}${this.to})
      `)
      break
    case 'sliceReplace str (按位置|切片)替换 隐藏部分内容 星号':
      this.arr.push(`[[start]]`, `[[end ${f.t("不含")}]]`, `'[[to]]'`)

      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}(${_.join(this.arr, ', ')}})
      `)
      break
    case 'wrap 自动换行':
    case 'zfill 补零':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}([[width]])
      `)
      break
    case 'isalpha (全是|都是)字母':
    case 'isalnum (全是|都是)字母数字':
    case 'isdecimal 十进制 数值字符串':
    case 'isnumeric 数值字符串':
    case 'isdigit 数值字符串':
    case 'isspace 空字符串':
    case 'islower':
    case 'isupper':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}()
      `)
      break
    case 'get_dummies 统计字符是否出现':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.str.${funName}('[[(|)]]')
      `)
      break
    // endregion
    // region highlight
    case '高亮 彩色 表格 table':
      // @i18n highlightTable
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          _df = ${f.lastExpression}
          min_ = _df.min().min()
          max_ = _df.max().max()
          _df.style.format(
              '{:.2f}', na_rep=''
          ).text_gradient(
              cmap='summer', vmin=min_, vmax=max_
          )
      `)
      break


    case '高亮 彩色 表格 table bar':
      // @i18n highlightTableBars
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          _df = ${f.lastExpression}
          min_ = _df.min().min()
          max_ = _df.max().max()
          _df.style.format(
              '{:.2f}', na_rep=''
          ).bar(
              align=1, vmin=min_, vmax=max_, cmap='summer', height=50, width=60, props='width: 100px;'
          ).text_gradient(
              cmap='summer', vmin=min_, vmax=max_
          )
      `)
      break
    case 'highlight null 高亮 red green':
      // @i18n highlightNullValues
    case 'highlight min 高亮 red':
      // @i18n highlightMinimum
    case 'highlight max 高亮 red':
      // @i18n highlightMaximum
    case 'highlight between 高亮 red':
      // @i18n highlightBetween
      let isRed = await f.matchPinyinInSearch('red')
      let isGreen = await f.matchPinyinInSearch('green')

      let between = ''
      if(_.includes(child, 'between')) {
        between = ', left=${f.n1}, right=${f.n2}, axis=1'
      }
      let bg = 'darkgreen'
      if(_.includes(child, 'null')) {
        bg = 'darkred'
      }
      if(isRed) {
        bg = 'darkred'
      }
      if(isGreen) {
        bg = 'darkgreen'
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.style.${funName}_${funName2}(props='color:white; background-color:${bg};')
      `)
      break

    // endregion
    // region plot
    case 'plot 画图':
      // @i18n plotData
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}([[x]], [[y]], label='${f.end}')
      `)
      break
    case 'plot hist 直方图':
      // @i18n plotHistogram
    case 'plot bar 柱状图':
      // @i18n plotBars
    case 'plot barh (水平/横向)柱状图 条形图':
      // @i18n plotHorizontalBars
    case 'plot box 箱型图':
      // @i18n plotBox
    case 'plot line 线性图 线条图':
      // @i18n plotLines
    case 'plot kde 密度图 分布图':
      // @i18n plotKernelDensity
    case 'plot area 面积图':
      // @i18n plotArea
    case 'plot density 使用高斯核生成核密度估计图 高斯 密度图':
      // @i18n plotGaussianDensity
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}.${funName2}()
      `)
      break
    case 'plot bar 柱状图 堆叠':
      // @i18n plotStackedBars
    case 'plot barh (水平/横向)柱状图 堆叠':
      // @i18n plotStackedHorizontalBars
      if((await f.matchPinyinInSearch('堆叠') || hasLocalizedOption('stack'))) {
        this.arr.push(`stacked=True`)
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}.${funName2}(${_.join(this.arr, ', ')})
      `)
      break
    case 'plot pie 饼图':
      // @i18n plotPie
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}.${funName2}(subplots=True)
      `)
      break
    case 'plot scatter 散点图':
      // @i18n plotScatter
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.plot.scatter(x='colX', y='colY')
      `)
      break
    case 'plot hexbin 六边形箱图 蜂窝':
      // @i18n plotHexBins
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.plot.scatter(x='${f.n1}', y='${f.n2}', gridsize=25)
      `)
      break
    case 'scatter_matrix 散点矩阵图':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          from pandas.plotting import scatter_matrix

          scatter_matrix(${f.lastExpression}, alpha=0.2, figsize=(12, 12), diagonal="kde")
      `)

      f.info(`
          from pandas.plotting import scatter_matrix

          df = pd.DataFrame(np.random.randn(1000, 4), columns=["a", "b", "c", "d"])
          scatter_matrix(df, alpha=0.2, figsize=(12, 12), diagonal="kde")
      `)
      break


    case 'andrews_curves 安德鲁斯曲线 多曲线':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          from pandas.plotting import andrews_curves

          andrews_curves(${f.lastExpression}, "Name");
      `)

      f.info(`
          from pandas.plotting import andrews_curves

          data = pd.read_csv("data/iris.data")
          andrews_curves(data, "Name")
      `)
      break
    case 'parallel_coordinates 平行坐标':
      f.inputCode(surplusNoLastExpression + `
          from pandas.plotting import parallel_coordinates

          parallel_coordinates(${f.lastExpression}, "[[Name]]")
      `)

      f.info(`
          from pandas.plotting import parallel_coordinates

          data = pd.read_csv("data/iris.data")
          parallel_coordinates(data, "Name")
      `)
      break
    case 'lag_plot 滞后图 随机检测':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          from pandas.plotting import lag_plot

          lag_plot(${f.lastExpression})
      `)

      f.info(`
          from pandas.plotting import lag_plot

          spacing = np.linspace(-99 * np.pi, 99 * np.pi, num=1000)
          data = pd.Series(0.1 * np.random.rand(1000) + 0.9 * np.sin(spacing))
          lag_plot(data)

          # ${f.t("随机数据 ➞ 不显示任何结构")}
      `)
      break
    case 'autocorrelation_plot 自相关图 平稳性':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.plotting.autocorrelation_plot(${f.lastExpression})
      `)

      f.info(`
          spacing = np.linspace(-9 * np.pi, 9 * np.pi, num=1000)
          data = pd.Series(0.7 * np.random.rand(1000) + 0.3 * np.sin(spacing))
          pd.plotting.autocorrelation_plot(data)

          # ${f.t("平稳序列 ➞ 会很快地衰减向零")}
      `)
      break
    case 'bootstrap_plot 引导图 不确定性 预测':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          pd.plotting.bootstrap_plot(${f.lastExpression})
      `)

      f.info(`
          data = pd.Series(np.random.rand(1000))
          pd.plotting.bootstrap_plot(data, size=50, samples=500, color="grey");

          # ${f.t("样本 ➞ 预测整体")}
      `)
      break
    case 'radviz 雷达图':
      f.inputCode(surplusNoLastExpression + `
          from pandas.plotting import radviz

          radviz(df, '[[categoryCol]]')
      `)

      f.info(`
          df = pd.DataFrame(
              {
                  'SepalLength': [6.5, 7.7, 5.1, 5.8, 7.6, 5.0, 5.4, 4.6, 6.7, 4.6],
                  'SepalWidth': [3.0, 3.8, 3.8, 2.7, 3.0, 2.3, 3.0, 3.2, 3.3, 3.6],
                  'PetalLength': [5.5, 6.7, 1.9, 5.1, 6.6, 3.3, 4.5, 1.4, 5.7, 1.0],
                  'PetalWidth': [1.8, 2.2, 0.4, 1.9, 2.1, 1.0, 1.5, 0.2, 2.1, 0.2],
                  'Category': [
                      'virginica',
                      'virginica',
                      'setosa',
                      'virginica',
                      'virginica',
                      'versicolor',
                      'versicolor',
                      'setosa',
                      'virginica',
                      'setosa'
                  ]
              }
          )
          pd.plotting.radviz(df, 'Category')
      `)
      break
    case `alpha 透明度`:
      f.inputCode(propArgStr + `
          ${funName}=0.6
      `)
      break
    case `bins 颗粒度`:
      f.inputCode(propArgStr + `
          ${funName}=20
      `)
      break
    case `figsize 图形大小`:
      f.inputCode(propArgStr + `
          ${funName}=(12, 12)
      `)
      break
    case `layout 图形布局`:
      f.inputCode(propArgStr + `
          ${funName}=(2, 2)
      `)
      break
    case `colors 颜色`:
      f.inputCode(propArgStr + `
          ${funName}=['[[r|g|b|c]]']
      `)
      break
    case `autopct 显示值 值格式`:
      f.inputCode(propArgStr + `
          ${funName}='%.2f'
      `)
      break
    case `style 虚线`:
      // @i18n styleDashed
      f.inputCode(propArgStr + `
          ${funName}='--'
      `)
      break
    case `style 红色`:
      // @i18n styleRed
    case `style 绿色`:
      // @i18n styleGreen
    case `style 蓝色`:
      // @i18n styleBlue
      this.colors = {
        红: 'r', 绿: 'g', 蓝: 'b',
      }

      this.colorKey = _.last(_.split(child, /\s+/g))[0]

      f.inputCode(propArgStr + `
          ${funName}='${this.colors[this.colorKey]}'
      `)
      break
    case `labels 标签名`:
      f.inputCode(propArgStr + `
          ${funName}=['[[name]]']
      `)
      break
    case `xlabel x轴标签`:
    case `ylabel y轴标签`:
      f.inputCode(propArgStr + `
          ${funName}='${f.end}'
      `)
      break
    case `logy y轴为对数`:
    case `secondary_y 辅助y轴`:
    case `x_compat x轴刻度调整`:
    case `subplots 子图`:
      f.inputCode(propArgStr + `
          ${funName}=True
      `)
      break
    case `多图`:
      // language=Python
      f.inputCode(propArgStr + `
          fig, axs = plt.subplots(1, 2, figsize=(24, 7))
          ${f.lastExpression || '[[df]]'}.plot(ax=axs[0])
          [[df2]].plot(ax=axs[1])
      `)
      break

    case `skipna 严格空值 不跳过空值`:
    case `legend 隐藏图例`:
      f.inputCode(propArgStr + `
          ${funName}=False
      `)
      break
    case `叠加 均值 标准差`:
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          price = pd.Series(
              np.random.randn(150).cumsum(),
              index=pd.date_range("2000-1-1", periods=150, freq="B"),
          )

          ma = price.rolling(20, min_periods=1).mean()
          mstd = price.rolling(20, min_periods=1).std()
          plt.figure()
          plt.plot(price.index, price, "r")
          plt.plot(ma.index, ma, "g")
          plt.fill_between(mstd.index, ma - 2 * mstd, ma + 2 * mstd, color="g", alpha=0.2)
      `)
      break

    case `yerr 均值 叠加 标准差 bar`:
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          ix3 = pd.MultiIndex.from_arrays(
              [
                  ["a", "a", "a", "a", "a", "b", "b", "b", "b", "b"],
                  ["foo", "foo", "foo", "bar", "bar", "foo", "foo", "bar", "bar", "bar"],
              ],
              names=["letter", "word"],
          )

          df3 = pd.DataFrame(
              {
                  "data1": [9, 3, 2, 4, 3, 2, 4, 6, 3, 2],
                  "data2": [9, 6, 5, 7, 5, 4, 5, 6, 5, 1],
              },
              index=ix3,
          )

          gp3 = df3.groupby(level=("letter", "word"))
          gp3.mean().plot.bar(yerr=gp3.std(), capsize=4, rot=0)
      `)
      break

    case `cmap Greens colormap 绿色 配色 r`:
      // @i18n colorMapGreens
    case `cmap Greys colormap 灰色 配色 r`:
      // @i18n colorMapGreys
    case `cmap Reds colormap 红色 配色 r`:
      // @i18n colorMapReds
    case `cmap Blues colormap 蓝色 配色 r`:
      // @i18n colorMapBlues
    case `cmap Oranges colormap 橙色 配色 r`:
      // @i18n colorMapOranges
    case `cmap hot colormap 配色 r`:
      // @i18n colorMapHot
    case `cmap PRGn colormap 紫绿 牵牛花 配色 r`:
      // @i18n colorMapPrgn
    case `cmap PRGn_r colormap 绿紫 配色 r`:
      // @i18n colorMapPrgnReversed
    case `cmap GnBu colormap 白蓝 配色 r`:
      // @i18n colorMapGnbu
    case `cmap GnBu_r colormap 蓝白 配色 r`:
      // @i18n colorMapGnbuReversed
    case `cmap YlOrRd colormap 橙红 配色 r`:
      // @i18n colorMapYlorrd
    case `cmap YlOrRd_r colormap 红橙 配色 r`:
      // @i18n colorMapYlorrdReversed
    case `cmap YlOrBr colormap 黄橙 配色 r`:
      // @i18n colorMapYlorbr
    case `cmap YlOrBr_r colormap 橙黄 配色 r`:
      // @i18n colorMapYlorbrReversed
    case `cmap RdPu colormap 白紫 配色 r`:
      // @i18n colorMapRdpu
    case `cmap RdPu_r colormap 紫白 配色 r`:
      // @i18n colorMapRdpuReversed
    case `cmap BuGn colormap 白绿 配色 r`:
      // @i18n colorMapBugn
    case `cmap BuGn_r colormap 绿白 配色 r`:
      // @i18n colorMapBugnReversed
    case `cmap binary colormap 白黑 配色 r`:
      // @i18n colorMapBinary
    case `cmap binary_r colormap 黑白 配色 r`:
      // @i18n colorMapBinaryReversed
    case `cmap PuBu colormap 白蓝 配色 r`:
      // @i18n colorMapPubu
    case `cmap PuBu_r colormap 蓝白 配色 r`:
      // @i18n colorMapPubuReversed
    case `cmap cool colormap 青粉 配色 r`:
      // @i18n colorMapCool
    case `cmap cool_r colormap 粉青 配色 r`:
      // @i18n colorMapCoolReversed
    case `cmap spring colormap 粉黄 配色 r`:
      // @i18n colorMapSpring
    case `cmap spring_r colormap 黄粉 配色 r`:
      // @i18n colorMapSpringReversed
    case `cmap summer colormap 绿黄 配色 r`:
      // @i18n colorMapSummer
    case `cmap summer_r colormap 黄绿 配色 r`:
      // @i18n colorMapSummerReversed
    case `cmap autumn colormap 红黄 配色 r`:
      // @i18n colorMapAutumn
    case `cmap autumn_r colormap 黄红 配色 r`:
      // @i18n colorMapAutumnReversed
    case `cmap winter colormap 蓝绿 配色 r`:
      // @i18n colorMapWinter
    case `cmap winter_r colormap 绿蓝 配色 r`:
      // @i18n colorMapWinterReversed
    case `cmap PiYG colormap 粉绿 配色 r`:
      // @i18n colorMapPiyg
    case `cmap PiYG_r colormap 绿粉 配色 r`:
      // @i18n colorMapPiygReversed
    case `cmap BrBG colormap 棕蓝 配色 r`:
      // @i18n colorMapBrbg
    case `cmap BrBG_r colormap 蓝棕 配色 r`:
      // @i18n colorMapBrbgReversed
    case `cmap RdBu colormap 红蓝 配色 r`:
      // @i18n colorMapRdbu
    case `cmap RdBu_r colormap 蓝红 配色 r`:
      // @i18n colorMapRdbuReversed
    case `cmap RdYlGn colormap 红绿 配色 r`:
      // @i18n colorMapRdylgn
    case `cmap RdYlGn_r colormap 绿红 配色 r`:
      // @i18n colorMapRdylgnReversed
    case `cmap bone colormap 配色 r`:
      // @i18n colorMapBone
    case `cmap bone_r colormap 配色 r`:
      // @i18n colorMapBoneReversed
    case `cmap coolwarm colormap 冷热 配色 r`:
      // @i18n colorMapCoolwarm
    case `cmap coolwarm_r colormap 热冷 配色 r`:
      // @i18n colorMapCoolwarmReversed
    case `cmap bwr colormap 蓝红 配色 r`:
      // @i18n colorMapBwr
    case `cmap bwr_r colormap 红蓝 配色 r`:
      // @i18n colorMapBwrReversed
    case `cmap brg colormap 蓝红绿 配色 r`:
      // @i18n colorMapBrg
    case `cmap brg_r colormap 绿红蓝 配色 r`:
      // @i18n colorMapBrgReversed
    case `cmap jet colormap bgr 蓝绿红 配色 r`:
      // @i18n colorMapJet
    case `cmap jet_r colormap rgb 红绿蓝 配色 r`:
      // @i18n colorMapJetReversed
    case `cmap Paired colormap 彩色 配色 r`:
      // @i18n colorMapPaired
    case `cmap Dark2 colormap 深色 配色 r`:
      // @i18n colorMapDarkTwo
    case `cmap prism colormap 棱镜 配色 r`:
      // @i18n colorMapPrism
    case `cmap rainbow colormap 彩虹 配色 r`:
      // @i18n colorMapRainbow
    case `cmap ocean colormap 海洋 大海 配色 r`:
      // @i18n colorMapOcean
    case `cmap gnuplot colormap 高低 亮暗 配色 r`:
      // @i18n colorMapGnuplot
      this.hasR = /\br\b/g.test(f.search)
      if(this.hasR) {
        if(_.endsWith(funName2, '_r')) {
          funName2 = _.replace(funName2, /_r$/g, '')
        } else {
          funName2 += '_r'
        }
      }
      f.inputCode(propArgStr + `
          ${funName}='${funName2}'
      `)
      break
    // endregion
  }
}


