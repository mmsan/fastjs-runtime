// 打开 url
// @id 3y6rJQ6KAfX89c1sQK1anF
import {getUrls} from "../../utils/regexp.js";
import {openUrl} from "../../utils/open-url.js";

export const getCmds = ({isForCode, text}) => {
    if (isForCode) return
    

    let urls = getUrls(text)
    if (_.size(urls)>20) return
    
    if (urls) {

      let results = []

      urls.forEach((url) => {

        if (!url.endsWith('..')) {
          // 排除
          if (url.startsWith('http://schemas.microsoft.com/office') ||
            url.startsWith('http://www.w3.org/TR')
          ) {
            return
          }
          results.push({name: `${f.tLong({"zh-CN":"打开","en":"Open","zh-TW":"開啟","ja":"開く","es":"Abrir","de":"Öffnen","fr":"Ouvrir", ko: "열기"})} ${decodeURI(url)}`, url})
        }
      })
      return results
    }

  };
export const run = ({url}) => {
    
    return openUrl(url)

  };








