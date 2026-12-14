
// @id 2KZWzG5SOK17DXketUsSSo
export function main({argStr, child, search}) {
  search=_.trim(search.substring(1))
  if (_.size(search)>1) {
    search=`{${search}}`
  }
  switch (child) {
    case 's':
      // >>> .*(\.md).*
      // 上标
      // language=HTML
      f.inputCode(f.endTrimmedArgText+`
        ^${search}
      `)
      break;
    default:
      break;
  }
}



