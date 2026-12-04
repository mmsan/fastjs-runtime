// >>> c
// @id 2dtzAuqv3zes2fKfMojoGm
import * as logJsModule from "../../0-0/log.js";

const {infoFormat} = logJsModule

function getVarName() {
  return _.first(f.surplusNoLastExpression.match(/(?<=^\s*)[a-zA-Z$_][a-zA-Z$0-9_]*(?=\s*=)/) || []);
}


export async function main({child, argStr}) {
  let lastExpressionUpper = _.toUpper(_.snakeCase(f.lastExpression)) || f.end
  
  
  switch(child) {
    // region preprocessor
    case 'include 引入 包含 - math1':
      this.dest = `"${f.end}"`
      if(f.has1) {
        this.dest = '<math.h>'
      }
      await f.inputSync(`
        #include ${this.dest}
      `)
      break
    case 'define 定义-宏 - 默认1 当前文件2 行号3 编译-日期4 编译-时间5 符合标准6 调用函数名7 省略号对应参数8':
    case 'h - 默认1 当前文件2 行号3 编译-日期4 编译-时间5 符合标准6 调用函数名7 省略号对应参数8':
      if(f.funName === 'h') {
        f.funName = 'define'
      }
      this.names = {
        [`__LINE__  ${f.t("当前宏所在行号")}`]: f.has2,
        [`__FILE__  ${f.t("当前文件名")}`]: f.has3,
        [`__DATE__  ${f.t("编译日期")}`]: f.has4,
        [`__TIME__  ${f.t("编译时间")}`]: f.has5,
        [`__STDC__  ${f.t("编译器是否符合C标准")}`]: f.has6,
        [`__STDC_VERSION__  ${f.t("标准版本")}`]: f.has6,
        [`__func__  ${f.t("调用函数名")}`]: f.has7,
        [`__VA_ARGS__  ${f.t("省略号对应参数")}`]: f.has8,
      }
      
      this.namesStr = ''
      _.forOwn(this.names, (name, k) => {
        this.namesStr += k + '\n        '
      })
      
      this.info = `
        'c
        // # ${f.t("串化")}
        #define JOIN_STR(x,y,z) #x#y#z
        JOIN_STR(a,b,c) ➞ 'abc'
        
        // ## ${f.t("粘合")}
        #define JOIN(x,y,z) x##y##z
        JOIN(a,b,c) ➞ abc
        JOIN(a,,c) ➞ ac
        '
        
        ${this.namesStr}
      `
      // language=HTML
      this.infoArgs = `
        #define CALL(name, ...) name(__VA_ARGS__)
        CALL(printf, "%d\\n", 100);
      `
      if(f.has8) this.info += this.infoArgs
      
      f.info(this.info)
      for(let [k, v] of Object.entries(this.names || {})) {
        if(v) {
          // language=HTML
          await f.inputSync(f.argStr + `
            ${_.split(k, /\s+/g)[0]}
          `)
          return
        }
      }
    
    
    case 'undef 取消宏':
      this.name = _.first(f.argStr.match(/^\s*(?<name>[a-zA-Z$_][a-zA-Z$0-9_]*)\b/) || [])
      
      if(this.name) {
        this.nameUpper = _.toUpper(_.snakeCase(this.name))
        f.argStr = _.replace(f.argStr, new RegExp(`${_.escapeRegExp(this.name)}`, ''), this.nameUpper)
        f.argStrTrim = _.trim(f.argStr)
      }
      
      
      if(f.has1) {
        // language=c
        await f.inputSync(`
          #ifndef ${this.nameUpper}
          #define ${f.argStrTrim}
          #endif
        `)
        return
      }
      
      // xx(a) a+2 ➞ xx(a) ((a)+2)
      if(!f.isEndSpace && /[+\-*\/]/g.test(f.argStr)) {
        let regex = /^(?<pre>\s*[a-zA-Z$_][a-zA-Z$0-9_]*\((?<vars>.*?)\)\s*)(?<other>.*)$/g
        let matchArr
        while ((matchArr = regex.exec(f.argStr)) != null) {
          let pre = matchArr.groups.pre
          let vars = matchArr.groups.vars
          let other = matchArr.groups.other
          
          if(/^([a-zA-Z$_][a-zA-Z$0-9_]*\s*,?\s*)+$/g.test(vars)) {
            _.forEach(_.split(vars, /\s*,\s*/g), (v, i) => {
              other = _.replace(other, new RegExp(`\\b${_.escapeRegExp(v)}\\b`, 'g'), `(${v})`)
              other = _.replace(other, new RegExp(`\\(\\(${_.escapeRegExp(v)}\\)\\)`, 'g'), `(${v})`)
            })
            if(!/^\(.*?\)$/g.test(other)) {
              other = `(${other})`
            }
            f.argStr = pre + other
            f.argStrTrim = _.trim(f.argStr)
          }
        }
      }
      
      // language=c
      await f.inputSync(`
        #${f.funName} ${_.trim(f.argStr)}
      `)
      break
    
    case 'byte - 字节宏':
      this.def = 'unsigned char'
      // language=HTML
      await f.inputSync(`
        #define ${f.funName} ${this.def}
      `)
      break
    case 'once 保护头文件 一次 - 避免多次包含':
      // language=c
      await f.inputSync(f.surplusNoLastExpression + `
        #pragma once
      `)
      break
    
    case '条件编译 - else1':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        #if ${lastExpressionUpper}
        ${f.n1}
        ${f.has1 && '#else'}__emptyRemove__
        #endif
      `)
      break
    case 'ifndef 未定义':
    case 'ifdef 定义了':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        #${f.funName} ${lastExpressionUpper}
        ${f.n1}
        #endif
      `)
      break
    case 'pragma 特定选项':
      // language=HTML
      await f.inputSync(`
        #${f.funName} ${f.argStrTrim}
        ${f.n1}
        #endif
      `)
      break
    case '指令 - elif1 else2':
      if(f.has1) {
        f.funName = 'elif'
        this.expression = ` ${lastExpressionUpper}`
      } else if(f.has2) {
        f.funName = 'else'
      }
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        #${f.funName}${this.expression}
        ${f.n1}
        #endif
      `)
      break
    
    // endregion
    // region common
    case `fun - 原型1 抽象1 接口1 数组2 ${f.types}`:
      let [nameFn, ...args] = f.args
      let ts = f.getTypesFromSearch()
      this.typeR = _.first(ts) || 'void'
      ts.shift()
      
      if(f.has2 && _.size(ts) <= 1 && _.size(args) <= 1) {
        if(!_.size(args)) {
          args.push('arr')
        }
        args[0] += '[]'
        args.push('n')
        ts.push('int')
        ts.push('int')
      }
      _.forEach(args, (arg, i) => {
        this.arr.push(`${ts[i] || this.typeR} ${arg}`)
      })
      
      if(f.has1) {
        await f.inputSync(f.surplusNoArgs + `
          ${this.typeR} ${nameFn}(${_.join(this.arr, ', ')});
        `)
        break
      }
      
      await f.inputSync(f.surplusNoArgs + `
        ${this.typeR} ${nameFn}(${_.join(this.arr, ', ')}){
          ${f.end}
        }
      `)
      break
    
    
    case 'scanf 输入 - str1 .字符串1 float2 .小数2 int':
    case 'gets 输入 - 所有字符':
      this.format = '%d'
      this.type = 'int '
      this.varName = `&${f.lastExpression || f.end}`
      if(f.has1) {
        this.format = '%s'
        this.type = 'char *'
        this.varName = f.lastExpression || f.end
      } else if(f.has2) {
        this.type = 'float '
        this.format = '%f'
      }
      this.def = `${this.type}${_.trimStart(this.varName, '&')};`
      
      if(f.funName === 'gets') {
        this.format = null
        this.varName = f.lastExpression || f.end
      }
      if(this.format) {
        this.arr.push(`"${this.format}"`)
      }
      
      // language=HTML
      f.info(`
        scanf("%s", str)  [  How are you] ➞ str = "How"
        gets(str)         [  How are you] ➞ str = "  How are you"
      `)
      
      
      this.arr.push(`${this.varName}`)
      
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${this.def}
        printf("input ${_.trimStart(this.varName, '&')}: ");
        fflush(stdout);
        ${f.funName}(${_.join(this.arr, ', ')});
      `)
      break
    
    
    case 'bool - 初始化1 .init1 指针2':
    case 'int - 初始化1 .init1 指针2':
    case 'short - 初始化1 .init1 指针2':
    case 'float .fl - 初始化1 .init1 指针2':
    case 'double .db - 初始化1 .init1 指针2':
    case 'long - 初始化1 .init1 指针2':
    case 'uint - 初始化1 .init1 指针2':
    case 'ushort - 初始化1 .init1 指针2':
    case 'ufloat .fl - 初始化1 .init1 指针2':
    case 'udouble .db - 初始化1 .init1 指针2':
    case 'ulong - 初始化1 .init1 指针2':
      this.default = f.dStr
    case 'uchar - 初始化1 .init1 指针2':
      this.default = f.dStr
    case 'char - 初始化1 .init1 指针2':
      this.hasCase = true
    case 'str - 初始化1 .init1 指针2':
    case 'ints - 初始化1 .init1':
    case 'longs - 初始化1 .init1':
    case 'floats .fls - 初始化1 .init1':
    case 'doubles .dbs - 初始化1 .init1':
      if(!this.hasCase) {
        this.size = f.dStr
      }
      let isArg = /^\s*[a-zA-Z$_][a-zA-Z$0-9_]*\(/g.test(f.argStr)
      
      f.has1 = f.has1 || f.isEndSpace
      this.isArr = false
      
      let pattern = /(?<=^(const )?)(?<type>\s*[a-zA-Z$_][a-zA-Z$0-9_]*)\*?\s+\*?(?<name>[a-zA-Z$_][a-zA-Z$0-9_]*)/g
      let isChangeType = pattern.test(f.argStr)
      switch(f.funName) {
        case 'ints':
        case 'longs':
        case 'floats':
        case 'doubles':
          this.isArr = true
          let t = f.funName.substring(0, _.size(f.funName) - 1)
          this.def = `${t} ${f.lastExpression}[${(!f.has1 || f.n1) ? (this.size || f.n1) : ''}]`
          if(isArg) {
            this.defBefore = `${t} ${f.lastExpression}[${this.size || f.n1}]${f.endSemicolon}`
            this.def = f.lastExpression
          } else if(!f.has1) this.def += f.endSemicolon
          break
        case 'str':
          if(isChangeType) {
            f.funName = 'char *'
          } else {
            this.isArr = true
            this.def = `char *${f.lastExpression}`
            if(this.size) {
              this.size = parseInt(this.size)
              this.size += 1
              this.def = `char ${f.lastExpression}[${this.size}]`
            }
            
            if(isArg) {
              this.defBefore = `char ${f.lastExpression}[${this.size || f.n1}]${f.endSemicolonSure}`
              this.def = f.lastExpression
            } else if(!f.has1) this.def += f.endSemicolon
            break
          }
        case 'int':
        case 'bool':
        case 'short':
        case 'char':
        case 'long':
        case 'float':
        case 'double':
        case 'uint':
        case 'ushort':
        case 'uchar':
        case 'ulong':
        case 'ufloat':
        case 'udouble':
          f.funName = _.replace(f.funName, /^u/g, 'unsigned ')
          if(isChangeType) {
            f.argStr = _.replace(f.argStr, pattern, '$<type> $<name>')
            f.funName += ' '
            f.funName = _.replace(f.funName, / \* /g, ' *')
            await f.inputSync(_.replace(f.argStr, /(?<=(const )?)(unsigned )?[a-zA-Z$_][a-zA-Z$0-9_]*\s+/, f.funName + (f.has2 && '*')))
            return
          }
          this.def = `${f.funName} ${f.lastExpression}`
          if(isArg) {
            this.defBefore = `${f.funName} ${f.lastExpression}${f.endSemicolonSure}`
            this.def = `${f.has2 && '&'}${f.lastExpression}`
          } else if(!f.has1 && !this.default) this.def += f.endSemicolon
          break
        default:
          break
      }
      
      if((this.default || f.has1) && !isArg) {
        switch(f.funName) {
          case 'str':
            this.init = ` = "${f.end}"${f.endSemicolon}`
            break
          case 'char':
            this.init = ` = '${f.end}'${f.endSemicolon}`
            
            break
          default:
            if(!this.isArr) {
              this.init = ` = ${this.default || f.end}${f.endSemicolon}`
            } else {
              this.init = ` = {${f.end}}${f.endSemicolon}`
            }
            break
        }
        
      }
      
      // language=HTML
      await f.inputSync(`
        ${this.defBefore}__emptyRemove__
        ${f.surplusNoLastExpression}${this.def}${this.init}
      `)
      break
    case `to - ${f.types}`:
      let type = _.first(f.getTypesForIn())
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        (${type})${f.lastExpression}
      `)
      break
    case 'z 指针':
      if(f.searchArgStr) {
        // language=HTML
        await f.inputSync(f.surplusNoLastExpression + `
          ${f.lastExpression} = &${f.searchArgStr}${f.endSemicolon}
        `)
        return
      }
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        &${f.lastExpression}
      `)
      break
    case '通用指针':
      if(_.endsWith(f.surplusNoLastExpression, ';')) {
        f.argStr = _.trimEnd(f.argStr, ';')
        f.initArgStr()
        f.surplusNoLastExpression = _.replace(f.surplusNoLastExpression, /^\s*[a-zA-Z$_][a-zA-Z$0-9_]*\b\s*\*$/g, '')
      }
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        void *${f.lastExpression}${_.isEmpty(_.trim(f.surplusNoLastExpression)) ? f.endSemicolon : ''}
      `)
      break
    case '函数指针':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        void (*${f.lastExpression})(${f.end})${f.endSemicolon}
      `)
      break
    case 'malloc 分配内存 .分配':
      this.hasCase = true
    case 'calloc 分配内存 .分配 - 清零 .清空':
      f.info(`
        str = malloc(n+1)
                     └──── ${f.t("字节数")}
      
        arr = calloc(n, sizeof(int))
                     │  │
                     │  └──── ${f.t("每个元素的字节数")}
                     └─────── ${f.t("元素数量")}
      `)
      
      let varName = getVarName()
      let ifNull = '__emptyRemove__'
      if(varName) {
        ifNull = `
        if(${varName} == NULL) {
          printf("No space left!");
          ${f.end}
        }
        `
        ifNull = _.trim(ifNull)
      }
      
      if(this.hasCase) {
        await f.inputSync(f.surplusNoLastExpression + `
          ${f.funName}(sizeof(${f.lastExpression || '[[sizeBytes]]'}))${f.end}${f.endSemicolon}
          ${ifNull}
        `)
        break
      }
      
      this.hasCase = true
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.funName}([[(1)]], sizeof(${f.lastExpression || '[[sizeBytesOfItem]]'}))${f.end}${f.endSemicolon}
        ${ifNull}
      `)
      
      break
    case 'memset 初始化':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.funName}(${f.lastExpression}, 0, sizeof(${f.lastExpression}));
      `)
      break
    case 'free 释放内存 .释放':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.funName}(${f.lastExpression})${f.endSemicolon}
      `)
      break
    // endregion
    // region declaration
    case 'restrict 受限指针 不共享内存':
      // language=HTML
      f.info(`
        ${f.t("restrict 内存单元不共享(多指针 ➞ 同一内存单元)")}
      `)
    
    function getRegExp(hasConst) {
      let regExp = new RegExp(`(?<=(${f.isInParenthesis ? '' : '^|'}\\(|,)\\s*(const )${hasConst ? '' : '?'})(?<type>[a-zA-Z$_][a-zA-Z$0-9_]*)\\s*\\*?(?=[^,]*$)`, '')
      return regExp
    }
      
      this.arg = _.replace(f.argStr, getRegExp(true), `$<type>* ${f.funName} `)
      if(this.arg == f.argStr) {
        this.arg = _.replace(f.argStr, getRegExp(), `$<type>* ${f.funName} `)
      }
      
      this.arg = _.replace(this.arg, new RegExp(`(?<=${f.funName})\\s{2,}`, 'g'), ' ')
      this.arg = _.replace(this.arg, new RegExp(`(${f.funName}\\s+){2,}`, 'g'), '')
      // language=HTML
      await f.inputSync(this.arg)
      break
    case 'static .st 静态存储期 - private':
      f.info(`
        'c
        // ${f.t("块外 都为 静态存储期 文件作用域")}
        static int b; // ${f.t("内部链接(private 仅当前文件可访问)")}
        
        void f(int arr[static 3]){
          //           └── arr size >= 3 ➞ ${f.t("有助于提高性能")}
          static int j; // ${f.t("静态存储期 块级作用域 ✦初始化只执行一次")}
        }
        '
      `)
      this.hasCase = true
    case 'inline 内联函数':
      if(!this.hasCase) {
        f.info(`
          ${f.t("内联函数")}
            ${f.t("频繁调用的函数 ➞ 减少额外开销(调用函数+函数返回) ➞ 机器指令代替")}

          average.h
          'c
          #ifndef AVERAGE_H
          #define AVERAGE_H
          
          inline double average(double a, double b) {
            return (a + b) / 2;
          }
          
          #endif // AVERAGE_H
          '
          
          average.c
          'c
          #include "average.h"
          
          extern double average(double a, double b); // ➞ ${f.t("外部链接")}
          '
        `)
        this.hasCase = true
      }
    case 'register 存到寄存器':
      if(!this.hasCase) {
        // language=HTML
        f.info(`
          ${f.t("变量 ➞ 寄存器(更快, 一般由编译器自动优化, 视为提示)")}
          ${f.t("可用于形参")}
        `)
        this.hasCase = true
        if(f.isInParenthesis) {
          f.argStr = _.replace(f.argStr, /([,(]\s*)(?=[^,(]*$)/g, `$1${f.funName} `)
          
          await f.pasteWithoutPosition(f.argStr)
          return
        }
        f.delOppositionFromArgstr('volatile')
      }
    case 'volatile 易变 - 不优化变量':
      if(!this.hasCase) {
        f.info(`
          ${f.t("!register 提示编译器不要优化变量")}
          'c
          unsigned char *p; // ➞ ${f.t("键盘输入的最近一个字符")}
          while(){
            ${f.t("等待输入...")}
            buffer[i] = *p;
            if(buffer[i++] == '\\n')
              break;
          }
          '
          '
          ${f.t("循环中没有改变 p")}
          ${f.t("编译器优化: p ➞ 寄存器")}
          volatile unsigned char *p; // ➞ ${f.t("易变 不优化")}
          '
        `)
        this.hasCase = true
        f.delOppositionFromArgstr('register')
      }
    
    case 'typedef 定义-类型':
      f.argStr = _.replace(f.argStr, new RegExp(`([a-zA-Z$_][a-zA-Z$0-9_]*\\b\\s*)*${_.escapeRegExp(f.funName)}\\b`, 'g'), v => {
        this.has = true
        return ''
      })
      
      if(_.includes(f.argStrEncode, '(') && f.funName !== 'register') {
        f.error(f.t("{name} 不能用于形参").replace('{name}', f.funName), true)
        return
      }
      
      if(this.has) {
        await f.inputSync(f.argStr)
        return
      }
      if(_.endsWith(f.argStrTrim, '{')) {
        f.endSemicolonSure = ''
      }
      // language=HTML
      await f.inputSync(`
        ${f.funName} ${_.trimEnd(f.argStrTrim, ';')}${f.endSemicolonSure}
      `)
      break
    case 'extern - 外部变量 当前不分配':
      this.names = f.argStr.match(/\b[a-zA-Z$_][a-zA-Z$0-9_]*\b/g) || []
      
      if(_.first(this.names) === 'extern') {
        // language=HTML
        await f.inputSync(_.replace(f.argStr, new RegExp(`^extern\\s+`, 'g'), ''))
        return
      }
      if(!_.size(this.names)) {
        // language=HTML
        await f.inputSync(`
          ${f.funName}
        `)
        return
      }
      
      this.body = f.argStrTrim
      
      if(_.includes(this.body, '=')) {
        this.body = `this.names[0]} ${this.names[1]}`
      }
      
      await f.inputSync(`
        ${f.funName} ${_.trimEnd(this.body, ';')};
      `)
      break
    case 'assert 断言':
      // language=HTML
      await f.inputSync(`
        assert(${f.lastExpression || f.end});
      `)
      break
    case '_Static_assert 静态断言':
      // language=HTML
      await f.inputSync(`
        _Static_assert(${f.argStrTrim || '[[condiction]]'}, "[[errorMsg]]");
      `)
      
      // language=HTML
      f.info(`
        ${f.t("是否允许继续编译")}
        _Static_assert(UINT_MAX >= 32767, "Not support this platform.");
      `)
      break
    
    case 'const 只读':
      let s = f.encoderString(f.argStr)
      if(/\(.*,/g.test(s)) {
        s = _.replace(s, /,\s*(?=[^,]*$)/g, ', const ')
      } else if(_.includes(s, '(')) {
        s = _.replace(s, /\(\s*(?=[^(]*$)/g, '(const ')
      } else {
        s = _.replace(s, /^(\s*)/g, '$1const ')
      }
      s = f.decoderString(s)
      await f.inputSync(s)
      break
    
    // endregion
    // region struct
    case 'struct 结构体 - 类型1 .结构体类型1 初始化2 标记3 声明3':
      this.hasCase = true
    case 'union 联合 - 类型1 初始化2 标记3 声明3':
      if(!this.hasCase) {
        this.hasCase = true
        f.info(`
          ${f.t("union 成员共用内存")}
          'c
          union { // ${f.t("匿名")}
            int i;
            double d;
          }; // ${f.t("i d 共用一块内存")}
          '
          
          ${f.t("✦ 组合 struct 提供数据的多个视角 方便操作位域(零存整取 整存零取)")}
          'c
          struct fileDate {
            unsigned int day : 5;
            unsigned int month : 4;
            unsigned int year : 7;
          };
          
          union intDate {
            short intDate;
            struct fileDate;
          };
          '
        `)
      }
      if(f.has2 || f.isEndSpace) {
        this.end = ` = {${f.end}}`
      }
    case 'enum 枚举 - 类型1 标记3 声明3':
      this.els = f.n1
      if(!this.hasCase) {
        this.hasCase = true
        f.lastExpression = f.args.shift()
        f.surplusNoLastExpression = f.surplusNoArgs
        f.args = _.map(f.args, (arg, k) => {
          arg = _.toUpper(_.snakeCase(arg))
          return arg
        })
        if(!_.size(f.beginSpaceStr)) {
          f.has3 = true
        }
        this.els = _.join(f.args, ', ') || f.n1
      }
      this.name = f.lastExpression
      if(f.has1) {
        this.name = _.upperFirst(f.lastExpression)
      }
      this.end = this.end || (!f.has1 && this.name ? f.end : '')
      if(f.has1) f.has3 = false
      if(this.name) this.name = ` ${this.name} `
      if(f.has3) {
        await f.inputSync(f.surplusNoLastExpression + `
          ${f.has1 && 'typedef '}${f.funName}${this.name}{
            ${this.els}
          };
        `)
        return
      }
      
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.has1 && 'typedef '}${f.funName} {
          ${this.els}
        }${_.trimEnd(this.name)}${this.end};
      `)
      
      break
    
    // endregion
    // region arr
    case '结尾':
      f.lastExpression = _.replace(f.lastExpression, /\s*=\s*$/g, '')
      if(!_.endsWith(f.lastExpression, ']')) {
        f.lastExpression += `[[[i]]]`
      }
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.lastExpression} = '\\0';
      `)
      break
    case 'len .size':
        if(_.isEmpty(_.trim(f.surplusNoLastExpression))) {
          // language=HTML
          await f.inputSync(f.surplusNoLastExpression + `
            int len = sizeof(${f.lastExpression}) / sizeof(${f.lastExpression}[0]);
          `)
          return
        }
        // language=HTML
        await f.inputSync(f.surplusNoLastExpression + `
          sizeof(${f.lastExpression}) / sizeof(${f.lastExpression}[0])
        `)
        break
    case 'sizeof 字节大小 .字节数':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        sizeof(${f.lastExpression})
      `)
      break
    // endregion
    // region str
    case 'strlen - 字符串长度 .len .str':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.funName}(${f.lastExpression})
      `)
      break
    case 'strcat 连接 追加':
    case 'strncat 连接 追加 指定长度':
      this.arr.push(f.lastExpression || '[[dest]]')
      this.arr.push(`"${f.n1}"`)
      if(f.dStr) {
        f.funName='strncat'
        this.arr.push(`[[addMaxSize]]`)
      }
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.funName}(${_.join(this.arr, ', ')});
      `)
      break
    case 'strncpy 拷贝字符串':
      this.arr.push(f.lastExpression || '[[dest]]')
      this.arr.push(`"${f.end}"`)
      if(f.funName === 'strncpy') this.arr.push(`sizeof(${this.arr[0]}) - 1`)
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.funName}(${_.join(this.arr, ', ')});
        ${this.arr[0]}[sizeof(${this.arr[0]}) - 1]='\\0';
      `)
      break
    case 'memchr 之后的字符串':
      this.arr.push(f.lastExpression || '[[str]]')
      this.arr.push(`'${f.n1}'`)
      this.arr.push(`strlen(${f.lastExpression})`)
      if(_.isEmpty(_.trim(f.surplusNoLastExpression))) {
        this.prefix=`char* [[(s)]] = `
      }
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${this.prefix}${f.funName}(${_.join(this.arr, ', ')});
      `)
      f.info(`
        'c
        char str[] = "abcd";
        char* ret = memchr(str, 'b', strlen(str)); // bcd
        '
      `)
      break
    case '拼接1 格式化':
      this.size = 100
      if(f.dStr) {
        this.size = parseInt(f.dStr) + 1
      }
      const {infoFormat} = logJsModule
      infoFormat()
      if(f.has1) {
        // language=HTML
        await f.inputSync(f.surplusNoLastExpression + `
          char s[${this.size}];
          snprintf(s, sizeof(s), "[[format %d%s%%]]", ${f.lastExpression}, ${f.end});
        `)
        break
      }
      
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        char s[${this.size}];
        snprintf(s, sizeof(s), "%d${f.n1}", ${f.lastExpression || f.n2});
      `)
    
      break
    case '截取':
      if(f.dStr) {
        f.dStr=f.d+1+''
      }
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        char s[${f.dStr || '[[size]] + 1'}];
        snprintf(s, sizeof(s), "%s", ${f.lastExpression});
      `)
      break
    case 'strcmp .eq equal':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        strcmp(${f.lastExpression}, "${f.end}") ${f.isEndSpace ? '!' : '='}= 0
      `)
      break
    
    case 'json parse new1 .newJson1 newJsonArray2 - arr2':
      if(f.has1){
        // language=HTML
        await f.inputSync(f.surplusNoArgs + `
          cJSON* ${f.lastExpression || 'json'} = ${f.has2 ? 'cJSON_CreateArray' : 'cJSON_CreateObject'}();
          ${f.end}
          cJSON_Delete(${f.lastExpression || 'json'});
        `)
        break
      }
      
      this.name = 'json'
      if(_.size(f.args) === 2) {
        f.lastExpression=f.args[0]
        this.name=f.args[1]
      }
      // parse
      // language=HTML
      await f.inputSync(f.surplusNoArgs + `
        cJSON* ${this.name} = cJSON_Parse(${f.lastExpression});
        ${f.end}
        cJSON_Delete(${this.name});
      `)
      break
    case 'getJson .jsonGet str1 .string1 num2 .number2 int2 float3 double3 arr4 object5':
      this.name = 'v'
      if(_.size(f.args) === 2) {
        f.lastExpression=f.args[0]
        this.name=f.args[1]
      }
      this.v=`char* ${this.name} = cJSON_GetStringValue(${this.name}Json);`
      if(f.has2){
        this.v=`int ${this.name} = (int)cJSON_GetNumberValue(${this.name}Json);`
      } else if(f.has3){
        this.v=`double ${this.name} = cJSON_GetNumberValue(${this.name}Json);`
      } else if(f.has3){
        this.v=`cJSON* ${this.name} = cJSON_GetObjectValue(${this.name}Json);`
      }
      
      if(f.has4){
        await f.inputSync(f.surplusNoArgs + `
          cJSON* arrJson = cJSON_GetObjectItem(${f.lastExpression||'[[json]]'},"${this.name === 'v' ? f.n1 : this.name}");
          cJSON* ${this.name}Json = arrJson->child;
          while(${this.name}Json){
            ${this.v}
            ${f.end}
            ${this.name}Json = ${this.name}Json->next;
          }
        `)
        break
      }
  
      // language=HTML
      await f.inputSync(f.surplusNoArgs + `
        cJSON* ${this.name}Json = cJSON_GetObjectItem(${f.lastExpression||'[[json]]'},"${this.name === 'v' ? f.n1 : this.name}");
        ${this.v}
      `)
      break
    case 'setJson .jsonSet str1 .string1 num2 .number2 int2 float2 double2 object3 arr4':
      this.v=`cJSON_AddStringToObject(${f.lastExpression||'[[json]]'}, "[[key]]", "[[value]]");`
      if(f.has2){
        this.v=`cJSON_AddNumberToObject(${f.lastExpression||'[[json]]'}, "[[key]]", [[value]]);`
      } else if(f.has3){
        this.v=`cJSON_AddObjectToObject(${f.lastExpression||'[[json]]'}, "[[key]]", [[value]]);`
      }
      
      if(f.has4){
        await f.inputSync(f.surplusNoArgs + `
          cJSON* arrJson = cJSON_CreateArray();
          cJSON_AddItemToObject(${f.lastExpression || '[[json]]'}, "[[key]]", arrJson);
          cJSON_AddItemToArray(arrJson, cJSON_Create${f.has2 ? `Number(${f.end})` : `String("${f.end}")`});
        `)
        break
      }
      
      // language=HTML
      await f.inputSync(f.surplusNoArgs + `
        ${this.v}
      `)
      break
    case 'jsons toJsonString - 格式化1':
      // language=HTML
      await f.inputSync(f.surplusNoArgs + `
        char* ${f.lastExpression}Str = cJSON_Print${f.has1 ? '' : 'Unformatted'}(${f.lastExpression});
        ${f.end}
        cJSON_free(${f.lastExpression}Str);
      `)
      break
    // endregion
    // region math
    case 'ceil':
    case 'floor':
    case 'sqrt - 开方':
    case 'abs - 绝对值':
      // language=HTML
      await f.inputSync(f.surplusNoLastExpression + `
        ${f.funName}(${f.lastExpression})
      `)
      break
    // endregion
    default:
      break
  }
}








