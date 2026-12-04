// >> idea64
// >>> .*\.java
// @id 2CbtvKROquhlymT5BjtZ7v
export function main({child, argStr}) {
  switch(child) {
    case '查询':
      if(f.lastExpression) {
        f.lastExpression = _.replace(f.lastExpression, /(Entity|Service)/g, '')
        f.lastExpression = _.lowerFirst(f.lastExpression)
      } else {
        f.lastExpression = '[[xxx]]'
      }

      f.inputCode(f.surplusNoLastExpression + `
        ${f.lastExpression}Service.list(new QueryWrapper<${_.upperFirst(f.lastExpression)}Entity>()
          .eq("${f.n2}", ${f.n3})
        )${f.end}
      `)
      break
    case 'list':
    case 'getOne':
      // <<< Service$
      this.isEmptySurplus = _.isEmpty(_.trim(f.surplusNoLastExpression))
      f.surplusNoLastExpression += f.lastExpression + `.${f.funName}(`
      if(this.isEmptySurplus) {
        f.surplusNoLastExpression = _.replace(f.surplusNoLastExpression, /(?<=^\s*)[A-Z]/, v => _.toLower(v))
      }
      this.end = ')'
    case '查询条件 包装':
      if(!f.lastExpression && !_.isEmpty(_.trim(f.surplusNoLastExpression))) {
        let ls = f.surplusNoLastExpression.match(/[A-Za-z0-9]+(Entity|Service)/g)
        f.lastExpression = _.last(ls)
      }
      if(f.lastExpression) {
        f.lastExpression = _.replace(f.lastExpression, /(Entity|Service)/g, '')
        f.lastExpression = _.upperFirst(f.lastExpression) + 'Entity'
      }

      f.inputCode(f.surplusNoLastExpression + `
        new QueryWrapper<${f.lastExpression || f.n1}>()
          .eq("${f.n2}", ${f.n3})${this.end}
      `)
      break
    case 'apply':
      f.inputCode(f.argStrTrimEnd + `
        .apply("[[xxx = {0}]]", ${f.end})
      `)
      break
    default:
      break
  }
}


