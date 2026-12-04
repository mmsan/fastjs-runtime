/// fast:markdown .md .↓↓↓
// @id 195vlbsPJjko1F9uypEq2u
/** Binds this document's translations without relying on versioned loader stack URLs. */
function documentTranslations() {
  const runtime = globalThis.f
  const resource = runtime.loadI18n(import.meta.filename)
  const sourceLocale = runtime.normalizeLocale(resource?.defaultLocale || 'en')
  return {
    t(source) {
      const values = resource?.text?.[source]
      return runtime.tLong({
        ...values,
        en: typeof values?.en === 'string' && values.en.trim() ? values.en : source,
        [sourceLocale]: source,
      })
    },
  }
}

/** Builds the shared markup using the language active when help is displayed. */
function getSections() {
  // This translation-only facade is local; the global runtime f is never changed.
  const f = documentTranslations()
  // Source selectors stay stable; translated headings are display text only.
  return new Map([
    ['标题', `### //• ${f.t('标题')}//
'
**##** ${f.t('标题')}1
**###** ${f.t('标题')}2
'
## ${f.t('标题')}1
### ${f.t('标题')}2
---
`],
    ['引用', `### //• ${f.t('引用')}//
'
**'**
xxx
**'**
'
'
xxx
'

`],
    ['代码', `### //• ${f.t('代码')}//
'
**'js**
let has = true
if(has) {
  return
}
**'**
'
'js
let has = true
if(has) {
  return
}
'

`],
    ['加粗 橙色 .红色', `### //• ${f.t('加粗 橙色 .红色')}//
'
**!!**!!**${f.t('橙色')}**!!**!!**
'
**${f.t('橙色')}**

`],
    ['绿色', `### //• ${f.t('绿色')}//
'
**!!++!!**${f.t('绿色')}**!!++!!**
'
++${f.t('绿色')}++

`],
    ['提示 灰色', `### //• ${f.t('提示 灰色')}//
'
**!!//!!**${f.t('灰色')}**!!//!!**
'
//${f.t('灰色')}//

`],
    ['多行 灰色', `### //• ${f.t('多行 灰色')}//
'
**!!///!!**
xx
xx
**!!///!!**
'
///
xx
xx
///

`],
    ['标签', `### //• ${f.t('标签')}//
'
**!!\`!!**tag**!!\`!!**
'
\`tag\`

`],
    ['表格 .table', `### //• ${f.t('表格 .table')}//
'xx

| ${f.t('左对齐')} │ ${f.t('左对齐')} | ${f.t('居中')}   | ${f.t('右对齐')} // | ➞ │(${f.t('制表符')}) ➞ ${f.t('显示对应竖线')}
| ----- | :----- | :----: | -----:
| js    | ***    | ***    | 30${f.t('元')}
| java  | *      | *      | 20${f.t('元')}

'
| ${f.t('左对齐')} │ ${f.t('左对齐')} | ${f.t('居中')}   | ${f.t('右对齐')}
| ----- | :----- | :----: | -----:
| js    | ***    | ***    | 30${f.t('元')}
| java  | *      | *      | 20${f.t('元')}

=
=
'xx

| ${f.t('左对齐')} │ ${f.t('左对齐')} | ${f.t('居中')}   | ${f.t('右对齐')} // | ➞ │(${f.t('制表符')}) ➞ ${f.t('显示对应竖线')}
| ===== | :===== | :====: | =====: // = ➞ ${f.t('套表格样式')}
| js    | ***    | ***    | 30${f.t('元')}
| java  | *      | *      | 20${f.t('元')}

'

| ${f.t('左对齐')} │ ${f.t('左对齐')} | ${f.t('居中')}   | ${f.t('右对齐')}
| ===== | :===== | :====: | =====:
| js    | ***    | ***    | 30${f.t('元')}
| java  | *      | *      | 20${f.t('元')}


`],
    ['待办列表', `### //• ${f.t('待办列表')}//
'xx
- [x] javascript
- [ ] nodejs
'
- [x] javascript
- [ ] nodejs

`],
    ['图片', `### //• ${f.t('图片')}//
'xx
![](/images/fast.png) // ${f.t('可以为 url')}
'
![](/ico.ico)

`],
    ['链接', `### //• ${f.t('链接')}//
'xx
[${f.t('链接名')}](http://www.xxx.com) // ${f.t('超链接 可以是本地路径')}
[${f.t('声音')}](@voice 路径|url) // ${f.t('声音')}
[${f.t('剪辑')}](@clip 剪辑参数) // ${f.t('剪切板命令')}
[\ue845](@copy 内容)(ctrl+c ➞ ${f.t('执行第一个 copy')}) // ${f.t('复制')}
[${f.t('命令')}](@cmdName  命令参数) // ${f.t('执行名为 cmdName 匹配到的命令(优先当前文件)')}
[${f.t('鼠标悬浮提示')}](${f.t('提示')}) // ${f.t('非 url|@')}
[${f.t('命令+提示')}](@cmd  参数)(${f.t('提示信息')})
// 　　 　　│     │　 　│
// 　　 　　│     │　 　└─────── ${f.t('提示')}
// 　　 　　│     └───────────── ${f.t('参数')}
// 　　 　　└─────────────────── ${f.t('命令')}
${f.t('包含关系')}: \`[**${f.t('名称')}**](${f.t('链接')})(${f.t('提示')})\`
　　　　  │││
　　　　  ││└──── ${f.t('颜色')}
　　　　  │└───── ${f.t('链接')}
　　　　  └────── ${f.t('标签')}
'
[${f.t('链接名')}](http://www.xxx.com)
[${f.t('声音')}](@voice 路径|url)
[${f.t('剪辑')}](@clip nice)
[//\ue845//](@copy 内容)(ctrl+c ➞ ${f.t('执行第一个 copy')})
[${f.t('命令')}](@cmd  命令参数)
[${f.t('鼠标悬浮提示')}](${f.t('提示')})
[${f.t('命令+提示')}](@cmd  剪辑参数)(${f.t('提示信息')})

`],
    ['转义', `### //• ${f.t('转义')}//
'
**!! !!**!!//x//!!**!! !!** //${f.t('可以包含换行')}//
'
!!//x//!!

`],
    ['格式破坏符', `### //• ${f.t('格式破坏符')}//
'xx
${f.t('格式破坏符')}: ! !
**!! !!**!! ➞ **!!**!!(${f.t('转义失效')})
   └─┴── ${f.t('破坏符')}
'

`],
    ['分割线', `### //• ${f.t('分割线')}//
'
**---**
'
`],
    ['半行空行', `### //• ${f.t('半行空行')}//
'
**=** //(${f.t('一个等号占一行, 可叠加使用')})//
'
`],
    ['数学公式', `### //• ${f.t('数学公式')}//
'
${f.t('计算结果')}：**!!$!!**\\frac{1}{\\sqrt{2}}**!!$!!** ++// ${f.t('行内公式')}++
'
${f.t('计算结果')}：$\\frac{1}{\\sqrt{2}}$

'
**!!$$!!**E=mc^2**!!$$!!** ++// ${f.t('可以单独写一行 也可以跨行书写')}++

**!!$$!!**
\\frac{1}{\\sqrt{2}}
**!!$$!!**
'
$$E=mc^2$$
$$
\\frac{1}{\\sqrt{2}}
$$

${f.t('公式写法参考')}: [${f.t('TeX / LaTeX 输入说明')}](https://docs.mathjax.org/en/latest/input/tex/index.html)${f.t('和')}[${f.t('命令与符号')}](https://docs.mathjax.org/en/latest/input/tex/macros/index.html)
`]
  ])
}


export function main({context, child, argStr}) {
  onSelected.call(this, ...arguments)
}


function info(d) {
  // language=HTML
  f.info(`
    ${d}
  `, true, {tag: 'fast:markdown'})
}

export async function onSelected({context, child}) {
  const sections = getSections()
  switch(child) {
    case '标题':
    case '引用':
    case '代码':
    case '图片':
    case '待办列表':
    case '标签':
    case '链接':
    case '表格 .table':
    case '分割线':
    case '加粗 橙色 .红色':
    case '提示 灰色':
    case '多行 灰色':
    case '转义':
    case '格式破坏符':
    case '数学公式':
      let d = sections.get(child)
      // Remove only inter-section spacing, retaining the final document newline.
      if(child !== [...sections.keys()].at(-1)) {
        d = d.replace(/(?:\r?\n\s*---+\s*)?\r?\n\s*$/, '')
      }
      const title = d.match(/^### \/\/• (.*)\/\/(?:\r?\n|$)/)?.[1] || child
      this.name = await f.simpleName(title)
      d = _.replace(d, /(?<=^\s*###\s*\/\/• ).*(?=\/\/)/g, v => {
        return this.name
      })
      info(d)
      break
    default:
      info('\n' + [...sections.values()].join(''))
      break
  }
}


