// @id 0ExkwyIv6KA0PtEB0t06FZ
export const getCmds = ({isForCode, text}) => {
  if (isForCode) return
  if (/\[\[.*?\]\]/g.test(text)) {
    return {
      cmdsHigh: [{
        name: `goto position ➞ [[xxx]]`,
        text,
      }],
      cmds: [],
      cmdsLow: []
    }
  }
};

export const run = ({text}) => {
  f.paste(text)
};


