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
  let defaultValue = f.isEndSpace ? 'true' : 'false'
  switch (f.editCodeType) {
    case 'cs':
      f.inputCode(f.beginSpaceStr + `
        bool ${name} = ${defaultValue};
      `)
      break
    case 'java':
      f.inputCode(f.beginSpaceStr + `
        boolean ${name} = ${defaultValue};
      `)
      break
    case 'js':
      f.inputCode(f.beginSpaceStr + `
        let ${name} = ${defaultValue}
      `)
      break
    case 'py':
      f.inputCode(f.beginSpaceStr + `
        ${name} = ${_.upperFirst(defaultValue)}
      `)
      break


    default:
      break
  }
}


export { defineBool, main };
