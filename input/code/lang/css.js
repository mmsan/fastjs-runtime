// >>> \.(js|ts|css|less|sass|scss|vue|wpy|html|styl)(\.vm)?
// @id 6fsrmW3fbY6uTUqKJnDoCq
export async function main({argStr, child}) {
  let {argStrTrim} = f.parseArgs(argStr)

  f.endSemicolon=_.includes(f.argStrEnd, ';') ? '' : ';'

  let re

  let isNum = /^(\-)?\d+(\.\d+)?$/.test(argStrTrim)

  switch(child) {
    // region selector
    case '第一个':
      // @i18n firstChild
      f.input.inputString(argStr + `:nth-child(1)`)
      break
    case '第一个 指定 特定 类型':
      // @i18n firstOfType
      f.input.inputString(argStr + `:nth-of-type(1)`)
      break
    case '最后一个':
      // @i18n lastChild
      f.input.inputString(argStr + `:nth-last-child(1)`)
      break
    case '最后一个 指定 特定 类型':
      // @i18n lastOfType
      f.input.inputString(argStr + `:nth-last-of-type(1)`)
      break
    case 'not 非 ↓↓↓':
      f.input.inputString(argStr + `:not([[p]])`)
      break
    case '选中 选择':
      f.input.inputString(argStr + `::selection`)
      break
    case '没有子元素':
      f.input.inputString(argStr + `:empty`)
      break
    case '唯一子元素':
      // @i18n onlyChild
      f.input.inputString(argStr + `:only-child`)
      break
    case '唯一子元素  指定 特定 类型':
      // @i18n onlyOfType
      f.input.inputString(argStr + `:only-of-type`)
      break
    case '属性 为':
      // @i18n attributeEquals
      f.input.inputString(argStr + `[[a]][[[src]]="[[https]]"]`)
      break
    case '带有 属性':
      f.input.inputString(argStr + `[[[target]]]`)
      break
    case '属性 开头 开始':
      // @i18n attributeStartsWith
      f.input.inputString(argStr + `[[a]][[[src]]^="[[https]]"]`)
      break
    case '属性 结尾':
      // @i18n attributeEndsWith
      f.input.inputString(argStr + `[[a]][[[src]]$="[[https]]"]`)
      break
    case '属性 包含':
      // @i18n attributeContains
      f.input.inputString(argStr + `[[a]][[[src]]*="[[https]]"]`)
      break


    case '前面 之前 插入内容':
      f.inputCode(argStr + `
        :before{
          content: "[[1]]";
          [[color: red;]]
        }
      `)
      break
    case '后面 之后 插入内容':
      f.inputCode(argStr + `
        :after{
          content: "[[1]]";
          [[color: red;]]
        }
      `)
      break
    case '首行':
      // language=CSS
      f.inputCode(argStr + `
        :first-line
      `)
      break
    case '首字母':
      // language=CSS
      f.inputCode(argStr + `
        :first-letter
      `)
      break
    case '焦点':
      // language=CSS
      f.inputCode(argStr + `
        :focus
      `)
      break
    case '鼠标 指针 悬浮 上面':
      // @i18n hover
      // language=CSS
      f.inputCode(argStr + `
        :hover
      `)
      break
    case '活动链接':
      // language=CSS
      f.inputCode(argStr + `
        a:active
      `)
      break
    case '访问过链接':
      // language=CSS
      f.inputCode(argStr + `
        a:visited
      `)
      break
    case '未访问过链接':
      // language=CSS
      f.inputCode(argStr + `
        a:link
      `)
      break
    case '鼠标悬浮显示子元素':
      f.inputCode(argStr + `
        .el-tree-node__content {
          .el-button {
            opacity: 0;
          }
          &:hover {
            .el-button {
              opacity: 1;
            }
          }
        }
      `)
      break
    // endregion

    // region prop
    case 'width w':
      // << \b\d+$
      // language=HTML
      f.inputCode(`
        width: ${isNum ? `${argStrTrim}px` : argStrTrim};
      `)
      // language=HTML
      f.input.script(`
        return
      `)
      break
    case 'maxwidth':
      // language=HTML
      f.inputCode(`
        max-width: ${isNum ? `${argStrTrim}px` : argStrTrim};
      `)
      // language=HTML
      f.input.script(`
        return
      `)
      break
    case 'minwidth':
      // language=HTML
      f.inputCode(`
        min-width: ${isNum ? `${argStrTrim}px` : argStrTrim};
      `)
      // language=HTML
      f.input.script(`
        return
      `)
      break
    case 'height h':
      // << \d+$
      // language=HTML
      f.inputCode(`
        height: ${isNum ? `${argStrTrim}px` : argStrTrim};
      `)
      // language=HTML
      f.input.script(`
        return
      `)
      break
    case 'maxheight':
      // language=HTML
      f.inputCode(`
        max-height: ${isNum ? `${argStrTrim}px` : argStrTrim};
      `)
      // language=HTML
      f.input.script(`
        return
      `)
      break
    case 'minheight':
      // language=HTML
      f.inputCode(`
        min-height: ${isNum ? `${argStrTrim}px` : argStrTrim};
      `)
      // language=HTML
      f.input.script(`
        return
      `)
      break

    case 'important .im 优先':
      if(/!important\s*(?=(;\s+)?$)/g.test(argStr)) {
        f.argText = _.replace(f.argText, /!important\s*(?=(;\s+)?$)/g, '')
        await f.inputSync(f.argText)
        return
      }
      f.input.inputString(_.replace(argStr, /\s*;\s*$/g, '') + `!important`+f.endSemicolon)
      break
    case '鼠标 手形 光标':
      // @i18n pointerCursor
      f.input.inputString(argStr + `cursor:pointer;`)
      break


    case '右对齐':
      // language=HTML
      f.inputCode(argStr + `
        text-align: right;
      `)
      break
    case '强制 换行':
      // language=HTML
      f.inputCode(argStr + `
        display:block;
        word-break: break-all;
        word-wrap: break-word;
      `)
      break
    case '宽度随内容':
      // language=HTML
      f.inputCode(argStr + `
        width: fit-content;
        width: -webkit-fit-content;
        width: -moz-fit-content;
      `)
      break
    case '隐藏':
      // language=css
      await f.inputSync(f.argText + `
        display: none${f.endSemicolon}
      `)
      break
    // endregion

    // region flex
    case 'flex 布局 父元素':
      // language=HTML
      f.inputCode(`
        display: flex;
        flex-flow: [[(row) ${f.t("默认")} | row-reverse | column | column-reverse]] [[(nowrap) ${f.t("默认")} | wrap | wrap-reverse]];
      `)
      // language=HTML
      f.info(`
        ${f.t("默认值")}: row nowrap

        row（${f.t("默认值")}）：${f.t("主轴为水平方向")}
        row-reverse：${f.t("主轴为水平方向，起点在右端")}
        column：${f.t("主轴为垂直方向")}
        column-reverse：${f.t("主轴为垂直方向，起点在下沿")}

        nowrap（${f.t("默认")}）：${f.t("不换行")}
        wrap：${f.t("换行，第一行在上方")}
        wrap-reverse：${f.t("换行，第一行在下方")}
      `)
      break
    case '对齐方式 主轴 水平 居中':
      // @i18n justifyContent
      // language=HTML
      f.inputCode(`
        justify-content: [[flex-start ${f.t("默认")} | flex-end | (center) | space-between | space-around]];
      `)
      // language=HTML
      f.info(`
        flex-start（${f.t("默认值")}）：${f.t("左对齐")}
        flex-end：${f.t("右对齐")}
        center： ${f.t("居中")}
        space-between：${f.t("两端对齐，项目之间的间隔都相等")}
        space-around：${f.t("每个项目两侧的间隔相等。所以，项目之间的间隔比项目与边框的间隔大一倍")}
      `)
      break
    case '对齐方式 交叉轴 竖直 居中':
      // @i18n alignItems
      // language=HTML
      f.inputCode(`
        align-items: [[flex-start | flex-end | (center) | baseline | stretch ${f.t("默认")}]];
      `)
      // language=HTML
      f.info(`
        flex-start：${f.t("交叉轴的起点对齐")}
        flex-end：${f.t("交叉轴的终点对齐")}
        center：${f.t("交叉轴的中点对齐")}
        baseline: ${f.t("项目的第一行文字的基线对齐")}
        stretch（${f.t("默认值")}）：${f.t("如果项目未设置高度或设为auto，将占满整个容器的高度")}
      `)
      break
    case '对齐方式 多行多列 多轴':
      // @i18n alignContent
      // language=HTML
      f.inputCode(`
        align-content: [[flex-start | flex-end | center | space-between | space-around | stretch ${f.t("默认")}]];
      `)
      // language=HTML
      f.info(`
        flex-start：${f.t("与交叉轴的起点对齐")}
        flex-end：${f.t("与交叉轴的终点对齐")}
        center：${f.t("与交叉轴的中点对齐")}
        space-between：${f.t("与交叉轴两端对齐，轴线之间的间隔平均分布")}
        space-around：${f.t("每根轴线两侧的间隔都相等。所以，轴线之间的间隔比轴线与边框的间隔大一倍")}
        stretch（${f.t("默认值")}）：${f.t("轴线占满整个交叉轴")}
      `)
      break
    case '排序顺序':
      // language=HTML
      f.inputCode(`
        order: [[0 ${f.t("默认")}]];
      `)
      break
    case 'flex属性 缩放 子元素':
      // language=HTML
      f.inputCode(`
        flex: [[none | auto |
        <flex-grow>
          <flex-shrink>
            <flex-basis>]];
      `)
      // language=HTML
      f.info(`
        auto (1 1 auto)
        none (0 0 auto)

        [flex-grow ${f.t("放大")}]
        ${f.t("默认为0，即如果存在剩余空间，也不放大")}
        ${f.t("如果一个项目的flex-grow属性为2，其他项目都为1，则前者占据的剩余空间将比其他项多一倍")}

        [flex-shrink ${f.t("缩小")}]
        ${f.t("默认为1，即如果空间不足，该项目将缩小")}
        ${f.t("如果所有项目 flex-shrink=1，当空间不足时，等比例缩小")}
        ${f.t("项目的flex-shrink属性为0，其他项目都为1，则空间不足时，前者不缩小")}

        [flex-basis ${f.t("占位大小")}]
        ${f.t("flex-basis属性定义了在分配多余空间之前，项目占据的主轴空间")}
        ${f.t("浏览器根据这个属性，计算主轴是否有多余空间。它的默认值为auto，即项目的本来大小")}

      `)
      break
    case '不被压缩 不压缩':
      // language=HTML
      f.inputCode(`
        flex-shrink: 0;
      `)
      break
    case '对齐方式 子元素':
      // @i18n alignSelf
      // language=HTML
      f.inputCode(`
        align-self: [[auto ${f.t("默认")} | flex-start | flex-end | center | baseline | stretch]];
      `)
      // language=HTML
      f.info(`
        flex-start：${f.t("交叉轴的起点对齐")}
        flex-end：${f.t("交叉轴的终点对齐")}
        center：${f.t("交叉轴的中点对齐")}
        baseline: ${f.t("项目的第一行文字的基线对齐")}
        stretch（${f.t("默认值")}）：${f.t("如果项目未设置高度或设为auto，将占满整个容器的高度")}
      `)
      break
    // endregion
    default:
      break
  }

}



