/// 迭代示例
// @id 6ePRZM0G3PirdWGwihFuuO

export function main ({argStr, child}) {

  let {argsAll,beginSpaceStr,lastExpression, surplusNoLastExpression} = f.parseArgs(argStr)

  let name = argStr.trim()
  if (name) {
    name=f.to.humpName(name)
    name=name.replace(/[A-Za-z]/,s => s.toUpperCase())
  }

  let className = name || '[[(MyIterable)]]'


  switch (child) {
    case 'py':
      // language=Python
      f.inputCode(`
          class ${className}:
              def __init__(self):
                  self.ls = []
                  self.index = 0

              def add(self, e):
                  self.ls.append(e)

              def __iter__(self):
                  return self

              def __next__(self):
                  if self.index < len(self.ls):
                      ret = self.ls[self.index]
                      self.index += 1
                      return ret
                  else:
                      raise StopIteration
      `)


      break
    default:
      break
  }

}




