// !>>> md
// >>> \.js\b(?!\.)
// @id 1kGHuLgCpayWsPtyuU6eot
export async function main({argStr, child}) {


  let i = await f.getLogId()
  argStr = argStr.trim()
  let {lastExpression, argStrTrim, beginSpaceStr} = f.getArg(argStr)

  let argName = argStrTrim ? ' ' + argStrTrim.replace(/['"`]/g, '') : ''

  let vLine = ':' + '|'
  let name = `${(i + '').padStart(3,'   ')} ${vLine}${argName} `
  const elapsedTimeLabel = f.tLong({
    'zh-CN': '耗时',
    en: 'Elapsed time',
    'zh-TW': '耗時',
    ja: '経過時間',
    es: 'Tiempo transcurrido',
    de: 'Verstrichene Zeit',
    fr: 'Temps écoulé',
   ko: "소요 시간"})
  switch (child) {
    case '耗时':
      // @i18n elapsedTime
      // >>> js
      if (f.isEditFast()) {
        // language=HTML
        f.inputCode(`
          let time${i} = new Date() // f.log ("${name}${elapsedTimeLabel}")
          ${argStrTrim}__emptyRemove__
          f.show(['${name}${elapsedTimeLabel}：'+ (new Date() - time${i}) + 'ms'], true)
        `)
        break
      }
      // language=JavaScript
      f.inputCode(`
        console.time('${name}')
        ${argStrTrim}__emptyRemove__
        console.timeEnd('${name}')
      `)
      break
    case '耗时 ':
      // @i18n elapsedTime
      // >>> java
      // language=HTML
      f.inputCode(`
        long time${i} = System.currentTimeMillis(); // System.out.println ("${name}${elapsedTimeLabel}")
        ${argStrTrim}__emptyRemove__
        System.out.println ("${name}${elapsedTimeLabel}: "+(System.currentTimeMillis()-time${i})+"ms");
      `)
      break
    case '耗时  ':
      // @i18n elapsedTime
      // >>> c#
      // language=HTML
      f.inputCode(`
        var time${i} = DateTime.Now; // Log.Show("${name}${elapsedTimeLabel}")
        ${argStrTrim}__emptyRemove__
        Log.Show("${name}${elapsedTimeLabel}: " + DateTime.Now.Subtract(time${i}).TotalMilliseconds+"ms");
      `)
      break
    case '耗时   ':
      // @i18n elapsedTime
      // >>> py
      if (!f.isEndSpace) {
        f.currentImport = 'import time'

        this.time = 'time.time()'
        if(f.fDot) {
          this.time = 'f.time.time()'
        }
        let msg = `print(f'${name}${elapsedTimeLabel}: {round((${this.time} - time${i})*1000, 3)} ms')`
        if (f.isEditFast()) {
          msg = `f.show(title=f'${name}${elapsedTimeLabel}: {round((${this.time} - time${i})*1000, 3)} ms')`
        }
        // language=Python
        f.inputCode(f.beginSpaceStr+`
            time${i} = ${this.time}  # ${name}${elapsedTimeLabel}"
            ${f.argStrTrim}__emptyRemove__
            ${msg}
        `)
        break
      }
    case '耗时 多次':
      // @i18n repeatedTiming
      // >>> py
      f.currentImport = `from timeit import timeit`
      this.funName = await f.inputDefineFun('',f.argStrTrim)
      this.name = `${(i + '').padStart(3,'   ')} ${vLine} `
      // language=Python
      f.inputCode(f.beginSpaceStr + `
          print(f'${this.name}${elapsedTimeLabel}: {round(10000 * timeit(${this.funName}, number=100), 3)} μs')
      `)
      break
    case '耗时    ':
      // @i18n elapsedTime
      // >>> sh
      // language=HTML
      f.inputCode(`
        time${i}=$(date +%s)
        ${argStrTrim}__emptyRemove__
        echo ${elapsedTimeLabel}: $(( $(date +%s) - time${i} ))s
      `)
      break
    default:
      break
  }

}





