// @id 5RYo6PStex84MosRMBvLxv
import {subscribeIdeaFocusBridge, sendToIdeaFocusBridgeProjectAndWait} from '../utils/socket-idea.js'
import {createFullScreenEnsurer} from './full-screen-bridge.js'

let controller

export async function main() {
  if (!controller) {
    controller = createFullScreenEnsurer({
      client: 'fast-idea-bridge',
      identityProperty: '__ideaFocusBridgeIdentity',
      projectOpenings: true,
      subscribe: subscribeIdeaFocusBridge,
      sendAndWait: sendToIdeaFocusBridgeProjectAndWait,
    })
  }
  return controller
}
