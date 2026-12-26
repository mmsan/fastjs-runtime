/** Fixed browser-lease operations over the existing admitted configurationRuntime call. */
import {invariant} from './errors.js'
export function createBrowserSessionAuthority(call) {
  const invoke = async (operation, proof) => {
    // No scope/app identity may come from HTTP. Host derives it under its admission lease.
    const payload = {browserToken:proof.token,csrfToken:proof.csrfToken,origin:proof.origin,
      ...(proof.entry==='apiDevices'||proof.entry==='items'?{entry:proof.entry}:{}),
      ...(operation==='browserSessionEnroll'?{expiresAt:proof.expiresAt,...(proof.windowId?{windowId:proof.windowId}:{})}:{})}
    let result
    try { result=await call(operation,payload,{deadline:Date.now()+10000}) }
    catch(error) {
      // Transport generation changes are temporary here; only Host's accepted:false is terminal.
      invariant(false,'UNAVAILABLE','Browser session authority is temporarily unavailable.',503)
    }
    invariant(result && typeof result.accepted==='boolean','UNAVAILABLE','Invalid browser authority response.',503)
    if(!result.accepted)return null
    if(operation==='browserSessionRevoke')return {revoked:true}
    invariant(Number.isSafeInteger(result.expiresAt)&&result.expiresAt>Date.now()&&result.expiresAt<=Date.now()+300000,
      'UNAVAILABLE','Invalid browser session lease.',503)
    invariant((result.entry??'')===(proof.entry??''),'UNAVAILABLE','Invalid browser session entry.',503)
    return {expiresAt:result.expiresAt,windowManaged:result.windowManaged===true,...(result.apiDeviceSingleSave===true?{apiDeviceSingleSave:true}:{}),...(result.entry==='apiDevices'||result.entry==='items'?{entry:result.entry}:{})}
  }
  return Object.freeze({
    async enroll(proof){invariant(await invoke('browserSessionEnroll',proof),'UNAVAILABLE','Browser session enrollment was rejected.',503)},
    continue:proof=>invoke('browserSessionContinue',proof),
    validate:proof=>invoke('browserSessionValidate',proof),
    revoke:proof=>invoke('browserSessionRevoke',proof),
  })
}
