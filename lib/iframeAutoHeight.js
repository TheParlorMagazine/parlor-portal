// Bind only to the frame itself: unrelated windows cannot resize an article.
export function autoSizeIframe(frame) {
  let observer, mutations, document, scheduled, disposed = false
  const view = frame.ownerDocument.defaultView
  const resize = height => {
    if (typeof height !== 'number' || !Number.isFinite(height) || height < 1 || height > 100000) return
    const px = `${Math.ceil(height)}px`
    if (frame.style.height !== px) frame.style.height = px
    frame.setAttribute('scrolling', 'no')
  }
  const measure = () => {
    scheduled = null
    if (disposed || !document?.body) return
    const body = document.body
    const style = view.getComputedStyle(body)
    // Body geometry can shrink again; documentElement.scrollHeight is at least
    // the old iframe viewport height and would prevent shrinking.
    const height = Math.max(body.getBoundingClientRect().height, body.scrollHeight) + (parseFloat(style.marginTop) || 0) + (parseFloat(style.marginBottom) || 0)
    resize(height)
  }
  const schedule = () => { if (!scheduled && !disposed) scheduled = view.requestAnimationFrame(measure) }
  const detach = () => {
    observer?.disconnect(); mutations?.disconnect()
    document?.removeEventListener('load', schedule, true)
    document?.fonts?.removeEventListener('loadingdone', schedule)
    document = null
  }
  const loaded = () => {
    detach()
    // The child can finish before React hydrates and miss our listener. Ask
    // for a fresh measurement both on attachment and after every navigation.
    frame.contentWindow?.postMessage({ type: 'parlor-request-height' }, '*')
    try {
      document = frame.contentDocument
      if (!document?.body) return
      if (frame.getAttribute('src') && document.URL === 'about:blank') { document = null; return }
      observer = new view.ResizeObserver(schedule)
      observer.observe(document.body)
      mutations = new view.MutationObserver(schedule)
      mutations.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true })
      document.addEventListener('load', schedule, true)
      document.fonts?.addEventListener('loadingdone', schedule)
      schedule()
    } catch { document = null } // Cross-origin providers use postMessage below.
  }
  const message = event => {
    if (event.source !== frame.contentWindow) return
    let data = event.data
    if (typeof data === 'string') { try { data = JSON.parse(data) } catch { return } }
    if (!data || typeof data !== 'object') return
    if (!['resize', 'iframe-resize', 'embed-height', 'setHeight'].includes(data.type)) return
    const height = typeof data.height === 'string' && /^\d+(\.\d+)?$/.test(data.height) ? Number(data.height) : data.height
    resize(height)
  }
  frame.addEventListener('load', loaded)
  view.addEventListener('resize', schedule)
  view.addEventListener('message', message)
  loaded()
  return () => {
    disposed = true; detach()
    if (scheduled) view.cancelAnimationFrame(scheduled)
    frame.removeEventListener('load', loaded)
    view.removeEventListener('resize', schedule)
    view.removeEventListener('message', message)
  }
}
