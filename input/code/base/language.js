/// idea 语法 注释 语句
// @id 4cjSU1RbuAhIDm7l5fOPx4
// >> idea64
// >>> fastjs(-runtime)? -\.*

export async function main ({argStr, child}) {

  let anno = '//'
  if (f.editCodeType === 'py') {
    anno = '#'
  }
  switch (child) {
    case 'js ':
      f.inputCode(argStr+`
        ${anno} language=JavaScript
      `)

      break
    case 'java ':
      f.inputCode(argStr+`
        ${anno} language=JAVA
      `)

      break
    case 'sass ':
      f.inputCode(argStr+`
        ${anno} language=SASS
      `)

      break
    case 'html ':
      f.inputCode(argStr+`
        ${anno} language=HTML
      `)

      break
    case 'xml ':
      f.inputCode(argStr+`
        ${anno} language=XML
      `)

      break
    case 'yaml yml':
      f.inputCode(argStr+`
        ${anno} language=yaml
      `)

      break
    case 'sql':
      f.inputCode(argStr+`
        ${anno} language=SQL
        ${anno} noinspection SqlNoDataSourceInspection
      `)

      break
    case 'json ':
      f.inputCode(argStr+`
        ${anno} language=JSON
      `)

      break
    case 'css ':
      f.inputCode(argStr+`
        ${anno} language=CSS
      `)

      break
    case 'less ':
      f.inputCode(argStr+`
        ${anno} language=Less
      `)

      break
    case 'md markdown ':
      f.inputCode(argStr+`
        ${anno} language=Markdown
      `)

      break
    case 'Vue ':
      f.inputCode(argStr+`
        ${anno} language=Vue
      `)

      break
    case 'regexp':
      f.inputCode(argStr+`
        ${anno} language=RegExp
      `)
      break
    case 'cmd bash':
      f.inputCode(argStr+`
        ${anno} language=Bash
      `)
      break
    default:
      break
  }

}






