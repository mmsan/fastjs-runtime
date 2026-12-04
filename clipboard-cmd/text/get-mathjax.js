// 复制网页中的公式
// @id 1MWGjCStUKcRa9WkXEIzGz

export const getCmds = async ({isForCode, text}) => {
    if (isForCode) return
    if (f.fast.currentWindow.process !== 'chrome') return
    
    
    let html = text
    f.__mathJax = null
    f.chrome?.focusWs?.send(JSON.stringify({
      type: 'getMathJax',
      html,
    }))
  
    let t = new Date()
    while (!f.__mathJax && new Date() - t < 5000) {
      await f.sleep(50)
    }
  
    if (!f.__mathJax) return
  
    let ms = _.split(f.__mathJax, /❄/g)
  
    _.forEach(ms, (m, i) => {
      let name = f.tLong({"zh-CN":"复制公式","en":"Copy formula","zh-TW":"複製公式","ja":"数式をコピー","es":"Copiar fórmula","de":"Formel kopieren","fr":"Copier la formule", ko: "수식 복사"}) + ' '
      if (_.size(ms)>1) {
        name+=_.truncate(_.replace(m, /\\[A-Za-z0-9]+\s*/g, ''), {length:25})
      }
      f.addRun({
          name,
          isDefault: true,
        run: () => {
          f.copyText(m)
        }
      })
    })
  };






