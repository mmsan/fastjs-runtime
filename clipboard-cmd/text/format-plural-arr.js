// @id 2fcLzObJNaneWuzMBoC0MR
export const getCmds = ({isForCode, text}) => {
  if (isForCode) return
  if (/\[.*j.*\]/g.test(text)) {
    let text_ = _.replace(text, /(?<=[,\s\[])[^,\s\[]+?j/g, v => {
      let len = _.size(v)
      v = _.replace(v, /(?<=\d)\.(?<!\d)/g, '')
      if (/0j/g.test(v)) {
        v = _.replace(v, /[+-]0j/g, '')
        return v+_.repeat(' ', len-_.size(v))
      }

      v = _.replace(v, /-?0\+(?<!0j)/g, '')
      v = _.replace(v, /-?0(?=-)/g, '')
      return _.repeat(' ', len-_.size(v))+v
    })

    if (text_ !==text) {
      let {text:text2, has} = f.indentArr(text_)||{}
      _.delay(() => {
        f.info(text2, true)
      }, 200)
    }
  }
};

export const run = async ({}) => {
};
