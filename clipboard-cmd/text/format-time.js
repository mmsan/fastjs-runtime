// 1720752743 ➞ 2024-07-12 10:52:23
// @id 6VbuLXmJGPfZLXgc6qmVFl

export const getCmds = ({isForCode, text, lines}) => {
  if (isForCode) return
  if (_.size(lines) !== 1) return
  if (!/^\d+$/g.test(lines)) return

  let t = f.moment(parseInt(text))
  if(t.year()>f.moment().year()-50 && t.year()<f.moment().year()+50) {
    f.info(f.moment(t).format('YYYY-MM-DD HH:mm:ss'))
  } else {
    let t = f.moment(parseInt(text)*1000)
    if(t.year()>f.moment().year()-50 && t.year()<f.moment().year()+50) {
      f.info(f.moment(t).format('YYYY-MM-DD HH:mm:ss'))
    }
  }
};



