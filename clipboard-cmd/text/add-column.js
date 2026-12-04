// 加一列
// a              a    │ end
// 中       ➞    中　　│
// b|             b    │
//  └─────────────────────────────────── 标识 加一列
// @id 1pf3haLjaMymPFKxC0hX0e
import {alignColumn} from "./align-column-cn.js";

export const getCmds = ({isForCode, text, lines}) => {
    if(isForCode) return
    let isEndLast = _.endsWith(text, '|') && text[_.size(text) - 2] !== '|'
    let firstLine = _.first(lines)
    let isEndFirst = _.endsWith(firstLine, '|') && firstLine[_.size(firstLine) - 2] !== '|'
    if(!(isEndLast || isEndFirst)) return
    
    lines = _.map(lines, (line, k) => {
      if(/[^|]|$/g.test(line)) {
        line = line.substring(0, _.size(line)-1)+'  │ '
      } else {
        line += '  │ '
      }
      if(k === 0) {
        line += f.end
      }
      return line
    })
    
    
    let {hasDoubleChar, t, has} = alignColumn(lines, text, true)
    if(has && _.trim(t) !== _.trim(text)) {
      f.fast.hasPerfectMatch = true
      f.input.inputString(t)
    }
  };
export const run = async ({}) => {
  };








