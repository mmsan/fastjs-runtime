// @id 42gWhirDg2RstA3gtGGxq4
export function main({argStr, child, search}) {
  search=_.trim(search.substring(1))
  if (_.size(search)>1) {
    search=`{${search}}`
  }
  switch (child) {
    case 'x':
      // >>> .*(\.md).*
      // 下标
      // language=HTML
      f.inputCode(f.endTrimmedArgText+`
        _${search}
      `)
      break;
    default:
      break;
  }



}



