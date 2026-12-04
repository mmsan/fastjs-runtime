// @id 3ewVp6oPjQTDYwwVrSJeEK
import {subscribeVisualStudioBridge, sendToVisualStudioBridgeProjectAndWait} from '../utils/socket-visual-studio.js'
import {createFullScreenEnsurer} from './full-screen-bridge.js'

let controller

export async function main() {
  if (!controller) {
    controller = createFullScreenEnsurer({
      client: 'fast-visual-studio-bridge',
      identityProperty: '__visualStudioBridgeIdentity',
      subscribe: subscribeVisualStudioBridge,
      sendAndWait: sendToVisualStudioBridgeProjectAndWait,
    })
  }
  return controller
}
