
// @id 11t7S8TTfY2KnIxd8FSNBr


export async function main({id, data, context}) {
  if(f.fast.currentWindow.process === 'chrome') {
    // let {x:xx, y:yy, height:hh} = f.fast.currentWindow
    // xx=xx<0?0:xx
    // yy=yy<0?0:yy
    // if(f.fast.currentUrl?.includes('chatgpt.com')) {
    //   let ps = await f.positionChrome('button[aria-label="复制"]', {height: hh, more: true})
    //   if (!_.size(ps)) return
    //   let {x, y} = await f.emit('getMousePoint')
    //   let min = Number.MAX_VALUE
    //   let minP
    //   for(let p of ps || []) {
    //     let d = Math.pow(p.x-x, 2)+Math.pow(p.y-y, 2)
    //     if(d<min) {
    //       min = d
    //       minP = p
    //     }
    //   }
    //   if(minP) {
    //     let {x, y, width, height} = minP
    //     // language=HTML
    //     await f.scriptSync(`
    //       move(${x+xx+width/2},${y+yy+height/2})
    //       clickLeft
    //     `)
    //   }
    //   return
    // }
  }
}
