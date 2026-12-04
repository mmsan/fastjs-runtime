import { phoneLocale, phoneGuideText, phoneGuideSteps, phoneGuideStepTitles, phoneLanguages } from './api-phone-locales.js'
import { X509Certificate, randomUUID } from 'node:crypto'

const platforms = ['ios', 'android', 'windows', 'macos', 'other']
/** Select presentation only; ambiguous desktop Apple UAs need a browser touch hint. */
export function detectPlatform(ua = '', maxTouchPoints) {
  if (typeof ua !== 'string') return 'other'
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios'
  if (/Android/i.test(ua)) return 'android'
  if (/Windows/i.test(ua)) return 'windows'
  if (/Macintosh|Mac OS/i.test(ua)) {
    if (Number.isInteger(maxTouchPoints) && maxTouchPoints > 1) return 'ios'
    return 'other'
  }
  return 'other'
}
/** Resolve ambiguous Apple desktop hints once, without touching trust or pairing state. */
function platformDetectionScript() {
  return `(() => {
    const selected = (${detectPlatform.toString()})(navigator.userAgent, navigator.maxTouchPoints);
    if (selected === 'other' || location.pathname !== '/connect') return;
    const target = new URL(location.href);
    target.searchParams.set('platform', selected);
    location.replace(target.href);
  })();`
}
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
/** Accept only an existing public CA certificate, never a key or mixed bundle. */
function publicCertificate(pem) {
  // Accept exactly one public certificate, never a mixed PEM/private-key bundle.
  if (typeof pem !== 'string' || !/^\s*-----BEGIN CERTIFICATE-----[A-Za-z0-9+/=\r\n]+-----END CERTIFICATE-----\s*$/.test(pem)) return null
  try { const cert = new X509Certificate(pem); return cert.ca ? cert : null } catch { return null }
}
function origin(value, expectedPort) {
  try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password && u.port === String(expectedPort) && u.pathname === '/' && !u.search && !u.hash ? u.origin : null } catch { return null }
}
/** Probe only browser HTTPS reachability; Host remains the authority for original-link expiry and approval. */
function resumeScript(secureOrigin, linkId, fingerprint, search, t) {
  return `(() => {
  const destination = ${JSON.stringify(secureOrigin + '/pair' + (linkId ? '?link=' + linkId : ''))}, endpoint = ${JSON.stringify(secureOrigin + '/connect/probe')};
  const guideOrigin = ${JSON.stringify(secureOrigin.replace('https:', 'http:'))}, search = ${JSON.stringify(search)}, fingerprint = ${JSON.stringify(fingerprint)};
  const status = document.getElementById('reachability'), retry = document.getElementById('retry');
  const failure = ${JSON.stringify(t(32))};
  const ended = ${JSON.stringify(t(33))};
  let stopped = false, departed = false, active = null, timer, delay = 1000, attempts = 0;
  const deadline = Date.now() + 300000;
  /** Invalidate pending work before aborting; late callbacks cannot navigate. */
  function pause() {
    clearTimeout(timer);
    if (active) { const request = active; active = null; clearTimeout(request.timeout); request.controller.abort(); }
  }
  /** End bounded checks without extending the original Host link or issuing another association. */
  function stopChecks() {
    stopped = true; pause(); retry.disabled = true; status.textContent = ended;
  }
  /** Reject replacement URLs, hidden pages and the local bounded retry deadline. */
  function current() {
    if (stopped || departed || location.protocol !== 'http:' || location.origin !== guideOrigin || location.pathname !== '/connect' || location.search !== search) return false;
    if (Date.now() >= deadline) { stopChecks(); return false; }
    return document.visibilityState !== 'hidden';
  }
  /** Keep a single request in flight and accept only a direct CORS-readable HTTPS response. */
  async function probe() {
    if (!current() || active) return;
    if (attempts >= 20) { stopChecks(); return; }
    attempts++;
    clearTimeout(timer);
    const request = { controller: new AbortController(), timeout: null };
    active = request;
    request.timeout = setTimeout(() => { if (active === request) { pause(); status.textContent = failure; schedule(); } }, 8000);
    try {
      const response = await fetch(endpoint, { method: 'GET', mode: 'cors', credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal: request.controller.signal });
      if (active !== request || !current()) return;
      if (!response.ok || response.type !== 'cors' || response.redirected || response.url !== endpoint) throw Error('HTTPS reachability unavailable');
      const value = await response.json();
      if (active !== request || !current()) return;
      if (!value || Object.keys(value).length !== 2 || value.reachable !== true || typeof value.caFingerprint !== 'string') throw Error('Invalid public reachability reply');
      if (value.caFingerprint !== fingerprint) {
        stopped = true; pause(); retry.disabled = true;
        status.textContent = ${JSON.stringify(t(34))};
        return;
      }
      stopped = true; pause(); retry.disabled = true;
      location.replace(destination);
    } catch {
      if (active === request && current()) status.textContent = failure;
    } finally {
      if (active === request) { active = null; clearTimeout(request.timeout); schedule(); }
    }
  }
  /** Retry with capped backoff while visible, within the same unchanged page lifetime. */
  function schedule() {
    if (!current()) return;
    if (attempts >= 20) { stopChecks(); return; }
    timer = setTimeout(probe, delay); delay = Math.min(delay * 2, 15000);
  }
  retry.onclick = () => { if (current()) { delay = 1000; probe(); } };
  document.addEventListener('visibilitychange', () => { pause(); if (current()) { delay = 1000; probe(); } });
  addEventListener('focus', () => { if (current()) probe(); });
  addEventListener('pagehide', () => { departed = true; pause(); retry.disabled = true; });
  addEventListener('pageshow', () => { departed = false; if (current()) { retry.disabled = false; probe(); } });
  probe();
})();`
}
/** Read-only onboarding. Mount ONLY after normal Host validation (including config-origin isolation).
 * validateRequest must validate actual request Host/destination; do not trust forwarded headers.
 * getPublicState returns { caPem, httpsOrigin, tlsReady, authorizationReady }; never credentials.
 * isSecureRequest verifies real transport provenance, never X-Forwarded-Proto.
 * These routes grant no API access and configure no certificates or authorization.
 */
