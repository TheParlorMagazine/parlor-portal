'use client'

import PostEditor from './PostEditor'
import formatting from './postFormatting.module.css'
import { firstPostLink, postLink, sanitizePostHtml } from '../../../lib/postFormatting'
import CommentingControls from './CommentingControls'
import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { createClient } from '../../../lib/supabase'
import { prepareImageUpload, isDuplicateUpload } from '../../../lib/uploadImage'
import { toEmbedUrl } from '../../../lib/videoEmbed'
import { usePortal } from './PortalShell'
import { confirmDialog, alertDialog } from '../../../lib/confirmDialog'

function VideoEmbed({ src }) {
  if (!src) return null
  return (
    <div style={{ marginTop: 10, position: 'relative', paddingBottom: '56.25%', height: 0, borderRadius: 10, overflow: 'hidden', background: '#000' }}>
      <iframe src={src} title="Video" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen
        style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', border: 0 }} />
    </div>
  )
}

const SERIF = "'thermal-variable', Georgia, serif"
const URL_RE = /(https?:\/\/[^\s]+)/i

function timeAgo(iso) {
  const d = new Date(iso); const s = Math.floor((Date.now() - d.getTime()) / 1000)
  if (s < 60) return 'just now'
  const m = Math.floor(s / 60); if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60); if (h < 24) return `${h}h ago`
  const days = Math.floor(h / 24); if (days < 7) return `${days}d ago`
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

function Avatar({ name, src, size = 40 }) {
  if (src) return <img src={src} alt="" style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
  return <div style={{ width: size, height: size, borderRadius: '50%', flexShrink: 0, background: 'var(--pink)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: SERIF, fontSize: size * 0.42, color: '#000' }}>{(name || 'M')[0].toUpperCase()}</div>
}

const linkBtn = { background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontFamily: SERIF, fontSize: 12.5, color: 'var(--muted)' }

// A composer for a single comment.
function CommentComposer({ me, onSubmit, busy }) {
  const [text, setText] = useState('')
  const send = () => { const t = text.trim(); if (!t || busy) return; onSubmit(t); setText('') }
  return (
    <div style={{ display: 'flex', gap: 9, marginTop: 12 }}>
      <Avatar name={me.full_name} src={me.avatar_url} size={30} />
      <div style={{ flex: 1, display: 'flex', gap: 8 }}>
        <input value={text} onChange={e => setText(e.target.value)} placeholder="Add a comment…"
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
          style={{ flex: 1, padding: '8px 13px', border: '1px solid var(--border)', borderRadius: 18, fontFamily: SERIF, fontSize: 13.5, outline: 'none' }} />
        <button disabled={!text.trim() || busy} onClick={send}
          style={{ background: text.trim() ? '#0a0a0a' : '#ccc', color: '#fff', border: 'none', borderRadius: 18, padding: '0 15px', fontFamily: SERIF, fontSize: 13, cursor: text.trim() ? 'pointer' : 'default' }}>Post</button>
      </div>
    </div>
  )
}

// The comment thread under a post; loads lazily when first opened.
function PostComments({ postId, currentUserId, me, auth, onCountChange, readOnly = false }) {
  const [comments, setComments] = useState([])
  const [commentError, setCommentError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let live = true
    ;(async () => {
      setLoading(true)
      try { const res = await fetch(`/api/portal/posts/${postId}/comments`, { headers: await auth() }); const d = await res.json(); if (live) setComments(d.comments || []) } catch {} finally { if (live) setLoading(false) }
    })()
    return () => { live = false }
  }, [postId, auth])

  async function add(body) {
    setCommentError('')
    setBusy(true)
    try {
      const res = await fetch(`/api/portal/posts/${postId}/comments`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(await auth()) }, body: JSON.stringify({ body }) })
      const d = await res.json()
      if (!res.ok) { setCommentError(d.error || 'Could not post the comment.'); return }
      setComments(c => [...c, d.comment])
      onCountChange?.(1)
    } catch {
      setCommentError('Could not post the comment.')
    } finally { setBusy(false) }
  }
  async function del(cid) {
    if (!(await confirmDialog('Delete this comment?'))) return
    const res = await fetch(`/api/portal/posts/${postId}/comments`, { method: 'DELETE', headers: { 'Content-Type': 'application/json', ...(await auth()) }, body: JSON.stringify({ comment_id: cid }) })
    if (res.ok) { setComments(c => c.filter(x => x.id !== cid)); onCountChange?.(-1) }
  }
  return (
    <div style={{ marginTop: 12, borderTop: '1px solid var(--border)', paddingTop: 12 }}>
      {loading ? <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>Loading…</div> : comments.map(c => (
        <div key={c.id} style={{ display: 'flex', gap: 9, marginBottom: 10 }}>
          <Avatar name={c.author_name} src={c.author_avatar} size={30} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ background: 'var(--cream)', border: '1px solid var(--border)', borderRadius: 12, padding: '8px 12px' }}>
              <span style={{ fontFamily: SERIF, fontSize: 13.5, fontWeight: 600, color: 'var(--ink)' }}>{c.author_name}</span>
              {c.author_headline && <span style={{ fontSize: 11.5, color: 'var(--muted)' }}> · {c.author_headline}</span>}
              <div style={{ fontFamily: SERIF, fontSize: 14, color: '#222', marginTop: 2, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{c.body}</div>
            </div>
            <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 3, marginLeft: 4, display: 'flex', gap: 10 }}>
              <span>{timeAgo(c.created_at)}</span>
              {c.member_id === currentUserId && <button onClick={() => del(c.id)} style={{ ...linkBtn, fontSize: 11 }}>Delete</button>}
            </div>
          </div>
        </div>
      ))}
      {commentError && <p role="alert">{commentError}</p>}
      <CommentingControls kind="post" id={postId}>{closed => !readOnly && !closed && (
        <CommentComposer me={me} onSubmit={add} busy={busy} />
      )}</CommentingControls>
    </div>
  )
}

