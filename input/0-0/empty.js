/// __empty__
// @id 67u65RpekKaux9CD1ZFGuG
//  . ➞ c: ->
//       py: self.
//       other: this.

export async function main({context, child, argStr, clip}) {
  if(!/[\[\(\{]$/g.test(f.argText) && !_.isEmpty(_.trim(f.argText))) {
    f.argText = _.trimEnd(f.argText)+' '
  }
  switch (f.editCodeType) {
    case 'c':
      // language=HTML
      await f.inputSync(f.trimmedArgText + `
        ->
      `)
      break
    case 'py':
      // language=HTML
      await f.inputSync(f.argText + `
        self.
      `)
      break
    default:
      // language=HTML
      await f.inputSync(f.argText + `
        this.
      `)
      break
  }
}



