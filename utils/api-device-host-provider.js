import { networkInterfaces } from 'node:os'
import { listApiLanAddresses } from './api-access.js'
import { createDeviceGrantStore } from './api-device-grants.js'
/** Trusted controller composition only. call = authenticated admitted Host RPC, never fetch/HTTP. */
export function createNativeDeviceProvider({ call, assertOwner, catalog, guide, supportsPause = () => false, supportsTokens = () => false, supportsEffectOwner = () => false, supportsZeroScope = () => false, supportsInlineName = () => false, supportsInlineRevoke = () => false, supportsZeroRegistration = () => false, supportsLinkReconcile = () => false, supportsLinkScan = () => false, tlsStatus = async () => ({state: 'unavailable'}) }) {
  let changing = false, lost = false
  const check = () => { if (lost || changing) throw new Error('API_DEVICE_OWNER_UNAVAILABLE'); assertOwner() }
  const forbidden = () => { throw new Error('API_DEVICE_NATIVE_ONLY') }
  const store = createDeviceGrantStore({
    load: async () => { check(); const value = await call('apiDeviceRead', {...(supportsTokens() === true ? {ledgerVersion:3} : supportsPause() ? {ledgerVersion:2} : {}), ...(supportsZeroScope() === true ? {zeroScope:true} : {})}); check(); return value },
    save: forbidden, confirm: forbidden, deliverSecret: forbidden, supportsZeroScope, supportsTokens,
    allowedApis: () => { check(); return catalog().map(x=>x.id) }
  })
  return Object.freeze({
    grants: store,
    invalidate() { lost = true; store.invalidate() },
    async list() {
      check(); const state = await store.list(); check(); const installation = await guide(); check()
      const preparation = await tlsStatus(); check()
      if (!preparation || Object.keys(preparation).join(',') !== 'state' ||
          !['ready','preparing','native-open-required','backup-required','recovery-required','identity-invalid','backup-unlock-required','history-invalid','network-required','disabled','unavailable'].includes(preparation.state)) forbidden()
      let lanAddresses = []
      try { lanAddresses = listApiLanAddresses(networkInterfaces()) } catch { /* Keep device management available when enumeration fails. */ }
      return { ...state, apis: catalog().map(({id,label})=>({id,label})), lanAddresses,
        guideUrl: installation?.guideUrl, caFingerprint: installation?.caFingerprint, httpsPreparation: preparation.state }
    },
    async setupTls(context) {
      check()
      if (typeof context?.assertAuthorized !== 'function' || !Number.isFinite(context.authorizationExpiresAt)) forbidden()
      context.assertAuthorized()
      const deadline = Math.min(context.authorizationExpiresAt, Date.now()+90000)
      if (deadline <= Date.now()) forbidden()
      changing = true; store.invalidate()
      try {
        const outcome = await call('apiTlsSetup', {authorizationExpiresAt: deadline})
        assertOwner(); context.assertAuthorized(); if (lost) forbidden(); return outcome
      } finally { store.invalidate(); changing = false }
    },
    /** Copy one public certificate file through the current authenticated native owner. */
    async copyCertificate(request, context) {
      if (typeof context?.assertAuthorized !== 'function' || !Number.isFinite(context.authorizationExpiresAt) ||
          !/^[a-f0-9]{64}$/.test(context.authorizationBinding ?? '') || !request ||
          Object.keys(request).length !== 1 || !['cer','crt'].includes(request.format)) forbidden()
      context.assertAuthorized(); check()
      const format = request.format, deadline = Math.min(context.authorizationExpiresAt, Date.now()+90000)
      if (deadline <= Date.now()) forbidden()
      try {
        const outcome = await call('apiDeviceCertificateCopy', {format, owner:context.authorizationBinding, authorizationExpiresAt:deadline})
        assertOwner(); context.assertAuthorized(); if (lost) forbidden()
        if (!outcome || Object.keys(outcome).length !== 2 || outcome.copied !== true || outcome.fileName !== `FastGoTo-CA.${format}`) forbidden()
        return {copied:true, fileName:outcome.fileName}
      } catch (error) {
        assertOwner(); context.assertAuthorized(); if (lost) forbidden(); throw error
      }
    },
    /** Manage a public inline intent only for its authenticated configuration window. */
    async link(request, context) {
      if (typeof context?.assertAuthorized !== 'function' || !Number.isFinite(context.authorizationExpiresAt) ||
          !/^[a-f0-9]{64}$/.test(context.authorizationBinding ?? '')) forbidden()
      context.assertAuthorized(); check()
      const copy = structuredClone(request)
      if (!['open','update','lease','cancel','reconcile'].includes(copy.action)) forbidden()
      if (copy.action === 'reconcile' && (supportsLinkReconcile() !== true || Object.keys(copy).sort().join(',') !== 'action,operationId' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(copy.operationId ?? ''))) forbidden()
      const selects = ['open','update'].includes(copy.action)
      const addsToken = Object.hasOwn(copy, 'deviceId')
      if (addsToken && (copy.action !== 'open' || copy.scan !== true || context.apiDeviceWindow !== true ||
          supportsTokens() !== true || Object.keys(copy).sort().join(',') !== 'action,deviceId,operationId,revision,scan')) forbidden()
      if (Object.hasOwn(copy, 'scan') && (copy.action !== 'open' || copy.scan !== true || supportsLinkScan() !== true ||
          !addsToken && (copy.registerOnly !== true || copy.zeroScope !== true || !Array.isArray(copy.apis) || copy.apis.length !== 0))) forbidden()
      if (Object.hasOwn(copy, 'registerOnly') && (!selects || copy.registerOnly !== true || copy.zeroScope !== true ||
          supportsZeroScope() !== true || supportsZeroRegistration() !== true || !Array.isArray(copy.apis) || copy.apis.length !== 0)) forbidden()
      if (Object.hasOwn(copy, 'zeroScope') && (!selects || copy.zeroScope !== true || supportsZeroScope() !== true)) forbidden()
      if (selects && !addsToken && (!Array.isArray(copy.apis) || copy.apis.some(id=>!catalog().some(x=>x.id===id)))) forbidden()
      const deadline = Math.min(context.authorizationExpiresAt, Date.now()+90000)
      if (deadline <= Date.now()) forbidden()
      // Public intent leases do not write the grant ledger or invalidate concurrent list reads.
      const outcome = await call('apiDeviceLink', {request:copy, owner:context.authorizationBinding, authorizationExpiresAt:deadline})
      assertOwner(); context.assertAuthorized(); if (lost) forbidden()
      const expectsProof = copy.action === 'open' && copy.scan === true && outcome?.status === 'pending'
      if (expectsProof ? typeof outcome.scanProof !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(outcome.scanProof) :
          outcome && Object.hasOwn(outcome, 'scanProof')) forbidden()
      if (outcome?.status === 'scanned' && (copy.action !== 'lease' || supportsLinkScan() !== true ||
          outcome.id !== copy.id || outcome.expiresAt !== 0 || outcome.url !== '' || outcome.pairingCode !== '')) forbidden()
      return outcome
    },
    async change(action, request, context) {
      if (typeof context?.assertAuthorized !== 'function' || !Number.isFinite(context.authorizationExpiresAt)) forbidden()
      context.assertAuthorized()
      const inlineRevoke = action==='revoke' && context.inlineRevoke===true
      if (context.inlineRevoke !== undefined && !inlineRevoke) forbidden()
      if (inlineRevoke && (!context.scopeSave || context.apiDeviceWindow !== true || supportsInlineRevoke() !== true)) forbidden()
      const scopeSave = inlineRevoke || ['scopes','pause','resume'].includes(action) ? context.scopeSave : undefined
      const deadline = Math.min(context.authorizationExpiresAt, Date.now()+(scopeSave ? 6500 : 90000))
      if (deadline <= Date.now()) forbidden()
      check(); if (!['create','pair','rotate','revoke','rename','scopes','pause','resume','dropToken'].includes(action)) forbidden()
      const copy = structuredClone(request)
      if (action === 'dropToken' && (supportsTokens() !== true || supportsEffectOwner() !== true || context.apiDeviceWindow !== true ||
          !/^[a-f0-9]{64}$/.test(context.authorizationBinding ?? '') ||
          Object.keys(copy).sort().join(',') !== 'id,operationId,revision,tokenId')) forbidden()
      if (['create','pair','scopes'].includes(action) && (!Array.isArray(copy.apis) || copy.apis.some(id=>!catalog().some(x=>x.id===id)))) forbidden()
      if (Object.hasOwn(copy, 'registerOnly')) forbidden()
      const zeroScope = Object.hasOwn(copy, 'zeroScope')
      if (zeroScope && (action !== 'scopes' || copy.zeroScope !== true || supportsZeroScope() !== true)) forbidden()
      const inlineName = action==='scopes' && Object.hasOwn(copy, 'name')
      if (inlineName && (!scopeSave || supportsInlineName() !== true || typeof copy.name !== 'string' ||
          !copy.name.trim() || copy.name.trim().length > 80 || /\p{Cc}/u.test(copy.name))) forbidden()
      if (inlineName) copy.name = copy.name.trim()
      if (action==='scopes' && (Object.keys(copy).length!==4+Number(zeroScope)+Number(inlineName) || Object.keys(copy).some(key=>!['id','apis','revision','operationId','zeroScope','name'].includes(key)) || (!copy.apis.length && !zeroScope) || copy.apis.length>100 || new Set(copy.apis).size!==copy.apis.length)) forbidden()
      if (['pause','resume'].includes(action) && (!supportsPause() || Object.keys(copy).length!==3 || Object.keys(copy).some(key=>!['id','revision','operationId'].includes(key)))) forbidden()
      if (inlineRevoke && (Object.keys(copy).length!==3 || Object.keys(copy).some(key=>!['id','revision','operationId'].includes(key)))) forbidden()
      changing = true; store.invalidate()
      try {
        const owner = action !== 'scopes' && context.apiDeviceWindow === true && supportsEffectOwner() && /^[a-f0-9]{64}$/.test(context.authorizationBinding ?? '') ? context.authorizationBinding : undefined
        const outcome = await call(action==='pair'?'apiDevicePair':'apiDeviceChange', {
          request: {...copy,action:action==='pair'?'create':action}, authorizationExpiresAt: deadline, ...(owner ? {owner} : {}),
          ...(scopeSave ? {scopeSave:{origin:scopeSave.origin,token:scopeSave.token,csrfToken:scopeSave.csrfToken}} : {}),
          ...(inlineRevoke ? {inlineRevoke:true} : {}),
        })
        assertOwner(); context.assertAuthorized(); if (lost) forbidden()
        if ((inlineRevoke || ['scopes','pause','resume','dropToken'].includes(action)) && (!outcome || Object.keys(outcome).length!==2 || typeof outcome.committed!=='boolean' || typeof outcome.replayed!=='boolean' || !outcome.committed && outcome.replayed))
          throw Object.assign(new Error('COMMIT_OUTCOME_UNKNOWN'), {code:'COMMIT_OUTCOME_UNKNOWN',hostRejected:false})
        return outcome
      } catch (error) {
        assertOwner(); context.assertAuthorized(); if (lost) forbidden(); throw error
      } finally { store.invalidate(); changing = false }
    }
  })
}