// A single post card: author, body, media, and a comment thread.
function PostCard({ p, currentUserId, me, auth, onRemove, onReport, onEdit, commentsClosed }) {
  const [showComments, setShowComments] = useState(false)
  const [count, setCount] = useState(p.comment_count || 0)
  return (
    <div id={`post-${p.id}`} style={{ border: '1px solid var(--border)', borderRadius: 12, background: '#fff', padding: 16 }}>
      <div style={{ display: 'flex', gap: 12 }}>
        <Avatar name={p.author_name} src={p.author_avatar} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
            <div>
              <span style={{ fontFamily: SERIF, fontSize: 14.5, fontWeight: 600, color: 'var(--ink)' }}>{p.author_name}</span>
              {p.author_headline && <span style={{ fontSize: 12.5, color: 'var(--muted)' }}> · {p.author_headline}</span>}
              <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 1 }}>{timeAgo(p.created_at)}{p.edited_at && ' · Edited'}</div>
            </div>
            {p.member_id === currentUserId
              ? <div style={{ display: 'flex', gap: 12 }}>
                  {onEdit && <button style={linkBtn} onClick={() => onEdit(p)}>Edit</button>}
                  <button style={linkBtn} onClick={() => onRemove(p.id)}>Delete</button>
                </div>
              : <button style={linkBtn} onClick={() => onReport(p.id)}>Report</button>}
          </div>
          {p.body_html ? (
            <div className={formatting.formatted} style={{ fontFamily: SERIF, fontSize: 15, lineHeight: 1.6, color: '#222', marginTop: 6 }} dangerouslySetInnerHTML={{ __html: sanitizePostHtml(p.body_html) }} />
          ) : p.body && <div style={{ fontFamily: SERIF, fontSize: 15, lineHeight: 1.6, color: '#222', marginTop: 6, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{p.body}</div>}
          {p.image_url && <img src={p.image_url} alt="" style={{ marginTop: 10, maxWidth: '100%', borderRadius: 10, display: 'block' }} />}
          {p.video_url && <VideoEmbed src={p.video_url} />}
          <LinkCard link={p.link} />
          <div style={{ marginTop: 10, borderTop: '1px solid var(--border)', paddingTop: 8 }}>
            <button onClick={() => setShowComments(s => !s)} style={{ ...linkBtn, display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: showComments ? 'var(--ink)' : 'var(--muted)' }}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M2 3.5A1.5 1.5 0 013.5 2h9A1.5 1.5 0 0114 3.5v6A1.5 1.5 0 0112.5 11H6l-3 3v-3H3.5A1.5 1.5 0 012 9.5v-6z" stroke="currentColor" strokeWidth="1.3"/></svg>
              {count > 0 ? `${count} comment${count === 1 ? '' : 's'}` : 'Comment'}
            </button>
          </div>
          {showComments && <PostComments readOnly={commentsClosed} postId={p.id} currentUserId={currentUserId} me={me} auth={auth} onCountChange={d => setCount(c => Math.max(0, c + d))} />}
        </div>
      </div>
    </div>
  )
}

