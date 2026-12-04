// mathjax 自动加间隔
/*

$$
设\boldsymbol{V}是一个非空集合
$$

 ↓

$$
设\,\boldsymbol{V}\,是一个非空集合
$$

 */
// @id 2FwWcQM4MERsFt7ZWgf7wg

export const getCmds = ({isForCode, text}) => {
  if (isForCode) return
  if (!f.isEditMd()) return

  let hasInLine =!_.includes(text, '\n') && /\$[^$]+?\$/g.test(text)

  if (!hasInLine && !/(?<!\\)\${1,2}[\s\S]+[^\\]\${1,2}/g.test(text)) {
    return
  }
  let text_ = text

  if (hasInLine) {
    text = _.replace(text, /(?<=[\u4e00-\u9fa5])\$.+?\$/g, v => {
      if (!/^\$\s*(\\,|[\u4e00-\u9fa5])/g.test(v)) {
        v = _.replace(v, /^\$/g, '$\\,')
      }
      return v
    })
    text = _.replace(text, /\$.+?\$(?=[\u4e00-\u9fa5])/g, v => {
      if (!/(\\,|[\u4e00-\u9fa5])\s*\$$/g.test(v)) {
        v = _.replace(v, /\$$/g, '\\,$')
      }
      return v
    })
  }
  text = _.replace(text, /(?<=(^|[^\\]))\${1,2}[\s\S]+?[^\\]\${1,2}/g, v => {
    v = _.replace(v, /(?<!(\$+\s*|,|:|\\,|\\ |\\quad |[\u4e00-\u9fa5]|\{|\())(?<cn>[\u4e00-\u9fa5]+)/g, '\\,$<cn>')
    v = _.replace(v, /(?<cn>[\u4e00-\u9fa5]+)(?!(\s*\$|,|:|\\,|\\ |\s*\\quad |\s*\\color|[\u4e00-\u9fa5]|}|\)))/g, '$<cn>\\,')
    v = _.replace(v, /(?<!\\),(?!(\\ |\\quad ))/g, ',\\ ')
    v = _.replace(v, /(?<=:\s*)(?<cn>[\u4e00-\u9fa5]+)/g, '\\ $<cn>')
    v = _.replace(v, /,\\ {1,}\\,/g, ',\\,')
    v = _.replace(v, /(?<!\\) {1,}([,{])/g, '$1')
    v = _.replace(v, /([,}]) {1,}/g, '$1')
    v = _.replace(v, /(\n *)\\,/g, '$1')
    v = _.replace(v, /\\([, ])\\\\/g, '\\\\')
    v = _.replace(v, /(?<=[\u4e00-\u9fa5]})\\,(?=[\u4e00-\u9fa5])/g, '')
    v = _.replace(v, /(?<=(^|\r?\n)\s*(\\,)?\d+\.)\s*\\,/g, '\\ \\ ')
    v = _.replace(v, /([.?])(?!(\\,|\\ |\\\\|\\quad))/g, '$1\\ ')
    v = _.replace(v, /(?<=\.)\\ (?=\d)/g, '')
    v = _.replace(v, /(?<=[\S])(\\,)? *(?<sep>&=|&|=)\s*(\\,)?/g, ' $<sep> ')
    v = _.replace(v, /\\?\s*\\\\(?=\r?\n)/g, ' \\\\')
    return v
  })

  if (_.startsWith(text, `$$`) && _.endsWith(text, `$$`)) {
    text = _.replace(text, /^(?<=\$\$\r?\n)(\s*\r?\n)+/gm, '')
    text = _.replace(text, /^(\s*\r?\n)+(?=\$\$\r?\n)/gm, '')
  }
  if (text !== text_) {
    f.fast.hasPerfectMatch = true
    text = _.replace(text, /\s*\\\\\s*(?=\r?\n\$\$$)/g, '')
    // language=HTML
    f.input.inputString(text)
  }
};

export const run = async ({to}) => {
};


