/// crontab 定时 ↓↓↓
// @id 1NoXg0ZPesL8XUpGW8x9RM
// >>> fastjs(-runtime)? .*\.[cm]?js\b
// <<< ^\s*(//)?\s*@?\s*$
export async function main({child, argStr}) {
  if(_.endsWith(argStr, '@')) {
    argStr += ' '
  } else if(_.endsWith(_.trimEnd(argStr), '//')) {
    argStr = _.trimEnd(argStr) + ' @ '
  } else if(_.isEmpty(_.trim(argStr))) {
    argStr = '// @ '
  }
  f.argText = argStr
  let per = f.dStr || '[[(1)]' + ']'
  let parts = _.split(f.argText, /\s+/g)
  let isReplace = _.size(parts) === 7

  let doc = `
        * * * * *
        │ │ │ │ │
        │ │ │ │ └───── ${f.t("星期几 (0 - 6) (周日=0)")}
        │ │ │ └─────── ${f.t("月份 (1 - 12)")}
        │ │ └───────── ${f.t("日期 (1 - 31)")}
        │ └─────────── ${f.t("小时 (0 - 23)")}
        └───────────── ${f.t("分钟 (0 - 59)")}

        \`*\`${f.t("任一")}  \`1,2\`${f.t("1和2")}  \`1-3\`${f.t("1到3")}

        \`*/5 * * * *\` ${f.t("每5分钟一次")}
        \`* * * * 0,6\` ${f.t("每周六, 周日")}
        \`* * * * 4-6\` ${f.t("周四到周六")}
        \`0 23-7/2,8 * * *\` ${f.t("23点到7点之间每两个小时, 8点")}
  `
  switch(child) {
    case '分钟':
      // language=HTML
      f.info(`
        0-59
        ---
        ${doc}
      `)
      if(isReplace) {
        parts[2] = (f.endsWithSpace ? parts[2] + ',' : '') + per
        await f.inputSync(_.join(parts, ' '))
        return
      }
      // language=HTML
      await f.inputSync(f.argText + `
        ${per} * * * *
      `)
      break
    case '小时 .点':
      // language=HTML
      f.info(`
        0-23
        ---
        ${doc}
      `)
      if(isReplace) {
        parts[3] = (f.endsWithSpace ? parts[3] + ',' : '') + per
        await f.inputSync(_.join(parts, ' '))
        return
      }
      // language=HTML
      await f.inputSync(f.argText + `
        * ${per} * * *
      `)
      break
    case '天 .日':
      // language=HTML
      f.info(`
        1-12
        ---
        ${doc}
      `)
      if(isReplace) {
        parts[4] = (f.endsWithSpace ? parts[4] + ',' : '') + per
        await f.inputSync(_.join(parts, ' '))
        return
      }
      // language=HTML
      await f.inputSync(f.argText + `
        * * ${per} * *
      `)
      break
    case '月':
      // language=HTML
      f.info(`
        1-12
        ---
        ${doc}
      `)
      if(isReplace) {
        parts[5] = (f.endsWithSpace ? parts[5] + ',' : '') + per
        await f.inputSync(_.join(parts, ' '))
        return
      }
      // language=HTML
      await f.inputSync(f.argText + `
        * * * ${per} *
      `)
      break
    case '周一 .周':
      // language=HTML
      f.info(`
        0-7 0|7 ➞ ${f.t("周日")}
        ---
        ${doc}
      `)
      if(isReplace) {

        parts[6] = (f.endsWithSpace ? parts[6] + ',' : '') + per

        await f.inputSync(_.join(parts, ' '))
        return
      }
      // language=HTML
      await f.inputSync(f.argText + `
        * * * * ${per}
      `)

      break
    case '周末':
      language = HTML
      f.info(`
        0-7 ${f.t("周日")}: 0|7
      `)
      if(isReplace) {
        parts[6] = (f.endsWithSpace ? parts[6] + ',' : '') + '0,6'
        await f.inputSync(_.join(parts, ' '))
        return
      }
      // language=HTML
      await f.inputSync(f.argText + `
        * * * * 0,6
      `)
      //
      break
    case '每月':
      // language=HTML
      f.info(`
        1-12
        ---
        ${doc}
      `)
      if(isReplace) {
        parts[5] = (f.endsWithSpace ? parts[5] + ',' : '') + `*/${per}`
        await f.inputSync(_.join(parts, ' '))
        return
      }
      // language=HTML
      await f.inputSync(f.argText + `
        * * * */${per} *
      `)
      break
    case '每天':
      // language=HTML
      f.info(`
        1-31
        ---
        ${doc}
      `)
      if(isReplace) {
        parts[4] = (f.endsWithSpace ? parts[4] + ',' : '') + `*/${per}`
        await f.inputSync(_.join(parts, ' '))
        return
      }
      // language=HTML
      await f.inputSync(f.argText + `
        * * */${per} * *
      `)
      break
    case '每小时':

      if(isReplace) {
        parts[3] = (f.endsWithSpace ? parts[3] + ',' : '') + `*/${per}`
        await f.inputSync(_.join(parts, ' '))
        return
      }
      // language=HTML
      f.info(`
        1-31
        ---
        ${doc}
      `)
      // language=HTML
      await f.inputSync(f.argText + `
        * */${per} * * *
      `)
      break
    case '每分钟':
      if(isReplace) {
        parts[2] = (f.endsWithSpace ? parts[2] + ',' : '') + `*/${per}`
        await f.inputSync(_.join(parts, ' '))
        return
      }
      // language=HTML
      f.info(`
        0-59
        ---
        ${doc}
      `)
      // language=HTML
      await f.inputSync(f.argText + `
        */${per} * * * *
      `)
      break
    default:
      break
  }
}


