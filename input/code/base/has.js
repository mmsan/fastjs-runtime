/// .↑↑↑↑↑↑↑↑
// @id 6LLfMjtrrVf7klBfIyfUJb
// <<< ^\s*$
// @noArg
async function main({child, argStr}) {
  switch (child) {
    case 'cs':
    case 'java':
    case 'js':
    case 'py':
      defineBool('has')
      break
    default:
      break
  }
}


function defineBool(name) {
  let defaultValue = f.endsWithSpace ? 'true' : 'false'
  switch (f.editCodeType) {
    case 'cs':
      f.inputCode(f.leadingWhitespace + `
        bool ${name} = ${defaultValue};
      `)
      break
    case 'java':
      f.inputCode(f.leadingWhitespace + `
        boolean ${name} = ${defaultValue};
      `)
      break
    case 'js':
      f.inputCode(f.leadingWhitespace + `
        let ${name} = ${defaultValue}
      `)
      break
    case 'py':
      f.inputCode(f.leadingWhitespace + `
        ${name} = ${_.upperFirst(defaultValue)}
      `)
      break


    default:
      break
  }
}


export { defineBool, main };
