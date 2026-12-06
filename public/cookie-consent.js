// Regional cookie choices; European and unknown locations require opt-in. Google may use cookieless measurement in Advanced Consent Mode.
(()=>{
  if(window.ParlorConsent)return
  const KEY='parlor_cookie_consent',MAX_AGE=180*86400000
  const privacy=()=>navigator.doNotTrack==='1'||window.doNotTrack==='1'||!!navigator.globalPrivacyControl
  function read(){try{const v=JSON.parse(localStorage.getItem(KEY));return v?.version===1&&typeof v.analytics==='boolean'&&Number.isFinite(v.savedAt)&&v.savedAt<=Date.now()&&Date.now()-v.savedAt<MAX_AGE?v:null}catch{return null}}
  let regionReady=false,consentRequired=true
  const allowed=()=>!privacy()&&(read()?.analytics ?? (regionReady&&!consentRequired))
  let pagePath=location.pathname
  const adminPage=()=>/^\/(?:admin|dashboard)(?:\/|$)/i.test(pagePath)
  window.ParlorConsent={analytics:allowed,open:()=>show(true),setPage:path=>{pagePath=path;syncPage()}}
  const style=document.createElement('style');style.textContent=`
.parlor-cookie {
  box-sizing: border-box;
  position: fixed;
  inset: auto auto max(16px, env(safe-area-inset-bottom)) 16px;
  z-index: 10040;
  width: min(390px, calc(100vw - 32px));
  max-height: 85dvh;
  overflow: auto;
  padding: 16px 18px 10px;
  background: #faf5ef;
  color: #221a17;
  border: 1px solid #e6d9d3;
  border-radius: 12px;
  box-shadow: 0 6px 24px #21171322;
  font-family: 'Source Serif 4', Georgia, serif;
}
.parlor-cookie h2 { font-family: 'Playfair Display', Georgia, serif; font-size: 19px; line-height: 1.2; margin: 0 0 6px; }
.parlor-cookie p { font-size: 14px; line-height: 1.4; margin: 0; color: #51443f; }
.parlor-cookie a { color: #7a263a; text-underline-offset: 3px; }
.parlor-cookie-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 2px 8px; margin-top: 12px; }
.parlor-cookie button {
  font: inherit;
  font-size: 14px;
  min-height: 44px;
  border: 1px solid #715b55;
  border-radius: 6px;
  padding: 6px 8px;
  background: #fffaf6;
  color: #221a17;
  cursor: pointer;
}
.parlor-cookie button.choice { font-weight: 600; }
.parlor-cookie button.prefs {
  grid-column: 1 / -1;
  justify-self: center;
  background: transparent;
  border-color: transparent;
  color: #7a263a;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.parlor-cookie button:focus-visible, .parlor-cookie a:focus-visible { outline: 2px solid #7a263a; outline-offset: 2px; }
.parlor-cookie-settings { margin-top: 12px; }
.parlor-cookie-row { display: flex; justify-content: space-between; gap: 12px; border-top: 1px solid #e6d9d3; padding: 8px 0; line-height: 1.4; }
.parlor-cookie-row small { display: block; color: #51443f; }
.parlor-cookie-row input { width: 22px; height: 22px; accent-color: #7a263a; }
.parlor-cookie [hidden] { display: none !important; }
@media (max-width: 700px) {
  .parlor-cookie {
    inset: auto 0 0;
    width: 100%;
    border-radius: 12px 12px 0 0;
    padding: 12px 16px max(4px, env(safe-area-inset-bottom));
  }
}
`;document.head.append(style)
  const box=document.createElement('section');box.className='parlor-cookie';box.setAttribute('aria-label','Cookie choices');box.hidden=true
  box.innerHTML=`<div class="parlor-cookie-inner"><div class="parlor-cookie-copy"><h2>Cookie preferences</h2><p>Optional analytics cookies help us understand how readers use The Parlor.</p><div class="parlor-cookie-settings" hidden><p>Google may receive cookieless measurement signals when analytics cookies are off. <a href="/privacy">Privacy policy</a></p><div class="parlor-cookie-row"><div>Essential<small>Sign-in, shopping and your privacy choice.</small></div><span>Always on</span></div><label class="parlor-cookie-row"><span>Analytics<small>Allow analytics cookies and detailed readership measurement.</small></span><input type="checkbox" aria-label="Allow analytics"></label><p class="parlor-cookie-signal" hidden>Your browser’s privacy signal keeps optional analytics off.</p><button type="button" data-action="save">Save preferences</button></div></div><div class="parlor-cookie-actions"><button type="button" class="choice" data-action="reject">Reject optional</button><button type="button" class="choice" data-action="accept">Accept analytics</button><button type="button" class="prefs" data-action="preferences">Preferences</button></div></div>`
  document.body.append(box)
  function show(settings=false){if(adminPage())return;box.hidden=false;box.querySelector('.parlor-cookie-settings').hidden=!settings;const input=box.querySelector('input');input.checked=allowed();input.disabled=privacy();box.querySelector('.parlor-cookie-signal').hidden=!privacy();if(settings)box.querySelector('[data-action="save"]').focus()}
  function save(analytics){const previous=allowed();try{localStorage.setItem(KEY,JSON.stringify({version:1,analytics:analytics&&!privacy(),savedAt:Date.now()}))}catch{box.querySelector('p').textContent='Your browser could not save this choice. Optional analytics remain off. You can keep browsing.';return}box.hidden=true;window.dispatchEvent(new Event('parlor-consent-change'));if(previous&&!allowed()){
    for(const key of['parlor_visitor_id','parlor_session_id'])try{localStorage.removeItem(key)}catch{}
    try{sessionStorage.removeItem('parlor_country')}catch{}
    for(const part of document.cookie.split(';')){const name=part.split('=')[0].trim();if(!/^_ga(?:_|$)|^_gid$|^_gat/.test(name))continue;const host=location.hostname.split('.');for(let i=0;i<host.length-1;i++)document.cookie=name+'=; Max-Age=0; Path=/; Domain=.'+host.slice(i).join('.');document.cookie=name+'=; Max-Age=0; Path=/'}
    location.reload()
  }}
  box.addEventListener('click',event=>{const action=event.target.closest('button')?.dataset.action;if(action==='preferences')show(true);if(action==='reject')save(false);if(action==='accept')save(true);if(action==='save')save(box.querySelector('input').checked)})
  window.addEventListener('storage',e=>{if(e.key===KEY){window.dispatchEvent(new Event('parlor-consent-change'));location.reload()}})
  document.addEventListener('click',e=>{if(e.target.closest('[data-cookie-preferences]'))show(true)})
  function syncPage(){if(adminPage()){box.hidden=true}else if(regionReady&&consentRequired&&!read())show();else{box.hidden=true}}
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),4000)
  fetch('/api/geo',{cache:'no-store',signal:controller.signal}).then(response=>{if(!response.ok)throw new Error('Location unavailable');return response.json()}).then(data=>{consentRequired=data.consentRequired!==false}).catch(()=>{consentRequired=true}).finally(()=>{clearTimeout(timeout);regionReady=true;syncPage();window.dispatchEvent(new Event('parlor-consent-change'))})
  syncPage()
  window.dispatchEvent(new Event('parlor-consent-ready'))
})()
