/// - 默认参数29
// @id 3GVMe1ctich4Qdj80yHFf7

import {fileURLToPath} from 'node:url'
import {matchesCommandOption} from '../../../utils/command-option-i18n.js'

const commandSourceFile = fileURLToPath(import.meta.url)
const hasLocalizedCommandOption = option => matchesCommandOption(commandSourceFile, option, f.search, f.locale)

export async function main({argStr, child}) {



  let {argsAll, beginSpaceStr, lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)

  let funName = '[[funName]]'
  let args = ''

  if(argsAll || argsAll[0]) {
    funName = argsAll[0] || funName

    if(argsAll[1]) {
      let argArr = [...argsAll]
      argArr.shift()
      args = argArr.join(', ')
    }
  }

  switch(child) {
    case 'fun .fn - export async':
      // @i18n javascriptFunction
      // >>> js
      if(f.hasChildWord('export')) {
        this.arr.push(`export`)
      }
      if(f.hasChildWord('async')) {
        this.arr.push(`async`)
      }

      // demo.fun ] ➞ demo(){}, 对象方法
      if(f.endsWithSpace){
        f.inputCode(`
          ${_.size(this.arr) === 0 ? '' : (_.join(this.arr, ' ') + ' ')}${funName}(${args}) {
            ${f.end}
          },
        `)
        break
      }

      f.inputCode(`
        ${_.size(this.arr) === 0 ? '' : (_.join(this.arr, ' ') + ' ')}function ${funName}(${args}) {
          ${f.end}
        }
      `)

      break
    case `fun .fn - public1 static2 ps3 ${f.types}`:
      // @i18n typedFunction
      // >>> cs | java

      f.info(`
        xx a b\`.fn i32 i64 i64\` ➞ long xx(int a, long b) {}
           └─┼─────┘   │   └──── ${f.tLong({"zh-CN": "剩下的为返回类型", "en": "The remaining type is the return type", "zh-TW": "剩下的為回傳類型", "ja": "残りは戻り値の型", "es": "El tipo restante es el tipo de retorno", "de": "Der verbleibende Typ ist der Rückgabetyp", "fr": "Le type restant est le type de retour", ko: "나머지 형식은 반환 형식"})}
             └─────────┘
      `)

      this.re = []
      if(f.has3){
        this.re.push(`public`)
        this.re.push(`static`)
      } else {
        if(f.has1) {
          this.re.push(`public`)
        }
        if(f.has2) {
          this.re.push(`static`)
        }
      }


      this.name = f.args.shift()
      let ts = f.getTypesForIn()

      f.args = _.map(f.args, (arg, k) => {
        return ts[k]||`[[Type${arg}]]`+' '+arg
      })
      for(let i = 0; i < _.size(f.args); i++) {
        ts.shift()
      }
      this.re.push(`${ts[0] || 'void'}`)

      // language=JAVA
      f.inputCode(`
        ${_.join(this.re, ' ')} ${this.name}(${_.join(f.args, ',')}) {
          ${f.end}
        }
      `)
      break

    case 'fun - 测试|test':
      // @i18n pythonTestFunction
      // >>> py
      if(!this.hasCase) {
        funName = _.replace(funName, /^test_/g, '')
        funName = 'test_' + funName
      }
      this.hasCase = true
    case 'as async':
      // >>> py
      if(!this.hasCase) {
        f.currentImport = `import asyncio`
        if(_.includes(f.trimmedArgText, '(')) {
          // language=HTML
          f.inputCode(f.leadingWhitespace + `
            async ${f.trimmedArgText}
          `)
          break
        }
        this.async = 'async '
      }
      this.hasCase = true
    case 'py':
    case '生成器':
    // >>> py
    case 'def':
      // >>> py
      this.body = '[[end nsoyf]]'
      if((await f.matchPinyinInSearch('生成器') || hasLocalizedCommandOption('generator'))) {
        this.body = '[[yield xxx]]'
      }
      if(!/[(\[{]/g.test(argStr)) {

        let isForClass = f.endsWithSpace && _.size(f.leadingWhitespace) > 0
        this.arr.length = 0
        if(isForClass) {
          this.arr.push(`self`)
        }

        this.arr.push(..._.split(args, /\s*,\s*/g))
        if(f.has29) {
          this.arr.push(`*args`, `**kwargs`)
        }
        f.inputCode(`
            ${this.async}def ${funName}(${_.join(this.arr, ', ')}):
                ${this.body}
            ${f.keepSpace}
        `)
        return
      }


      this.fn = await f.inputDefineFun(_.join(_.split(f.args, /[ ,]+/g), ', '))
      f.inputCode(this.funDefine + `
          ${f.beforeArgs}${this.fn}
      `)
      break

    case '通用':
      // >>> py
      args = args ? args + ', *args, **kwargs' : '*args, **kwargs'
      f.inputCode(`
          def ${funName}(${args}):
              ${f.end}
          ${f.keepSpace}
      `)
      break

    case '方法 通用':
      // >>> py
      args = args ? args + ', *args, **kwargs' : '*args, **kwargs'
      f.inputCode(`
          def ${funName}(${beginSpaceStr.includes(' ') ? 'self' + (args ? ', ' + args : args) : args}):
              ${f.end}
          ${f.keepSpace}
      `)
      break
    default:
      break
  }

}




