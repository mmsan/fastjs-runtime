// 二维数组缩进
/*
  x+y ➞ [[5, 6, 7],
        [6, 7, 8],
        [7, 8, 9]]

   ↓
   
  x+y ➞ [[5, 6, 7],
          [6, 7, 8],
          [7, 8, 9]]

*/
// @id 38KTtYZReUEEyL6w7aPy16

export const getCmds = ({isForCode, text}) => {
  if (isForCode) return
  if (!(_.includes(text, '[[') && _.includes(text, ']]'))) return
  let {text:text_, has} = f.indentArr(text)
  if (has) {
    f.fast.hasPerfectMatch = true
    f.input.inputString(text_)
  }
};

export const run = async ({to}) => {
};


