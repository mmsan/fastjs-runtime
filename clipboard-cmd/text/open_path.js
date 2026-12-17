// @id 75l0Aw0cehuH4wArFhXEPc
import {getPaths} from '../../utils/regexp.js'
import {exec} from '../../utils/cmder.js'
import inputJsModule from '../../utils/input.js'


export const getCmds = ({isForCode, text}) => {
  if(isForCode) return
  
  let results = []
  text = text.replace(/\\\\/g, '\\')
  let paths = getPaths(text) || []
  
  for(let pathName of paths) {
    if(f.fs.existsSync(pathName)) {
      results.push({name: `${f.tLong({"zh-CN":"定位","en":"Locate","zh-TW":"定位","ja":"場所を表示","es":"Localizar","de":"Lokalisieren","fr":"Localiser", ko: "위치로 이동"})} ${pathName}`, pathName, what: 'location'})
      results.push({name: `${f.tLong({"zh-CN":"打开","en":"Open","zh-TW":"開啟","ja":"開く","es":"Abrir","de":"Öffnen","fr":"Ouvrir", ko: "열기"})} ${pathName}`, pathName, what: 'open'})
    }
  }
  
  return {
    cmdsHigh: results,
    cmds: [],
    cmdsLow: []
  }
}
export const run = ({pathName, what}) => {
  pathName = f.path.join(pathName)
  
  if(what === 'open') {
    if(f.fs.statSync(pathName, {throwIfNoEntry: false})?.isDirectory()) {
      return f.openExplorer(pathName)
    }
    exec(`start "" "${pathName}"`)
  } else if(what === 'location') {
    const input = inputJsModule
    input.script(`location(${pathName})`)
  }
}



