//  ➞ baf54c4e46c743d1947afee43312b81e
import * as childProcessModule from 'child_process'
import iconv from 'iconv-lite'
import {error as logError} from './f-message.js'

const {
  exec: childExec,
  execSync: childExecSync,
} = childProcessModule


function toBat(str, title, isWaitInput) {
  let cmds = str.split(/\s*\n\s*/g).filter(e => {
    return e && !/^[\s]+$/.test(e)
  })
  
  for(let i = 0; i < cmds.length; i++) {
    let cmd = _.trim(cmds[i])
    
    if(cmd.startsWith('cd ')) {
      if(!(_.includes(cmd, '/d ') || _.includes(cmd, '/D '))) {
        cmd = _.replace(cmd, 'cd ', 'cd /d ')
      }
    }
    
    cmds[i] = cmd
  }
  
  // Standalone start command: preserve start arguments; apply title and isWaitInput to the new CMD window
  if(cmds.length === 1 && /^start\s/i.test(cmds[0])) {
    let match = cmds[0].match(/^start\s+(?:"[^"]*"\s*)?(.*)$/i)
    
    if(match) {
      let rest = match[1].trim()
      let startArgs = []
      
      while(/^\/\S+/i.test(rest)) {
        let m = rest.match(/^(\/\S+)(?:\s+|$)/)
        if(!m) break
        
        let arg = m[1]
        startArgs.push(arg)
        rest = rest.slice(m[0].length)
        
        // start options that take argument values
        if(/^\/(d|node|affinity)$/i.test(arg)) {
          let value = rest.match(/^("[^"]*"|\S+)(?:\s+|$)/)
          if(!value) break
          
          startArgs.push(value[1])
          rest = rest.slice(value[0].length)
        }
      }
      
      let command = rest.replace(/^"|"$/g, '')
      let args = startArgs.length ? startArgs.join(' ') + ' ' : ''
      let mode = isWaitInput ? '/k' : '/c'
      
      cmds[0] = `start "${title}" ${args}cmd.exe /d /s ${mode} ""${command}""`
      return writeBat(cmds[0])
    }
  }
  
  cmds.push(`title ${title}`)
  
  let cmdstr
  if(isWaitInput) {
    let continueInput = '@cmd /k'
    
    cmds.push(continueInput)
    cmdstr = `(${cmds.join(' && ')}) || ${continueInput}`
  } else {
    cmdstr = cmds.join(' && ')
  }
  
  
  return writeBat(cmdstr)
  
  function writeBat(cmdstr) {
    let batPath = f.path.join(f.tempDir(), f.util.uuid() + '.bat')
    f.fs.writeFileSync(batPath, iconv.encode(cmdstr, 'gbk'))
    return batPath
  }
}

/**
 * Run a command synchronously and return its GBK-decoded output
 * @param {string} str - Command to run
 * @returns {string} Command output, or an empty string when the exit code is 1
 */
export const execSync = (str) => {
  try {
    let outBuf = childExecSync(_.join(str.split('\n'), '&&'), {encoding: 'buffer'})
    let outStr = iconv.decode(outBuf, 'gbk')
    return outStr
  } catch (e) {
    if(e.status !== 1) throw e
    return ''
  }
}
/**
 * Run a command asynchronously and pass its output to the callback
 * @param {string} str - Command to run
 * @param {Function} [callback] - Callback receiving the error, stdout, and stderr
 * @param {object} [options] - Command dispatch options
 */
export const exec = (str, callback, options) => {
  str = _.replace(str, /c:\\users\\.+?\\/gi, f.os.homedir() + '\\')
  // TODO: update the username automatically
  let cmds = str.split(/\s*\n\s*/g).filter(e => {
    return e && !/^[\s]+$/.test(e)
  })
  
  cmds = _.map(cmds, (cmd, k) => cmd.includes('||') ? `(${cmd})` : cmd)
  
  let cmdstr = cmds.join(' && ')
  if(_.isEmpty(options)) {
    if(!callback && f.isDev &&
      !_.includes(cmdstr, 'tasklist') &&
      !(cmdstr.includes('start ') && (cmdstr.includes('FastGoTo.exe') || cmdstr.includes('fast.exe'))) &&
      !(cmdstr.includes('start ') && cmdstr.includes('restart.bat'))
    ) {
      f.publish('runCmd', cmdstr)
      return
    }
  }
  
  try {
    childExec(cmdstr, {encoding: 'buffer', windowsHide: true}, async (err, stdout, stderr) => {
      stdout = iconv.decode(stdout, 'GBK')
      stderr = iconv.decode(stderr, 'GBK')
      if(stderr.includes('拒绝访问')) {
        f.error(`
          ${stderr}
          ${err?.cmd || cmdstr}
          `, false)
      }
      await callback?.(err, stdout, stderr)
    })
  } catch (e) {
    logError(e, false)
  }
}

export const isAdministrator = () => new Promise(resolve => {
  childExec(
    'powershell.exe -NoProfile -Command "[Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)"',
    {windowsHide: true},
    (err, stdout) => resolve(!err && _.trim(stdout).toLowerCase() === 'true')
  )
})

/**
 * Run a command in a visible command window
 * @param {string} str - Command to run
 * @param {string} [title='[autoClose]'] - Command window title
 * @param {boolean} [isWaitInput=true] - Whether to keep the input window open after execution
 */
export const execShow = async (str, title = '[autoClose]', isWaitInput = true) => {
  let batPath = toBat(str, title, isWaitInput)
  exec(`start "" "${batPath}"`, err => err && logError(err, false))
  setTimeout(() => {
    f.fs.remove(batPath)
  }, 100000)
}
/**
 * Open an elevated command window and run a command
 * @param {string} str - Command to run
 * @param {string} [title='[autoClose]'] - Command window title
 */
export const execAdminShow = (str, title = '[autoClose]') => {
  let batPath = toBat(str, title, false)
  // language=HTML
  f.cmd(`
    powershell -Command "Start-Process cmd -ArgumentList '/k \\"${batPath}\\"' -Verb RunAs"
  `)
  
  setTimeout(() => {
    f.fs.remove(batPath)
  }, 100000)
}












