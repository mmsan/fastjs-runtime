import _ from 'lodash'

const series = [
  '一 二 三 四 五 六 七 八 九 十 十一 十二',
  '星期一 星期二 星期三 星期四 星期五 星期六 星期日',
  'one two three four five six seven eight nine ten eleven twelve',
  'One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve',
  'January February March April May June July August September October November December',
  'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec',
  'Monday Tuesday Wednesday Thursday Friday Saturday Sunday',
  'Mon Tue Wed Thur Fri Sat Sun',
]

let series_
let sameKey=0
/**
 * Build previous-item and next-item mappings for a cyclic sequence
 * @returns {object} Cyclic sequence mappings
 */
export function getSeries() {
  if (series_) return series_
  series_ = {}
  _.map(series, (v, k) => {
    let arr=_.split(_.trim(v), /\s+/g)
    let size = _.size(arr)
    let sames = []
    _.forEach(arr, (v, i) => {
      if (series_[v]) {
        if (_.size(sames)===0) {
          sameKey++
        }
        sames.push(v)
      }
    })
    if (_.size(sames)>0) {
      arr = _.map(arr, (v, k) => {
        if (sames.includes(v)) {
          return v+'__'+sameKey
        }
        return v
        
      })
    }
    _.forEach(arr, (v, i) => {
      let last = i-1
      let next = i+1
      series_[v]=[arr[last<0 ? size-1 : last], arr[next>=size ? 0 : next]]
      if (_.size(sames)>0) {
        series_[v].push(sameKey)
      }
    })
  })
  return series_
}




