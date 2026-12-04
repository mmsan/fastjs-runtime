// 加 1
// @id 7RgX3ZNy9SD3BwpIshu2Bd

export const getCmds = ({isForCode, text}) => {
  if (isForCode) return
  if (/^\d+$/g.test(text)) {
    let value = parseInt(text)+1
    return {
      cmdsHigh:[{name:`+1 ${text} ➞ ${value}`, value}]
    }
  }
};

export const run = ({value}) => {
  f.input.inputString(value)
};

