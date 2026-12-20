import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'
import { createHash } from 'node:crypto'
import { pathToFileURL } from 'node:url'
const runtimeRoot=process.env.FAST_TEST_RUNTIME_ROOT
const {createApiPairing,pairingDeviceCategory}=await import(runtimeRoot?pathToFileURL(runtimeRoot+'/utils/api-pairing.js'):new URL('../utils/api-pairing.js',import.meta.url))
const {createApiPairPipe}=await import(runtimeRoot?pathToFileURL(runtimeRoot+'/utils/api-pair-pipe.js'):new URL('../utils/api-pair-pipe.js',import.meta.url))
const {createDeviceGrantStore}=await import(runtimeRoot?pathToFileURL(runtimeRoot+'/utils/api-device-grants.js'):new URL('../utils/api-device-grants.js',import.meta.url))
const {readApiAuthorizationToken}=await import(runtimeRoot?pathToFileURL(runtimeRoot+'/utils/api-channel-authority.js'):new URL('../utils/api-channel-authority.js',import.meta.url))

test('API token headers accept auth or Authorization once, with no prefix', () => {
  const token = Buffer.alloc(32, 5).toString('base64url')
  for (const name of ['auth','AUTH','authorization','Authorization']) {
    assert.equal(readApiAuthorizationToken({rawHeaders:[name,token]}),token)
  }
  for (const rawHeaders of [
    ['auth',token,'Authorization',token], ['auth',token,'Auth',token],
    ['Authorization',token,'authorization',token], ['auth','Bearer '+token],
    ['x-forwarded-auth',token], ['auth',token+', '+token], ['auth',token.slice(1)+'\n'], []
  ]) assert.equal(readApiAuthorizationToken({rawHeaders}),null)
})

test('device tokens share scopes, list only metadata and revoke independently', async () => {
  const deviceId = 'abcdef00-0000-4000-8000-000000000001'
  const newId = 'abcdef00-0000-4000-8000-000000000002'
  const first = Buffer.alloc(32, 1).toString('base64url')
  const second = Buffer.alloc(32, 2).toString('base64url')
  const digest = value => createHash('sha256').update(value).digest('hex')
  const device = {id:deviceId, name:'Phone', revision:1, paused:false, apis:['copy'], digest:digest(first)}
  const state = {version:2, revision:1, devices:[device]}
  const store = createDeviceGrantStore({
    load:async () => state, save:assert.fail, confirm:assert.fail, deliverSecret:assert.fail,
    allowedApis:() => ['copy'], supportsTokens:() => true
  })
  assert.deepEqual((await store.list()).devices[0].tokens, [{id:deviceId}])
  assert.equal(await store.authorize(first,'copy'), true)
  delete device.digest
  state.version = 3
  ++device.revision
  device.tokens = [{id:deviceId, digest:digest(first)}, {id:newId, digest:digest(second), createdAt:1000}]
  assert.deepEqual((await store.list()).devices[0].tokens, [{id:deviceId}, {id:newId, createdAt:1000}])
  assert.equal(await store.authorize(first,'copy'), true)
  assert.equal(await store.authorize(second,'copy'), true)
  assert.equal(await store.authorize(second,'other'), false)
  const removed = await store.acquire(first,'copy')
  device.tokens.shift()
  ++device.revision
  await assert.rejects(() => removed.refresh())
  await assert.rejects(() => store.acquire(first,'copy'))
  const remaining = await store.acquire(second,'copy')
  assert.equal(await remaining.refresh(), true)
  remaining.dispose()
  device.paused = true
  assert.equal(await store.authorize(second,'copy'), false)
})

test('pairing category is a bounded platform hint', () => {
  for (const [userAgent, category] of [
    ['Mozilla/5.0 (iPhone; CPU iPhone OS)', 'iphone'],
    ['Mozilla/5.0 (iPad; CPU OS)', 'ipad'],
    ['Mozilla/5.0 (Linux; Android 13)', 'android'],
    ['Mozilla/5.0 (Windows NT 10.0)', 'windows'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X)', 'unknown'],
    ['', 'unknown'], [undefined, 'unknown']
  ]) assert.equal(pairingDeviceCategory(userAgent), category)
})

