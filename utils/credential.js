import {currentCredentialSession, waitForOpenService} from './open-service-auth.js'

async function call(operation, data = {}) {
  await waitForOpenService()
  const result = await f.emit('credential', {operation, session: currentCredentialSession(), ...data})
  if(result.error) throw new Error(result.error)
  return result
}

export const save = (id, secret, description = '', appId = '') => call('save', {id, secret, description, appId})
export const get = (id, appId = '') => call('get', {id, appId}).then(result => result.secret)
export const exists = (id, appId = '') => call('exists', {id, appId}).then(result => result.exists)
export const remove = (id, appId = '') => call('delete', {id, appId})
export {remove as delete}
