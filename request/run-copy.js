// @id 0QA3JxtuE5p9YoqkzwUFiv
import path from 'path';
const key = '__copiesForCopyCmd'
const linesSuffix = '__linesCopiesSuffix'
export async function main({id, data, context}) {

  let index = parseInt(data.arguments)
  data.arguments = await f.db.lindex(key, index)
  data.index=index
  data.copies=await f.db.lrange(key, 0, -1)
  data.lines=await f.db.lrange(linesSuffix+index, 0, -1)

  // 换命令
  let size = _.size(data.copies)
  if(index === 0 && size>1) {
    for (let i = 0; i < size; i++) {
      data.arguments = data.copies[i]
      data.lines=await f.db.lrange(linesSuffix+i, 0, -1)
      data.index=i
      await f.willCtrlShiftW(size - i - 1)

      let r = await f.runJsCmd(data, true)
      if(_.isBoolean(r)) {


        return {
          ok: r
        }
      }
    }

    return
  }


  let r = await f.runJsCmd(data, true)

  return {
    ok: r
  }
}


