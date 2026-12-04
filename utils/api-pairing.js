import {createHash,randomBytes} from 'node:crypto'
import {performance} from 'node:perf_hooks'
const fail=()=>Object.assign(new Error('Pairing unavailable'),{status:403})
const fields=(v,n)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===n.slice().sort().join(',')
const secret=()=>randomBytes(32).toString('base64url')
const publicLink=value=>typeof value==='string'&&/^[a-f0-9]{32}$/.test(value)
const scanProof=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{43}$/.test(value)
const isPreview=req=>['sec-purpose','purpose','x-purpose','x-moz'].some(name=>/prefetch|prerender|preview/i.test(req.headers[name] ?? ''))
/** Public comparison value binds native approval to one private HTTPS session. */
export function linkVerification(linkId,sessionId,challenge) {
 const text='FastGoTo.Link.v1\n'+linkId+'\n'+sessionId+':'+challenge
 return createHash('sha256').update(text,'utf8').digest('hex').slice(0,12).toUpperCase().match(/.{4}/g).join('-')
}
/** Classify only broad platform hints; the browser can spoof or omit them. */
export function pairingDeviceCategory(ua) {
 if(typeof ua!=='string') return 'unknown'
 if(/iPad/i.test(ua)) return 'ipad'
 if(/iPhone/i.test(ua)) return 'iphone'
 if(/Android/i.test(ua)) return 'android'
 if(/Windows NT/i.test(ua)) return 'windows'
 // iPadOS may present a desktop Macintosh user agent.
 if(/Linux/i.test(ua) && !/Mobile/i.test(ua)) return 'linux'
 return 'unknown'
}
/** Holds device mutations only while the admitted native owner verifies a CA replacement. */
export function createCaPairingFence(idle) {
 let held, active=0, uncertain=false
 return Object.freeze({
  async run(effect, mutation=false) {
   if(held) throw fail()
   active++
   try {return await effect()}
   catch(error) {if(error?.code==='COMMIT_OUTCOME_UNKNOWN' || mutation && error?.hostRejected!==true) uncertain=true;throw error}
   finally {active--}
  },
  acquire() {
   if(held || active || uncertain || !idle()) return
   const release=()=>{if(held===release)held=undefined}
   held=release
   return release
  }
 })
}