function LinkCard({ link }) {
  if (!link) return null
  return (
    <a href={link.url} target="_blank" rel="noopener noreferrer" style={{ display: 'block', marginTop: 10, border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden', textDecoration: 'none' }}>
      {link.image && <img src={link.image} alt="" style={{ width: '100%', maxHeight: 200, objectFit: 'cover', display: 'block' }} />}
      <div style={{ padding: '10px 12px' }}>
        <div style={{ fontFamily: SERIF, fontSize: 14, color: 'var(--ink)', fontWeight: 500, lineHeight: 1.3 }}>{link.title || link.url}</div>
        {link.description && <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 3, lineHeight: 1.4, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{link.description}</div>}
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 5, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{(() => { try { return new URL(link.url).hostname.replace(/^www\./, '') } catch { return link.url } })()}</div>
      </div>
    </a>
  )
}

export default function PostsWall({ memberId, currentUserId, forumId, postingClosed = false, commentsClosed = false }) {
  const supabase = useMemo(() => createClient(), [])
  const ctx = usePortal()
  const me = ctx?.member || {}
  // In a forum, anyone viewing (a member) can post. On a profile wall, only the
  // owner can.
  const canPost = forumId ? !postingClosed : memberId === currentUserId
  const [posts, setPosts] = useState([])
  const [loadError, setLoadError] = useState(false)
  const [loading, setLoading] = useState(true)
  const [composing, setComposing] = useState(false)
  const [text, setText] = useState('')
  const [html, setHtml] = useState('')
  const [editing, setEditing] = useState(null)
  const [preview, setPreview] = useState(null)
  const [thumbnail, setThumbnail] = useState(null)
  const [composerError, setComposerError] = useState('')
  const [image, setImage] = useState('')
  const [videoInput, setVideoInput] = useState('')
  const [showVideo, setShowVideo] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [busy, setBusy] = useState(false)
  const videoEmbed = toEmbedUrl(videoInput)
  const link = videoInput ? '' : firstPostLink(html) || postLink(text.match(URL_RE)?.[1]) ||
    (!editing?.body && !editing?.body_html ? postLink(editing?.link?.url) : '')
  const canSubmit = Boolean(text.trim() || html.includes('<img ') || image || videoEmbed || link)
  const customImage = thumbnail?.url === link ? thumbnail.image : null
  const existingPreview = editing?.link?.url === link ? editing.link : null
  const currentPreview = (preview?.url === link ? preview : existingPreview) || { url: link }
  const composerRef = useRef(null)
  const thumbnailRef = useRef(null)
  const uploadPending = useRef(false)
  const fileRef = useRef(null)
  const dedupeRef = useRef(null)

  const auth = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession()
    return session ? { Authorization: `Bearer ${session.access_token}` } : {}
  }, [supabase])

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(false)
    try {
      const qs = forumId ? `forum_id=${forumId}` : `member_id=${memberId}`
      const res = await fetch(`/api/portal/posts?${qs}`, { headers: await auth() })
      if (!res.ok) throw new Error('Could not load posts')
      const d = await res.json(); setPosts(d.posts || [])
    } catch { setLoadError(true) } finally { setLoading(false) }
  }, [memberId, forumId, auth])
  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (!composing || !link || existingPreview) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/portal/posts?preview=${encodeURIComponent(link)}`, {
          headers: await auth(), signal: controller.signal,
        })
        if (res.ok) {
          const data = await res.json()
          if (!controller.signal.aborted) setPreview(data.preview)
        }
      } catch {}
    }, 500)
    return () => { clearTimeout(timer); controller.abort() }
  }, [auth, composing, existingPreview, link])

  async function uploadImages(files, onUploaded) {
    if (uploadPending.current || busy) return
    uploadPending.current = true
    setUploading(true)
    setComposerError('')
    const urls = []
    try {
      for (const file of files) {
        if (!file.type.startsWith('image/') || isDuplicateUpload(dedupeRef, file)) continue
        const { file: up, ext, contentType } = await prepareImageUpload(file, { maxDim: 1400 })
        const path = `posts/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
        const { error } = await supabase.storage.from('Media').upload(path, up, { cacheControl: '31536000', contentType })
        if (error) throw error
        const { data: { publicUrl } } = supabase.storage.from('Media').getPublicUrl(path)
        urls.push(publicUrl)
      }
    } catch { setComposerError('An image could not be uploaded. Try again.') }
    finally {
      if (urls.length) onUploaded(urls)
      uploadPending.current = false
      setUploading(false)
    }
  }

  function resetComposer() {
    setText(''); setHtml(''); setImage(''); setVideoInput(''); setShowVideo(false)
    setEditing(null); setPreview(null); setThumbnail(null); setComposerError(''); setComposing(false)
    dedupeRef.current = null
  }

  function editPost(post) {
    resetComposer()
    setEditing(post)
    setText(post.body || '')
    setHtml(post.body_html || '')
    setImage(post.image_url || '')
    setVideoInput(post.video_url || '')
    setShowVideo(Boolean(post.video_url))
    setComposing(true)
    composerRef.current?.scrollIntoView({ block: 'center' })
  }

  async function submit() {
    if (busy || uploadPending.current || !canSubmit) return
    setBusy(true)
    setComposerError('')
    try {
      const res = await fetch('/api/portal/posts', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(await auth()) }, body: JSON.stringify({
        edit_id: editing?.id, body: text.trim(), body_html: html || null,
        image_url: image || null, video_url: videoInput || null, link_url: link || null,
        link_image: customImage, forum_id: forumId || null,
      }) })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not save your post.')
      setPosts(posts => editing
        ? posts.map(post => post.id === editing.id ? { ...data.post, comment_count: post.comment_count } : post)
        : [data.post, ...posts])
      resetComposer()
      if (editing) document.getElementById(`post-${editing.id}`)?.scrollIntoView({ block: 'nearest' })
    } catch (error) { setComposerError(error.message || 'Could not save your post.') }
    finally { setBusy(false) }
  }

  async function remove(id) {
    if (!(await confirmDialog('Delete this post?'))) return
    const res = await fetch('/api/portal/posts', { method: 'DELETE', headers: { 'Content-Type': 'application/json', ...(await auth()) }, body: JSON.stringify({ id }) })
    if (res.ok) setPosts(p => p.filter(x => x.id !== id))
  }
  async function report(id) {
    if (!(await confirmDialog('Report this post to moderators?'))) return
    await fetch('/api/portal/posts', { method: 'PATCH', headers: { 'Content-Type': 'application/json', ...(await auth()) }, body: JSON.stringify({ id, action: 'report' }) })
    alertDialog('Thanks — a moderator will take a look.')
  }

  return (
    <div style={{ marginTop: 22 }}>
      {canPost && (
        <div ref={composerRef} style={{ border: '1px solid var(--border)', borderRadius: 12, background: '#fff', padding: 16, marginBottom: 18 }}>
          {!composing ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Avatar name={me.full_name} src={me.avatar_url} size={44} />
                <button data-tour="start-post" onClick={() => setComposing(true)} style={{ flex: 1, textAlign: 'left', background: 'none', border: '1px solid var(--border)', borderRadius: 24, padding: '13px 18px', fontFamily: SERIF, fontSize: 15, color: 'var(--muted)', cursor: 'pointer' }}>Start a post</button>
              </div>
              <div style={{ display: 'flex', gap: 6, marginTop: 12 }}>
                <button onClick={() => { setComposing(true); setTimeout(() => fileRef.current?.click(), 0) }} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, background: 'none', border: 'none', borderRadius: 8, padding: '8px 10px', fontFamily: SERIF, fontSize: 13.5, color: '#4a6fd4', cursor: 'pointer' }}>
                  <svg width="18" height="18" viewBox="0 0 16 16" fill="none"><rect x="2" y="3" width="12" height="10" rx="1.5" stroke="currentColor" strokeWidth="1.4"/><circle cx="5.5" cy="6.5" r="1" fill="currentColor"/><path d="M3 11l3-3 2.5 2.5L11 7l2 2" stroke="currentColor" strokeWidth="1.4"/></svg>
                  Photo
                </button>
                <button onClick={() => { setComposing(true); setShowVideo(true) }} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, background: 'none', border: 'none', borderRadius: 8, padding: '8px 10px', fontFamily: SERIF, fontSize: 13.5, color: '#2d8f5a', cursor: 'pointer' }}>
                  <svg width="18" height="18" viewBox="0 0 16 16" fill="none"><rect x="2" y="4" width="9" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.4"/><path d="M11 7l3-1.5v5L11 9" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round"/></svg>
                  Video
                </button>
                {!forumId && (
                  <a href="/portal/write" style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7, background: 'none', borderRadius: 8, padding: '8px 10px', fontFamily: SERIF, fontSize: 13.5, color: '#c47000', textDecoration: 'none' }}>
                    <svg width="18" height="18" viewBox="0 0 16 16" fill="none"><path d="M3 2h7l3 3v9a1 1 0 01-1 1H3a1 1 0 01-1-1V3a1 1 0 011-1z" stroke="currentColor" strokeWidth="1.4"/><path d="M5 8h6M5 11h6M5 5h3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg>
                    Write article
                  </a>
                )}
              </div>
            </>
          ) : (
            <>
              <div style={{ display: 'flex', gap: 12 }}>
                <Avatar name={me.full_name} src={me.avatar_url} size={44} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: SERIF, fontSize: 15, fontWeight: 600, color: 'var(--ink)' }}>{me.full_name || 'You'}</div>
                  <PostEditor key={editing?.id || 'new'} initialPost={editing} onImages={uploadImages} onChange={(text, html) => { setText(text); setHtml(html) }} />
                </div>
              </div>
              {link && (
                <div>
                  <LinkCard link={{ ...currentPreview, image: customImage || currentPreview.image }} />
                  <button type="button" disabled={uploading || busy} onClick={() => thumbnailRef.current?.click()} style={{ ...linkBtn, marginTop: 8 }}>
                    {customImage || currentPreview.image ? 'Replace thumbnail' : 'Add thumbnail'}
                  </button>
                  {customImage && <button type="button" disabled={uploading || busy} style={{ ...linkBtn, marginLeft: 12 }} onClick={() => setThumbnail(null)}>Use original thumbnail</button>}
                  <input ref={thumbnailRef} type="file" accept="image/*" hidden onChange={event => {
                    const file = event.target.files?.[0]
                    if (file) uploadImages([file], ([image]) => setThumbnail({ url: link, image }))
                    event.target.value = ''
                  }} />
                </div>
              )}
              {composerError && <p role="alert">{composerError}</p>}
              {image && (
                <div style={{ position: 'relative', marginTop: 8, display: 'inline-block' }}>
                  <img src={image} alt="" style={{ maxHeight: 220, maxWidth: '100%', borderRadius: 8, display: 'block' }} />
                  <button onClick={() => setImage('')} style={{ position: 'absolute', top: 6, right: 6, background: 'rgba(0,0,0,0.6)', color: '#fff', border: 'none', borderRadius: '50%', width: 24, height: 24, cursor: 'pointer' }}>×</button>
                </div>
              )}
              {showVideo && (
                <div style={{ marginTop: 10, border: '1px solid var(--border)', borderRadius: 10, padding: 12, background: 'var(--cream)' }}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <input value={videoInput} onChange={e => setVideoInput(e.target.value)} placeholder="Paste a YouTube or Vimeo link…"
                      style={{ flex: 1, padding: '9px 12px', border: '1px solid var(--border)', borderRadius: 8, fontFamily: SERIF, fontSize: 14, outline: 'none' }} />
                    <button onClick={() => { setShowVideo(false); setVideoInput('') }} style={{ ...linkBtn }}>Remove</button>
                  </div>
                  {videoInput && !videoEmbed && <div style={{ fontSize: 12, color: '#c04040', marginTop: 6 }}>Only YouTube and Vimeo links can be embedded.</div>}
                  {videoEmbed && <VideoEmbed src={videoEmbed} />}
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, borderTop: '1px solid var(--border)', paddingTop: 12 }}>
                <div style={{ display: 'flex', gap: 16 }}>
                  <button onClick={() => fileRef.current?.click()} disabled={uploading} style={{ ...linkBtn, display: 'flex', alignItems: 'center', gap: 6, color: '#4a6fd4', fontSize: 13.5 }}>
                    <svg width="18" height="18" viewBox="0 0 16 16" fill="none"><rect x="2" y="3" width="12" height="10" rx="1.5" stroke="currentColor" strokeWidth="1.4"/><circle cx="5.5" cy="6.5" r="1" fill="currentColor"/><path d="M3 11l3-3 2.5 2.5L11 7l2 2" stroke="currentColor" strokeWidth="1.4"/></svg>
                    {uploading ? 'Uploading…' : 'Photo'}
                  </button>
                  <button onClick={() => setShowVideo(v => !v)} style={{ ...linkBtn, display: 'flex', alignItems: 'center', gap: 6, color: '#2d8f5a', fontSize: 13.5 }}>
                    <svg width="18" height="18" viewBox="0 0 16 16" fill="none"><rect x="2" y="4" width="9" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.4"/><path d="M11 7l3-1.5v5L11 9" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round"/></svg>
                    Video
                  </button>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                  <button onClick={resetComposer} disabled={uploading || busy} style={linkBtn}>Cancel</button>
                  <button onClick={submit} disabled={busy || uploading || !canSubmit} style={{ background: canSubmit ? '#0a0a0a' : '#ccc', color: '#fff', border: 'none', borderRadius: 20, padding: '8px 22px', fontFamily: SERIF, fontSize: 14, fontWeight: 500, cursor: canSubmit ? 'pointer' : 'default' }}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Post'}</button>
                </div>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 8 }}>Drop images into the editor or paste a link to preview it.</div>
            </>
          )}
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; if (f) uploadImages([f], ([url]) => setImage(url)); e.target.value = '' }} />
        </div>
      )}

      {loading ? (
        <p style={{ color: 'var(--muted)', fontSize: 14 }}>Loading…</p>
      ) : loadError ? (
        <p role="alert">Posts couldn’t load. <button type="button" onClick={load}>Try again</button></p>
      ) : posts.length === 0 ? (
        <div style={{ border: '1px solid var(--border)', borderRadius: 12, background: 'var(--cream)', padding: 28, textAlign: 'center', color: 'var(--muted)', fontSize: 13.5 }}>
          {canPost ? `No posts yet — be the first to share something with ${forumId ? 'the room' : 'the community'}.` : 'No posts yet.'}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {posts.map(p => (
            <PostCard commentsClosed={commentsClosed} key={p.id} p={p} currentUserId={currentUserId} me={me} auth={auth} onRemove={remove} onReport={report} onEdit={canPost && !busy && !uploading ? editPost : null} />
          ))}
        </div>
      )}
    </div>
  )
}
