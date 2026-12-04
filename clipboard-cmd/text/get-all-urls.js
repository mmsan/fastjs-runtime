/**
 * 获取所有url
 */
// @id 4eZ7bcMV840nBpMQ7d2W5D

import {getUrls} from "../../utils/regexp.js";
import {openUrl} from "../../utils/open-url.js";
export const getCmds = ({isForCode, text}) => {
    if (isForCode) return

    text = _.trim(text)
    

    let urls = getUrls(text)


    if (_.size(urls)===1) {
      let url=_.first(urls)
      return {
        cmdsHigh: [{
          name: f.tLong({"zh-CN":"打开","en":"Open","zh-TW":"開啟","ja":"開く","es":"Abrir","de":"Öffnen","fr":"Ouvrir", ko: "열기"}) + ' ' + url,
          url,
          type: 'open'
        }],
        cmds: [],
        cmdsLow: []
      }
    }


    if (_.size(urls)>0) {
      return {
        cmds: [{
          name: f.tLong({"zh-CN":"复制所有urls","en":"Copy all urls","zh-TW":"複製所有網址","ja":"すべての URL をコピー","es":"Copiar todas las URL","de":"Alle URLs kopieren","fr":"Copier toutes les URL", ko: "모든 URL 복사"}),
          urls: _.join(urls,'\n'),
          type:'copy'
        }],
      }
    }
  };
export const run = ({urls, url, type}) => {
    switch (type) {
      case 'open':
        return openUrl(url)
      case 'copy':
        f.copyText(urls)
        break;
      default:
        break;
    }
  };