test('pairing derives the category from the redeeming browser, not the body', async () => {
  const forwarded = []
  const handler = createApiPairing({
    transport: () => ({ peer: 'peer', address: 'address', epoch: 1, check() {}, checkEpoch() {} }),
    redeem: async input => { forwarded.push(input); return 'A'.repeat(43) },
    commit: async () => {}
  })
  async function post(path, data, ua) {
    const req = Readable.from([Buffer.from(JSON.stringify(data))])
    Object.assign(req, { method: 'POST', url: path, headers: { host: 'example.test', origin: 'https://example.test', 'content-type': 'application/json', 'user-agent': ua } })
    const res = new EventEmitter()
    res.setHeader = () => {}
    res.end = body => { res.body = JSON.parse(body); res.writableEnded = true }
    await handler(req, res)
    return res
  }
  try {
    for (const [ua, expected] of [['iPhone private-name', 'iphone'], ['Macintosh', 'unknown']]) {
      const start = await post('/api/pair/start', {}, ua)
      const identity = start.body
      const spoof = await post('/api/pair/redeem', { ...identity, code: '1234', category: 'windows' }, ua)
      assert.equal(spoof.statusCode, 403)
      const result = await post('/api/pair/redeem', { ...identity, code: '1234' }, ua)
      assert.equal(result.body.pending, true)
      assert.equal(forwarded.at(-1).category, expected)
      assert.equal(JSON.stringify(forwarded.at(-1)).includes(ua), false)
    }
  } finally { handler.close() }
})

test('pair pipe bounds forwarded categories', async () => {
  const pipe = createApiPairPipe(), frames = []
  const owner = { send(frame) { frames.push(frame); queueMicrotask(() => pipe.accept({ version: 1, type: 'apiPairResult', id: frame.id, sessionId: frame.sessionId, challenge: frame.challenge, status: 'ok', token: 'A'.repeat(43) }, owner)) } }
  pipe.connect(owner)
  try {
    for (const [category, expected] of [['iphone', 'iphone'], ['private-name', 'unknown']]) {
      await pipe.redeem({ sessionId: 'B'.repeat(43), challenge: 'C'.repeat(43), code: '1234', category })
      assert.equal(frames.at(-1).category, expected)
      assert.equal(Object.keys(frames.at(-1)).length, 7)
    }
  } finally { pipe.disconnect() }
})

test('public link pipe forwards exact bounded fields and rejects another session or owner', async () => {
  const pipe = createApiPairPipe(), frames = []
  const owner = { send(frame) { frames.push(frame) } }, sessionId = 'B'.repeat(43), challenge = 'C'.repeat(43)
  pipe.connect(owner)
  try {
    const first = pipe.requestLink({ sessionId, challenge, linkId: 'a'.repeat(32), code:'1234', category: 'iphone' })
    const frame = frames.at(-1)
    assert.equal(frame.type, 'apiPairLinkRequest'); assert.equal(Object.keys(frame).length, 8)
    assert.equal(frame.linkId, 'a'.repeat(32)); assert.equal(frame.category, 'iphone'); assert.equal(frame.code, '1234')
    pipe.accept({ version: 1, type: 'apiPairResult', id: frame.id, sessionId, challenge, status: 'ok', token: 'A'.repeat(43) }, owner)
    assert.equal((await first).length, 43)
    await assert.rejects(pipe.requestLink({ sessionId, challenge, linkId: 'not-an-id', category: 'iphone' }))
    const second = pipe.requestLink({ sessionId, challenge, linkId: 'd'.repeat(32), code:'1234', category: 'unknown' })
    const wrong = { version: 1, type: 'apiPairResult', id: frames.at(-1).id, sessionId, challenge: 'E'.repeat(43), status: 'ok', token: 'A'.repeat(43) }
    pipe.accept(wrong, owner); await assert.rejects(second); assert.equal(wrong.token, undefined)
    const stale = pipe.requestLink({ sessionId, challenge, linkId: 'f'.repeat(32), code:'1234', category: 'unknown' })
    const rejected = assert.rejects(stale)
    pipe.connect({ send() {} }); await rejected
  } finally { pipe.disconnect() }
})

test('grant category survives list and rotation without affecting authorization', async () => {
  const oldToken = Buffer.alloc(32, 1).toString('base64url')
  let delivered, state = { revision: 1, devices: [{ id: 'device', name: 'Device', apis: ['api'], revision: 1, category: 'iphone', digest: createHash('sha256').update(oldToken).digest('hex') }] }
  const store = createDeviceGrantStore({
    load: async () => structuredClone(state),
    save: async value => { state = structuredClone(value) },
    confirm: async () => true,
    deliverSecret: async value => { delivered = value.token },
    allowedApis: () => ['api']
  })
  assert.equal((await store.list()).devices[0].category, 'iphone')
  assert.equal(await store.authorize(oldToken, 'api'), true)
  assert.equal(await store.authorize(oldToken, 'other'), false)
  await store.change('rotate', { id: 'device', revision: '1' })
  assert.equal((await store.list()).devices[0].category, 'iphone')
  assert.equal(await store.authorize(oldToken, 'api'), false)
  assert.equal(await store.authorize(delivered, 'api'), true)
  assert.equal(await store.authorize(delivered, 'other'), false)
  assert.equal(JSON.stringify(state).includes('Mozilla'), false)
})

