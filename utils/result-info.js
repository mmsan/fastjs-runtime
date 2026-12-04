//  ➞ baf54c4e46c743d1947afee43312b81e

class MessageBox {
  constructor () {
    this.type = 'info'
    this.content = ''
    this.isLaterDisplay = false
  }

/**
 * Retrieve and reset the result message
 * @returns {object} Serializable result message
 */
  toJSON () {
    let type = this.type
    let tag = this.tag
    let content = this.content
    let isLaterDisplay = this.isLaterDisplay

    this.type = 'info'
    this.tag = null
    this.content = ''
    this.isLaterDisplay = false

    return {
      type,
      tag,
      content,
      isLaterDisplay,
    }
  }

/**
 * Append to the result message
 * @param {string} msg - Message content
 */
  setMessage (msg) {
    this.content += msg
    this.content = _.replace(this.content, /((\n\r){2,}|(\n){2,}|(\r){2,})}/g, '\n')
  }

/**
 * Set whether to delay displaying the message
 * @param {boolean} isLaterDisplay - Whether to delay display
 */
  setIsLaterDisplay (isLaterDisplay) {
    this.isLaterDisplay = isLaterDisplay
  }
}

export default new MessageBox();



