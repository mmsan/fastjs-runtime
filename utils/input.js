//  ➞ baf54c4e46c743d1947afee43312b81e
import * as fastMessage from "./f-message.js";
import _ from "lodash";
import {currentInputTimingId, inputTimingPoint, currentAutoDotToken, trackAutoDotWork} from './f-message.js'

const separator = '\uffff'





class Input {
  constructor() {
    this.legacyBuffer = {content: '', filePath: ''}
    this.executionBuffers = new Map()
  }
  
  // Preserve legacy coalescing, but never combine input owned by different executions.
  buffer() {
    const token = currentAutoDotToken()
    if(!token) return this.legacyBuffer
    let value = this.executionBuffers.get(token)
    if(!value) {
      value = {content: '', filePath: ''}
      this.executionBuffers.set(token, value)
      const timer = setTimeout(() => {
        if(this.executionBuffers.get(token) === value) this.executionBuffers.delete(token)
      }, 60000)
      timer.unref?.()
    }
    return value
  }
  get content() { return this.buffer().content }
  set content(value) { this.buffer().content = value }
  get filePath() { return this.buffer().filePath }
  set filePath(value) { this.buffer().filePath = value }

  /**
   * Convert accumulated input to a message and clear the content
   * @returns {{type: string, content: string, filePath: string}} Input message
   */
  toJSON() {
    let rst = this.content
    this.content = ''
    return {
      type: 'input',
      content: rst,
      filePath: this.filePath,
      tag: currentInputTimingId(),
      autoDotToken: currentAutoDotToken(),
    }
  }
  
  /**
   * Schedule sending the accumulated input script, which is cleared during serialization
   */
  _run() {
    const inputTimingPhase = inputTimingPoint('node-input-timer-queued')
    trackAutoDotWork(new Promise((resolve, reject) => setTimeout(() => {
      inputTimingPoint('node-input-timer-fired', inputTimingPhase)
      if(this.content) Promise.resolve(fastMessage.sendToFast(this)).then(resolve, reject)
      else resolve()
    })))
  }
  
  /**
   * Append an input instruction
   * @param {string} code - Input instruction
   * @returns {Input} This instance
   */
  _script(code) {
    this.content += code + separator
    return this
  }
  
  /**
   * Append and execute multiple input instructions
   * @param {string} code - Newline-separated input instructions
   * @param {boolean} [isWithHotkey=false] - Whether to allow dynamic hotkeys
   * @returns {Input} This instance
   */
  script(code, isWithHotkey) {
    if(f.isFromFindChildName()) return this

    if(!isWithHotkey) {
      if(/(\\|\/)hotkey\1/g.test(this.getException())) {
        this.scriptWithoutHotkey(code)
        return this
      }
    }
    
      let fromFile = _.find(f.getFilesFromException(new Error()), (file, k) => {
        return f.isValidFileRowCol(file)
      })
      
      f.lastRunnedJs = fromFile
    
    let shortcuts = code.split('\n')
    shortcuts.map((shortcut) => {
      if(shortcut !== '') {
        this._script(shortcut)
      }
    })
    this._run()
    return this
  }
  
  /**
   * Get the current stack trace
   * @returns {string} Stack trace text
   */
  getException() {
    try {
      throw Error('')
    } catch (err) {
      return err.stack
    }
  }
  
  /**
   * Send input instructions with hotkeys suspended
   * @param {string} script - Newline-separated input instructions
   */
  scriptWithoutHotkey(script) {
    f.sendToFast({
      type: 'scriptWithoutHotkey',
      content: _.replace(f.formatInputText(script), /\n/g, '\uffff')
    })
  }
  
  /**
   * Append a string input instruction and execute it
   * @param {string} str - String to enter
   * @returns {Input} This instance
   */
  _inputString(str) {
    this._script('\'' + str + '\'')
    this._run()
    return this
  }
  
  /**
   * Append a wait instruction and execute it
   * @param {number} ms - Wait duration in milliseconds
   * @returns {Input} This instance
   */
  sleep(ms) {
    this._script('sleep ' + ms)
    this._run()
    return this
  }
  
  /**
   * Wait for the specified window to close
   * @param {string} windowTitle - Window title
   * @returns {Input} This instance
   */
  waitClose(windowTitle) {
    this._script('waitClose(' + windowTitle + ')')
    this._run()
    return this
  }
  
  /**
   * Wait for a matching window to appear
   * @param {string|RegExp} titleOrClassName - Window title, class name, process name, or regular expression
   * @returns {Input} This instance
   */
  waitShow(titleOrClassName) {
    this._script('waitShow(' + titleOrClassName + ')')
    this._run()
    return this
  }
  
  /**
   * Move the mouse to the specified coordinates
   * @param {number} x - X coordinate
   * @param {number} y - Y coordinate
   * @returns {Input} This instance
   */
  moveto(x, y) {
    this._script('moveto(' + x + ',' + y + ')')
    this._run()
    return this
  }
  
  /**
   * Perform a left mouse click
   * @returns {Input} This instance
   */
  clickLeft() {
    this._script('clickLeft')
    this._run()
    return this
  }
  