test('rename preserves credential, scopes and category and rejects stale or denied changes', async () => {
  const token = Buffer.alloc(32, 2).toString('base64url')
  const digest = createHash('sha256').update(token).digest('hex')
  let confirmations = [], approve = true, deliveries = 0
  let state = { revision: 1, devices: [{ id: 'device', name: 'Old', apis: ['api'], revision: 1, category: 'iphone', digest }] }
  const store = createDeviceGrantStore({
    load: async () => structuredClone(state), save: async value => { state = structuredClone(value) },
    confirm: async summary => { confirmations.push(summary); return approve },
    deliverSecret: async () => { deliveries++ }, allowedApis: () => ['api']
  })
  await store.change('rename', { id: 'device', name: 'My phone', revision: '1' })
  assert.equal(confirmations[0].action, 'rename')
  assert.equal(confirmations[0].name, 'My phone')
  assert.deepEqual(state.devices[0], { id: 'device', name: 'My phone', apis: ['api'], revision: 2, category: 'iphone', digest })
  assert.equal(await store.authorize(token, 'api'), true)
  assert.equal(deliveries, 0)
  await assert.rejects(store.change('rename', { id: 'device', name: 'Stale', revision: '1' }))
  approve = false
  assert.deepEqual(await store.change('rename', { id: 'device', name: 'Denied', revision: '2' }), { cancelled: true })
  assert.equal(state.devices[0].name, 'My phone')
})

test('scope edits retain the credential and metadata, require approval and invalidate old leases', async () => {
  const token = Buffer.alloc(32, 3).toString('base64url'), digest = createHash('sha256').update(token).digest('hex')
  const operationId = '23456789-1234-4234-8234-123456789abc'
  let state = {revision:1,devices:[{id:'device',name:'My phone',category:'iphone',apis:['read','remove'],revision:1,digest}]}
  let approve = true, saves = 0, deliveries = 0
  const confirmations = [], store = createDeviceGrantStore({load:async()=>structuredClone(state),save:async(value,expected)=>{assert.equal(expected,state.revision);saves++;state=structuredClone(value)},
    confirm:async summary=>{confirmations.push(summary);return approve},deliverSecret:async()=>{deliveries++},allowedApis:()=>['read','remove','add']})
  const oldLease = await store.acquire(token,'remove')
  await store.change('scopes',{id:'device',revision:'1',apis:['read'],operationId})
  assert.deepEqual(confirmations[0],{action:'scopes',id:'device',name:'My phone',oldApis:['read','remove'],apis:['read']})
  assert.deepEqual(state,{revision:2,devices:[{id:'device',name:'My phone',category:'iphone',apis:['read'],revision:2,digest}]})
  await assert.rejects(oldLease.refresh());assert.equal(await store.authorize(token,'remove'),false)
  assert.equal(await store.authorize(token,'add'),false);assert.equal(await store.authorize(token,'read'),true)
  const retainedLease = await store.acquire(token,'read')
  await store.change('scopes',{id:'device',revision:'2',apis:['read','add'],operationId})
  await assert.rejects(retainedLease.refresh());assert.equal(await store.authorize(token,'add'),true)
  const fresh = await store.acquire(token,'add');assert.equal(await fresh.refresh(),true);fresh.dispose()
  await assert.rejects(store.change('scopes',{id:'device',revision:'2',apis:['read'],operationId}))
  approve=false
  assert.deepEqual(await store.change('scopes',{id:'device',revision:'3',apis:['read'],operationId}),{cancelled:true})
  const confirmationsBefore=confirmations.length
  for(const apis of [[],['unknown'],['read','read'],Array(101).fill('read'),['*'],[null]])
    await assert.rejects(store.change('scopes',{id:'device',revision:'3',apis,operationId}))
  for(const extra of [{name:'Override'},{category:'android'},{token}, {digest}])
    await assert.rejects(store.change('scopes',{id:'device',revision:'3',apis:['read'],operationId,...extra}))
  assert.equal(confirmations.length,confirmationsBefore);assert.equal(saves,2);assert.equal(deliveries,0)
  assert.equal(state.devices[0].digest,digest);assert.deepEqual(state.devices[0].apis,['add','read'])
})

