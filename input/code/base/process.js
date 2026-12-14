/// 进程
// @id 2JHjfbbA2g80Bf7ubUNbCB


export function main ({argStr,child}) {

  let {beginSpaceStr,argStrTrim} = f.parseArgs(argStr)
  switch (child) {
    case 'py':

      if (argStrTrim && argStrTrim.includes('(')) {

        let arg = argStrTrim.substr(argStrTrim.indexOf('('))
        let funName = argStrTrim.replace(arg,'').trim()
        if (!arg.includes(',')) {
          arg=arg.replace(')',',)')
        }
        // language=Python
        f.inputCode(beginSpaceStr+`
            multiprocessing.Process(target=${funName}, args=${arg}).start()
        `)
      }else if (argStrTrim) {
        // language=Python
        f.inputCode(beginSpaceStr+`
            multiprocessing.Process(target=${argStrTrim}).start()
        `)
      }else{
        // language=Python
        f.inputCode(beginSpaceStr+`
            multiprocessing.Process(target=lambda: ${f.end}).start()
        `)
      }

      break

    default:
      break
  }



}