export function createConnectGuide({ getPublicState, validateRequest, isSecureRequest = () => false, expectedPort = 9073 }) {
  if (!Number.isInteger(expectedPort) || expectedPort < 1 || expectedPort > 65535) throw new TypeError('Configured endpoint port required')
  if (typeof getPublicState !== 'function' || typeof validateRequest !== 'function') throw new TypeError('Explicit public state and request validation required')
  return async (req, res, next) => {
    let url
    try { url = new URL(req.url, 'http://guide.invalid') } catch { return next() }
    const send = (status, type, body, extra = {}) => { res.writeHead(status, { 'Content-Type': type, 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer', 'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'", ...extra }); res.end(req.method === 'HEAD' ? undefined : body) }
    // Keep retired certificate routes reserved, including encoded aliases, before any static handler.
    let pathname = url.pathname
    try {
      while (pathname.includes('%')) {
        const decoded = decodeURIComponent(pathname)
        if (decoded === pathname) break
        pathname = decoded
      }
    } catch {}
    if (pathname.replaceAll('\\','/').toLowerCase().startsWith('/connect/ca.')) return send(404, 'text/plain', 'Not found')
    if (!['/connect', '/connect/probe'].includes(url.pathname)) return next()
    const probe = url.pathname === '/connect/probe'
    if (!(probe ? ['GET'] : ['GET', 'HEAD']).includes(req.method)) return send(405, 'text/plain', 'Method not allowed', { Allow:probe ? 'GET' : 'GET, HEAD' })
    let admitted = false
    try { admitted = await validateRequest(req) === true } catch {}
    if (!admitted) return send(403, 'text/plain', 'Forbidden')
    const links = url.searchParams.getAll('link')
    if (links.length > 1 || links.length === 1 && !/^[a-f0-9]{32}$/.test(links[0])) return send(403, 'text/plain', 'Forbidden')
    const linkId = links[0]
    let state
    try { state = await getPublicState(req) || {} } catch { return send(503, 'text/plain', 'Setup unavailable') }
    const cert = publicCertificate(state.caPem)
    const lang = phoneLocale(url.searchParams.get('lang') || req.headers['accept-language'])
    const selectedPlatform = url.searchParams.get('platform')
    const explicitPlatform = platforms.includes(selectedPlatform)
    const platform = explicitPlatform ? selectedPlatform : detectPlatform(req.headers['user-agent'])
    const knownPlatform = explicitPlatform || platform !== 'other'
    const t = id => phoneGuideText(lang, id)
    const secureOrigin = origin(state.httpsOrigin, expectedPort)
    const ready = state.tlsReady === true && !!cert && !!secureOrigin
    let secure = false
    try { secure = isSecureRequest(req) === true } catch {}
    if (probe) {
      const guideOrigin = secureOrigin?.replace('https:', 'http:')
      if (!ready || !secure || url.search || req.headers.host !== new URL(secureOrigin).host || req.headers.origin !== guideOrigin || req.headers.authorization || req.headers.cookie) return send(403, 'text/plain', 'Forbidden')
      return send(200, 'application/json; charset=utf-8', JSON.stringify({reachable:true, caFingerprint:cert.fingerprint256}), { 'Access-Control-Allow-Origin':guideOrigin, Vary:'Origin' })
    }
    const resume = ready && knownPlatform && !secure && req.headers.host === new URL(secureOrigin).host ? resumeScript(secureOrigin, linkId, cert.fingerprint256, url.search, t) : ''
    const script = knownPlatform ? resume : platformDetectionScript()
    const nonce = script ? randomUUID() : ''
    const title = t(0), labels = {ios:'iPhone / iPad',android:'Android',windows:'Windows',macos:'macOS',other:t(11)}
    const html = `<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>:root{color-scheme:light dark;font:16px/1.6 system-ui}*{box-sizing:border-box}body{max-width:38rem;margin:auto;padding:20px}h1{font-size:1.6rem}h2{font-size:1.1rem;margin-top:0}section,details{border:1px solid #8886;border-radius:12px;padding:14px;margin:14px 0}select,button,a{font:inherit}select,button{padding:6px;min-height:44px}select{max-width:100%;min-width:0}code{overflow-wrap:anywhere}a{color:light-dark(#1459ac,#8cbcff)}:focus-visible{outline:3px solid #448aff}li{margin:8px 0}summary{cursor:pointer}.continue{display:block;text-align:center;padding:12px;border:1px solid currentColor;border-radius:8px}form,form label{display:flex;flex-wrap:wrap;gap:8px;align-items:center;max-width:100%}</style><main data-platform="${knownPlatform ? platform : 'unknown'}"><h1>${title}</h1><p>${t(1)}</p>
${!ready ? `<p role="status">${t(2)}</p>` : ''}
<form method="get">${linkId ? `<input type="hidden" name="link" value="${linkId}">` : ''}<label>${t(9)} <select name="lang">${phoneLanguages.map(([id,label])=>`<option value="${id}" ${lang===id?'selected':''}>${label}</option>`).join('')}</select></label>${knownPlatform ? `<input type="hidden" name="platform" value="${platform}">` : `<label>${t(10)} <select name="platform" required><option value="" selected disabled>${t(10)}</option>${platforms.map(p=>`<option value="${p}">${labels[p]}</option>`).join('')}</select></label>`}<button>${t(12)}</button></form>
${knownPlatform ? `<p id="device-platform">${labels[platform]}</p><section><h2>1. ${t(3)}</h2><p>${t(4)} <code id="certificate-file">${platform === 'ios' ? 'FastGoTo-CA.cer' : 'FastGoTo-CA.crt'}</code></p><p>${t(5)}</p>${platform === 'ios' ? `<p>${t(6)}</p>` : ''}${!cert ? `<p>${t(7)}</p>` : ''}</section><section><h2>2. ${t(8)}</h2><ol id="installation-steps">${phoneGuideSteps(lang, platform).map((s,i)=>`<li>${phoneGuideStepTitles(lang, platform)[i] ? `<strong>${esc(phoneGuideStepTitles(lang, platform)[i])}</strong> ` : ''}${s}</li>`).join('')}</ol></section>` : ''}
${ready ? `<section><h2>3. ${t(15)}</h2><p>${linkId ? t(16) : t(17)}</p>${resume ? `<p id="reachability" role="status" aria-live="polite">${t(18)}</p><button id="retry" type="button">${t(19)}</button><p>${t(20)}</p>` : ''}<a class="continue" href="${esc(secureOrigin)}/pair${linkId ? `?link=${linkId}` : ''}">${t(21)}</a><p>${t(22)}</p></section>` : ''}
<details><summary>${t(23)}</summary><p>${secure ? t(24) : t(25)}</p><p>${t(26)}</p><p>${state.authorizationReady === true ? t(27) : t(28)}</p><p>${t(29)}</p><p>${t(30)}</p><p>${t(31)}</p></details></main></html>`
    const policy = "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"
    return send(200, 'text/html; charset=utf-8', script ? html.replace('</main></html>', `</main><script nonce="${nonce}">${script}</script></html>`) : html,
      script ? { 'Content-Security-Policy':policy + `; script-src 'nonce-${nonce}'` + (resume ? `; connect-src ${secureOrigin}` : '') } : {})
  }
}