test('scope changes and lease refreshes cannot borrow authority after asynchronous invalidation', async () => {
  const token=Buffer.alloc(32,4).toString('base64url'),digest=createHash('sha256').update(token).digest('hex')
  const state={revision:1,devices:[{id:'device',name:'Synthetic',apis:['read'],revision:1,digest}]}
  for(const action of ['scopes','pause','resume'])for(const rejected of [false,true]) {
    let release,started,saves=0
    const selected=structuredClone(state);if(action==='resume')selected.devices[0].paused=true
    const waiting=new Promise(resolve=>{started=resolve})
    const store=createDeviceGrantStore({load:async()=>structuredClone(selected),save:async()=>{saves++},confirm:()=>new Promise((resolve,reject)=>{release=()=>rejected?reject(Error('old approval')):resolve(true);started()}),deliverSecret:async()=>{},allowedApis:()=>['read','add']})
    const changing=store.change(action,{id:'device',revision:'1',...(action==='scopes'?{apis:['add']}:{}),operationId:'23456789-1234-4234-8234-123456789abc'})
    const denied=assert.rejects(changing);await waiting;store.invalidate();release();await denied;assert.equal(saves,0)
  }
  for(const rejected of [false,true]) {
    let release,started,hold=false
    const waiting=new Promise(resolve=>{started=resolve})
    const store=createDeviceGrantStore({load:()=>hold?new Promise((resolve,reject)=>{release=()=>rejected?reject(Error('old read')):resolve(structuredClone(state));started()}):structuredClone(state),save:async()=>{},confirm:async()=>true,deliverSecret:async()=>{},allowedApis:()=>['read']})
    const lease=await store.acquire(token,'read');hold=true
    const refreshing=lease.refresh(),denied=assert.rejects(refreshing)
    await waiting;store.invalidate();release();await denied;assert.throws(()=>lease.check())
  }
})

test('an independently changed grant revision invalidates refresh without accepting newly added scopes', async () => {
  const token=Buffer.alloc(32,5).toString('base64url'),digest=createHash('sha256').update(token).digest('hex')
  const state={revision:1,devices:[{id:'device',name:'Synthetic',apis:['read','remove'],revision:1,digest}]}
  const store=createDeviceGrantStore({load:async()=>structuredClone(state),save:async()=>{},confirm:async()=>true,deliverSecret:async()=>{},allowedApis:()=>['read','remove','add']})
  const retained=await store.acquire(token,'read'),removed=await store.acquire(token,'remove')
  state.revision++;state.devices[0].revision++;state.devices[0].apis=['read','add']
  await assert.rejects(retained.refresh());await assert.rejects(removed.refresh())
  const fresh=await store.acquire(token,'add');assert.equal(await fresh.refresh(),true);fresh.dispose()
  await assert.rejects(store.acquire(token,'remove'))
})

