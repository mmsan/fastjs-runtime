const denied=()=>Object.assign(new Error('Pairing unavailable; start a new pairing on the computer'),{status:503})
const random=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43}$/.test(v)
export function createApiPairPipe(){
 let owner,sequence=0;const pending=new Map()
 const interrupted=type=>type==='apiPairCommit'?Object.assign(denied(),{code:'COMMIT_OUTCOME_UNKNOWN'}):denied()
 const disconnect=()=>{owner=undefined;for(const p of pending.values()){clearTimeout(p.timer);p.reject(interrupted(p.type))}pending.clear()}
 const send=(type,input)=>{
  if(sequence>=Number.MAX_SAFE_INTEGER||!owner||!random(input.sessionId)||!random(input.challenge))throw denied()
  const frame={version:1,type,id:++sequence,sessionId:input.sessionId,challenge:input.challenge}
  if(type==='apiPairRedeem'){if(typeof input.code!=='string'||!/^\d{4}$/.test(input.code))throw denied();frame.code=input.code;frame.category=['iphone','ipad','android','windows','macos','linux'].includes(input.category)?input.category:'unknown'}
  if(type==='apiPairLinkRequest'){
   const code=Object.hasOwn(input,'code'),scan=Object.hasOwn(input,'scanProof')
   if(code===scan||code&&(typeof input.code!=='string'||!/^\d{4}$/.test(input.code))||scan&&!random(input.scanProof))throw denied()
   if(code)frame.code=input.code;else frame.scanProof=input.scanProof;if(typeof input.linkId!=='string'||!/^[a-f0-9]{32}$/.test(input.linkId))throw denied();frame.linkId=input.linkId;frame.category=['iphone','ipad','android','windows','macos','linux'].includes(input.category)?input.category:'unknown'}
  return frame
 }
 const request=(type,input)=>{
  let frame;try{frame=send(type,input)}catch{return Promise.reject(denied())}
  if(pending.size>=4)return Promise.reject(denied())
  const current=owner
  return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(frame.id);reject(interrupted(type))},['apiPairRedeem','apiPairLinkRequest'].includes(type)?300000:15000);timer.unref();pending.set(frame.id,{resolve,reject,timer,current,sessionId:input.sessionId,challenge:input.challenge,type});try{current.send(frame)}catch{clearTimeout(timer);pending.delete(frame.id);reject(denied())}})
 }
 return Object.freeze({connect(v){disconnect();owner=v},disconnect,
  redeem:input=>request('apiPairRedeem',input),requestLink:input=>request('apiPairLinkRequest',input),commit:input=>request('apiPairCommit',input),
  lease(input){owner.send(send('apiPairLease',input))},cancel(input){if(owner)owner.send(send('apiPairCancel',input))},
  accept(frame,current){
   if(!['apiPairResult','apiPairCommitted'].includes(frame?.type))return false
   const token=frame.token;delete frame.token
   const p=Number.isSafeInteger(frame.id)&&frame.id>0?pending.get(frame.id):undefined
   if(!p)return true
   pending.delete(frame.id);clearTimeout(p.timer)
   const redeem=p.type==='apiPairRedeem'||p.type==='apiPairLinkRequest'
   if(current!==owner||p.current!==owner||Object.keys(frame).sort().join(',')!==(redeem&&frame.status==='retry'?'attemptsRemaining,challenge,id,retryAfterMs,sessionId,status,type,version':'challenge,id,sessionId,status,type,version')||frame.version!==1||frame.type!==(redeem?'apiPairResult':'apiPairCommitted')||frame.sessionId!==p.sessionId||frame.challenge!==p.challenge||!['ok','denied','unknown',...(redeem?['waiting','retry']:[])].includes(frame.status)||redeem&&frame.status==='ok'&&!random(token)||(!redeem||frame.status!=='ok')&&token!==undefined){p.reject(interrupted(p.type));return true}
   if(frame.status==='retry'){if(!Number.isInteger(frame.retryAfterMs)||frame.retryAfterMs<1||frame.retryAfterMs>2000||!Number.isInteger(frame.attemptsRemaining)||frame.attemptsRemaining<1||frame.attemptsRemaining>3)p.reject(denied());else p.resolve({retry:true,retryAfterMs:frame.retryAfterMs,attemptsRemaining:frame.attemptsRemaining});return true}
   if(frame.status==='ok')p.resolve(redeem?token:true);else if(frame.status==='waiting')p.resolve({waiting:true});else p.reject(frame.status==='unknown'?Object.assign(denied(),{code:'COMMIT_OUTCOME_UNKNOWN'}):denied());return true
  }
 })
}
