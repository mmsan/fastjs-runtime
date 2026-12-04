// 合并 import
/*

import time
import sys     ➞  import time, sys

 */
// @id 49EykZhFqVcXR45tDFJFSN



export const getCmds = ({isForCode, text}) => {
  if (isForCode) return
  if (!f.isPy()) return

  // import  ➞ a line
  let text_ = toALine(text)
  if(text_) {
    f.fast.hasPerfectMatch = true
    f.paste(text_)
    return
  }
};

export const run = async ({}) => {
};

export function toALine(text) {
  let canALine = /(?<=(\r?\n|^))(\s*(import)\s+(?<module>[a-zA-Z$_][a-zA-Z$0-9_]*)){2,}/g
  if(canALine.test(text)) {
    return _.replace(text, /(?<!^)\s*import\s+/g, ', ')
  }
}