  /**
   * Perform a right mouse click
   * @returns {Input} This instance
   */
  clickRight() {
    this._script('clickRight')
    this._run()
    return this
  }
  
  /**
   * Write a string to the clipboard
   * @param {string} str - String to copy
   * @returns {Input} This instance
   */
  copy(str) {
    this._script('copy(' + str + ')')
    this._run()
    return this
  }
  
  /**
   * Enter a string while applying paste and editor rules
 * Delete a line containing an __emptyRemove__ marker if it is otherwise blank
   * @param {*} str - Content to enter
   * @param {boolean} [isPasteSample=false] - Whether to use the paste mode that preserves target indentation
   * @returns {Input|undefined} This instance; skips execution in information-only mode
   */
  inputString(str, isPasteSample) {
    const inputTimingPhase = inputTimingPoint('node-input-string-begin')
    if(f.isFromFindChildName()) return
    str = f.handleEmptyRemove(str)
    
    // Trailing semicolon
    if(_.includes(str, '__endSemicolon__')) {
      let lines = _.split(str, /\r?\n/g)
      let ls = []
      _.forEach(lines, (line, i) => {
        if(_.includes(line, '__endSemicolon__')) {
          let dest = !_.endsWith(_.trimEnd(f.argStrEndEncode), ';') ? f.endSemicolonSure : ''
          line = _.replace(line, /(; ?)*__endSemicolon__/g, dest)
          ls.push(line)
        } else {
          ls.push(line)
        }
      })
      str = _.join(ls, '\n')
    }
    
    
    this.filePath = ''
    
    let _e = new Error()
    let files = f.getFilesFromException(_e)
    let lastRunnedJs = _.find(files, (file, k) => {
      return f.isValidFileRowCol(file)
    })
    
    f.lastRunnedJs = lastRunnedJs
    this.filePath = lastRunnedJs
    
    let projectInPaths = f.jsPaths.map(v => f.path.normalize(f.path.join(v, 'input')).toLowerCase())
    let lastRunnedJsPath = f.path.normalize(_.replace(lastRunnedJs || '', /^file:\/\/\/([a-z]:[\/\\])/i, '$1')).toLowerCase()
    if(f.isOnlyShowInfo && projectInPaths.some(projectInPath => lastRunnedJsPath === projectInPath || lastRunnedJsPath.startsWith(projectInPath + f.path.sep))) {
      return
    }
    
    let clipFile = _.find(files, (v, k) => _.includes(v, 'clipboard'))
    if(clipFile) {
      clipFile = 'clipboard' + _.last(_.split(clipFile, 'clipboard'))
      _.delay(() => {
        if(_.includes(clipFile, 'find-childname')) return
        
        f.info(f.icon.scissors + ' ' + clipFile, false, {tag: 'clipboardInfo'})
      }, 1000)
      
      // Normalize trailing newlines
      str = _.trimEnd(str)
      if(!_.isEmpty(f.__endReturnOfText)) {
        str += f.__endReturnOfText
      }
    }
    
    
    f.showDoc()
    
    f.lastInputTime = new Date()
    
    if(!_.isString(str)) {
      str = str.toString()
    }
    
    
    if(/^[A-Za-z0-9]$/g.test(str)) {
      this._inputString(str)
    } else if(
      ['idea64', 'cmd', 'wezterm-gui', 'clion64', 'WindowsTerminal'].includes(f.fast.currentWindow.process) ||
      str.includes('\n') ||
      str.includes('<') ||
      str.includes('"') ||
      str.includes('\'') ||
      str.includes('(') ||
      str.includes('[') ||
      str.includes('{') ||
      str.endsWith(' ') ||
      ['cs', 'go'].includes(f.editCodeType) ||
      // eslint-disable-next-line
      /[^\x00-\xff]+/g.test(str)
    ) {
      let script = 'copy(' + _.replace(str, /\r?\n/g, '\ufffe') + ')'
      if(isPasteSample ||
        ['go', 'py', 'c'].includes(f.editCodeType)) {
        if(f.isCode()) {
          script += '\uffffctrl v'
        } else {
          script += '\uffffctrl shift alt v' // Use the target indentation
        }
      } else {
        script += '\uffffctrl v'
      }
      this._script(script)
    } else {
      if(_.isEmpty(str)) {
        this.script('space\nback')
      } else {
        this._inputString(str)
      }
    }
    
    
    inputTimingPoint('node-input-string-end', inputTimingPhase)
    this._run()
    return this
  }
  
  /**
   * Format indentation and enter code
   * @param {string} str - Code text
   * @param {boolean} [isPasteSample=false] - Whether to use the paste mode that preserves target indentation
   * @returns {Input} This instance
   */
  inputCode(str, isPasteSample) {
    const inputTimingPhase = inputTimingPoint('node-template-begin')
    const text = f.formatInputText(str)
    inputTimingPoint('node-template-end', inputTimingPhase)
    this.inputString(text, isPasteSample)
    return this
  }
  
}

export default new Input();
