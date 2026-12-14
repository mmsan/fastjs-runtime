// 方法提示
// str = _.trim(str)
//         └──┴─ 提示 'trim 去除首尾空格'
// @id 2qoVB52PtcBBV7JG01SArm

import {pathToFileURL} from 'node:url'
import {sendToFast, error as logError} from "../../utils/f-message.js";
import _ from "lodash";




export async function getCmds({isForCode, text}) {
    if(isForCode) return
    text = _.trim(text)
    
    if(!(_.size(text) > 1 && !_.includes(text, ' ') && /^[a-zA-Z$_][a-zA-Z$\d_]*$/g.test(text))) return
    
    let snake = _.snakeCase(text)
    let arr = [_.camelCase(text), snake, text]
    if(/\d_/g.test(snake)) {
      arr.push(_.replace(snake, /(\d+)_/g, '$1'))
    }
    arr = _.uniq(arr)
    let r = await f.findChildName(_.join(arr, ','))
    let list = _.get(r, `data`)
    if(list) {
      list = JSON.parse(list)
      let cmds = []
      if(_.size(list) > 0) {
        let hasEmpty = false
        let countLike = 0
        list = _.map(list, (cmd, k) => {
          if(_.isEmpty(cmd)) {
            hasEmpty = true
            return
          }
          cmds.push(cmd)
          if(hasEmpty) {
            if (countLike++>2) return
          }
          let regex = /\[(?<name>.+?)\][¹²]*\s*(?<parent>[\S]+)?/g
          let matchArr
          while ((matchArr = regex.exec(cmd.name)) != null) {
            let name = matchArr.groups.name
            let parent = matchArr.groups.parent
            cmd.child = name
            
            name = _.replace(name, f.types, '<type>')
            name = _.trim(name)
            cmd.__name = `${name}${parent ? ('  - ' + parent) : ''}`
            if(hasEmpty) {
              return `[//${cmd.__name}//](${f.tLong({"zh-CN": "与当前编辑不相关", "en": "Not related to the current edit", "zh-TW": "與目前編輯無關", "es": "No está relacionado con la edición actual", "ja": "現在の編集内容とは関係ありません", "de": "Nicht mit der aktuellen Bearbeitung verbunden", "fr": "Sans rapport avec la modification actuelle", ko: "현재 편집과 관련 없음"})})`
            }
            return cmd.__name
          }
        })
        list = _.compact(list)
        list = _.uniq(list)
        list = _.map(list, (v, k) => {
          v = f.simpleName(v)
          return v
        })
        
        f.info(`## //${f.icon.code} ${f.tLong({"zh-CN": "方法提示", "en": "Method suggestions", "zh-TW": "方法提示", "es": "Sugerencias de métodos", "ja": "メソッドのヒント", "de": "Methodenhinweise", "fr": "Suggestions de méthode", ko: "메서드 제안"})}//\n${_.join(list, '\n')}`, false, {tag: 'helpInfoIn'})
        // show in.info
        if(_.size(cmds) > 0) {
          if(_.size(cmds) === 1) {
            f.isOnlyOneShowInfo = new Date()
          }
        }
        if(_.size(cmds)) {
          f.isOnlyShowInfo = true
          for(let cmd of cmds || []) {
            let {child, filePath, tips, __name} = cmd
            if(tips) {
              let t = '### //• ' + f.simpleName(__name) + '//\n'
              if(/(\r?\n|^)\s*('|```)\s*(\r?\n|$)/g.test(tips)) {
                f.info(t + tips)
              } else {
                f.info(t + `'\n${tips}\n'`)
              }
            }
            let {main} = await import(pathToFileURL(filePath).href)
            if(!main) {
              return
            }
            f.inputBeginSpaces = ''
            try {
              f.context = f.fast.currentWindow
              f.child = child
              f.funName = _.first(_.split(f.child, /\s+/))
              f.search = ''
              f.argText = ''
              let that = {
                context: f.fast.currentWindow,
                child,
                argStr: '',
              }
              that = f.getProxyInThis(that)
              f.timeFindChildName = new Date()
              let result = await main.call(that, that)
              if(result) {
                sendToFast(result)
              }
  
            } catch (e) {
              logError(e, false)
            }
          }
          f.isOnlyShowInfo = false
        }
        f.info('showFindChildName')
      }
    }
  }






