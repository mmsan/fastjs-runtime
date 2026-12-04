//  ➞ baf54c4e46c743d1947afee43312b81e

class MessageBox {
  constructor () {
    this.content = ''
  }

/**
 * Retrieve and clear the pending display message
 * @returns {object} Serializable message
 */
  toJSON () {
    let rst = this.content
    this.content = ''
    return {
      type: 'showMsg',
      content: rst
    }
  }

/**
 * Append to the pending display message
 * @param {string} msg - Message content
 */
  setMessage (msg) {
    this.content += msg
  }
}

export default new MessageBox();