export function createApiPairing({transport,redeem,requestLink,linkAvailable=()=>true,scanAvailable=()=>false,getLinkIntent=()=>undefined,caFence,commit,lease=()=>{},cancel=()=>{},now=()=>performance.now()}){
 let uncertain=false
 const sessions=new Map(),attempts=[]
 const identity=s=>({sessionId:s.id,challenge:s.challenge})
 const stop=s=>{sessions.delete(s.id);s.state='cancelled';try{cancel(identity(s))}catch{}}
 const sweep=()=>{for(const s of sessions.values()){try{s.proof.checkEpoch();if(now()-s.created>=300000||now()-s.alive>=5000)throw fail()}catch{stop(s)}}while(attempts.length&&now()-attempts[0]>=60000)attempts.shift()}
 const timer=setInterval(sweep,1000);timer.unref()
 async function body(req){if(req.headers['content-type']!=='application/json'||req.headers['content-encoding'])throw fail();let data='',size=0;for await(const chunk of req){size+=chunk.length;if(size>1024)throw fail();data+=chunk.toString('utf8')}try{return JSON.parse(data)}catch{throw fail()}}
 const handle=async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
  let current,complete=false
  const close=()=>{if(!complete&&current)stop(current)};res.once('close',close)
  // Koa initializes raw responses to 404; each reply must own its status.
  const send=(value,status=200)=>{complete=true;res.statusCode=status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value))}
  try{
   const proof=transport(req);proof.check();const origin='https://'+req.headers.host
   if(req.headers['sec-fetch-site']&&!['none','same-origin'].includes(req.headers['sec-fetch-site'])||req.headers.origin&&req.headers.origin!==origin)throw fail()
   if(isPreview(req)){if(req.method==='POST')throw fail();complete=true;res.statusCode=204;res.end();return}
   if(req.method==='GET'&&/^\/pair(?:\?link=[a-f0-9]{32})?$/.test(req.url)){
    if(req.url==='/pair' && linkAvailable()) {
     const intent=getLinkIntent()
     if(intent!==undefined) {
      if(!fields(intent,['id','expiresAt']) || !publicLink(intent.id) || !Number.isSafeInteger(intent.expiresAt) || intent.expiresAt<=Date.now() || intent.expiresAt>Date.now()+300000)throw fail()
      // Capture one public association in the URL; existing pages and sessions never adopt a replacement.
      proof.check();complete=true;res.statusCode=303;res.setHeader('Location','/pair?link='+intent.id);res.end();return
     }
    }
    complete=true;res.statusCode=200;res.setHeader('Content-Type','text/html; charset=utf-8');res.end(page);return
   }
   if(req.method!=='POST'||req.headers.origin!==origin||!['/api/pair/start','/api/pair/redeem','/api/pair/request','/api/pair/lease','/api/pair/cancel','/api/pair/commit'].includes(req.url))throw fail()
   sweep();const input=await body(req);proof.check()
   if(req.url==='/api/pair/start'){
    const linkId=fields(input,['linkId'])&&publicLink(input.linkId)?input.linkId:undefined
    if((!fields(input,[])&&!linkId)||!linkAvailable()||linkId&&(!linkAvailable()||typeof requestLink!=='function')||sessions.size>=32||attempts.length>=20)throw fail()
    attempts.push(now());const id=secret(),challenge=secret();sessions.set(id,{id,challenge,linkId,peer:proof.peer,address:proof.address,epoch:proof.epoch,proof,created:now(),alive:now(),state:'new'});send({sessionId:id,challenge,...(linkId?{verification:linkVerification(linkId,id,challenge)}:{})});return
   }
   const isRedeem=req.url==='/api/pair/redeem',isLink=req.url==='/api/pair/request'
   const scan=isLink&&fields(input,['sessionId','challenge','scanProof'])
   if(scan?(!scanAvailable()||!scanProof(input.scanProof)):!fields(input,isRedeem||isLink?['sessionId','challenge','code']:['sessionId','challenge']))throw fail()
   const s=sessions.get(input.sessionId)
   if(!s||s.challenge!==input.challenge||s.peer!==proof.peer||s.address!==proof.address||s.epoch!==proof.epoch)throw fail()
   current=s
   if(req.url==='/api/pair/cancel'){stop(s);send({cancelled:true});return}
   if(req.url==='/api/pair/lease'){s.alive=now();if(s.bound)lease(identity(s));send({alive:true});return}
   if(isRedeem||isLink){
    if(s.state!=='new'||!scan&&(typeof input.code!=='string'||!/^\d{4}$/.test(input.code))||(isLink?(!s.linkId||!linkAvailable()||typeof requestLink!=='function'):!!s.linkId))throw fail()
    const state=isLink?'requesting':'redeeming';s.state=state;s.alive=now();s.bound=true
    const category=pairingDeviceCategory(req.headers['user-agent'])
    let token=await (isLink?requestLink({...identity(s),linkId:s.linkId,...(scan?{scanProof:input.scanProof}:{code:input.code}),category}):redeem({...input,category}))
    try{proof.check();sweep();if(s.state!==state||req.aborted||res.destroyed)throw fail();if(scan&&typeof token!=='string')throw fail();if(fields(token,['retry','retryAfterMs','attemptsRemaining'])&&token.retry===true&&Number.isInteger(token.retryAfterMs)&&token.retryAfterMs>=1&&token.retryAfterMs<=2000&&Number.isInteger(token.attemptsRemaining)&&token.attemptsRemaining>=1&&token.attemptsRemaining<=3){s.state='new';send(token);return}if(fields(token,['waiting'])&&token.waiting===true){s.state='new';send({waiting:true});return}if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token))throw fail();s.state='reserved';s.reservedAt=now();send({token,pending:true})}finally{token=undefined}
    return
   }
   if(s.state!=='reserved')throw fail()
   s.state='committing';await commit(identity(s));proof.check();sweep()
   if(s.state!=='committing'||req.aborted||res.destroyed)throw fail()
   s.state='committed';sessions.delete(s.id);send({committed:true})
  }catch(error){if(error?.code==='COMMIT_OUTCOME_UNKNOWN') uncertain=true;if(current)stop(current);if(!res.destroyed&&!res.writableEnded){send({error:'Pairing unavailable. Start a new pairing on the computer.'},403)}}
 }
 const handler=async(req,res)=>{
  if(!caFence || req.method!=='POST')return handle(req,res)
  try {await caFence.run(()=>handle(req,res))}
  catch {res.statusCode=403;res.setHeader('Cache-Control','no-store');res.end()}
 }
 handler.idle=()=>!uncertain && sessions.size===0
 handler.close=()=>{clearInterval(timer);for(const s of sessions.values())stop(s)}
 return handler
}
const page=`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><title>Device pairing</title><style>:root{font:16px/1.6 system-ui;color-scheme:light dark}body{max-width:32rem;margin:4vh auto;padding:1rem}h1{font-size:1.6rem}input,button,textarea{font:inherit;padding:.8rem;box-sizing:border-box;max-width:100%;margin:.4rem 0}#fallback{display:block;text-align:center}.code-entry{position:relative;display:block;width:max-content;max-width:100%;margin:1rem auto}.code-boxes{display:flex;gap:.65rem;pointer-events:none}.code-boxes span{display:grid;place-items:center;width:3rem;height:3rem;box-sizing:border-box;border:1px solid #8888;border-radius:6px;font:1.5rem/1 ui-monospace,monospace;background:transparent}.code-entry:focus-within .code-boxes span.active{outline:2px solid #448aff;outline-offset:1px}.code-boxes span.selected{background:#448aff33}#code{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;border:0;outline:none;background:transparent;color:transparent;caret-color:transparent;font:1.5rem/1 ui-monospace,monospace;letter-spacing:calc(3.65rem - 1ch);padding-left:calc((3rem - 1ch)/2);cursor:text}#code:disabled{cursor:default}.code-entry:has(input:disabled){opacity:.65}textarea{width:100%;height:6rem}button,summary{cursor:pointer}#verification{display:block;font-size:1.7rem;font-weight:700;letter-spacing:.08em;margin:1rem 0}pre{white-space:pre-wrap;overflow-wrap:anywhere}:focus-visible{outline:3px solid #448aff}</style><main><h1 id="title"></h1><p id="hint"></p><section id="manual"><label id="fallback" for="code"></label><div class="code-entry"><input id="code" type="text" inputmode="numeric" pattern="[0-9]{4}" autocomplete="off" maxlength="4" autofocus aria-describedby="hint status" aria-label="Pairing code"><div class="code-boxes" aria-hidden="true"><span id="digit-0"></span><span id="digit-1"></span><span id="digit-2"></span><span id="digit-3"></span></div></div></section><section id="verification-panel" hidden><h2 id="verification-title"></h2><code id="verification"></code><p id="advisory"></p></section><p id="status" role="status" aria-live="polite"></p><section id="result" hidden><textarea id="token" readonly autocomplete="off" aria-label="Authorization code"></textarea><button id="copy" disabled></button><p id="usage"></p><pre><code id="header-example"></code></pre></section></main><script>
let scanHash=location.hash, scanValue, clean=true;
if(scanHash){
 try { history.replaceState(null,'',location.pathname+location.search);clean=location.hash==='' }
 catch { clean=false }
 if(clean)scanValue=/^#scan=([A-Za-z0-9_-]{43})$/.exec(scanHash)?.[1];
 scanHash=undefined;
}
const association=/^[?]link=([a-f0-9]{32})$/.exec(location.search);
const linkId=association&&association[1];
const invalid=!!location.search&&!linkId||location.protocol!=='https:'||!clean;
if(!linkId)scanValue=undefined;
const lang=(navigator.language||'en').toLowerCase();const catalogs={
'zh-cn':['设备配对',"输入电脑显示的 4 位配对码。配对码 5 分钟内有效，最多输错 3 次。",'配对','复制授权码','此配对已结束或结果未知。请在电脑重新发起配对，再扫描新二维码，或输入新的配对码。',"无法自动复制，请手动选中并复制上方完整内容，包含 Bearer 前缀。关闭页面后不再显示。","配对码",'正在配对，请稍候…','配对完成','授权码已复制',"在快捷指令或 API 客户端中，将上方完整内容直接粘贴为 HTTPS 请求头 Authorization 的值。已包含 Bearer 前缀，无需重复添加。请妥善保管。","等待电脑批准…","如果电脑弹出确认提示，请核对这个值与电脑上显示的一致后再批准。设备只能调用在电脑上明确授权的 API。","设备类型仅供参考，不是经过验证的身份。","复制的完整授权值","配对码不正确。请稍候重试。剩余次数："],
'zh-tw':['裝置配對',"輸入電腦顯示的 4 位配對碼。配對碼 5 分鐘內有效，最多輸錯 3 次。",'配對','複製授權碼','此配對已結束或結果不明。請在電腦重新發起配對，再掃描新的 QR 碼，或輸入新的配對碼。',"無法自動複製，請手動選取並複製上方完整內容，包含 Bearer 前綴。關閉頁面後不再顯示。","配對碼",'正在配對，請稍候…','配對完成','授權碼已複製',"在捷徑或 API 用戶端中，將上方完整內容直接貼上為 HTTPS 請求標頭 Authorization 的值。已包含 Bearer 前綴，無須重複加入。請妥善保管。","等待電腦批准…","如果電腦顯示確認提示，請確認這個值與電腦上顯示的一致後再核准。裝置只能呼叫在電腦上明確授權的 API。","裝置類型僅供參考，並非經過驗證的身分。","複製的完整授權值","配對碼不正確。請稍候重試。剩餘次數："],
en:['Device pairing',"Enter the four-digit code shown on your computer. The code expires five minutes after creation. You can enter it incorrectly up to three times.",'Pair','Copy authorization code','This pairing has ended or its outcome is unknown. Start a new pairing on your computer, then scan the new QR code or enter the new pairing code.',"Automatic copy failed. Select and copy the entire value above, including Bearer. It disappears when this page closes.","Pairing code",'Pairing, please wait…','Pairing complete','Authorization code copied',"In your shortcut or API client, paste the entire value above into the HTTPS Authorization header. It already includes Bearer; do not add it again. Keep it private.","Waiting for computer approval…","If your computer asks for approval, check that this value matches the one on your computer before approving. The device can call only the APIs you explicitly allow on your computer.","Device category is advisory, not verified identity.","copied authorization value","Incorrect code. Wait and retry. Attempts remaining: "],
ko:['기기 페어링',"컴퓨터에 표시된 4자리 페어링 코드를 입력하세요. 코드는 생성 후 5분간 유효하며, 최대 3회까지 잘못 입력할 수 있습니다.",'페어링','인증 코드 복사','페어링이 종료되었거나 결과를 확인할 수 없습니다. 컴퓨터에서 새 페어링을 시작한 뒤 새 QR 코드를 스캔하거나 새 페어링 코드를 입력하세요.',"자동 복사에 실패했습니다. Bearer를 포함한 위의 전체 값을 선택해 복사하세요. 페이지를 닫으면 사라집니다.","페어링 코드",'페어링 중입니다. 잠시 기다려 주세요…','페어링 완료','인증 코드 복사됨',"단축어나 API 클라이언트의 HTTPS Authorization 헤더 값에 위의 전체 내용을 그대로 붙여넣으세요. Bearer가 이미 포함되어 있으므로 다시 추가하지 마세요. 비밀로 보관하세요.","컴퓨터 승인을 기다리는 중…","컴퓨터에 승인 요청이 표시되면, 이 값이 컴퓨터에 표시된 값과 일치하는지 확인한 뒤 승인하세요. 기기는 컴퓨터에서 명시적으로 허용한 API만 호출할 수 있습니다.","기기 유형은 참고 정보이며 검증된 신원이 아닙니다.","복사한 전체 인증 값","코드가 올바르지 않습니다. 잠시 후 다시 시도하세요. 남은 횟수: "],
ja:['デバイスのペアリング',"パソコンに表示された4桁のペアリングコードを入力してください。コードは発行から5分間有効で、入力を間違えられるのは3回までです。",'ペアリング','認証コードをコピー','このペアリングは終了したか、結果を確認できません。パソコンで新しいペアリングを開始し、新しい QR コードを読み取るか、新しいペアリングコードを入力してください。',"自動コピーに失敗しました。Bearer を含む上の値全体を選択してコピーしてください。ページを閉じると消去されます。","ペアリングコード",'ペアリング中です。お待ちください…','ペアリング完了','認証コードをコピーしました',"ショートカットや API クライアントの HTTPS Authorization ヘッダーの値に、上の内容全体をそのまま貼り付けてください。Bearer は含まれているため、追加しないでください。安全に保管してください。","パソコンでの承認を待っています…","パソコンに承認画面が表示された場合は、この値がパソコンの表示と一致することを確認してから承認してください。デバイスが呼び出せるのは、パソコンで明示的に許可した API だけです。","デバイスの種類は参考情報であり、確認済みの身元ではありません。","コピーした認証値全体","コードが違います。少し待って再試行してください。残り回数: "],
es:['Vincular dispositivo',"Introduce el código de cuatro dígitos que aparece en tu ordenador. El código caduca cinco minutos después de generarse y admite hasta tres intentos incorrectos.",'Vincular','Copiar código de autorización','Esta vinculación ha terminado o se desconoce su resultado. Inicia una nueva vinculación en el ordenador, escanea el código QR nuevo o introduce el nuevo código de vinculación.',"No se pudo copiar. Selecciona y copia el valor completo de arriba, incluido Bearer. Desaparece al cerrar esta página.","Código de vinculación",'Vinculando, espera…','Vinculación completada','Código de autorización copiado',"En tu atajo o cliente API, pega todo el valor de arriba en la cabecera HTTPS Authorization. Ya incluye Bearer; no lo añadas otra vez. Mantenlo privado.","Esperando la aprobación del ordenador…","Si tu ordenador pide confirmación, verifica que este valor coincida con el de la pantalla antes de aprobar. El dispositivo solo puede llamar a las API que autorices expresamente en el ordenador.","La categoría del dispositivo es orientativa, no una identidad verificada.","valor de autorización copiado","Código incorrecto. Espera y reintenta. Intentos restantes: "],
de:['Gerät koppeln',"Gib den vierstelligen Kopplungscode ein, der auf deinem Computer angezeigt wird. Der Code gilt fünf Minuten ab Erstellung. Bis zu drei falsche Eingaben sind möglich.",'Koppeln','Autorisierungscode kopieren','Diese Kopplung ist beendet oder ihr Ergebnis ist unbekannt. Starte am Computer eine neue Kopplung, scanne den neuen QR-Code oder gib den neuen Kopplungscode ein.',"Kopieren fehlgeschlagen. Markiere und kopiere den gesamten Wert oben einschließlich Bearer. Beim Schließen der Seite wird er gelöscht.","Kopplungscode",'Kopplung läuft, bitte warten…','Kopplung abgeschlossen','Autorisierungscode kopiert',"Füge den gesamten Wert oben als Wert des HTTPS-Headers Authorization in deinen Kurzbefehl oder API-Client ein. Bearer ist bereits enthalten; füge es nicht erneut hinzu. Bewahre ihn vertraulich auf.","Warte auf Bestätigung am Computer…","Falls der Computer eine Bestätigung verlangt, prüfe vor dem Bestätigen, ob dieser Wert mit der Anzeige am Computer übereinstimmt. Das Gerät kann nur APIs aufrufen, die du am Computer ausdrücklich freigibst.","Die Gerätekategorie ist nur ein Hinweis, keine bestätigte Identität.","kopierter Autorisierungswert","Falscher Code. Warte und versuche es erneut. Verbleibende Versuche: "],
fr:['Associer un appareil',"Saisissez le code à quatre chiffres affiché sur votre ordinateur. Le code expire cinq minutes après sa création. Vous pouvez vous tromper jusqu’à trois fois.",'Associer',"Copier le code d’autorisation","Cette association est terminée ou son résultat est inconnu. Lancez une nouvelle association sur l’ordinateur, scannez le nouveau code QR ou saisissez le nouveau code d’association.","Copie automatique impossible. Sélectionnez et copiez la valeur complète ci-dessus, y compris Bearer. Elle disparaît à la fermeture de cette page.","Code d’association","Association en cours…",'Association terminée',"Code d’autorisation copié","Dans votre raccourci ou client API, collez toute la valeur ci-dessus dans l’en-tête HTTPS Authorization. Elle contient déjà Bearer ; ne l’ajoutez pas à nouveau. Gardez-la confidentielle.","En attente de l’approbation sur l’ordinateur…","Si votre ordinateur demande une confirmation, vérifiez que cette valeur correspond à celle affichée sur l’ordinateur avant d’approuver. L’appareil ne peut appeler que les API que vous autorisez explicitement sur votre ordinateur.","La catégorie de l’appareil est indicative, pas une identité vérifiée.","valeur d’autorisation copiée","Code incorrect. Patientez puis réessayez. Tentatives restantes : "]};
const locale=lang.startsWith('zh')?(/tw|hk|hant/.test(lang)?'zh-tw':'zh-cn'):lang.split('-')[0];const t=catalogs[locale]||catalogs.en;document.documentElement.lang=({'zh-cn':'zh-CN','zh-tw':'zh-TW'})[locale]|| (catalogs[locale]?locale:'en');
const el=id=>document.getElementById(id);el('title').textContent=t[0];el('hint').textContent=t[1];el('copy').textContent=t[3];el('fallback').textContent=t[6];el('usage').textContent=t[10];el('header-example').textContent='Authorization: <'+t[14]+'>';el('code').ariaLabel=t[6];el('token').ariaLabel=t[3];el('copy').disabled=true;el('manual').hidden=invalid||!!scanValue;el('verification-title').textContent=t[12];el('advisory').textContent=t[13];
const scanVisible=()=>window.top===window.self && window.isSecureContext && document.visibilityState==='visible' && !document.prerendering && document.readyState==='complete';
let session,heartbeat,finished=false,generation=0,busy=false,retryTimer;const controller=new AbortController();
async function post(path,data){const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal});if(!r.ok)throw Error();return r.json()}
function cancel(){scanValue=undefined;generation++;clearInterval(heartbeat);clearTimeout(retryTimer);if(session&&!finished){try{navigator.sendBeacon('/api/pair/cancel',new Blob([JSON.stringify(session)],{type:'application/json'}))}catch{}}session=undefined;el('token').value='';el('result').hidden=true;el('verification').textContent='';el('verification-panel').hidden=true;el('code').value='';renderCode()}
function failed(){cancel();el('status').textContent=t[4];el('code').disabled=true;el('manual').hidden=true;el('hint').hidden=true}
/** Keep retries and approval on the original HTTPS session; the code never enters a URL or storage. */
async function pair(code, proof) {
 const scan=proof!==undefined;
 if(busy||finished||el('code').disabled||(scan?!/^[A-Za-z0-9_-]{43}$/.test(proof):!/^[0-9]{4}$/.test(code)))return;
 busy=true;const current=generation;el('code').disabled=true;el('manual').hidden=true;el('code').value='';renderCode();let r;
 try {
  if(invalid||location.protocol!=='https:')throw Error();
  if(scan){if(!scanVisible())throw Error();el('hint').hidden=true}
  el('status').textContent=t[7];
  if(!session){
   const started=await post('/api/pair/start',linkId?{linkId}:{});
   const startedSession={sessionId:started.sessionId,challenge:started.challenge};
   if(current!==generation||finished){try{navigator.sendBeacon('/api/pair/cancel',new Blob([JSON.stringify(startedSession)],{type:'application/json'}))}catch{}return}
   if(Object.keys(started).length!==(linkId?3:2)||!/^[A-Za-z0-9_-]{43}$/.test(started.sessionId)||!/^[A-Za-z0-9_-]{43}$/.test(started.challenge))throw Error();
   session=startedSession;const active=session;
   heartbeat=setInterval(()=>{if(current===generation&&session===active&&!finished)post('/api/pair/lease',active).catch(()=>{if(current===generation&&session===active&&!finished)failed()})},2000);
   if(linkId){if(typeof started.verification!=='string'||!/^[A-F0-9]{4}(?:-[A-F0-9]{4}){2}$/.test(started.verification))throw Error();el('verification').textContent=started.verification;el('verification-panel').hidden=scan}
  }
  const active=session;
  do {
   if(scan&&!scanVisible())throw Error();
   const pending=post(linkId?'/api/pair/request':'/api/pair/redeem',{...active,...(scan?{scanProof:proof}:{code})});
   proof=undefined;
   r=await pending;
   if(current!==generation||session!==active||finished)return;
   if(scan && (r.retry===true||r.waiting===true))throw Error();
   if(r.retry===true&&Object.keys(r).length===3&&Number.isInteger(r.retryAfterMs)&&r.retryAfterMs>=1&&r.retryAfterMs<=2000&&Number.isInteger(r.attemptsRemaining)&&r.attemptsRemaining>=1&&r.attemptsRemaining<=3){
    el('status').textContent=t[15]+r.attemptsRemaining;
    retryTimer=setTimeout(()=>{if(current===generation&&session===active&&!finished){el('code').disabled=false;el('manual').hidden=false;el('code').focus();renderCode()}},r.retryAfterMs);return;
   }
   if(r.waiting===true&&Object.keys(r).length===1){el('status').textContent=t[11];await new Promise(resolve=>{retryTimer=setTimeout(resolve,2000)});if(current!==generation||session!==active||finished)return}
   else break;
  } while(true);
  if(r.pending!==true||Object.keys(r).length!==2||!/^[A-Za-z0-9_-]{43}$/.test(r.token))throw Error();
  await finish(r.token);
 } catch {if(current===generation)failed()} finally {r=undefined;code=undefined;proof=undefined;busy=false}
}
// One native text field preserves leading zeroes, paste, selection and backspace.
// Only a fresh input event submits; rendering or retry unlock never replays a code.
function renderCode(){
 const input=el('code'),start=input.selectionStart??input.value.length,end=input.selectionEnd??start;
 for(let i=0;i<4;i++){const box=el('digit-'+i);box.textContent=input.value[i]||'';box.classList.toggle('active',i===Math.min(start,3));box.classList.toggle('selected',i>=start&&i<end)}
}
function edited(event){
 const input=el('code');if(input.disabled||busy||finished)return;
 const clean=input.value.replace(/[^0-9]/g,'').slice(0,4);
 if(clean!==input.value){const caret=input.selectionStart??input.value.length;const before=input.value.slice(0,caret).replace(/[^0-9]/g,'').length;input.value=clean;input.setSelectionRange(Math.min(before,4),Math.min(before,4))}
 renderCode();if(!event.isComposing&&/^[0-9]{4}$/.test(input.value))void pair(input.value);
}
el('code').addEventListener('input',edited);
el('code').addEventListener('compositionend',edited);
for(const event of ['select','keyup','click','focus','blur'])el('code').addEventListener(event,renderCode);
renderCode();
async function finish(token){if(!session||finished)return;const current=generation,active=session;try{const r=await post('/api/pair/commit',active);if(current!==generation||session!==active||finished)return;if(r.committed!==true||Object.keys(r).length!==1)throw Error();el('token').value='Bearer '+token;finished=true;clearInterval(heartbeat);session=undefined;el('manual').hidden=true;el('hint').hidden=true;el('verification').textContent='';el('verification-panel').hidden=true;el('result').hidden=false;el('copy').disabled=false;el('status').textContent=t[8]}catch{if(current===generation)failed()}}
el('copy').onclick=async()=>{if(!finished)return;try{await navigator.clipboard.writeText(el('token').value);el('status').textContent=t[9]}catch{el('status').textContent=t[5];el('token').focus();el('token').select()}};
// A restored history entry must not offer input backed by an aborted session.
addEventListener('pagehide',()=>{failed();controller.abort()});
function maybeScan(){
 if(!scanValue || invalid || !scanVisible())return;
 const value=scanValue;scanValue=undefined;
 void pair(undefined,value);
}
for(const event of ['visibilitychange','prerenderingchange','readystatechange'])document.addEventListener(event,maybeScan);
addEventListener('pageshow',maybeScan);
if(invalid)failed();else maybeScan();
</script></html>`
