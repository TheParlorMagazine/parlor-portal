'use client'

import { useEffect, useRef } from 'react'
import { autoSizeIframe } from '../../lib/iframeAutoHeight'

export default function ArticleEmbed({ html, style }) {
  const root = useRef(null)
  const fullDocument = /^\s*(<!doctype|<html)/i.test(html)
  useEffect(() => {
    const cleanups = new Map()
    const sync = () => {
      const frames = new Set(root.current?.querySelectorAll('iframe') || [])
      for (const [frame, cleanup] of cleanups) if (!frames.has(frame)) { cleanup(); cleanups.delete(frame) }
      for (const frame of frames) if (!cleanups.has(frame)) cleanups.set(frame, autoSizeIframe(frame))
    }
    const observer = new MutationObserver(sync)
    observer.observe(root.current, { childList: true, subtree: true })
    sync()
    return () => { observer.disconnect(); for (const cleanup of cleanups.values()) cleanup() }
  }, [html])
  return fullDocument ? <div ref={root} style={style}>
    <iframe title="Article interactive embed" srcDoc={html} sandbox="allow-scripts allow-same-origin allow-forms allow-popups" style={{ width: '100%', height: 500, border: 'none', display: 'block' }} />
  </div> : <div ref={root} style={style} dangerouslySetInnerHTML={{ __html: html }} />
}
