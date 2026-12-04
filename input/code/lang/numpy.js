/// np
// @id 6p08qsXrKYP2IxT10eeHjr
// >> (idea64|Code)
// >>> py


import {fileURLToPath} from 'node:url'
import {matchesCommandOption} from '../../../utils/command-option-i18n.js'

const commandSourceFile = fileURLToPath(import.meta.url)

// Preserve legacy query matching while accepting explicit localized option phrases.
async function matchesNumpyOption(option) {
  return (await f.matchPinyinInSearch(option)) || matchesCommandOption(commandSourceFile, option, f.search, f.locale)
}

export async function main({child, argStr, search}) {

  let {
    lastArg, surplusNoLastArg, lastExpression, surplusNoLastExpression, args, surplusNoArgs, argStrTrim
  } = f.getArg(argStr)
  let [arg1, arg2, arg3] = args || []

  let propArgStr = f.getPropArgStr(f.argStr)

  let funName = f.funName
  funName = _.replace(funName, /_+$/g, '')
  if (!/^[A-Z]/g.test(funName)) {
    funName = _.replace(funName, /(?<!^)[A-Z]/g, v => `_${_.toLower(v)}`)
  }

  let dtype = f.getInType('numpy')

  let dtypeProp = _.isEmpty(dtype) ? '' : `, dtype=${dtype}`


  if (!lastExpression) {
    lastExpression = f.n1
  }

  let that = this

  async function getAxis() {
    if (await matchesNumpyOption('行')) {
      that.arr.push(`axis=0`)
    } else if (await matchesNumpyOption('列')) {
      that.arr.push(`axis=1`)
    } else if (f.hasChildWord('None')) {
      that.arr.push(`axis=None`)
    } else if (f.hasChildWord('0')) {
      that.arr.push(`axis=0`)
    } else if (f.hasChildWord('-1')) {
      that.arr.push(`axis=-1`)
    } else if (f.hasChildWord('1')) {
      that.arr.push(`axis=1`)
    } else if (await matchesNumpyOption('指定-轴')) {
      that.arr.push(`axis=[[(-1)]]`)
    }
  }

  async function getMode() {
    if (f.hasChildWord('raise') || (await matchesNumpyOption('异常'))) {
      that.arr.push(`mode='raise'`)
    } else if (f.hasChildWord('wrap') || (await matchesNumpyOption('循环'))) {
      that.arr.push(`mode='wrap`)
    } else if (f.hasChildWord('clip') || (await matchesNumpyOption('夹紧'))) {
      that.arr.push(`mode='clip'`)
    }
  }

  f.currentImport = 'import numpy as np'
  switch (child) {
    case '引入 import *numpy *np':
      // language=Python
      f.inputCode(`
          import numpy as np
      `)
      break
    // region prop
    case 'axis 指定轴 - 0|1|-1|None 行|列':
      await getAxis()

      f.inputCode(propArgStr + `
          ${_.join(this.arr, ', ')}
      `)
      // language=HTML
      f.info(`
        axis=-1 ${f.t("最后一轴")}
        axis=None ${f.t("变成一维")}
      `)
      break
    case 'sparse 稀疏':
      f.inputCode(propArgStr + `
          ${funName}=True
      `)
      f.info(`
        np.indices((2, 2)) ―→ [[0, 0],
                               [1, 1]],

                              [[0, 1],
                               [0, 1]]]

        np.indices((2, 2), sparse=True) ―→ ([[0],
                                             [1]],
                                            [[0, 1]])
      `)
      break
    case 'mode 越界处理 raise|异常|wrap|循环|clip|夹紧':
      await getMode()
      if (_.size(this.arr) === 0) this.arr.push(`mode='[[raise|(wrap)|clip]]'`)
      f.inputCode(propArgStr + `
          ${this.arr[0]}
      `)
      break
    // endregion
    // region attr
    case 'dtype 类型':
    case 'size np':
    case 'ndim 维度':
    case 'nbytes memory 内存 字节数':
    case 'shape 形状':
      // language=Python
      f.inputCode(argStrTrim + `
          .${funName}
      `)
      break
    case `pi pai 圆周率`:
      if (!/(\-)?\d+(\.\d+)?/g.test(f.lastExpression)) {
        surplusNoLastExpression = f.argStr
        f.lastExpression = ''
      }
      if (f.lastExpression) f.lastExpression += '*'
      // language=Python
      f.inputCode(surplusNoLastExpression + (f.lastExpression ? ' ' : '') + `
          ${f.lastExpression}np.${funName}
      `)
      break
    case 'na nan':
      f.inputCode(f.argStr + `
          np.nan
      `)
      break
    // endregion
    // region object
    case `copy 深拷贝`:
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${f.lastExpression}.${funName}()
      `)
      break
    case 'conj 共轭':
      // language=Python
      f.inputCode(f.argStrTrimEnd+`
          .${funName}()
      `)
      break
    case `array new arr|数组 - ${f.types}`:
      // @i18n arrayFromValues
    case `asarray to arr|数组 - ${f.types}`:
    case `asanyarray to arr|数组 - ${f.types}`:
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${lastExpression}${dtypeProp})
      `)
      f.info(`
        array | asarray
          ${f.t("当数据源是 ndarray:")}
            ${f.t("array 会 copy 出一个副本")}
            ${f.t("asarray 不会")}

        asarray | asanyarray
          ${f.t("asarray 只返回 ndarray")}
          ${f.t("asanyarray 会返回 ndarray 或者 ndarray 的子类")}
            ${f.t("对于 ndarray 的子类, asanyarray 不会复制")}
      `)
      break
    case `asarrayChkfinite to arr|数组 - 检测(有效|空值|无穷) ${f.types}`:
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${lastExpression}${dtypeProp})
      `)
      break
    case `asfortranarray to 列主序 顺序数组 - ${f.types}`:
    case `ascontiguousarray to 行主序 顺序数组 - ${f.types}`:
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${lastExpression}${dtypeProp})
      `)
      this.hasCase = true
    case 'order 顺序存储 行主序C|列主序Fortran':
      if (!this.hasCase) {
        if (await matchesNumpyOption('行主序 C')) {
          this.order = 'C'
        } else if (await matchesNumpyOption('列主序 F')) {
          this.order = 'F'
        }
        f.inputCode(propArgStr + `
            ${funName}='${this.order}'
        `)
      }
      // language=HTML
      f.info(`
        C ${f.t("行主序 一行中的元素在内存中是相互邻近")}
        F ${f.t("列主序 一列中的元素在内存中是相互邻近")}

        ${f.t("a.flags 中查看")}
      `)
      break
    case `asfarray to 浮点数组`:
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${lastExpression})
      `)
      break
    case `fromrecords new record arr 记录数组 机构化数据 - 指定类型`:
    case `array new record arr 记录数组 机构化数据 - 指定类型`:
      // @i18n recordArray
    case `fromarrays new record arr 记录数组 机构化数据 - 指定类型`:
      this.arr.push(f.lastExpression || '[[from]]')
      if (await matchesNumpyOption('指定类型')) this.arr.push(`formats=[[[types]]]`)
      this.arr.push(`names=[[[${f.end}]]]`)
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.core.records.${funName}(${_.join(this.arr, ', ')})
      `)
      // language=HTML
      f.info(`
        ---------------------------------- array = fromrecords
        b = [(1, 1), (2, 4), (3, 9)] # ${f.t("元素")}: tuple
        c = np.core.records.array(b, formats=['i2', 'f2'], names = ('x', 'y'))
        c.x # ➞ [1, 2, 3]
        c = np.core.records.fromrecords(b, formats=['i2', 'f2'], names = ('x', 'y'))
        c.x # ➞ [1, 2, 3]
        ---------------------------------- fromarrays
        b = [[1, 1], [2, 4]]  # ${f.t("元素")}: arr (${f.t("一列对应一个 arr")})
        c = np.core.records.fromarrays(b, formats=['i2', 'f2'], names=('x', 'y'))
        c.x  # ➞ [1, 1]
      `)
      break
    case `frombuffer arr|数组 - 指定长度 ${f.types}`:
      this.arr.push(lastExpression, dtypeProp || 'dtype=[[dtype]]')
      if (await matchesNumpyOption('指定-长度')) this.arr.push(`count=${f.end}`)
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      // language=HTML
      f.info(`
        np.frombuffer(b'\x01\x02\x03\x04\x05', dtype=np.uint8, count=3)
        array([1, 2, 3], dtype=uint8)
      `)
      break
    case `asmatrix to 矩阵 - ${f.types}`:
    case `mat to 矩阵 - ${f.types}`:
    case `matrix to 矩阵 - ${f.types}`:
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${lastExpression}${dtypeProp})
      `)
      // language=HTML
      f.info(`
        .         copy
        matrix    True
        asmatrix  False
        mat       False
      `)
      break
    case `bmat 拼接矩阵`:
    case `block 拼接矩阵`:
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${lastExpression})
      `)

      f.info(`
        bmat = block

        a = np.mat('1 1; 1 1')
        b = np.mat('2 2; 2 2')
        c = np.mat('3 3; 3 3')
        d = np.mat('4 4; 4 4')

        np.bmat([[a, b],
                 [c, d]]) ➞ [[1, 1, 2, 2],
                              [1, 1, 2, 2],
                              [3, 3, 4, 4],
                              [3, 3, 4, 4]]
      `)
      break

    case `save toFile 保存到文件`:
      this.hasCase = true
    case `savez toFile 多个数组 保存到文件`:
    case `savez_compressed toFile 多个 压缩 保存到文件`:
      this.arr.push(`'[[filePath]].npy'`, f.lastExpression)
      if (!this.hasCase || _.size(f.args) > 1) {
        if (funName === 'save') funName = 'savez'
        this.arr.length = 0
        this.arr.push(`'[[filePath]].npz'`)
        f.args = _.map(f.args, (arg, k) => `${arg}=${arg}`)
        this.arr.push(_.join(f.args, ', '))
      }
      // language=Python
      f.inputCode(surplusNoArgs + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      this.hasCase = true
    case `load read fromFile 读取文件`:
      if (!this.hasCase) {
        // language=Python
        f.inputCode(surplusNoLastExpression + `
            np.${funName}('${f.lastExpression || '[[.npy|.npz]]'}')
        `)
      }
      f.info(`
        ${f.t("单个")}
          a = np.arange(5)
          np.save('test.npy',a)
          a = np.load('text.npy)

        ${f.t("多个")}
          b = np.arange(6)
          np.savez('array_save.npz', a, b_array=b)
          arrs=np.load('array_save.npz')
          a = arrs['arr_0']
          b = arrs['c_array']
      `)
      break
    case `loadtxt from text|txt - 分隔符|逗号 转换器 类型`:
    case `genfromtxt from text|txt 含缺失值 - 分隔符|逗号 转换器 类型`:
      if (f.lastExpression && !_.includes(f.lastExpression, '.')) {
        this.arr.push(`StringIO(${f.lastExpression})`)
      } else {
        this.arr.push(`'${f.lastExpression || '[[txtfile]]'}'`)
      }

      if (await matchesNumpyOption('逗号')) {
        this.arr.push(`delimiter=','`)
      } else if (await matchesNumpyOption('分隔符')) {
        this.arr.push(`delimiter='[[(,)]]'`)
      }

      if (await matchesNumpyOption('转换-器')) {
        this.converters = `
          conv = {
              0: lambda x: np.floor(float(x)),
              1: lambda x: np.ceil(float(x)),
          }
        `
        this.converters = _.trim(this.converters)
        this.arr.push(`converters=conv`)
      }

      if (await matchesNumpyOption('类型')) {
        this.types = `
          types = {
              'names': ('gender', 'age'),
              'formats': ('S1', 'i4')
          }
        `
        this.types = _.trim(this.types)
        this.arr.push(`dtype=types`)
      }

      if (funName === 'genfromtxt') this.arr.push(`filling_values=0`)

      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${_.join(_.compact([this.converters, this.types]), '\n')}
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      this.hasCase = true
    case `fromregex from text|txt 正则`:
      if (!this.hasCase) {
        if (f.lastExpression && !_.includes(f.lastExpression, '.')) {
          this.arr.push(`StringIO(${f.lastExpression})`)
        } else {
          this.arr.push(`'${f.lastExpression || '[[txtfile]]'}'`)
        }
        this.arr.push(`r'(\\d+)\\s+'`)
        this.arr.push(`dtype=[[[('num', 'i4')]]]`)
        // language=Python
        f.inputCode(surplusNoLastExpression + `
            np.${funName}(${_.join(this.arr, ', ')})
        `)
      }
      this.hasCase = true
    case `fromstring from str|字符串 - ${f.types}`:
      if (!this.hasCase) {
        this.arr.push(`${f.lastExpression || '[[str]]'}`)
        if (dtype !== 'str') this.arr.push(`dtype=${dtype}`)
        this.arr.push(`sep=' '`)
        // language=Python
        f.inputCode(surplusNoLastExpression + `
            np.${funName}(${_.join(this.arr, ', ')})
        `)
      }
      this.hasCase = true
    case `savetxt to text|txt`:
      if (!this.hasCase) {
        // language=Python
        f.inputCode(surplusNoLastExpression + `
            np.${funName}('[[filename]]', ${f.lastExpression})
        `)
      }
      f.info(`
        loadtxt | savetxt
          np.loadtxt(StringIO("0 1\\n2 3")) ➞ [[0., 1.],
                                                [2., 3.]]
          a = np.arange(100)
          np.savetxt('aa.txt', a)
          b = np.loadtxt('aa.txt')

        genfromtxt
          f = StringIO('''
                  a, # ${f.t("缺失")}
                  b,11
                  c,5''')
          np.genfromtxt(f, dtype='S12,i4', delimiter=',') ➞ [(b'a', -1),
                                                              (b'b', 11),
                                                              (b'c',  5)]
                                                              ✦ ${f.t("缺失值")}
        fromregex
          np.fromregex(StringIO("1312 foo\\n1534  bar"),
                        r'(\\d+)\\s+(...)',
                        [('num', np.int64), ('key', 'S3')]) ➞ [(1312, b'foo'),
                                                                (1534, b'bar')]
        fromstring
          np.fromstring('1 2 3', dtype=np.int32, sep=' ') ➞ [1, 2, 3]
                                                             • ${f.t("一维")}
      `)
      break
    case `array2string toStr - 分隔符|逗号 格式化`:
      this.arr.push(f.lastExpression)
      if (await matchesNumpyOption('逗号')) {
        this.arr.push(`separator=','`)
      } else if (await matchesNumpyOption('分隔符')) {
        this.arr.push(`separator='[[(,)]]'`)
      }
      if (await matchesNumpyOption('格式化')) this.arr.push(`formatter={'float_kind':lambda x: "%.2f" % x}`)
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        x  = np.arange(3.)
        np.array2string(x, formatter={'float_kind':lambda x: "%.2f" % x})
        ➞ '[0.00 1.00 2.00]'
      `)
      break
    case `formatFloatPositional float to str 小数-字符串 - 精度`:
    case `formatFloatScientific float to str 科学计数法 - 精度`:
      this.arr.push(f.lastExpression)
      if (await matchesNumpyOption('精度')) this.arr.push(`precision=2${f.end}`)
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        np.format_float_positional(np.pi, precision=2) ➞ 3.14
        np.format_float_scientific(np.pi*1000, precision=2) ➞ 3.14e+03
      `)
      break
    case `memmap 内存映射 - r+|读写|r|只读|w+|创建|c|仅写内存`:
      this.arr.push(f.lastExpression || `'[[filepath]]'`)

      if (f.hasChildWord('r+') || (await matchesNumpyOption('读写'))) {
        this.arr.push(`mode='r+'`)
      } else if (f.hasChildWord('r') || (await matchesNumpyOption('只读'))) {
        this.arr.push(`mode='r'`)
      } else if (f.hasChildWord('w+') || (await matchesNumpyOption('创建'))) {
        this.arr.push(`mode='w+'`)
      } else if (f.hasChildWord('c') || (await matchesNumpyOption('仅写内存'))) {
        this.arr.push(`mode='c'`)
      }

      this.arr.push(`shape=(${f.end})`)

      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        ${f.t("不用把数据读到内存")}

        from tempfile import mkdtemp
        dname = mkdtemp()
        from os import path
        fname = path.join(dname, 'demo.dat')

        d = np.memmap(fname, mode='w+', shape=(3, 4))
        a = np.arange(12).reshape(3, 4)
        d[:]=a[:]
        d.flush() # ${f.t("保存")}
      `)
      break
    // endregion
    // region range
    case `arange 范围数组 - start|end|step ${f.types}`:
      let hasStart = false
      if (arg1) {
        this.arr.push(arg1)
        this.arr.push(arg2)
        this.arr.push(arg3)
      } else {
        hasStart = f.hasChildWord('start')
        var hasEnd = f.hasChildWord('end')
        if (hasStart || !(hasStart || hasEnd)) {
          hasStart = true
          this.arr.push(`[[start ${f.t("含")}]], [[end ${f.t("不含")}]]`)
        } else if (hasEnd) {
          this.arr.push(`[[end ${f.t("不含")}]]`)
        }
      }

      if (f.hasChildWord('step')) {
        if (hasStart) {
          this.arr.push(`[[step]]`)
        } else {
          this.arr.push(`step=${f.end}`)
        }
      }


      // language=Python
      f.inputCode(surplusNoArgs + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      // language=HTML
      f.info(`
        np.arange(0
        <start ${f.t("含")}>, 10
          <end ${f.t("不含")}>, 1
            <step>) = np.arange(10)
      `)
      break
    case `linspace 等间隔`:
    case `logspace 对数间隔 - 指定进制`:
    case `geomspace 几何间隔 - 指定端点`:
      if (!arg1) arg1 = `[[start ${f.t("含")}]]`
      if (!arg2) arg2 = `[[stop ${f.t("含")}]]`
      if (!arg3) arg3 = '[[size]]'

      this.arr.push(`${arg1}, ${arg2}, num=${arg3}${dtypeProp}`)
      if (await matchesNumpyOption('指定-进制')) this.arr.push(`base=[[(10)]]`)
      // language=Python
      f.inputCode(surplusNoArgs + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)

      if (['logspace', 'geomspace'].includes(funName)) {
        // language=HTML
        f.info(`
          np.logspace(2.0, 3.0, num=4)
          # [ 100.        ,  215.443469  ,  464.15888336, 1000.        ]

          np.geomspace(1, 1000, num=4) # ${f.t("指定端点")}
          # [    1.,    10.,   100.,  1000.]
        `)
      }
      break
    case `mgrid 切片-(坐标|网格)`:
      this.arr.push(`[[(11:22:33j) ${f.t("j点数")}]], [[(4:5:6j)]]`)
    case 'ogrid 切片网格 - 开放式 索引':
      if (_.size(this.arr) === 0) this.arr.push(f.lastExpression || `[[rowSlice]]`, '[[colSlice]]')
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        np.${funName}[${_.join(this.arr, ', ')}]
      `)
      f.info(`
        a = np.arange(16).reshape(4, 4) ➞ [[ 0  1  2  3]
                                            [ 4  5  6  7]
                                            [ 8  9 10 11]
                                            [12 13 14 15]]
        ogrid
          a[*np.ogrid[0:2, 0:2]] ➞ [[0, 1],
                                     [4, 5]]

          np.ogrid[0:2, 0:2] ➞ [array([[0],
                                        [1]]),
                                 array([[0, 1]])]

        mgrid
          np.ogrid[0:2, 0:2] ➞ [[[0, 0],
                                  [1, 1]],

                                 [[0, 1],
                                  [0, 1]]]
          ✦ ${f.t("坐标")}
            k, b = np.mgrid[1:3:30j, 4:6:30j]
              • ${f.t("j表示点数")}
      `)
      break
    case `meshgrid 离散(坐标|网格)`:
      this.arr.push(`[[xArr]], [[yArr]]`)
      // language=Python
      f.inputCode(surplusNoArgs + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)

      // language=HTML
      f.info(`
        ${f.t("坐标向量 ➞ 坐标矩阵")}

        x = np.linspace(-5, 5, 101)
        y = np.linspace(-5, 5, 101)
        xx, yy = np.meshgrid(x, y)
        xs, ys = np.meshgrid(x, y, sparse=True)

        zs = np.sqrt(xs**2 + ys**2)

        import matplotlib.pyplot as plt
        h = plt.contourf(x, y, zs)
        plt.axis('scaled')
        plt.colorbar()
        plt.show()
      `)
      break

    // endregion
    // region random
    case 'rand 随机 随机数 小数':
    case 'randn 随机 随机数 - 标准正太分布':
      if (f.arg2) f.arg2 = ', ' + f.arg2
      if (!f.arg2) f.arg2 = `[[, ?d2 ${f.t("维度")}]]`
      if (!f.arg1) {
        f.arg1 = `[[d1, ?d2... ${f.t("维度")}]]`
        f.arg2 = ''
      }

      f.inputCode(surplusNoArgs + `
          np.random.${funName}(${f.arg1}${f.arg2})
      `)

      if (funName === 'rand') {
        f.info(`
            np.random.${funName} ➞ [0, 1) ${f.t("随机数填充, 均匀分布")}
          `)
      } else if (funName === 'randn') {
        // language=Python
        f.info(`
            np.random.${funName}  # ➞ ${f.t("随机数填充, 标准正太分布")}
        `)

      }

      break
    case `uniform 随机小数 - 指定范围`:
      f.inputCode(`
        np.random.${funName}([[low]], [[high]], size=${f.end})
      `)
      break
    case `randint 随机整数 - 指定范围 ${f.types}`:
      if (dtypeProp) dtypeProp = _.replace(dtypeProp, /(float|bool)/g, 'int')

      if (!f.arg3) {
        f.arg3 = `, size=${f.n1}`
      } else {
        f.arg3 = `, size=${f.arg3}`
      }

      if (f.arg1 && !f.arg2) {
        f.arg2 = f.arg1
        f.arg1 = ''
      } else {
        if (!f.arg2) f.arg2 = `, [[high ${f.t("不含")}]]`
        if (!f.arg1) f.arg1 = '[[low]]'
      }

      f.inputCode(surplusNoArgs + `
          np.random.${funName}(${f.arg1}${f.arg2}${f.arg3}${dtypeProp})
      `)
      break
    case 'ranf':
    case 'sample':
    case 'random':
      if (f.isEmptyLastExp) f.lastExpression = '[[[shape]]]'
      f.inputCode(surplusNoLastExpression + `
          np.random.${funName}(${f.lastExpression})
      `)
      f.info(`
        'py
        np.random.${funName}([3,3])
        # [[0.26203    0.15688462 0.17165294]
        #  [0.07098134 0.21233397 0.21444696]
        #  [0.18468613 0.08679297 0.41587411]]
        '
      `)

      break
    case 'choice 抽样 重复':
      // @i18n randomChoiceWithReplacement
    case 'choice 抽样 不重复':
      // @i18n randomChoiceWithoutReplacement
    case 'choice 抽样 概率':
      // @i18n randomChoiceWithProbabilities
      let replace = ''
      if (child.includes('不重复')) {
        replace = ', replace=False'
      } else {
        replace = ', replace=True'
      }

      if (_.includes(child, '概率')) this.p = `, p=[${f.n1}]`

      f.inputCode(surplusNoLastExpression + `
          np.random.${funName}(${f.lastExpression}, [[size]]${replace}${this.p})
      `)

      f.info(`
        np.random.choice(arr|n, 9, replace=True)
        arg1=n ➞ arg1=range(n)
      `)
      break

    // endregion
    // region mode
    case `ones 1填充数组 - ${f.types}`:
    case `zeros 0填充数组 - ${f.types}`:
    case `full 指定填充数组 - ${f.types}`:
      if (arg2) {
        this.arr.push(`(${arg1}, ${arg2})`)
      } else {
        this.arr.push(f.lastExpression || `[[shape]]`)
      }
      if (funName === 'full') this.arr.push(`[[fillValue]]`)
      this.arr.push(dtypeProp)
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case `emptyLike new|from 相同形状类型的空数组 - ${f.types}`:
    case `onesLike new|from 相同形状类型的一数组 - ${f.types}`:
    case `zerosLike new|from 相同形状类型的零数组 - ${f.types}`:
    case `fullLike new|from 相同形状类型的指定填充数组 - ${f.types}`:
      if (!f.lastExpression) f.lastExpression = '([[from]])'
      this.arr.push(f.lastExpression)
      if (_.startsWith(funName, 'full')) this.arr.push(`[[fillValue]]`)
      this.arr.push(dtypeProp)
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case `empty new 空数组 不初始化数据 - ${f.types}`:
      if (!arg1) arg1 = `[[${f.t("行")}]]`
      if (!arg2) {
        arg2 = `[[, ${f.t("列")}]]`
      } else {
        arg2 = ', ' + arg2
      }
      // language=Python
      f.inputCode(surplusNoArgs + `
          np.${funName}((${arg1}${arg2})
          ${dtypeProp})
      `)
      break
    case `eye 对角线数值 - 指定偏移`:
      if (!arg1) arg1 = `[[${f.t("行")}, ?${f.t("列")}]]`
      if (arg2) arg2 = ', ' + arg2

      this.arr.push(arg1, arg2)
      if (await matchesNumpyOption('指定-偏移')) this.arr.push(`k=[[1:${f.t("上偏")} 2:${f.t("下偏")}]]`)
      this.arr.push(dtypeProp)

      // language=Python
      f.inputCode(surplusNoArgs + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        numpy.eye(4, 4) -> [[1. 0. 0. 0.]
                            [0. 1. 0. 0.]
                            [0. 0. 1. 0.]
                            [0. 0. 0. 1.]]

        numpy.eye(4, 4, k=-2) -> [[0. 0. 0. 0.]
                                  [0. 0. 0. 0.]
                                  [1. 0. 0. 0.]
                                  [0. 1. 0. 0.]]
      `)
      break
    case `identity 标识数组 对角线数值 - 正方形 eye`:
      this.arr.push(f.lastExpression || '[[n]]', dtypeProp)

      // language=Python
      f.inputCode(surplusNoArgs + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        numpy.identity(4) -> [[1. 0. 0. 0.]
                              [0. 1. 0. 0.]
                              [0. 0. 1. 0.]
                              [0. 0. 0. 1.]]
      `)
      break
    case `diag (提取|创建)对角线数组 - 指定偏移`:
      this.arr.push(f.lastExpression || f.n1)
      if (await matchesNumpyOption('指定-偏移')) this.arr.push(`k=[[1:${f.t("上偏")} -1:${f.t("下偏")}]]`)
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      this.hasCase = true
    case `diagonal (提取|创建)对角线数组 - 指定偏移`:
      if (!this.hasCase) {
        if (await matchesNumpyOption('指定-偏移')) this.arr.push(`[[1:${f.t("上偏")} -1:${f.t("下偏")}]]`)
        // language=HTML
        f.inputCode(f.surplusNoLastExpression + `
          ${f.lastExpression}.${funName}(${_.join(this.arr, ', ')})
        `)
      }
      f.info(`
        ${f.t("提取")}
        np.diag([[0, 1, 2],
                 [3, 4, 5],
                 [6, 7, 8]]) ➞ [0, 4, 8]
        ${f.t("创建")}
        np.diag([1, 2, 3]) ➞ [[1, 0, 0],
                               [0, 2, 0],
                               [0, 0, 3]]

        ----------------------------------
        np.array([[0, 1],
                  [2, 3]]).diagonal() ➞ [0, 3]
      `)
      break
    case `diagIndices 对角线索引 - 指定维度`:
      this.arr.push(f.lastExpression || '[[n]]')
      if (await matchesNumpyOption('指定-维度')) this.arr.push(`[[ndim]]`)
      this.hasCase = true
    case `diagIndicesFrom 获取对角线索引`:
      if (!this.hasCase) this.arr.push(f.lastExpression || `[[arr]]`)
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        np.diag_indices(4) ➞ ([0, 1, 2, 3],
                               [0, 1, 2, 3])

        np.diag_indices_from(np.array([[0, 1, 2],
                                       [3, 4, 5],
                                       [6, 7, 8]])) ➞ ([0, 1, 2],
                                                        [0, 1, 2])
      `)
      break
    case `fillDiagonal 对角线填充 - wrap|循环`:
      this.arr.push(f.lastExpression, `[[scalar|arr]]`)
      if (f.hasChildWord('wrap') || (await matchesNumpyOption('循环'))) this.arr.push(`wrap=True`)
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        a = np.zeros((3, 3), int)
        np.fill_diagonal(a, 5)
        a ➞ [[5, 0, 0],
              [0, 5, 0],
              [0, 0, 5]]
      `)
      break
    case `tri 角数组 - 指定偏移`:
      this.arr.push(f.arg1 || '[[rows]]')
      this.arr.push(f.arg2 || '[[cols]]')
      this.hasCase = true
    case `tril 下三角 - 指定偏移`:
    case `triu 上三角 - 指定偏移`:
      if (!this.hasCase) {
        this.arr.push(f.lastExpression || f.n1)
        this.hasCase = true
      }
    case `triuIndices 上三角索引 - 指定偏移`:
    case `trilIndices 下三角索引 - 指定偏移`:
    case `triuIndicesFrom 获取 上三角索引 - 指定偏移`:
    case `trilIndicesFrom 获取 下三角索引 - 指定偏移`:
      if (!this.hasCase) this.arr.push(f.lastExpression || `[[n shape n*n]]`)
      if (await matchesNumpyOption('指定-偏移')) this.arr.push(`k=[[1:${f.t("上偏")} -1:${f.t("下偏")}]]`)
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})

      `)
      f.info(`
        np.tri(3, 3) ➞ [[1., 0., 0.],
                         [1., 1., 0.],
                         [1., 1., 1.]]

        np.tril([[1, 2, 3],
                 [4, 5, 6],
                 [7, 8, 9]]) ➞ [[1, 0, 0],
                                 [4, 5, 0],
                                 [7, 8, 9]]
        np.triu([[1, 2, 3],
                 [4, 5, 6],
                 [7, 8, 9]]) ➞ [[1, 2, 3],
                                 [0, 5, 6],
                                 [0, 0, 9]]

        np.triu_indices(3) ➞ ([0, 0, 0, 1, 1, 2],
                               [0, 1, 2, 1, 2, 2])
      `)
      break
    case `mask_indices 掩码索引 - (上|下)三角-索引`:
      this.arr.push(f.lastExpression || `[[n shape n*n]]`)

      if (await matchesNumpyOption('上 上三角-索引')) {
        this.arr.push(`np.triu`)
      } else if (await matchesNumpyOption('下 下三角-索引')) {
        this.arr.push(`np.tril`)
      }
      // language=Python
      f.inputCode(f.surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})

      `)
      f.info(`
        np.array([[0, 1, 2],
                  [3, 4, 5],
                  [6, 7, 8]])[np.mask_indices(3, np.triu)] ➞ [0, 1, 2, 4, 5, 8]
      `)
      break
    case `vander 范德蒙矩阵 - 箭头(3线和)`:
      if (!this.hasCase) {
        this.arr.push(f.lastExpression || f.n1)
        this.arr.push(`[[cols]]`)
        // language=Python
        f.inputCode(f.surplusNoLastExpression + `
            np.${funName}(${_.join(this.arr, ', ')})

        `)
      }
      f.info(`
        np.vander([1, 2, 3, 4], 4) ➞ [[ 1,  1,  1,  1],
                                       [ 8,  4,  2,  1],
                                       [27,  9,  3,  1],
                                       [64, 16,  4,  1]]
      `)
      break
    // endregion
    // region transform
    case `to - ${f.types}`:
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${dtype}(${lastExpression})
      `)
      break
    case `tolist`:
      // language=Python
      f.inputCode(argStrTrim + `
          .np.${funName}()
      `)
      break
    case 'atleast_1d 升为一维':
    case 'atleast_2d 升为二维':
    case 'atleast_3d 升为三维':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${lastExpression})
      `)
      break
    case 'broadcast 模仿广播':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${lastExpression || '[[arr1]]'}, [[arr2]])
      `)
      f.info(`
        x = np.array([[1], [2], [3]])
        y = np.array([4, 5, 6])
        b = np.broadcast(x, y)

        out = np.empty(b.shape)
        out.flat = [u+v for (u,v) in b]
          [[5.,  6.,  7.],
           [6.,  7.,  8.],
           [7.,  8.,  9.]]

        x+y ➞ [[5, 6, 7],
                [6, 7, 8],
                [7, 8, 9]]
      `)
      break
    case 'broadcastTo 广播为新数组':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${lastExpression || '[[arr]]'}, ([[shape]]))
      `)
      f.info(`
        x = np.array([1, 2, 3])
        np.broadcast_to(x, (3, 3)) ➞ [[1, 2, 3],
                                       [1, 2, 3],
                                       [1, 2, 3]]
      `)
      break
    case 'broadcastArrays 广播多个数组':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${lastExpression || '[[arr]]'}, ([[shape]]))
      `)
      f.info(`
        x = np.array([1, 2, 3])
        np.broadcast_to(x, (3, 3)) ➞ [[1, 2, 3],
                                       [1, 2, 3],
                                       [1, 2, 3]]
      `)
      break
    case 'expandDims (扩大|扩展)(形状|维度) 扩维 - 指定维度 纵向':
      this.arr.push(f.lastExpression)
      this.arr.push(`axis=0`)
      if (await matchesNumpyOption('指定-维度 纵向')) this.arr.push(`axis=1${f.end}`)
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        x = np.array([1, 2])
        xx = np.expand_dims(x, axis=0) ➞ [[1 2]]

        x = np.array([1, 2])
        xx = np.expand_dims(x, axis=1) ➞ [[1]
                                           [2]]
      `)
      break
    case 'squeeze 挤压 - 指定维度':
      this.arr.push(f.lastExpression)
      if (await matchesNumpyOption('指定-维度')) this.arr.push(`axis=1${f.end}`)
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
          x = np.array([[[0],
                         [1],
                         [2]]])

          np.squeeze(x) # ➞ [0 1 2] ${f.t("扁平")}
          np.squeeze(x, axis=-1) # ➞ [[0 1 2]]
          np.squeeze(x, axis=0) # ➞ [[0]
                                      [1]
                                      [2]]
      `)
      break
    case 'reshape 修改形状 - 数量一致':
    case 'resize 修改形状 - 数量不一致 修改源|不修改源':
      if (await matchesNumpyOption('不修改源')) {
        // language=Python
        f.inputCode(surplusNoLastExpression + `
            np.${funName}(${lastExpression}, ([[shape]]))
        `)
        break
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${lastExpression}.${funName}([[shape]])
      `)
      f.info(`
        resize
          ✦ ${f.t("修改前后 数量可以不一致")}
          arr.resize(2, 5) ${f.t("改变原数组")}
          np.resize(arr, (2, 5)) ${f.t("不改变原数组")}

        reshape
          arr.reshape(2, -1) ${f.t("返回新数组")}
          ✦ -1 ${f.t("自动整形")}
      `)
      break
    case 'ravel 扁平 - 按行/按列':
    case 'flatten 扁平 - 按行/按列 拷贝':
      if (await matchesNumpyOption('按-列')) this.arr.push(`order='F'`)

      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${lastExpression}.${funName}(${_.join(this.arr, ', ')})
      `)
      // language=HTML
      f.info(`
        ravel ➞ ${f.t("视图(view) 修改会影响原数组")}
        flatten ➞ ${f.t("拷贝一份数组")}

        a = np.array([[1,2], [3,4]])
        a.flatten('F') ➞ [1, 3, 2, 4]  ${f.t("F按列 C按行")}
      `)
      break
    case 'flat 扁平 一维(迭代器|索引)':
      // @i18n flatArrayView
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${lastExpression}.${funName}
      `)
      // language=HTML
      f.info(`
        x = np.arange(1, 7).reshape(2, 3)
        x.flat[3] ➞ 4
      `)
      break
    case 'transpose 转置 - T 指定':
      if (await matchesNumpyOption('指定')) {
        // language=Python
        f.inputCode(surplusNoLastExpression + `
            np.${funName}(${lastExpression}, ([[destinations]]))
        `)
        break
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          ${lastExpression}.T
      `)
      break
    case 'moveaxis 移动轴':
    case 'rollaxis 移动轴 - 可以越界':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${lastExpression}, [[source]], [[destination]])
      `)
      // language=HTML
      f.info(`
        a = np.ones((1, 2, 3))
        np.moveaxis(a, 0, -1).shape # ${f.t("第一轴移到最后")}
        shape: (1, 2, 3) ➞ (2, 3, 1)

        np.rollaxis(a, 0, 99).shape # ${f.t("第一轴移到最后 -1无效")}
        shape: (1, 2, 3) ➞ (2, 3, 1)
      `)
      break
    case 'swapaxes 交换轴':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${lastExpression}, [[axis1]], [[axis2]])
      `)
      // language=HTML
      f.info(`
        a = np.ones((1, 2, 3))
        np.swapaxes(a, 0, 2).shape
        shape: (1, 2, 3) ➞ (3, 2, 1)
      `)
      break
    case 'split 拆分':
      // @i18n arraySplitEqual
    case 'arraySplit 不均等拆分':
    case 'hsplit (横向|水平)拆分':
    case 'vsplit (纵向|竖直)拆分':
    case 'dsplit 深度拆分':
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${lastExpression}, [[size]])
      `)

      if (['split', 'array_split'].includes(funName)) {
        f.info(`
          a = np.arange(10)
          ls = p.split(a, 5)
          ls[0] -> [0 1]

          # ${f.t("可以不均等")}
          x = np.arange(8)
          ls = np.array_split(x, 3)
          ls[0] ➞ [0, 1, 2]
          ls[-1] ➞ [6, 7]
        `)
      } else if (funName === 'hsplit') {
        f.info(`
            a = np.array([[0 1],
                          [2 3],
                          [4 5],
                          [6 7],
                          [8 9]])

            ls = np.hsplit(a, 2)
            ls[0] -> [[0]
                      [2]
                      [4]
                      [6]
                      [8]]
          `)
      } else if (funName === 'vsplit') {
        f.info(`
            a = np.array([[0, 1, 2, 3, 4],
                          [5, 6, 7, 8, 9]])
            ls = np.vsplit(a, 2)

            ls[0] -> [[0 1 2 3 4]]
          `)
      } else if (funName === 'dsplit') {

        f.info(`
            a = np.array([[[1,11],[2,22],[3,33]],
                          [[4,44],[5,55],[6,66]],
                          [[7,77],[8,88],[9,99]]])

            ls = np.dsplit(a, 2)
            ls[0] -> [[[1]
                       [2]
                       [3]]

                      [[4]
                       [5]
                       [6]]

                      [[7]
                       [8]
                       [9]]]
          `)
      }
      break
    case 'asStrided 按跨度拆分 卷积核':
      this.arr.push(f.lastExpression || `[[arr]]`, `shape=([[shape]])`, `strides=([[(12, 4, 12, 4) ${f.t("跨度")}]])`)
      // language=HTML
      f.inputCode(`
        np.lib.stride_tricks.as_strided(${_.join(this.arr, ', ')})
      `)
      f.info(`
        a = np.arange(9).reshape(3, 3) ➞ [[0 1 2]
                                           [3 4 5]
                                           [6 7 8]]

        as_strided = np.lib.stride_tricks.as_strided
        as_strided(a, strides=(12, 4, 12, 4), shape=(2, 2, 2, 2))
                               │   │  │   │
                      ┌────────┘   │  │   │    ${f.t("跨度 = 元素个数 × bytes")}
                      │   ┌─────┬──┘  │   ├─┐         │         │
                      │   │     │     │   │ │         │         int32: 4
                      ├── 1 2 │ 2 3   ├── 1 2 │ 2 3   │
                      │   4 5 │ 5 6   └── 4 5 │ 5 6   ${f.t("扁平后相对第一个元素的跨度")}
                      │   ────┼────       ────┼────
                      └── 4 5 │ 5 6       4 5 │ 5 6
                          7 8 │ 8 9       7 8 │ 8 9
      `)
      break
    case 'concatenate 连接 - 0|1|-1|None|行|列|指定轴':
    case 'stack 堆叠 - 0|1|-1|None|行|列|指定轴':
      if (!arg1) arg1 = '[[a]]'
      if (!arg2) arg2 = '[[b]]'
      this.arr.push(`(${arg1}, ${arg2})`)
      await getAxis()
      // language=Python
      f.inputCode(surplusNoArgs + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      if (funName === 'concatenate') {
        f.info(`
          a = np.array([[1, 2],
                        [3, 4]])
          b = np.array([[5, 6]])

          np.concatenate((a, b), axis=0) ➞ [[1, 2],
                                             [3, 4],
                                             [5, 6]]

          np.concatenate((a, b.T), axis=1) ➞ [[1, 2, 5],
                                               [3, 4, 6]]

          np.concatenate((a, b), axis=None) ➞ [1, 2, 3, 4, 5, 6]
        `)
      } else if (funName === 'stack') {
        f.info(`
          a = np.array([1, 2, 3])
          b = np.array([4, 5, 6])
          np.stack((a, b)) ➞ [[1, 2, 3],
                               [4, 5, 6]]

          np.stack((a, b), axis=-1) ➞ [[1, 4],
                                        [2, 5],
                                        [3, 6]]
        `)
      }
      break
    case 'c_ 第二轴连接 列连接 ↓↓↓':
    case 'r_ 第一轴连接 行连接 ↓↓↓':
      if (_.size(f.args) === 0) {
        f.args.push(f.lastExpression || '[[arr]]', '[[other]]')
      } else if (_.size(f.args) === 1) {
        f.args.push('[[other]]')
      }
      this.arr.push(...f.args)

      // language=Python
      f.inputCode(surplusNoArgs + `
          np.${_.startsWith(child, 'c') ? 'c_' : 'r_'}[${_.join(this.arr, ', ')}]
      `)
      f.info(`
        np.c_[[[1, 2], [3, 4]], [[4, 5], [7, 8]]] ➞ [[1, 2, 4, 5],
                                                      [3, 4, 7, 8]]

        np.r_[[[1, 2], [3, 4]], [[4, 5], [7, 8]]] ➞ [[1, 2],
                                                      [3, 4],
                                                      [4, 5],
                                                      [7, 8]]
      `)
      break
    case 'vstack (纵向|竖直)堆叠':
    case 'hstack (横向|水平)堆叠':
    case 'columnStack 列堆叠':
    case 'dstack 深度堆叠':
      if (!arg1) arg1 = '[[a]]'
      if (!arg2) arg2 = '[[others]]'
      // language=Python
      f.inputCode(surplusNoArgs + `
          np.${funName}((${arg1}, ${arg2}))
      `)
      f.info(`
        a = np.array((1,2,3))
        b = np.array((2,3,4))

        np.vstack((a,b)) ➞ [[1 2 3]
                             [4 5 6]]

        np.dstack((a,b)) ➞ [[1 4]
                             [2 5]
                             [3 6]]

        np.column_stack((a,b)) ➞ [[1 2]
                                   [2 3]
                                   [3 4]]

        np.dstack((a,b)) ➞ [[[1 2]
                              [2 3]
                              [3 4]]]
      `)
      break
    case 'tile 重复 - 按形状':
    case 'repeat 重复 - 按元素 None|0|1|-1|行|列|指定轴':
      this.arr.push(f.lastExpression)

      if (funName === 'tile') {
        this.arr.push(`[[n|shape]]`)
      } else {
        this.arr.push(`[[n|repeats]]`)
        await getAxis()
      }

      // language=Python
      f.inputCode(surplusNoArgs + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        a = np.array([1, 2])

        np.tile(a, 2) ➞ [1 2 1 2]
        np.tile(a, (2, 2))  ➞ [[1, 2, 1, 2],
                                [1, 2, 1, 2]]

        np.repeat(a, (1, 2)) ➞ [1, 2, 2]
        np.repeat([[1, 2],
                   [3, 4]], (1, 2), axis=0) ➞ [[1, 2],
                                                [3, 4],
                                                [3, 4]]
      `)
      break
    // endregion
    // region update
    case 'delete 删除元素 - None|0|1|-1|行|列|指定轴':
      this.hasCase = true
    case 'insert 插入元素 - None|0|1|-1|行|列|指定轴':
      this.arr.push(f.lastExpression, `[[index|arr]]`)
      if (funName === 'insert') this.arr.push(`[[value|arr]]`)
      await getAxis()

      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)

      if (!this.hasCase) {
        f.info(`
          a = np.array([[1, 1], [2, 2]])

          np.insert(a, 1, 33) ➞ [ 1, 33,  1,  2,  2]

          np.insert(a, 1, [11, 22], axis=1) ➞ [[ 1, 11,  1],
                                                [ 2, 22,  2]]

          np.insert(a, [0, 1], [[11], [22]], axis=1) ➞ [[11,  1, 11,  1],
                                                         [22,  2, 22,  2]]
        `)
        break
      }

      f.info(`
        arr = np.array([[1, 2, 3, 4],
                        [5, 6, 7, 8],
                        [9, 10, 11, 12]])

        np.delete(arr, 1, axis=0) ➞ [[ 1,  2,  3,  4],
                                      [ 9, 10, 11, 12]]

        np.delete(arr, np.s_[::2], axis=1) ➞ [[ 2,  4],
                                               [ 6,  8],
                                               [10, 12]]

        np.delete(arr, [0, -1], axis=None) ➞ [ 2,  3,  4,  5,  6,  7,  8,  9, 10, 11]
      `)
      break
    case 'append ad 追加 - None|0|1|-1|行|列|指定轴':
      this.arr.push(f.lastExpression, '[[other]]')
      await getAxis()
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        a = np.arange(6).reshape(2, 3)
        b = np.array([[11, 22], [33, 44]])

        np.append(a, b) ➞ [ 0,  1,  2,  3,  4,  5, 11, 22, 33, 44]

        np.append(a, b, axis=-1) ➞ [[ 0,  1,  2, 11, 22],
                                     [ 3,  4,  5, 33, 44]]
      `)
      break
    case 'unique 去重 - None|0|1|-1|行|列|指定轴':
      this.arr.push(f.lastExpression, '[[other]]')
      await getAxis()
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        np.unique([1, 1, 2, 2]) ➞ [1, 2]
        np.unique([[1, 1], [2, 2]]) ➞ [1, 2]
        np.unique([[1, 1], [2, 2]], axis=-1) ➞ [[1],
                                                [2]]
      `)
      break
    case 'trimZeros 删除首尾的0 - start|end':
      this.arr.push(f.lastExpression)
      this.propName = 'trim'
      if (this.propName) this.propName += '='
      if (f.hasChildWord('start')) {
        this.arr.push(`${this.propName}'f'`)
      } else if (f.hasChildWord('end')) {
        this.arr.push(`${this.propName}'b'`)
      }
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        a = np.array((0, 0, 1, 2, 0))
        np.trim_zeros(a) ➞ [1, 2]
        np.trim_zeros(a, 'f') ➞ trimStart
        np.trim_zeros(a, 'b') ➞ trimEnd
        np.trim_zeros((0, 1, 2, 0)) ➞ (1, 2)
      `)
      break
    case 'flip 翻转 - None|0|1|-1|行|列|指定轴':
    case 'fliplr (水平|横向|列)翻转':
    case 'flipud (竖直|纵向|行)翻转':
      this.arr.push(f.lastExpression)
      if (funName === 'flip') await getAxis()
      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        a = np.arange(4).reshape((2,2))
        np.flip(a) ➞ [[3 2]
                       [1 0]]
                      • ${f.t("所有轴都翻转")}
                      • = a[::-1,::-1]
                      • = np.flip(a, axis=(0, 1)) ${f.t("指定多个轴")}

        np.flip(a, axis=1) ➞ [[1 0]
                               [3 2]]
                              • = np.flipud(a)
                              • = a[:,::-1]

        np.flip(a, axis=1) ➞ [[2, 3],
                               [0, 1]]
                              • = np.fliplr(a)
                              • = a[::-1]
      `)
      break
    case 'roll 滚动 - None|0|1|-1|行|列|指定轴':
      this.arr.push(f.lastExpression, '[[shift|shiftsOfAxis]]')
      await getAxis()

      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        a = np.arange(8)
        np.roll(a, 2) ➞ [6, 7, 0, 1, 2, 3, 4, 5]

        a = np.arange(8).reshape((2, 4))
        np.roll(a, 2) ➞ [[6, 7, 0, 1],
                          [2, 3, 4, 5]]
                         • axis=None ${f.t("扁平迭代滚动")}
                         • ${f.t("所有轴都滚动")}

        np.roll(a, (2, 1), axis=(1, 0)) ➞ [[8, 9, 5, 6, 7],
                                            [3, 4, 0, 1, 2]]
                                           • ${f.t("分别指定每个轴的滚动")}
                                           • ${f.t("指定多个的轴")}
      `)
      break
    case 'rot90 旋转90度 - 指定轴':
      this.arr.push(f.lastExpression, `[[${f.t("逆时针旋转次数")}]]`)
      if (await matchesNumpyOption('指定轴')) this.arr.push(`axis=(${f.end})`)

      // language=Python
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        a = np.array([[0, 1, 2],
                      [3, 4, 5]])

        np.rot90(a, 1) ➞ [[2, 5],
                           [1, 4],
                           [0, 3]]
                          • ${f.t("逆时针旋转 1 个 90°")}

        a = np.arange(8).reshape((2,2,2))
        np.rot90(a, 1, (1,2)) ➞ [[[1, 3],
                                  [0, 2]],

                                 [[5, 7],
                                  [4, 6]]]
      `)
      break
    case 'sort 排序 np':
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${lastExpression})
      `)
      break
    // endregion
    // region find
    case 'argmax 最大值索引':
    case 'nanargmax 最大值索引':
    case 'argmin 最小值索引':
    case 'nanargmin 最小值索引':
      f.info(`
        np.${funName} ${f.t("返回索引")}
      `)
    case 'countNonzero 非零 数量':
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${lastExpression}[[(, axis=-1) ${f.t("默认当一维数组")}]])
      `)
      break
    case '每行最大值索引':
      this.axis = 1
      this.hasCase = true
    case '每列最大值索引':
      this.funName = 'argmax'
      if (!this.hasCase) this.axis = 0
      this.hasCase = true
    case '每行最小值索引':
      if (!this.hasCase) this.axis = 1
      this.hasCase = true
    case '每列最小值索引':
      if (!this.hasCase) this.axis = 0
      this.funName = this.funName || 'argmin'
      f.inputCode(surplusNoLastExpression + `
          np.expand_dims(${f.lastExpression}.${this.funName}(axis=${this.axis}), axis=1)
      `)
      break
    case 'nonzero 非零元素的位置':
    case 'flatnonzero  非零元素的位置':
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${lastExpression})
      `)
      break
    case 'searchsorted (查找/查询)(排位/排序/位置) 靠(左/右)':
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${lastExpression}, [[ e | arr ]])
      `)
      // language=HTML
      f.info(`
        ${f.t("查找插入元素保持顺序的索引")}
        1. ${f.t("查询插入元素的索引")}
        2. ${f.t("维持顺序")}

        a = np.array([2, 3, 1])
        a.searchsorted(3) # ➞ 1
        a = np.array([1, 2, 3])
        a.searchsorted(3) # ➞ 2
      `)
      break
    case 'extract 提取 摘录 挑选':
      f.inputCode(surplusNoLastExpression + `
          np.${funName}([[condition: arr%3==0]], ${lastExpression})
      `)
      f.info(`
        ${f.t("返回索引")}
      `)
      break
    case 'clip 截取':
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${lastExpression}, [[min]], [[max]])
      `)
      break
    case 'where 选择元素 类似三目表达式':
      f.inputCode(surplusNoLastExpression + `
        np.${funName}(${lastExpression}[[${lastExpression}>0 ${f.t("多条件+括号")}:(a>0)&(a<9)]][[(, ${lastExpression}) trueValue,  falseValue]])
      `)
      this.hasCase = true

    case 'putmask 修改满足条件的值':
    case 'place 修改满足条件的值':
    case `copyto 拷贝到另一个数组 深拷贝 - 条件`:
      if (funName == 'copyto') {
        this.arr.push(`[[to]]`, f.lastExpression || '[[from]]')
        if (await matchesNumpyOption('条件')) this.arr.push(`where=${f.lastExpression}[[${f.lastExpression}>0]]`)
        // language=Python
        f.inputCode(surplusNoLastExpression + `
            np.${funName}(${_.join(this.arr, ', ')})
        `)
      } else if (!this.hasCase) {
        f.inputCode(surplusNoLastExpression + `
          np.${funName}(${f.lastExpression}, ${lastExpression}[[${lastExpression}>0 ${f.t("多条件+括号")}:(a>0)&(a<9)]], [[[destArr]]])
        `)
      }
      f.info(`
        a = np.array([[10, 20, 30],
                      [40, 50, 60],
                      [70, 80, 90]])
        b = np.array([[1, 2, 3],
                      [4, 5, 6],
                      [7, 8, 9]])

        where
          np.where((a > 20) & (b < 8), a, b) ➞ [[ 1  2 30]
                                                 [40 50 60]
                                                 [70  8  9]]
        place | putmask
          np.place(b, b>5, [11,22])
            b ➞ [[ 1  2  3]
                  [ 4  5 11]
                  [22 11 22]]
        copyto
          np.copyto(a, b)
            a ➞ [[1, 2, 3],
                  [4, 5, 6],
                  [7, 8, 9]]
          np.copyto(a, b, where=b>5)
            a ➞ [[10 20 30]
                  [40 50  6]
                  [ 7  8  9]]
      `)
      break
    case 'put 修改指定索引的值 - raise|异常|wrap|循环|clip|夹紧':
      if (!this.hasCase) {
        this.arr.push(f.lastExpression || '[[arr]]', '[[indices]]', '[[destArr]]')
        await getMode()
        f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
        `)
      }
      this.hasCase = true
    case 'put_along_axis 沿指定轴 修改指定索引的值 - 0|1|-1|行|列|指定轴':
      if (!this.hasCase) {
        this.arr.push(f.lastExpression || '[[arr]]', '[[indices]]', '[[destArr]]')
        this.arr.push(`axis=-1`)
        await getAxis()
        f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
        `)
      }
      this.hasCase = true
      if (!this.hasCase) {
        f.inputCode(surplusNoLastExpression + `
          np.${funName}(${f.lastExpression}, ${lastExpression}[[${lastExpression}>0 ${f.t("多条件+括号")}:(a>0)&(a<9)]], [[[destArr]]])
        `)
      }
      f.info(`
        put
          a = np.arange(5)
          np.put(a, [0, 99], [11, 22], mode='clip')
            a ➞ [11,  1,  2,  3, 22]

        put_along_axis
          a = np.array([[1, 2, 3],
                        [4, 5, 6]])
          np.put_along_axis(a, np.array([[1],
                                         [0]]), [[88],
                                                 [99]], axis=1)
                                                • ${f.t("shape 一致")}
          a ➞ [[ 1 88  3]
                [99  5  6]]
      `)
      break
    case 'indices 指定形状的索引 网格索引 框选 - 直接调用':
      if (!(f.arg1 && f.arg2)) {
        this.arr.push(`([[shape]])`)
      } else if (!f.arg2) {
        this.arr.push(`(${f.arg1}, ${f.n1})`)
      } else {
        this.arr.push(`(${f.arg1}, ${f.arg2})`)
      }
      if (/\[\s*$/g.test(surplusNoArgs) || (await matchesNumpyOption('直接调用'))) this.arr.push(`sparse=True`)
      f.inputCode(surplusNoArgs + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      this.hasCase = true
    case 'ix_ 网格索引 - 离散索引':
      if (!this.hasCase) {
        this.arr.push(f.lastExpression || `[[[rowArr]]]`, '[[[colArr]]]')
        // language=HTML
        f.inputCode(f.surplusNoLastExpression + `
          np.ix_(${_.join(this.arr, ', ')})
        `)
      }
      f.info(`
        a = np.arange(16).reshape(4, 4) ➞ [[ 0  1  2  3]
                                            [ 4  5  6  7]
                                            [ 8  9 10 11]
                                            [12 13 14 15]]
        ${f.t("连续网格")} -------------------------
        row, col = np.indices((3, 3), sparse=True)
        a[row, col] ➞ [[ 0,  1,  2],
                        [ 4,  5,  6],
                        [ 8,  9, 10]]

        ${f.t("直接切片调用:")}
        a[np.indices((3, 3), sparse=True)] ➞ [[ 0,  1,  2],
                                               [ 4,  5,  6],
                                               [ 8,  9, 10]]

        ${f.t("离散网格")} -------------------------
        a[np.ix_([0, 1], [2, 4])] ➞ [[1, 3],
                                      [5, 7]]

      `)
      break
    case 'ravelMultiIndex 扁平(二维|多维)索引 - (行|列)优先':
    case 'unravelIndex 一维索引 to (二维|多维)索引 - (行|列)优先':
      this.arr.push(f.lastExpression || `[[[multiIndex]]]`, '([[shape]])')
      if (await matchesNumpyOption('行 行优先')) {
        this.arr.push(`order='C'`)
      } else if (await matchesNumpyOption('列 列优先')) {
        this.arr.push(`order='F'`)
      }
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        multi_index = np.array([[0, 1, 2, 3],[0, 1, 2, 3]])
        np.ravel_multi_index(multi_index, (4, 4)) ➞ [ 0,  5, 10, 15]

        [[ 0  1  2  3]
         [ 4  5  6  7]
         [ 8  9 10 11]
         [12 13 14 15]] ➞ [[ 0         ]
                            [    5      ]
                            [      10   ]
                            [         15]] ➞ [ 0,  5, 10, 15]

         ${f.t("逆向")}
         np.unravel_index([0, 5, 10, 15], (4, 4)) ➞ ([0, 1, 2, 3],
                                                      [0, 1, 2, 3])
      `)
      break
    case 'take 拿|取 from indices - None|0|1|-1|行|列|指定轴':
    case 'takeAlongAxis 分别(拿|取) - None|0|1|-1|行|列|指定轴':
      this.arr.push(f.lastExpression || `[[arrLike]]`, '[[indices]]')
      await getAxis()
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        a = np.arange(6).reshape(2,3) ➞ [[0 1 2]
                                          [3 4 5]]

        np.take(a, [0, 1], axis=-1) ➞ [[0 1]
                                        [3 4]]

        np.take(np.arange(16)+10, [[0, 1],
                                   [2, 3],
                                   [4, 5]]) ➞ [[10, 11],
                                                [12, 13],
                                                [14, 15]]
                                               ✦ ${f.t("扩维")}

        ai_max=np.expand_dims(a.argmax(axis=-1), axis=-1) ➞ [[2]
                                                              [2]]
        np.take_along_axis(a, ai_max, axis=-1) ➞ [[2],
                                                   [5]]
                                                  ✦ ${f.t("沿指定轴分别取")}
      `)
      break
    case 'choose 按列选取 每列选一个 - raise|异常|wrap|循环|clip|夹紧':
      this.arr.push(`[[indices]]`, f.lastExpression || '[[sourseArr]]')
      await getMode()
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        sourse = [[ 0,  1,  2,  3],
                  [10, 11, 12, 13],
                  [20, 21, 22, 23],
                  [30, 31, 32, 33]]
                    ↑   ↑   ↑   ↑   ${f.t("对应列选指定行")}
        np.choose([ 0,  1,  2,  3], sourse, mode='raise') ➞ [ 0, 11, 22, 33]
        np.choose([ 0,  1,  2,  4], sourse, mode='wrap')  ➞ [ 0, 11, 22, 3]
        np.choose([ 0,  1,  2,  9], sourse, mode='clip')  ➞ [ 0, 11, 22, 33]
      `)
      break
    case 'compress 压缩 保留指定元素 - None|0|1|-1|行|列|指定轴':
      this.arr.push(`[[bools]]`, f.lastExpression || '[[arr]]')
      await getAxis()
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        a = np.array([[1, 2],
                      [3, 4],
                      [5, 6]])

        np.compress([0,1,1], a, axis=0) ➞ [[3, 4],
                                            [5, 6]]

        np.compress([0,1], a, axis=0) ➞ [[3, 4]]
                    |
                    ${f.t("size 可以小于 a.size")}

        np.compress([False, True], a, axis=1) ➞ [[2],
                                                  [4],
                                                  [6]]
      `)
      break
    case 'select 按条件选择 - 指定默认值':
      this.arr.push('[[condlist]]', f.lastExpression || '[[arr]]')
      if (await matchesNumpyOption('指定-默认值')) this.arr.push(`default=${f.end}`)
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        a = np.arange(6)
        condlist = [a<3, a>3]
        choicelist = [a, a**2] ➞ [array([0, 1, 2, 3, 4, 5]),
                                   array([ 0,  1,  4,  9, 16, 25])]

        np.select(condlist, choicelist, 0) ➞ [ 0,  1,  2,  0, 16, 25]
      `)
      break
    case '索引 拆分':
      f.inputCode(surplusNoLastExpression + `
          list(zip(*${lastExpression}))
      `)
      f.info(`
        ${f.t("索引拆分")}
        ([r...], [c...]) ➞ [(r, c)...]
      `)

      break
    case 'nanToNum to0 空值转为零':
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${f.lastExpression})
      `)
      break
    case 'applyAlongAxis 一维-调用 - 0|1|-1|None|行|列|指定轴':
      this.arr.push('[[fun]]', '[[axis]]', f.lastExpression)
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        b = np.array([[1,2,3],
                      [4,5,6],
                      [7,8,9]])
        np.apply_along_axis(np.diag, -1, b) ➞ [[[1 0 0]
                                                 [0 2 0]
                                                 [0 0 3]]

                                                [[4 0 0]
                                                 [0 5 0]
                                                 [0 0 6]]

                                                [[7 0 0]
                                                 [0 8 0]
                                                 [0 0 9]]]
      `)
      break
    case 'applyOverAxes 多维-重复调用':
      this.arr.push('[[fun]]', f.lastExpression, `[${f.end}]`)
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        a = np.arange(18).reshape(2,3,3) ➞ [[[ 0  1  2]
                                              [ 3  4  5]
                                              [ 6  7  8]]

                                             [[ 9 10 11]
                                              [12 13 14]
                                              [15 16 17]]]

        np.apply_over_axes(np.sum, a, [0, -1]) ➞ [[[33]
                                                    [51]
                                                    [69]]]
      `)
      break
    case 'vectorize 生成调用函数':
      this.arr.push(f.lastExpression || '[[fun]]')
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        app = np.vectorize(lambda a, b: a+b) ➞ [[0 1 2]
                                                 [3 4 5]
                                                 [6 7 8]]

        np.arange(9).reshape(3,3) ➞ [[ 2,  3,  4],
                                      [ 5,  6,  7],
                                      [ 8,  9, 10]]
      `)
      break
    case 'frompyfunc 转换(python|原生)函数为np函数':
      this.arr.push(f.lastExpression || '[[fun]]', `[[${f.t("输入参数个数(1)")}]]`, `[[${f.t("返回结果个数(1)")}]]`)
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
           ['0o12' '0o36' '0o144']
         ↑ -----------------------------------------
           oct_array = np.frompyfunc(oct, 1, 1)
           oct_array(np.array((10, 30, 100)))
      `)
      break
    case 'piecewise 按条件调用 分段调用':
      this.arr.push(f.lastExpression || '[[fun]]', `[[[${f.t("条件")}]]]`, `[[[${f.t("对应方法")}]]]`)
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
           [-1. -1. -1.  1.  1.  1.]
         ↑ -----------------------------------------
           x = np.linspace(-2.5, 2.5, 6)
           np.piecewise(x, [x < 0, x >= 0], [-1, 1])

           [2.5 1.5 0.5 0.5 1.5 2.5]
         ↑ -----------------------------------------
           x = np.linspace(-2.5, 2.5, 6)
           np.piecewise(x, [x < 0, x >= 0], [lambda x: -x, lambda x: x])
      `)
      break
    case 'nditer 迭代器 for - 读|写|读写 多个':
      this.isSimple = true
      this.size = _.size(f.args)
      if (this.size > 1) this.isSimple = false

      if (this.size > 1) {
        this.arr.push(`[${_.join(f.args, ', ')}]`, '[]',)
      } else {
        this.arr.push(`[${f.lastExpression || '[[arr]]'}]`, '[]',)
      }

      if (await matchesNumpyOption('读写')) {
        if (this.size > 1) {
          let arr = []
          for (let i = 0; i < this.size; i++) {
            arr.push('[\'readwriter\']')
          }
          this.arr.push(`[${_.join(arr, ', ')}_]`)
        } else {
          this.arr.push(`[['readwriter']]`)
        }
        this.isSimple = false
      } else if (await matchesNumpyOption('读')) {
        if (this.size > 1) {
          let arr = []
          for (let i = 0; i < this.size; i++) {
            arr.push('[\'readonly\']')
          }
          this.arr.push(`[${_.join(arr, ', ')}_]`)
        } else {
          this.arr.push(`[['readonly']]`)
        }
        this.isSimple = false
      } else if (await matchesNumpyOption('写')) {
        if (this.size > 1) {
          let arr = []
          for (let i = 0; i < this.size; i++) {
            if (i === this.size - 1) {
              arr.push('[\'writeonly\', \'allocate\']')
            } else {
              arr.push('[\'readonly\']')
            }
          }
          this.arr.push(`[${_.join(arr, ', ')}_]`)
        } else {
          this.arr.push(`[['readwriter']]`)
        }
        this.isSimple = false
      } else {
        if (this.size > 1) {
          let arr = []
          for (let i = 0; i < this.size; i++) {
            arr.push('[\'readonly\']')
          }
          this.arr.push(`[${_.join(arr, ', ')}_]`)
        } else {
          this.arr.push(`[[[[('readonly')|readwriter|writeonly|allocate]]]]`)
        }
      }

      if (await matchesNumpyOption('多个')) this.isSimple = false

      if (this.isSimple) {
        this.arr.length = 0
        this.arr.push(f.lastExpression || `[[arr]]`)
      }

      if (this.size >= 3) {
        this.els = 'x, y, z'
      } else if (this.size === 2) {
        this.els = 'x, y'
      } else {
        this.els = 'x'
      }
      this.iter = _.join(this.arr, ', ')
      f.inputCode(surplusNoArgs + `
          with np.${funName}(${this.iter}) as it:
              for ${this.els} in it:
                  [[(y[${f.isCode() ? '....' : '...'}]=x)]]
              ${_.includes(this.iter, 'write') ? '[[(b=it.operands[-1])]]' : ''}
      `)
      f.info(`
        np.nditer([x, out], [], [['readonly'],['writeonly','allocate']])
                                |
                                readonly
                                writeonly
                                readwrite
                                allocate  ${f.t("为 None 时会分配")}
      `)
      break
    case 'ndenumerate 索引迭代器 foriv forkv':
      this.arr.push(f.lastExpression || '[[arr]]')
      f.inputCode(surplusNoLastExpression + `
          for i, e in np.${funName}(${_.join(this.arr, ', ')}):
              ${f.end}
      `)
      break
    case 'ndindex 索引迭代器 fori':
      this.arr.push(f.lastExpression ? f.lastExpression + '.shape' : '[[shape]]')
      f.inputCode(surplusNoLastExpression + `
          for i in np.${funName}(${_.join(this.arr, ', ')}):
              ${f.end}
      `)
      break
    case 'nested_iters 嵌套迭代器':
      this.arr.push(f.lastExpression, '[[0], [1, 2]][[axes]]', '[\'multi_index\']')
      f.inputCode(surplusNoLastExpression + `
          i, j = np.${funName}(${_.join(this.arr, ', ')})
          for x in i:
               for y in j:
                    [[j.multi_index: y]]
      `)

      f.info(`
        a = np.arange(2*3*3).reshape(2, 3, 3)
        i, j = np.nested_iters(a, [[0], [1, 2]], ['multi_index'])
        for x in i:
             for y in j:
                  j.multi_index: y
      `)
      break
    case 'flat 值迭代器 forv':
      // @i18n flatValueIterator
      this.arr.push(f.lastExpression || '[[arr]]')
      f.inputCode(surplusNoLastExpression + `
          for e in np.${funName}:
              ${f.end}
      `)
      break
    case 'Arrayterator 缓冲迭代器 ':
      this.arr.push(f.lastExpression || '[[arr]]', 'buf_size')
      f.inputCode(surplusNoLastExpression + `
          for subarr in np.lib.${funName}(${_.join(this.arr, ', ')}):
              ${f.end}
      `)
      break
    // endregion
    // region caculate
    case 'exp 常数指数':
    case 'exp2 二进制指数':
    case 'log 常数对数 ↓↓↓':
    case 'log10 常用对数 ↓↓↓':
    case 'log2 二进制对数 ↓↓↓':
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${f.lastExpression})
      `)
      break
    case 'add 加':
      // @i18n addNumbers
    case 'subtract 减':
    case 'multiply 乘':
      // @i18n multiplyNumbers
    case 'divide 除':
    case 'power 次方 指数幂':
    case 'mod 余数 取模':
      // @i18n remainderValues
    case 'fmod 余数 取模 - 带符号':
    case 'divmod 商和余数':
    case 'gcd 最大公约数':
    case 'lcm 最小公倍数':
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${f.lastExpression}, ${f.n2})
      `)
      break
    case 'dot 点积':
      this.hasCase = true
    case 'matmul 矩阵相乘':
      this.hasCase = true
    case 'multiDot 多个点积 - 快速|优化':
      f.formatArgs()
      if (this.hasCase) {
        // language=HTML
        f.inputCode(f.surplusNoArgs + `
          np.${funName}(${_.join(f.args, ', ')})
        `)
        break
      }
      this.hasCase = true


      f.currentImport = 'from numpy.linalg import multi_dot'
      // language=Python
      f.inputCode(f.surplusNoArgs + `
          ${funName}([${_.join(f.args, ', ')}])
      `)
      break
    case 'vdot 向量点积 ':
      f.info(`
        ${f.t("线性代数中, 点积的结果是一个标量(只有数值, 无方向)")}
        ${f.t("变一维 ➞ 对应位置 ➞ 相乘 ➞ 相加")}
        a=[1,2]
        b=[11,22]
        a∙b = 1*11 + 2*22 = 55

        a=[1,2,3]
        b=[1,2,3]
        a∙b = 1 + 4 + 9 = 14

        a=[[1,2],
           [3,4]]
        b=[[1,2],
           [3,4]]
        a∙b = 1 + 4 + 9 + 16 = 40
      `)
    case 'inner 内积 相乘然后相加':
      this.hasCase = true
    case 'tensordot 张量积 - 双点积|并积|点积':
      f.formatArgs()
      if (!this.hasCase) {
        if (await matchesNumpyOption('双点积')) {
          f.args.push(`2`)
        } else if (await matchesNumpyOption('点积')) {
          f.args.push(`1`)
        } else {
          f.args.push(`0`)
        }

        // language=HTML
        f.info(`
          ${f.t("并集(张量积): 向量×向量 ➞ 矩阵 (扩维)")}
          ${f.t("点积")}
          ${f.t("双点积: 对应位置 相乘 ➞ 相加 (降维)")}
        `)
      }
      this.hasCase = true
      // language=HTML
      f.inputCode(f.surplusNoArgs + `
        np.${funName}(${_.join(f.args, ', ')})
      `)
      break
    case 'outer 外积':
    case 'kron 克罗内克积':
      f.formatArgs()
      // language=HTML
      f.inputCode(f.surplusNoArgs+`
        np.${funName}(${_.join(f.args, ', ')})
      `)
      f.info(`
        a = [[1, 2],
             [3, 4]]

        b = [[1, 1],
             [1, 11]]

        np.outer(a, b) ―→ [[ 1  1  1 11]
                           [ 2  2  2 22]
                           [ 3  3  3 33]
                           [ 4  4  4 44]]

        np.kron(a, b)  ―→ [[ 1  1  2  2]
                           [ 1 11  2 22]
                           [ 3  3  4  4]
                           [ 3 33  4 44]]
      `)
      break
    case 'einsum 爱因斯坦求和约定 - 优化|指定 点积|dot|内积|inner|对角线和|trace':
      for (let i = 0; i < _.size(f.args); i++) {
        this.arr.push(`ij`)
      }
      this.rule = `${_.join(this.arr, ',')}->${f.end}`

      if (_.size(this.arr) === 2) {
        if ((await matchesNumpyOption('点积')) || f.hasChildWord('dot')) {
          this.rule = `ik,kj->ij`
        } else if ((await matchesNumpyOption('内积')) || f.hasChildWord('inner')) {
          this.rule = `ik,jk->ij`
        } else if ((await matchesNumpyOption('对角线和')) || f.hasChildWord('trace')) {
          this.arr.push(`ii`)
        }
      }

      if (await matchesNumpyOption('优化')) {
        f.args.push(`optimize=True`)
      } else if (await matchesNumpyOption('指定')) {
        f.args.push(`optimize=np.einsum_path('${this.rule}', ${_.join(f.args, ', ')})[0]`)
      }
      // language=HTML
      f.inputCode(f.surplusNoArgs + `
        np.${funName}('${this.rule}', ${_.join(f.args, ', ')})
      `)
      this.hasCase = true
    case 'einsumPath 爱因斯坦优化路径':
      if (!this.hasCase) {
        // language=HTML
        f.inputCode(f.surplusNoArgs + `
          np.${funName}('${_.join(this.arr, ',')}->${f.end}', ${_.join(f.args, ', ')})[0]
        `)
      }
      this.hasCase = true
      // language=HTML
      f.info(`
        ii->i ${f.t("取对角线")}
        ij->ji ${f.t("转置")}

        ij-> ${f.t("求和")}
        ii ${f.t("对角线和")}
        ij->i ${f.t("按行求和")}
        ij->j ${f.t("按列求和")}
        i...->i ${f.t("除第一个维度剩下的累加")}
        ...j->j ${f.t("除最后一个维度剩下的累加")}
        ...,...-> ${f.t("对应位置相乘相加")}

        ik,kj->ij dot
        ik,jk->ij inner
        ...,...->... ${f.t("对应位置相乘")}
      `)
      break
    case 'trace 矩阵的迹 - 对角线和':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        np.${funName}(${f.lastExpression})
      `)
      break;



    case 'reciprocal 求倒 倒数':
    case 'sqrt 平方根 开方 开平方':
    case 'cbrt 立方根 开立方':
    case 'square 平方':
    case 'absolute 绝对值':
    case 'maximum 最大值':
      // @i18n maximumValue
    case 'minimum 最小值':
      // @i18n minimumValue
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${f.lastExpression})
      `)
      break
    case 'negative 负值 符号取反':
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${f.lastExpression})
      `)
      // language=HTML
      f.info(`
        np.negative([1,-1]) # ➞ [-1, 1]

        x1 = np.array(([1, -1]))
        -x1  # ➞ [-1, 1]
      `)
      break
    case 'fft 傅里叶-变换':
    case 'ifft 傅里叶 逆变换':
      f.inputCode(surplusNoLastExpression + `
          np.fft.${funName}(${f.lastExpression})
      `)
      break

    // endregion
    // region bit
    case 'bitwiseAnd 位与 - 位运算(&)':
    case 'bitwiseOr 位或 - 位运算(|)':
    case 'bitwiseXor 位异或 - 位运算(^)':
    case 'leftShift 位左移 - 位运算(<<)':
    case 'rightShift 位右移 - 位运算(>>)':
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${f.lastExpression}, ${f.end})
      `)
      break
    case 'invert 位(反转|取反) - 位运算(~)':
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${f.lastExpression})
      `)
      break
    case 'binaryRepr 二进制字符串 - 指定宽度':
      this.arr.push(f.lastExpression)
      if (await matchesNumpyOption('指定-宽度')) this.arr.push(`width=${f.end}`)
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      // language=HTML
      f.info(`
        ${f.t("只支持数值(不支持数组)")}
        np.binary_repr(3) ➞ '11'
      `)
      break
    case 'baseRepr 指定进制字符串 - 16|十六进制|8|八进制':
      this.arr.push(f.lastExpression, `base=16${f.end}`)
      if (f.hasChildWord('16') || (await matchesNumpyOption('十六-进制'))) {
        this.arr.push(`base=16`)
      } else if (f.hasChildWord('8') || (await matchesNumpyOption('八-进制'))) {
        this.arr.push(`base=8`)
      }
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'packbits 二进制 打包为 uint8 - None|0|1|-1|行|列|指定轴':
    case 'unpackbits uint8 解包为 二进制 - None|0|1|-1|行|列|指定轴':
      this.arr.push(f.lastExpression)
      await getAxis()
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        a = np.array([[0, 1, 1],   0110 0000  ${f.t("末尾补零")}
                      [1, 0, 1]])  1010 0000
        b = np.packbits(a, axis=-1) ―→ [[ 96]
                                        [160]]

        a = np.array([[7], [23]], dtype=np.uint8)
        np.unpackbits(a, axis=-1) ―→ [[0, 0, 0, 0, 0, 1, 1, 1],
                                      [0, 0, 0, 1, 0, 1, 1, 1]]
      `)
      break
    // endregion
    // region triangle
    case 'sin 正弦':
    case 'cos 余弦':
    case 'tan 正切':
    case 'arcsin 反正弦':
    case 'arccos 反余弦':
    case 'arctan 反正切':
    case 'hypot 直角三角形 求斜边':
    case 'rad2deg 弧度转度':
    case 'degrees 弧度转度':
    case 'deg2rad 度转弧度':
    case 'radians 度转弧度':
    case 'sinh 双曲正弦':
    case 'cosh 双曲余弦':
    case 'tanh 双曲正切':
    case 'arcsinh 反双曲正弦':
    case 'arccosh 反双曲余弦':
    case 'arctanh 反双曲正切':
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${f.lastExpression || f.end})
      `)
      break
    // endregion
    // region compare
    case 'greater 大于':
    case 'greaterEqual 大于等于':
      // @i18n greaterEqualValues
    case 'less 小于':
      // @i18n lessValues
    case 'lessEqual 小于等于':
      // @i18n lessEqualValues
    case 'equal 等于':
      // @i18n equalValues
    case 'notEqual 不等':
      // @i18n notEqualValues
    case 'logicalAnd 且 - 逻辑(&)':
    case 'logicalOr 或 - 逻辑(|)':
    case 'logicalXor 异或 - 逻辑':
    case 'logicalNot 非 - 逻辑':
    case 'maximum 最大值组合':
      // @i18n maximumElements
    case 'fmax 最大值组合':
    case 'minimum 最小值组合':
      // @i18n minimumElements
    case 'fmin 最小值组合':
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${f.lastExpression}, ${f.end})
      `)
      break
    // endregion
    // region aggregate
    case 'prod 求积 乘积':
    case 'nanprod 求积 乘积 - 空值算1':
    case 'sum 求和':
    case 'nansum 求和':
    case 'cumprod 累积乘积':
    case 'nancumprod 累积乘积 - 空值算1':
    case 'cumsum 累积总和':
    case 'nancumsum 累积总和 - 空值算0':
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${f.lastExpression}[[axis (, axis=)]]${dtypeProp})
      `)
      break
    // endregion
    // region str
    case 'add str 连接':
      // @i18n addStrings
      this.arr.push(f.lastExpression, '[[other]]')
      f.inputCode(surplusNoLastExpression + `
          np.char.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'multiply str 乘':
      // @i18n repeatStrings
      this.arr.push(f.lastExpression, `[[i|arr]]`)
      f.inputCode(surplusNoLastExpression + `
          np.char.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'mod str 格式化':
      // @i18n formatStrings
      this.arr.push(`[[format|arr]]`, f.lastExpression)
      f.inputCode(surplusNoLastExpression + `
          np.char.${funName}(${_.join(this.arr, ', ')})
      `)
      // language=HTML
      f.info(`
        np.char.mod('$%.2f', [1, 2, 3]) ➞ ['$1.00', '$2.00', '$3.00']
      `)
      break
    case 'capitalize 首字母大写':
      this.arr.push(f.lastExpression)
      f.inputCode(surplusNoLastExpression + `
          np.char.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'center 字符串居中 - 指定填充':
    case 'ljust 左对齐 - 指定填充':
    case 'rjust 左对齐 - 指定填充':
      this.arr.push(f.lastExpression, `width=${f.n1}`)
      if (await matchesNumpyOption('指定-填充')) this.arr.push(`fillchr='${f.end}'`)
      f.inputCode(surplusNoLastExpression + `
          np.char.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'decode 解码':
    case 'encode 编码':
      this.arr.push(f.lastExpression, `encoding='[[(utf_8)]]'`)
      f.inputCode(surplusNoLastExpression + `
          np.char.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'expandtabs 制表符替换成空格':
      this.arr.push(f.lastExpression, `tabsize=${f.end}`)
      f.inputCode(surplusNoLastExpression + `
          np.char.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'lower 小写':
    case 'upper 大写':
      this.arr.push(f.lastExpression)
      f.inputCode(surplusNoLastExpression + `
          np.char.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'strip trim - 指定':
    case 'lstrip trimStart - 指定':
    case 'rstrip trimEnd - 指定':
      this.arr.push(f.lastExpression)
      if (await matchesNumpyOption('指定')) this.arr.push(`'[[-=]]'`)
      f.inputCode(surplusNoLastExpression + `
          np.char.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'split 分割':
      // @i18n stringSplit
    case 'partition 分割一次':
      this.arr.push(f.lastExpression, `'[[sep]]'`)
      f.inputCode(surplusNoLastExpression + `
          np.char.${funName}(${_.join(this.arr, ', ')})
      `)
      // language=HTML
      f.info(`
        np.char.split(['a-b-c'], '-') ➞ ['a', 'b', 'c']
        np.char.partition(['a-b-c'], '-') ➞ ['a', '-', 'b-c']
      `)
      break
    case 'splitlines 按行分割':
      this.arr.push(f.lastExpression)
      f.inputCode(surplusNoLastExpression + `
          np.char.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'zfill 左边补零':
      this.arr.push(f.lastExpression, `width=${f.n1}`)
      f.inputCode(surplusNoLastExpression + `
          np.char.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'equal str 相等':
      // @i18n stringEqual
    case 'notEqual str 不相等':
      // @i18n stringNotEqual
    case 'greaterEqual str 大于等于':
      // @i18n stringGreaterEqual
    case 'lessEqual str 小于等于':
      // @i18n stringLessEqual
    case 'great str 大于':
    case 'less str 小于':
      // @i18n stringLess
    case 'compareChararrays str 比较':
      this.arr.push(f.lastExpression, `[[other]]`)
      if (_.startsWith(child, 'compareChararrays')) this.arr.push(`'[[< <= == >= > !=]]'`, `[[isTrimEnd]]`)
      f.inputCode(surplusNoLastExpression + `
          np.char.${funName}(${_.join(this.arr, ', ')})
      `)
      // language=HTML
      f.info(`
        ${f.t("比较前 会删除末尾空格")}
      `)
      break

    case 'count str 数量':
      this.arr.push(f.lastExpression, `'[[sub]]'`)
      f.inputCode(surplusNoLastExpression + `
          np.char.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'startswith 以什么开头 开头为 - start|end':
    case 'endswith 以什么结尾 结尾为 - start|end':
    case 'find str 查找第一个 - start|end':
    case 'rfind str 查找最后一个 - start|end':
    case 'index str 查找第一个 - start|end 未找到异常':
    case 'rindex str 查找最后一个 - start|end 未找到异常':
      this.arr.push(f.lastExpression, `'[[sub]]'`)
      if (f.hasChildWord('start')) this.arr.push(`start=[[start]]`)
      if (f.hasChildWord('end')) this.arr.push(`end=[[endend]]`)
      f.inputCode(surplusNoLastExpression + `
          np.char.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    case 'isalpha (全是|都是)字母':
    case 'isalnum (全是|都是)字母数字':
    case 'isdecimal 十进制':
    case 'isdigit 数字':
    case 'isnumeric 数字':
    case 'islower 小写':
    case 'isupper 大写':
    case 'isspace (全是|都是)空白字符':
      this.arr.push(f.lastExpression)
      f.inputCode(surplusNoLastExpression + `
          np.char.${funName}(${_.join(this.arr, ', ')})
      `)
      f.info(`
        np.char.isalpha(['ab', "中", 'a1', 'a+'])
        ―→              [True, True, False, False]
        np.char.isspace([' ', "\\t", '\\n', '　'])
        ―→              [True, True, True, True]
        np.char.isalnum(['a?', "神", 'a1', '1'])
        ―→              [False, True, True, True]

        np.char.isdecimal(['12', '4.99', '123A'])
        ―→                [True, False, False]
        np.char.isdigit(['12', '4.99', '123A'])     ${f.t("同上")}
        ―→              [True, False, False]
        np.char.isnumeric(['12', '4.99', '123A'])   ${f.t("同上")}
        ―→                [True, False, False]

        np.char.islower(['ab', "中", 'a1', 'a+'])
        ―→              [True, False, True, True]
        np.char.isupper(['AB', "中", 'a1', 'A+'])
        ―→              [True, False, False, True]
      `)
      break
    case 'strLen 字符串长度':
      this.arr.push(f.lastExpression)
      f.inputCode(surplusNoLastExpression + `
          np.char.${funName}(${_.join(this.arr, ', ')})
      `)
      break
    // endregion
    // region plot
    case 'plot 正弦波':
      f.inputCode(argStr + `
          import matplotlib.pyplot as plt
          x = np.linspace(0, 2*np.pi, num=100)
          plt.plot(x, np.sin(x))
          plt.show()
      `)
      break
    case '画多条线':
      f.inputCode(argStr + `
          plt.plot(t, s.real, label='Re')
          plt.plot(t, s.imag, '--', label='Im')
      `)
      break
    case '三维坐标':
      // language=HTML
      f.inputCode(argStr + `
        import numpy as np
        import matplotlib.pyplot as plt
        import pylab as p

        k, b = np.mgrid[1:3:30j, 4:6:30j]  # ${f.t("复数表示点数")}

        f_kb = 3 * k ** 2 + 2 * b + 1

        ax = plt.subplot(111, projection='3d')
        ax.plot_surface(k, b, f_kb, rstride=1, cstride=1)
        ax.set_xlabel('k')
        ax.set_ylabel('b')
        ax.set_zlabel('ErrorArray')
        p.show()
      `)
      break
    // endregion
    // region float
    case 'isfinite 有限':
    case 'isinf 无穷':
    case 'isnan (非|不是)数值':
    case 'isnat (非|不是)时间':
    case 'signbit 小于零':
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${f.lastExpression})
      `)
      break
    case 'modf 返回小数和整数部分':
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${f.lastExpression})
      `)
      // language=HTML
      f.info(`
        np.modf(1.5) # (0.5, 1)
      `)
      break
    case 'copysign 复制符号':
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${f.lastExpression}, [[from]])
      `)
      // language=HTML
      f.info(`
        np.copysign(1.3, -1) # -1.3
      `)
      break
    case 'ldexp 二进制合并得到浮点数 - x1*2**x2':
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${f.lastExpression}, [[x2]])
      `)
      this.hasCase = true
    case 'frexp 二进制分解浮点数 分解为尾数和二进制指数':
      if (!this.hasCase) {
        // language=HTML
        f.inputCode(surplusNoLastExpression + `
          mantissa, exponent = np.${funName}(${f.lastExpression})
        `)
      }
      // language=HTML
      f.info(`
        ${f.t("浮点数值 = 尾数 * 底数 ^ 指数")}
        ${f.t("二进制浮点数")} x1*2**x2
        ldexp frexp ${f.t("逆向操作")}

        ma, ex = np.frexp(np.arange(3))
        np.ldexp(ma, ex) # [0., 1., 2.]
      `)
      break
    case 'round 四舍五入 舍入 精度':
      this.arr.push(`${f.lastExpression}`)
      if (await matchesNumpyOption('精度')) this.arr.push(`[[${f.t("精度")}]]`)
      f.inputCode(surplusNoLastExpression + `
          np.${funName}_(${_.join(this.arr, ', ')})
      `)
      break
    case 'floor 向下取整':
    case 'trunc 截断小数 - 同floor':
    case 'ceil 向上取整':
      f.inputCode(surplusNoLastExpression + `
          np.${funName}(${f.lastExpression})
      `)
      break
    // endregion
    // region linear algebra
    case 'det 行列式':
    case 'inv 逆矩阵':
    case 'qr 分解 - 正交三角':
      if (!this.hasCase) {
        f.info(`
          Q ${f.t("正交矩阵")}
          R ${f.t("上三角形矩阵")}

          a = np.array([[0, 3, 1],
                        [0, 4, -1],
                        [2, 1, 2]])
          q, r = np.linalg.qr(a)

          q —→ [[ 0   -0.6 -0.8]
                [-0   -0.8  0.6]
                [-1    0    0  ]]

          r —→ [[-2   -1   -2  ]
                [ 0   -5    0.2]
                [ 0    0   -1.4]]
        `)
      }
      this.hasCase = true
    case 'cholesky 分解 - 平方根法':
      if (!this.hasCase) {
        f.info(`
          A = np.array([[1, -2j],
                        [2j, 5]])
          L = np.linalg.cholesky(A)

          A = L∙L.T.conj()


          a = [[1, 0],
               [0, 4]]
          np.linalg.cholesky(a) -> [[1 0]
                                    [0 2]]
        `)
      }
      this.hasCase = true
    case 'eigvals 特征值':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression + `
        np.linalg.${funName}(${f.lastExpression})
      `)
      break
    case 'matrixPower 矩阵次方':
      // language=HTML
      f.inputCode(f.surplusNoLastExpression+`
        np.linalg.${funName}(${f.lastExpression}, [[n]])
      `)
      break
    // endregion
    // region demo
    case 'mask 掩码':
      f.inputCode(surplusNoLastExpression + `
          mask = np.ones(len(${f.lastExpression}), dtype=bool)
          mask[${f.end}] = False
      `)
      // language=HTML
      f.info(`
        a = np.arange(12)
        mask = np.ones(len(a), dtype=bool)
        mask[[0,2,4]] = False
        r = a[mask]
      `)
      break
    case 's_ slice 切片':
      f.inputCode(argStr + `
          np.s_[${f.end}]
      `)
      // language=HTML
      f.info(`
        np.delete(arr, np.s_[::2], 1)
      `)
      break
    case '一维数组 demo - 2|3|4|5|6|7|8|9':
      this.n = _.first(f.search.match(/\d/g))
      if (this.n) {
        this.n = parseInt(this.n)
        for (let i = 0; i < this.n; i++) {
          this.arr.push(i + 1)
        }
        // language=HTML
        f.inputCode(f.argStr + `
          [${_.join(this.arr, ', ')}]
        `)
      }
      break
    case '二维数组 demo - 2|3|4|5|6|7|8|9':
      this.r = _.first(f.search.match(/\d+/g))
      this.c = _.last(f.search.match(/\d+/g))
      if (this.r) {
        this.r = parseInt(this.r)
        this.c = parseInt(this.c)

        let n = 0
        for (let i = 0; i < this.r; i++) {
          let arr = []
          for (let i = 0; i < this.c; i++) {
            n++
            arr.push(n)
          }
          this.arr.push(`[${_.join(arr, ', ')}]`)
        }
        // language=HTML
        f.inputCode(f.argStr + `
          [${_.join(this.arr, ',\n' + _.repeat(' ', _.size(f.argStr) + 1))}]
        `)
      }
      break
    // endregion

  }
}




