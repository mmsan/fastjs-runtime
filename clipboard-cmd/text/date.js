// @id 0kd3sHjxfhUAqPn6ud77F0

export const getCmds = ({isForCode, text}) => {
  if (isForCode) return
  text = _.trim(text)
  if (/[1-9]\d{3}-(0?[1-9]|1[0-2])-(((1|2)[0-9])|30|31|(0?[1-9]))/g.test(text)) {

    let m = f.moment(text)
    let week = m.format('dddd')

    let age = formatRelativeTimeZh(m)

    // language=HTML
    f.info(`
      ${m.format('YYYY-MM-DD')} | ${week} | ${age}

    `)
  }
};

/** Preserve the second-based Chinese hint boundaries while Moment supplies the time difference. */
function formatRelativeTimeZh(date) {
  let seconds = f.moment().diff(date, 'seconds', true)
  const future = seconds < 0
  seconds = Math.abs(seconds)
  let unit = 0
  for (const divisor of [60, 60, 24, 7, 365 / 7 / 12, 12]) {
    if (!(seconds >= divisor)) break
    seconds /= divisor
    unit++
  }
  const value = Math.floor(seconds)
  if (unit === 0 && !(value > 9)) return future ? '片刻后' : '刚刚'
  return `${value} ${['秒', '分钟', '小时', '天', '周', '个月', '年'][unit]}${future ? '后' : '前'}`
}
