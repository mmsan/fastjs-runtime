/**
 * 1.打开百度网盘
 * 3.输入资源密码
 */
// @id 4xb6rRUtgjJeLekR2HYets

import {getUrls, getCode} from "../../utils/regexp.js";
export const getCmds = ({isForCode, text, isHtml}) => {
    if (isForCode) return

    

    let urls = getUrls(text)

    if (urls) {

      let results = []

      urls.forEach((url) => {

        if (url.includes('pan.baidu.com')) {

          

          let code = isHtml?getCode(_.replace(text, /<.*?>/g, '')):getCode(text)
          
          if (code) {
            // 不重复执行
            f.fast.hasPerfectMatch = true
            f.n20190122193925 = {url, code}
            f.debounce('n20190122193925', () => {
              f.cmd(`start ${f.n20190122193925.url}`)
              let t = new Date()
              _.delay(async () => {
                while (f.__onLoadBrowser < t) {
                  await f.sleep(20)
                }
                f.input.inputString(f.n20190122193925.code)
                f.input.script('enter')
              }, 10)
            })
          }
        }
      })
      return results
    }

  };
export const run = ({url, code}) => {

  };








