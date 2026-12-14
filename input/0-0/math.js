/// 索引
// @id 6FeYWTKi5ElpxpyAwpR26a


export function main({argStr, child, search}) {
  let {lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)

  switch (child) {
    case '+':
    case '-':

    case '*':

    case '**':
    case '/':
    case '%':
      // 时间
      if (['+', '-'].includes(child)) {
        function updateTime(t, unit) {
          search = _.replace(search, /^[^\s]+\s+/g, '')
          let num = _.first(search.match(/-?\d+/g))
          if (!num) return

          num = parseFloat(num)
          switch (child) {

            case '+':
              t.add(num, unit)
              break
            case '-':
              t.subtract(num, unit)
              break
          }
        }

        let has
        argStr = _.replace(argStr, /[1-9]\d{3}-(0?[1-9]|1[0-2])$/g, v => {
          has = true
          let t = f.moment(v)
          updateTime(t, 'months')
          return f.moment(t).format('YYYY-MM')
        })

        if (!has) {
          argStr = _.replace(argStr, /[1-9]\d{3}-(0?[1-9]|1[0-2])-(((1|2)[0-9])|30|31|(0?[1-9]))$/g, v => {
            has = true
            let t = f.moment(v)
            updateTime(t, 'days')
            return f.moment(t).format('YYYY-MM-DD')
          })
        }

        if (!has) {
          argStr = _.replace(argStr, /[1-9]\d{3}-(0?[1-9]|1[0-2])-(((1|2)[0-9])|30|31|(0?[1-9]))\s+(?:[01]\d|2[0-3])$/g, v => {
            has = true
            let t = f.moment(v)
            updateTime(t, 'hours')
            return f.moment(t).format('YYYY-MM-DD HH')
          })
        }
        if (!has) {
          argStr = _.replace(argStr, /[1-9]\d{3}-(0?[1-9]|1[0-2])-(((1|2)[0-9])|30|31|(0?[1-9]))\s+(?:[01]\d|2[0-3]):[0-5]\d$/g, v => {
            has = true
            let t = f.moment(v)
            updateTime(t, 'minutes')
            return f.moment(t).format('YYYY-MM-DD HH:mm')
          })
        }
        if (!has) {
          argStr = _.replace(argStr, /[1-9]\d{3}-(0?[1-9]|1[0-2])-(((1|2)[0-9])|30|31|(0?[1-9]))\s+(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/g, v => {
            has = true
            let t = f.moment(v)
            updateTime(t, 'seconds')
            return f.moment(t).format('YYYY-MM-DD HH:mm:ss')
          })
        }

        if (has) {
          // language=HTML
          f.inputCode(`
            ${argStr}
          `)
          return
        }
      }


      let has
      argStr = _.replace(argStr, /(\-)?\d+(\.\d+)?$/g, v => {
        has = true
        v = parseFloat(v)
        return eval(`${v}${search}`)
      })

      if (has) {
        // language=HTML
        f.inputCode(`
            ${argStr}
          `)
      }

      break

    default:
      break
  }
}




