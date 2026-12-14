/// time 时间
// @id 6dkgGMQ3ykRa0bNiZAv1uf
function javaDateInfo() {
  // language=HTML
  f.info(`
    lastExpression: LocalDate
    Date ➞ LocalDate (toLocalDate)
  `)
}

function javaTimeInfo() {
  // language=HTML
  f.info(`
    lastExpression: LocalTime
    Date ➞ LocalTime (toLocalTime)
    LocalTime ➞ Date (toDate from LocalTime)
  `)
}

function javaDateTimeInfo() {
  // language=HTML
  f.info(`
    lastExpression: LocalDateTime
    Date ➞ LocalDateTime (toLocalDateTime)
    LocalDateTime ➞ Date (toDate from LocalDateTime)
  `)
}


// 日期 时间
export async function main({argStr, child}) {


  let {lastExpression, surplusNoLastExpression, argStrTrim} = f.parseArgs(argStr)

  let fDot = ''
  if(f.isEditFast()) {
    fDot = 'f.'
  }

  let sorce = lastExpression || `${fDot}moment()`

  let isDefine = /[A-Za-z0-9_\]]\s*$/g.test(argStr)
  this.eq = isDefine ? (f.keepSpace + ' = ') : ''

  if(f.isPy()) {
    f.currentImport = 'from datetime import datetime'
    this.datetime = `[[(${f.fDot}datetime.now())]]`
  }
 
  switch(child) {
    // region js
    case 'moment':
      //  >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${fDot}moment(${lastExpression}${f.endsWithSpace && ', \'YYYY-MM-DD[[( HH:mm:ss)]]\''})
      `)
      break
    case 'now':
      // @i18n currentDateTime
      //  >>> js
      f.inputCode(argStr + `
        ${this.eq}new Date(${f.d === 0 ? '0' : ''})
      `)
      break
    case '时间戳 毫秒数':
      // @i18n timestampMilliseconds
      //  >>> js
      // language=JavaScript
      f.inputCode(argStr + `
        new Date().getTime()
      `)
      break

    case '时间戳 毫秒数 ':
      // @i18n timestampMilliseconds
      // >>> js
      // <<< \.moment\b
      await f.inputSync(f.beforeLastExpression + `
        ${f.lastExpression}.valueOf()
      `)
      break

    case '周几 星期几':
      //  >>> js

      // .xingqi ] ➞ 星期一 //星期日 (中文)//
      // .xingqi ➞ 1 //0 (星期日)//
      if(f.endsWithSpace) {
        // language=JavaScript
        f.inputCode(surplusNoLastExpression + `
          ${sorce}.format('dddd')
        `)
        break
      }
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${sorce}.day()
      `)
      break
    case 'month 月':
      //  >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${sorce}.month() + 1
      `)
      break
    case 'year 年':
    //  >>> js
    case 'date 日':
    //  >>> js
    case 'hour 小时 .时':
    //  >>> js
    case 'minute 分':
    //  >>> js
    case 'second 秒':
    //  >>> js
    case 'millisecond 毫秒':
      //  >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${sorce}.${f.funName}()
      `)
      break
    case 'format 格式化 - 秒1 毫秒2 日3 天3 分4':
      // >>> js
      this.format = 'YYYY-MM-DD HH:mm:ss'
      if(f.has1) {
        this.format = 'YYYY-MM-DD HH:mm:ss'
      } else if(f.has2) {
        this.format = 'YYYY-MM-DD HH:mm:ss:SSS'
      } else if(f.has3) {
        this.format = 'YYYY-MM-DD'
      } else if(f.has4) {
        this.format = 'YYYY-MM-DD HH:mm'
      }

      if(/\bmoment\b/g.test(lastExpression)) {
        // language=JavaScript
        f.inputCode(surplusNoLastExpression + `
          ${lastExpression}.format('${this.format}')
        `)
        break
      }

      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${fDot}moment(${lastExpression}).format('${this.format}')
      `)
      break
    case '指定':
      // @i18n specifiedDateTime
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${fDot}moment('[[1999-9-9 9:9:9 | ${f.tLong({"zh-CN": "时间戳", "en": "timestamp", "zh-TW": "時間戳記", "ja": "タイムスタンプ", "es": "marca de tiempo", "de": "Zeitstempel", "fr": "horodatage", ko: "타임스탬프"})}]]')
      `)
      break
    case '闰年':
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || '[[moment]]'}.isLeapYear()
      `)
      break
    case '时差':
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || '[[moment]]'}.diff([[moment]])
      `)
      break
    case '之前':
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || '[[moment]]'}.isBefore([[1999 - 9 - 9 | moment]])
      `)
      break
    case '相同':
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || '[[moment]]'}.isSame([[1999 - 9 - 9 | moment, year | month | day]])
      `)
      break
    case '之间':
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || '[[moment]]'}.isBetween([[1999 - 9 - 9 | moment]], [[1999 - 9 - 9 | moment]])
      `)
      break
    case '之后':
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || '[[moment]]'}.isAfter([[1999 - 9 - 9 | moment]])
      `)
      break
    case 'isMoment':
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${fDot}moment.isMoment([[obj]])
      `)
      break
    case 'isDate':
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${fDot}moment.isDate([[obj]])
      `)
      break
    case 'add 加 .加上 - 年1 years1 月2 months2 周9 weeks9 .日3 天3 days3 小时4 hours4 分钟5 .分5 minutes5 .秒6 seconds6 毫秒7 milliseconds7 季度8 quarters8':
      // @i18n addMoment
    case 'subtract sub 减 .减去 - 年1 years1 月2 months2 周9 weeks9 .日3 天3 days3 小时4 hours4 分钟5 .分5 minutes5 .秒6 seconds6 毫秒7 milliseconds7 季度8 quarters8':
      // @i18n subtractMoment
      // << moment
      // >>> js
      this.arr.push(f.dStr || f.n1)
      if(f.has3) {
        this.arr.push(`'days'`)
      } else if(f.has1) {
        this.arr.push(`'years'`)
      } else if(f.has8) {
        this.arr.push(`'quarters'`)
      } else if(f.has2) {
        this.arr.push(`'months'`)
      } else if(f.has9) {
        this.arr.push(`'weeks'`)
      } else if(f.has4) {
        this.arr.push(`'hours'`)
      } else if(f.has5) {
        this.arr.push(`'minutes'`)
      } else if(f.has6) {
        this.arr.push(`'seconds'`)
      } else if(f.has7) {
        this.arr.push(`'milliseconds'`)
      }
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${sorce}.${f.funName}(${_.join(this.arr, ', ')})
      `)
      break
    case '开始 月初 年初':
      // @i18n startOfPeriod
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${sorce}.startOf('[[year, (month), quarter, week, isoWeek, day]]')
      `)
      break
    case '结束 月末 年末':
      // @i18n endOfPeriod
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${sorce}.endOf('[[year, (month), quarter, week, isoWeek, day]]')
      `)
      break
    case 'toDate':
      // @i18n momentToDate
      // >>> js
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${sorce}.toDate()
      `)
      break


    case 'humanize 人性化 短时间':
      // >>> js
      // language=JavaScript
      f.inputCode(f.beforeLastExpression + `
        ${f.fDot}moment.duration(${f.lastExpression} - new Date()).humanize(true)
      `)
      break

    // endregion

    // region python
    case 'now ':
      // @i18n currentDateTime
      //  >>> py
      f.currentImport = 'import time'

      // language=JavaScript
      f.inputCode(argStr + `
        ${this.eq}${f.fDot}time.time()
      `)
      break
    case '时间戳 ':
      // @i18n timestampSeconds
      //  >>> py
      f.currentImport = 'import time'

      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${f.fDot}time.time()
      `)
      break
    case '时间戳 转换':
      // @i18n timestampConversion
      //  >>> py
      f.currentImport = 'import time'

      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${f.fDot}time.mktime(${lastExpression || '[[datetime]]'}.timetuple())
      `)
      break
    case '年 ':
      //  >>> py
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || this.datetime}.year
      `)
      break
    case '月 ':
      //  >>> py
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || this.datetime}.month
      `)
      break
    case '日 ':
      //  >>> py
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || this.datetime}.day
      `)
      break
    case '时 .小时 ':
      //  >>> py
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || this.datetime}.hour
      `)
      break
    case '分 ':
      //  >>> py
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || this.datetime}.minute
      `)
      break
    case '秒 ':
      //  >>> py
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || this.datetime}.second
      `)
      break
    case '毫秒 ':
      //  >>> py
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || this.datetime}.microsecond / 1000
      `)
      break
    case 'format 格式化 - 秒1 毫秒2 日3 天3 分4 ':
      // >>> py
      this.format = '%Y-%m-%d[[( %H:%M:%S)]]'
      if(f.has1) {
        this.format = '%Y-%m-%d %H:%M:%S'
      } else if(f.has2) {
        this.format = '%Y-%m-%d %H:%M:%S:%f'
      } else if(f.has3) {
        this.format = '%Y-%m-%d'
      } else if(f.has4) {
        this.format = '%Y-%m-%d %H:%M'
      }
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || this.datetime}.strftime('${this.format}')
      `)
      break
    case '指定 parse':
      // @i18n parseDateTime
      // >>> py
      // language=JavaScript
      f.inputCode(argStr + `
        parser.parse('${f.moment().format('YYYY-MM-DD[[( HH:mm:ss)]]')}')
      `)
      break
    case 'dateutil':
      // >>> py
      // language=HTML
      f.inputCode(argStr + `
        [[(from dateutil
        import parser

        )]]
        [[(pip install python - dateutil
        )]]
      `)
      break
    case '闰年 ':
      // >>> py
      // language=JavaScript
      f.inputCode(argStr + `
        calendar.isleap([[1999]])
      `)
      break
    case '时差 ':
      // >>> py
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        diff = ${lastExpression || this.datetime} - [[datetime]]
        diff.days
      `)
      break
    case '之前 ':
      // >>> py
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || this.datetime} < [[datetime]]
      `)
      break
    case '相同 ':
      // >>> py
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || this.datetime} == [[datetime]]
      `)
      break
    case '之间 ':
      // >>> py
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        [[datetime]] < ${lastExpression || this.datetime} < [[datetime]]
      `)
      break
    case '之后 ':
      // >>> py
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        [[datetime]] < ${lastExpression || this.datetime}
      `)
      break
    case 'add 加 ':
      // @i18n addTimeDelta
      // >>> py
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || this.datetime} + datetime.timedelta(days=[[1]])
      `)
      break
    case 'subtract 减 ':
      // @i18n subtractTimeDelta
      // >>> py
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || this.datetime} - datetime.timedelta(days = [[1]])
      `)
      break
    case '开始 月初 ':
      // @i18n startOfMonth
      // >>> py
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        datetime.datetime(${lastExpression ||
        datetime}.year, ${lastExpression || this.datetime}.month, 1, 0, 0, 0)
      `)
      break
    case '结束 月末 ':
      // @i18n endOfMonth
      // >>> py
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        datetime.datetime(${lastExpression ||
        datetime}.year, ${lastExpression || this.datetime}.month + 1, 1, 23, 59, 59) - datetime.timedelta(days = 1)
      `)
      break
    case '日历':
      // >>> py
      // language=HTML
      f.inputCode(argStr + `
        import calendar
        cal = calendar.month([[(${f.moment().year()})]], [[(${f.moment().month() + 1})]])
      `)
      break
    // endregion

    // region cs
    case 'format 格式化 - 秒1 毫秒2 日3 天3 分4  ':
      // >>> cs
      this.format = 'yyyy-MM-dd[[( HH:mm:ss)]]'
      if(f.has1) {
        this.format = 'yyyy-MM-dd HH:mm:ss'
      } else if(f.has2) {
        this.format = 'yyyy-MM-dd HH:mm:ss:fff'
      } else if(f.has3) {
        this.format = 'yyyy-MM-dd'
      } else if(f.has4) {
        this.format = 'yyyy-MM-dd HH:mm'
      }
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression || '[[(DateTime.Now)]]'}.ToString("${this.format}")
      `)
      break
    case '时间戳 毫秒数   ':
      // @i18n fileTimeOrMilliseconds
      //  >>> java
      if(lastExpression) {
        // language=JavaScript
        f.inputCode(surplusNoLastExpression + `
          ${lastExpression}.ToFileTimeUtc()
        `)
        break
      }

      // language=HTML
      await f.inputSync(f.argText + `
        System.currentTimeMillis()
      `)

      break
    case 'Now  ':
    case 'MinValue min  ':
      // >>> cs
      if(this.eq) f.endSemicolon = ';'
      if(argStr.includes('==')) f.endSemicolon = ''
      // language=JavaScript
      f.inputCode(argStr + `
        ${this.eq}DateTime.${f.funName}${f.endSemicolon}
      `)
      break
    case '指定 parse ':
      // @i18n parseDateTime
      // >>> cs
      // language=JavaScript
      f.inputCode(argStr + `
        DateTime.Parse("[[(2019-09-08 18:38:50)]]")
      `)
      // language=HTML
      f.info(`
        [${f.tLong({"zh-CN": "或者", "en": "Or", "zh-TW": "或者", "ja": "または", "es": "O", "de": "Oder", "fr": "Ou", ko: "또는"})}]
        var t = DateTime.Now.AddDays(1);
        var d = new DateTime(t.Year, t.Month, t.Day);
      `)
      break
    // endregion

    // region java

    case '时间戳 毫秒数  ':
      // @i18n timestampMilliseconds
      //  >>> java
      // language=JavaScript
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression}System.currentTimeMillis()
      `)
      break
    case 'now   ':
      // @i18n currentDateTime
      // >>> java
      // language=JAVA
      f.inputCode(argStr + `
        ${this.eq}new Date()${this.eq ? ';' : ''}
      `)
      break
    case 'toLocalDate 日历':
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        LocalDateTime.ofInstant(${lastExpression}.toInstant(),ZoneId.

        systemDefault()).

        toLocalDate()
      `)
      break
    case 'toDate from LocalDate':
      // @i18n localDateToDate
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        Date.from(${lastExpression}.atStartOfDay().

        atZone(ZoneId.systemDefault()).

        toInstant())
      `)
      javaDateInfo()
      break
    case 'toLocalTime':
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        LocalDateTime.ofInstant(${lastExpression}.toInstant(),ZoneId.

        systemDefault()).

        toLocalTime()
      `)
      break
    case 'toDate from LocalTime':
      // @i18n localTimeToDate
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        Date.from(LocalDateTime.of([[(LocalDate.now())]],${lastExpression}).

        atZone(ZoneId.systemDefault()).

        toInstant())
      `)

      javaTimeInfo()
      break
    case 'toDate from LocalDateTime':
      // @i18n localDateTimeToDate
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        Date.from(${lastExpression}.atZone(ZoneId.systemDefault()).

        toInstant())
      `)
      javaDateTimeInfo()
      break
    case 'toTime toDateTime toLocalDateTime':
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        LocalDateTime.ofInstant(${lastExpression}.toInstant(),ZoneId.

        systemDefault())
      `)
      break

    case '年  ':
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression}.getYear()
      `)
      javaDateInfo()
      break
    case '月  ':
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression}.getMonthValue()
      `)
      javaDateInfo()
      break
    case '时 .小时  ':
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression}.getHour()
      `)
      break
    case '日  ':
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression}.getDayOfMonth()
      `)
      javaDateInfo()
      break
    case '分  ':
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression}.getMinute()
      `)
      javaDateTimeInfo()
      break
    case '秒  ':
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression}.getSecond()
      `)
      javaDateTimeInfo()
      break
    case '一小时前':
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression}.minus([[(1)]],ChronoUnit.HOURS)
      `)
      javaDateTimeInfo()
      break
    case '一小时后':
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression}.plus([[(1)]],ChronoUnit.HOURS)
      `)
      javaDateTimeInfo()
      break
    case '一周前':
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression}.minus([[(1)]],ChronoUnit.WEEKS)
      `)
      javaDateInfo()
      break
    case '一个月前':
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression}.minus([[(1)]],ChronoUnit.MONTHS)
      `)
      javaDateInfo()
      break
    case '一个年前':
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression}.minus([[(1)]],ChronoUnit.YEARS)
      `)
      javaDateInfo()
      break
    case '一周后':
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression}.plus([[(1)]],ChronoUnit.WEEKS)
      `)
      javaDateInfo()
      break
    case '一个月后':
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression}.plus([[(1)]],ChronoUnit.MONTHS)
      `)
      javaDateInfo()
      break
    case '一个年后':
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression}.plus([[(1)]],ChronoUnit.YEARS)
      `)
      javaDateInfo()
      break
    case 'now date':
      // @i18n currentDate
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        LocalDate.now()
      `)
      javaDateInfo()
      break
    case 'now time':
      // @i18n currentTime
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        LocalTime.now()
      `)
      javaTimeInfo()
      break
    case 'isBefore 之前':
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression}.isBefore(${f.n2})
      `)
      javaDateInfo()
      break
    case 'isAfter 之后':
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression}.isAfter(${f.n2})
      `)
      javaDateInfo()
      break
    case '闰年  ':
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        ${lastExpression}.isLeapYear()
      `)
      javaDateInfo()
      break
    case '天数':
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        Period.between(${lastExpression},, ${f.n2}).

        getDays()
      `)
      javaDateInfo()
      break
    case '月数':
      // >>> java
      // language=JAVA
      f.inputCode(surplusNoLastExpression + `
        Period.between(${lastExpression},, ${f.n2}).

        getMonths()
      `)
      javaDateInfo()
      break

    // endregion

    default:
      break
  }

}




