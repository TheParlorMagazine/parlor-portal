// Regional cookie choices; European and unknown locations require opt-in. Google may use cookieless measurement in Advanced Consent Mode.
(()=>{
  if(window.ParlorConsent)return
  const KEY='parlor_cookie_consent',MAX_AGE=180*86400000
  const privacy=()=>navigator.doNotTrack==='1'||window.doNotTrack==='1'||!!navigator.globalPrivacyControl
  function read() {
    try {
      const choice = JSON.parse(localStorage.getItem(KEY))
      if (!Number.isFinite(choice?.savedAt) || choice.savedAt > Date.now() || Date.now() - choice.savedAt >= MAX_AGE) return null
      if (choice.version === 1 && typeof choice.analytics === 'boolean') {
        return { audience: choice.analytics, google: choice.analytics }
      }
      if ((choice.version === 2 || choice.version === 3) && typeof choice.audience === 'boolean' && typeof choice.google === 'boolean') {
        return { ...choice, ads: choice.version === 3 && choice.ads === true }
      }
      return null
    } catch {
      return null
    }
  }
  let regionReady=false,consentRequired=true
  const allowed = category => !privacy() && (read()?.[category] ?? (category !== 'ads' && regionReady && !consentRequired))
  let pagePath=location.pathname
  const adminPage=()=>/^\/(?:admin|dashboard)(?:\/|$)/i.test(pagePath)
  window.ParlorConsent={analytics:()=>allowed("audience"),googleAnalytics:()=>allowed("google"),googleAds:()=>allowed("ads"),open:()=>show("manage"),setPage:path=>{pagePath=path;syncPage()}}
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
  background: #f9e3e9;
  color: #221a17;
  border: 1px solid #e6c6d0;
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
  background: #fff5f7;
  color: #221a17;
  cursor: pointer;
}
.parlor-cookie button.choice { font-weight: 600; }
.parlor-cookie button.prefs {
  justify-self: center;
  background: transparent;
  border-color: transparent;
  color: #7a263a;
  text-decoration: underline;
  text-underline-offset: 3px;
}
.parlor-cookie button:focus-visible, .parlor-cookie a:focus-visible { outline: 2px solid #7a263a; outline-offset: 2px; }
.parlor-cookie-settings { margin-top: 6px; }
.parlor-cookie-settings p { font-size: 13px; }
.parlor-cookie-settings p + p { margin-top: 6px; }
.parlor-cookie-settings h3 { font-size: 15px; margin: 0 0 5px; }
.parlor-cookie-category { display: flex; justify-content: space-between; gap: 12px; align-items: center; padding: 8px 0; border-top: 1px solid #e6c6d0; }
.parlor-cookie-category strong { display: block; font-size: 14px; }
.parlor-cookie-category input { width: 20px; height: 20px; flex-shrink: 0; accent-color: #7a263a; }
.parlor-cookie-category .status { white-space: nowrap; font-size: 13px; }
.parlor-cookie button:disabled { opacity: .55; cursor: default; }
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
  box.innerHTML=`
    <h2 tabindex="-1">Cookie preferences</h2>
    <p>Optional audience measurement helps us understand how readers use The Parlor.</p>
    <div class="parlor-cookie-actions">
      <button type="button" class="choice" data-action="reject">Reject optional</button>
      <button type="button" class="choice" data-action="accept">Accept analytics</button>
      <button type="button" class="prefs" data-action="information" aria-expanded="false" aria-controls="parlor-cookie-information">More information</button>
      <button type="button" class="prefs" data-action="manage" aria-expanded="false" aria-controls="parlor-cookie-manage">Manage preferences</button>
    </div>
    <div class="parlor-cookie-settings" id="parlor-cookie-information" hidden>
      <p>Essential cookies and storage support sign-in, shopping, and remembering your cookie choice.</p>
      <p>The Parlor and Google Analytics measure readership separately. Google Ads measurement helps us understand how ad campaigns perform. Google may receive cookieless measurement signals when its cookies are off. <a href="/privacy">Privacy policy</a></p>
    </div>
    <div class="parlor-cookie-settings" id="parlor-cookie-manage" hidden>
      <h3 tabindex="-1">Manage preferences</h3>
      <div class="parlor-cookie-category">
        <div><strong>Essential</strong><p>Sign-in, shopping, and your cookie choice.</p></div>
        <span class="status">Always on</span>
      </div>
      <label class="parlor-cookie-category">
        <div><strong>The Parlor’s audience measurement</strong><p>Helps us count visits and understand how readers use the site.</p></div>
        <input type="checkbox" role="switch" data-category="audience" aria-label="The Parlor’s audience measurement">
      </label>
      <label class="parlor-cookie-category">
        <div><strong>Google Analytics</strong><p>Allows Google Analytics cookies to measure site usage.</p></div>
        <input type="checkbox" role="switch" data-category="google" aria-label="Google Analytics">
      </label>
      <label class="parlor-cookie-category">
        <div><strong>Google Ads measurement</strong><p>Allows Google to link activity on The Parlor to ads you clicked.</p></div>
        <input type="checkbox" role="switch" data-category="ads" aria-label="Google Ads measurement">
      </label>
      <p class="parlor-cookie-signal" hidden>Your browser’s privacy signal keeps optional measurement off.</p>
      <button type="button" data-action="save">Save preferences</button>
    </div>
  `
  document.body.append(box)
  function show(view) {
    if (adminPage()) return
    box.hidden = false
    for (const section of ['information', 'manage']) {
      const expanded = view === section
      box.querySelector('#parlor-cookie-' + section).hidden = !expanded
      box.querySelector('[data-action="' + section + '"]').setAttribute('aria-expanded', expanded)
    }
    const blocked = privacy()
    for (const input of box.querySelectorAll('[data-category]')) {
      input.checked = allowed(input.dataset.category)
      input.disabled = blocked
    }
    box.querySelector('[data-action="accept"]').disabled = blocked
    box.querySelector('.parlor-cookie-signal').hidden = !blocked
    if (view === 'manage') box.querySelector('h3').focus()
  }
  function save(audience, google, ads) {
    const previousAudience = allowed('audience')
    const previousGoogle = allowed('google')
    const previousAds = allowed('ads')
    const blocked = privacy()
    try {
      localStorage.setItem(KEY, JSON.stringify({
        version: 3, audience: audience && !blocked, google: google && !blocked, ads: ads && !blocked, savedAt: Date.now(),
      }))
    } catch {
      box.querySelector('p').textContent = 'Your browser could not save this choice. You can keep browsing.'
      return
    }
    const withdrewAudience = previousAudience && !allowed('audience')
    const withdrewGoogle = previousGoogle && !allowed('google')
    const withdrewAds = previousAds && !allowed('ads')
    box.hidden = true
    window.dispatchEvent(new Event('parlor-consent-change'))
    if (withdrewAudience) {
      for (const key of ['parlor_visitor_id', 'parlor_session_id']) {
        try { localStorage.removeItem(key) } catch {}
      }
      try { sessionStorage.removeItem('parlor_country') } catch {}
    }
    if (withdrewGoogle || withdrewAds) {
      const host = location.hostname.split('.')
      for (const part of document.cookie.split(';')) {
        const name = part.split('=')[0].trim()
        const googleCookie = withdrewGoogle && /^_ga(?:_|$)|^_gid$|^_gat/.test(name)
        const adsCookie = withdrewAds && /^_gcl(?:_|$)/.test(name)
        if (!googleCookie && !adsCookie) continue
        for (let i = 0; i < host.length - 1; i++) {
          document.cookie = name + '=; Max-Age=0; Path=/; Domain=.' + host.slice(i).join('.')
        }
        document.cookie = name + '=; Max-Age=0; Path=/'
      }
    }
    if (withdrewAudience || withdrewGoogle || withdrewAds) location.reload()
  }
  box.addEventListener('click', event => {
    const button = event.target.closest('button')
    const action = button?.dataset.action
    if (action === 'information' || action === 'manage') {
      const expanded = button.getAttribute('aria-expanded') === 'true'
      show(expanded ? undefined : action)
    }
    if (action === 'reject') save(false, false, false)
    if (action === 'accept') save(true, true, allowed("ads"))
    if (action === 'save') save(
      box.querySelector('[data-category="audience"]').checked,
      box.querySelector('[data-category="google"]').checked,
      box.querySelector('[data-category="ads"]').checked,
    )
  })
  window.addEventListener('storage',e=>{if(e.key===KEY){window.dispatchEvent(new Event('parlor-consent-change'));location.reload()}})
  document.addEventListener('click',e=>{if(e.target.closest('[data-cookie-preferences]'))show("manage")})
  function syncPage(){if(adminPage()){box.hidden=true}else if(regionReady&&consentRequired&&!read())show();else{box.hidden=true}}
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),4000)
  fetch('/api/geo',{cache:'no-store',signal:controller.signal}).then(response=>{if(!response.ok)throw new Error('Location unavailable');return response.json()}).then(data=>{consentRequired=data.consentRequired!==false}).catch(()=>{consentRequired=true}).finally(()=>{clearTimeout(timeout);regionReady=true;syncPage();window.dispatchEvent(new Event('parlor-consent-change'))})
  syncPage()
  window.dispatchEvent(new Event('parlor-consent-ready'))
})()
