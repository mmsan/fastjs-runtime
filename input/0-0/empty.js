/// __empty__
// @id 67u65RpekKaux9CD1ZFGuG
//  . ➞ c: ->
//       py: self.
//       other: this.

export async function main({context, child, argStr, clip}) {
  if(!/[\[\(\{]$/g.test(f.argStr) && !_.isEmpty(_.trim(f.argStr))) {
    f.argStr = _.trimEnd(f.argStr)+' '
  }
  switch (f.editCodeType) {
    case 'c':
      // language=HTML
      await f.inputSync(f.argStrTrim + `
        ->
      `)
      break
    case 'py':
      // language=HTML
      await f.inputSync(f.argStr + `
        self.
      `)
      break
    default:
      // language=HTML
      await f.inputSync(f.argStr + `
        this.
      `)
      break
  }
}



