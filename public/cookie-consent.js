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
.parlor-cookie-disclosure { border-bottom: 1px solid #e6c6d0; }
.parlor-cookie-disclosure:first-of-type { margin-top: 8px; }
.parlor-cookie-disclosure:last-of-type { border-bottom: 0; }
.parlor-cookie summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 44px;
  padding: 0 4px;
  color: #7a263a;
  font-size: 14px;
  font-weight: 600;
  list-style: none;
  cursor: pointer;
}
.parlor-cookie summary::-webkit-details-marker { display: none; }
.parlor-cookie-chevron {
  width: 7px;
  height: 7px;
  margin-right: 4px;
  border-right: 2px solid currentColor;
  border-bottom: 2px solid currentColor;
  transform: translateY(-2px) rotate(45deg);
}
.parlor-cookie-disclosure[open] .parlor-cookie-chevron { transform: translateY(2px) rotate(225deg); }
.parlor-cookie :is(button, a, summary):focus-visible { outline: 2px solid #7a263a; outline-offset: 2px; }
.parlor-cookie-settings { padding-bottom: 8px; }
.parlor-cookie-settings p { font-size: 13px; }
.parlor-cookie-settings p + p { margin-top: 6px; }
.parlor-cookie-category { display: flex; justify-content: space-between; gap: 12px; align-items: center; padding: 8px 0; border-top: 1px solid #e6c6d0; }
.parlor-cookie-category strong { display: block; font-size: 14px; }
.parlor-cookie-switch {
  position: relative;
  display: inline-flex;
  flex: 0 0 40px;
  align-items: center;
  min-height: 32px;
}
.parlor-cookie-switch input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}
.parlor-cookie-switch-track {
  box-sizing: border-box;
  width: 100%;
  height: 22px;
  padding: 2px;
  border: 1px solid #715b55;
  border-radius: 999px;
  background: #fff5f7;
  pointer-events: none;
}
.parlor-cookie-switch-track::before {
  content: '';
  display: block;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #715b55;
}
.parlor-cookie-switch input:checked + .parlor-cookie-switch-track { background: #7a263a; border-color: #7a263a; }
.parlor-cookie-switch input:checked + .parlor-cookie-switch-track::before { transform: translateX(18px); background: #fff; }
.parlor-cookie-switch input:focus-visible + .parlor-cookie-switch-track { outline: 2px solid #7a263a; outline-offset: 2px; }
.parlor-cookie-switch input:disabled { cursor: default; }
.parlor-cookie-switch input:disabled + .parlor-cookie-switch-track { opacity: .55; }
.parlor-cookie button[data-action="save"] { margin-top: 6px; background: #111; border-color: #111; color: #fff; font-weight: 600; }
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
    </div>
    <details class="parlor-cookie-disclosure" id="parlor-cookie-information">
      <summary>More information <span class="parlor-cookie-chevron" aria-hidden="true"></span></summary>
      <div class="parlor-cookie-settings">
        <p>Essential cookies and storage support sign-in, shopping, and remembering your cookie choice.</p>
        <p>The Parlor and Google Analytics measure readership separately. Google Ads measurement helps us understand how ad campaigns perform. Google may receive cookieless measurement signals when its cookies are off.</p>
        <p>To find out more about how your data is stored and used across the site, check out our <a href="/privacy">privacy policy</a>.</p>
      </div>
    </details>
    <details class="parlor-cookie-disclosure" id="parlor-cookie-manage">
      <summary>Manage preferences <span class="parlor-cookie-chevron" aria-hidden="true"></span></summary>
      <div class="parlor-cookie-settings">
        <div class="parlor-cookie-category">
          <div><strong>Essential</strong><p>Sign-in, shopping, and your cookie choice.</p></div>
          <span class="status">Always on</span>
        </div>
        <label class="parlor-cookie-category">
          <div><strong>The Parlor’s audience measurement</strong><p>Helps us count visits and understand how readers use the site.</p></div>
          <span class="parlor-cookie-switch">
            <input type="checkbox" role="switch" data-category="audience" aria-label="The Parlor’s audience measurement">
            <span class="parlor-cookie-switch-track" aria-hidden="true"></span>
          </span>
        </label>
        <label class="parlor-cookie-category">
          <div><strong>Google Analytics</strong><p>Allows Google Analytics cookies to measure site usage.</p></div>
          <span class="parlor-cookie-switch">
            <input type="checkbox" role="switch" data-category="google" aria-label="Google Analytics">
            <span class="parlor-cookie-switch-track" aria-hidden="true"></span>
          </span>
        </label>
        <label class="parlor-cookie-category">
          <div><strong>Google Ads measurement</strong><p>Allows Google to link activity on The Parlor to ads you clicked.</p></div>
          <span class="parlor-cookie-switch">
            <input type="checkbox" role="switch" data-category="ads" aria-label="Google Ads measurement">
            <span class="parlor-cookie-switch-track" aria-hidden="true"></span>
          </span>
        </label>
        <p class="parlor-cookie-signal" hidden>Your browser’s privacy signal keeps optional measurement off.</p>
        <button type="button" data-action="save">Save preferences</button>
      </div>
    </details>
  `
  document.body.append(box)
  function show(view) {
    if (adminPage()) return
    box.hidden = false
    for (const section of ['information', 'manage']) {
      box.querySelector('#parlor-cookie-' + section).open = view === section
    }
    const blocked = privacy()
    for (const input of box.querySelectorAll('[data-category]')) {
      input.checked = allowed(input.dataset.category)
      input.disabled = blocked
    }
    box.querySelector('[data-action="accept"]').disabled = blocked
    box.querySelector('.parlor-cookie-signal').hidden = !blocked
    if (view === 'manage') box.querySelector('#parlor-cookie-manage summary').focus()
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