test('pause persists across a new verifier and only approved resume restores the same credential and stored scopes', async () => {
  const token=Buffer.alloc(32,6).toString('base64url'),digest=createHash('sha256').update(token).digest('hex')
  let state={version:1,revision:1,devices:[{id:'device',name:'Synthetic',category:'iphone',apis:['read','remove'],revision:1,digest}]},approve=false,saves=0,deliveries=0
  const confirmations=[],operationId='23456789-1234-4234-8234-123456789abc'
  const callbacks={load:async()=>structuredClone(state),save:async(value,expected)=>{assert.equal(expected,state.revision);state=structuredClone(value);saves++},confirm:async summary=>{confirmations.push(summary);return approve},deliverSecret:async()=>{deliveries++},allowedApis:()=>['read','remove','add']}
  const store=createDeviceGrantStore(callbacks),old=await store.acquire(token,'read')
  assert.equal((await store.list()).devices[0].paused,false)
  const pause={id:'device',revision:'1',operationId}
  assert.deepEqual(await store.change('pause',pause),{cancelled:true});assert.equal(state.version,1);assert.equal(saves,0)
  await assert.rejects(store.change('resume',pause));approve=true
  await store.change('pause',pause)
  assert.deepEqual(confirmations.at(-1),{action:'pause',id:'device',name:'Synthetic',apis:['read','remove']})
  assert.equal(state.version,2);assert.equal(state.devices[0].paused,true);assert.equal(state.devices[0].digest,digest)
  assert.equal(await store.authorize(token,'read'),false);await assert.rejects(old.refresh());await assert.rejects(store.acquire(token,'read'))
  const restarted=createDeviceGrantStore(callbacks)
  assert.equal((await restarted.list()).devices[0].paused,true);assert.equal(await restarted.authorize(token,'read'),false)
  await assert.rejects(restarted.change('pause',{...pause,revision:'2'}))
  const late={...pause,revision:'2'}
  await restarted.change('scopes',{...late,apis:['read','add']})
  assert.equal(state.devices[0].paused,true);assert.equal(await restarted.authorize(token,'add'),false)
  await assert.rejects(restarted.change('resume',late))
  approve=false;assert.deepEqual(await restarted.change('resume',{...pause,revision:'3'}),{cancelled:true});assert.equal(state.devices[0].paused,true)
  approve=true;await restarted.change('resume',{...pause,revision:'3'})
  assert.equal(state.version,2);assert.equal(state.devices[0].paused,false);assert.equal(state.devices[0].digest,digest)
  assert.equal(state.devices[0].name,'Synthetic');assert.equal(state.devices[0].category,'iphone');assert.deepEqual(state.devices[0].apis,['add','read'])
  assert.equal(await restarted.authorize(token,'add'),true);assert.equal(await restarted.authorize(token,'remove'),false)
  await assert.rejects(old.refresh());const fresh=await restarted.acquire(token,'read');assert.equal(await fresh.refresh(),true);fresh.dispose()
  await restarted.change('pause',{...pause,revision:'4'})
  await restarted.change('revoke',{id:'device',revision:'5'})
  await assert.rejects(restarted.change('resume',{...pause,revision:'5'}));assert.deepEqual(state.devices,[])
  assert.equal(await restarted.authorize(token,'read'),false);assert.equal(deliveries,0)
})

test('paused validation fails closed and credential rotation cannot silently resume a paused grant',async()=>{
  const token=Buffer.alloc(32,7).toString('base64url'),digest=createHash('sha256').update(token).digest('hex')
  let state={version:2,revision:1,devices:[{id:'device',name:'Synthetic',apis:['read'],revision:1,digest,paused:true}]},delivered
  const callbacks={load:async()=>structuredClone(state),save:async value=>{state=structuredClone(value)},confirm:async()=>true,deliverSecret:async value=>{delivered=value.token},allowedApis:()=>['read']}
  const store=createDeviceGrantStore(callbacks)
  await store.change('rotate',{id:'device',revision:'1'})
  assert.equal(state.devices[0].paused,true);assert.equal(await store.authorize(delivered,'read'),false)
  const valid=structuredClone(state)
  for(const paused of ['true',1,null,undefined]) {
    state=structuredClone(valid);if(paused===undefined)delete state.devices[0].paused;else state.devices[0].paused=paused
    assert.equal(await store.authorize(delivered,'read'),false);await assert.rejects(store.list());await assert.rejects(store.acquire(delivered,'read'))
  }
  state=structuredClone(valid);state.version=1;assert.equal(await store.authorize(delivered,'read'),false);await assert.rejects(store.list())
  delete state.devices[0].paused;assert.equal(await store.authorize(delivered,'read'),true)
  state.version=3;assert.equal(await store.authorize(delivered,'read'),false)
})

test('pre-pause leases cannot recover after an independent resume revision and late resume never recreates a revoked device',async()=>{
  const token=Buffer.alloc(32,8).toString('base64url'),digest=createHash('sha256').update(token).digest('hex')
  const state={revision:1,devices:[{id:'device',name:'Synthetic',apis:['read'],revision:1,digest}]}
  let release,started,saves=0,hold=false
  const waiting=new Promise(resolve=>{started=resolve})
  const store=createDeviceGrantStore({load:async()=>structuredClone(state),save:async()=>{saves++},confirm:()=>hold?new Promise(resolve=>{release=()=>resolve(true);started()}):true,deliverSecret:async()=>{},allowedApis:()=>['read']})
  const before=await store.acquire(token,'read')
  state.devices[0].revision=2;state.devices[0].paused=true;state.revision=2
  state.devices[0].revision=3;state.devices[0].paused=false;state.revision=3
  await assert.rejects(before.refresh())
  state.devices[0].revision=4;state.devices[0].paused=true;state.revision=4;hold=true
  const resume=store.change('resume',{id:'device',revision:'4',operationId:'23456789-1234-4234-8234-123456789abc'}),denied=assert.rejects(resume)
  await waiting;state.devices=[];state.revision=5;release();await denied;assert.equal(saves,0)
})
