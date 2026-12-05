'use client'

import { EASTERN_TIME_ZONE, easternDateTime } from '../../../../lib/easternTime'

import { useState, useEffect, useLayoutEffect, useRef, useCallback, forwardRef } from 'react'
import { createPortal } from 'react-dom'
import { createClient } from '../../../../lib/supabase'
import { prepareImageUpload, isDuplicateUpload } from '../../../../lib/uploadImage'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import dynamic from 'next/dynamic'
import CardImagePositionPicker from './CardImagePositionPicker'
import { cardImagePosition } from '../../../../lib/articleCardImage'
import MediaLibraryModal from './MediaLibraryModal'
import { hasDisclaimerBlock, withDisclaimer } from '../../../../lib/memberPosts'
import { REPUBLICATION_DEFAULTS, republicationPayload, republicationError, republicationAuthors, republicationAuthorNames } from '../../../../lib/articleRepublication'
import { confirmDialog } from '../../../../lib/confirmDialog'

const RichTextEditor = dynamic(() => import('./RichTextEditor'), {
  ssr: false,
  loading: () => (
    <div style={{
      border: '1px solid #e8e8e8', borderRadius: '10px',
      minHeight: '300px', display: 'flex', alignItems: 'center',
      justifyContent: 'center', color: '#bbb', fontSize: '13px',
      fontStyle: 'italic', background: '#fff',
    }}>
      Loading editor…
    </div>
  ),
})

const VERTICALS = [
  'Society & Culture',
  'World & Politics',
  'Work & Wealth',
  'Perspectives & Identity',
]

const ARTICLE_CATEGORIES = [
  'Reported',
  'Essay',
  'Op-Ed',
  'Interview',
  'Investigation',
  'Review',
  'Profile',
  'Community',
]

function slugify(str) {
  return str.toLowerCase()
    .replace(/['']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

function getTextStats(html = '') {
  const text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  const words = text ? text.split(' ').filter(Boolean).length : 0
  const chars = text.length
  const mins = Math.max(1, Math.ceil(words / 200))
  return { words, chars, mins }
}

function relativeTime(date) {
  if (!date) return null
  const sec = Math.floor((Date.now() - date.getTime()) / 1000)
  if (sec < 10) return 'Saved just now'
  if (sec < 60) return `Saved ${sec}s ago`
  const min = Math.floor(sec / 60)
  if (min < 60) return `Saved ${min}m ago`
  return 'Saved'
}

function initForm(data) {
  if (!data) return {
    ...REPUBLICATION_DEFAULTS,
    title: '', slug: '', subtitle: '', excerpt: '',
    cover_image_url: '',
    author_id: null,
    author_name: '', author_photo_url: '', author_profile_url: '', author_bio: '',
    vertical: '', article_category: '', theme: '', tags: '',
    in_library: true, editor_note: '', discussion_prompt: '',
    issue_id: null,
    section_id: null,
    body: '',
    audio_url: '', audio_title: '', audio_duration: '',
    video_url: '', video_type: '',
    transcript: '',
    featured: false, published: false,
    date_published: null,
    template: 'standard',
    paywall_type: 'free', paywall_price: '2.50',
    plan_access: ["Reader's Circle", 'Printing Press'],
    stripe_product_id: null, stripe_price_id: null,
    meta_title: '', meta_description: '',
    cover_image_alt: '', cover_image_caption: '',
    scheduled_at: null,
  }
  return {
    ...REPUBLICATION_DEFAULTS,
    ...data,
    _hasRepublicationFields: Object.keys(REPUBLICATION_DEFAULTS).every(key => Object.prototype.hasOwnProperty.call(data, key)),
    author_id: data.author_id || null,
    body: data.body || '',
    tags: Array.isArray(data.tags) ? data.tags.join(', ') : (data.tags || ''),
    vertical: data.category || '',
    article_category: data.article_category || '',
    theme: data.theme || '',
    in_library: !!data.in_library,
    editor_note: data.editor_note || '',
    discussion_prompt: data.discussion_prompt || '',
    issue_id: data.issue_id || null,
    section_id: data.section_id || null,
    template: data.template || 'standard',
    paywall_type: (data.paywall_type === 'members' || !data.paywall_type) ? 'free' : data.paywall_type,
    paywall_price: data.paywall_price != null ? String(data.paywall_price) : '2.50',
    plan_access: Array.isArray(data.plan_access) ? data.plan_access : ["Reader's Circle", 'Printing Press'],
    cover_image_alt: data.cover_image_alt || '',
    cover_image_caption: data.cover_image_caption || '',
    scheduled_at: data.scheduled_at || null,
    media_type: data.media_type || 'editorial',
    source_member_post_id: data.source_member_post_id || null,
    author_approved_at: data.author_approved_at || null,
    date_published: data.date_published
      ? new Date(data.date_published).toISOString().slice(0, 10)
      : null,
  }
}

function buildPayload(form, overrides = {}) {
  return {
    title: form.title || null,
    slug: form.slug || null,
    subtitle: form.subtitle || null,
    excerpt: form.excerpt || null,
    cover_image_url: form.cover_image_url || null,
    ...(form.card_image_position !== undefined ? { card_image_position: cardImagePosition(form.card_image_position) } : {}),
    author_id: form.author_id || null,
    author_name: form.author_name || null,
    author_photo_url: form.author_photo_url || null,
    author_profile_url: form.author_profile_url || null,
    author_bio: form.author_bio || null,
    ...republicationPayload(form),
    category: form.vertical || null,
    article_category: form.article_category || null,
    theme: form.theme || null,
    in_library: !!form.in_library,
    editor_note: form.editor_note || null,
    discussion_prompt: form.discussion_prompt || null,
    tags: form.tags ? form.tags.split(',').map(t => t.trim()).filter(Boolean) : [],
    issue_id: form.issue_id || null,
    section_id: form.section_id || null,
    body: form.body || null,
    audio_url: form.audio_url || null,
    audio_title: form.audio_title || null,
    audio_duration: form.audio_duration || null,
    video_url: form.video_url || null,
    video_type: form.video_type || null,
    transcript: form.transcript || null,
    featured: !!form.featured,
    published: !!form.published,
    template: form.template || 'standard',
    paywall_type: form.paywall_type || 'free',
    paywall_price: form.paywall_price ? parseFloat(form.paywall_price) : 2.50,
    plan_access: Array.isArray(form.plan_access) ? form.plan_access : [],
    stripe_product_id: form.stripe_product_id || null,
    stripe_price_id: form.stripe_price_id || null,
    meta_title: form.meta_title || null,
    meta_description: form.meta_description || null,
    cover_image_alt: form.cover_image_alt || null,
    cover_image_caption: form.cover_image_caption || null,
    scheduled_at: form.scheduled_at || null,
    media_type: form.media_type || 'editorial',
    source_member_post_id: form.source_member_post_id || null,
    author_approved_at: form.author_approved_at || null,
    date_published: form.date_published ? new Date(form.date_published).toISOString() : null,
    ...overrides,
  }
}

// ── Sub-components ─────────────────────────────────────────

function Toggle({ checked, onChange }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      style={{
        width: '36px', height: '20px', borderRadius: '10px',
        border: 'none', cursor: 'pointer', padding: 0, flexShrink: 0,
        background: checked ? '#f2b8c6' : '#2e2e2e',
        position: 'relative', transition: 'background 0.2s',
      }}
    >
      <span style={{
        position: 'absolute', top: '2px',
        left: checked ? '18px' : '2px',
        width: '16px', height: '16px', borderRadius: '50%',
        background: checked ? '#0a0a0a' : '#666',
        transition: 'left 0.18s',
      }} />
    </button>
  )
}

function SideSection({ title, children }) {
  return (
    <div style={{ padding: '18px 20px', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
      {title && (
        <div style={{
          fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.18em',
          color: '#9a9a9a', marginBottom: '14px', fontFamily: "'Source Serif 4', Georgia, serif",
        }}>
          {title}
        </div>
      )}
      {children}
    </div>
  )
}

function SideLabel({ children }) {
  return (
    <div style={{
      fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.1em',
      color: '#9a9a9a', marginBottom: '5px', fontFamily: "'Source Serif 4', Georgia, serif",
    }}>
      {children}
    </div>
  )
}

const sideInput = {
  width: '100%',
  padding: '8px 11px',
  background: '#1c1c1c',
  border: '1px solid rgba(255,255,255,0.07)',
  borderRadius: '6px',
  color: '#e0e0e0',
  fontSize: '13px',
  fontFamily: "'Source Serif 4', Georgia, serif",
  outline: 'none',
  boxSizing: 'border-box',
}

// Select styled to match the dark side panel, with a custom chevron so it reads
// as a dropdown (the native arrow is hidden via appearance:none).
const sideSelect = {
  ...sideInput,
  appearance: 'none', WebkitAppearance: 'none', MozAppearance: 'none', cursor: 'pointer',
  paddingRight: '30px',
  backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6' fill='none'%3E%3Cpath d='M1 1l4 4 4-4' stroke='%23999' stroke-width='1.4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E\")",
  backgroundRepeat: 'no-repeat',
  backgroundPosition: 'right 11px center',
  backgroundSize: '10px 6px',
}

// Custom dark dropdown — replaces native <select> so the OPEN menu matches the
// admin theme. `options` is a list of strings; `action` adds a footer item
// (e.g. "+ Add a theme…").
function DarkSelect({ value, onChange, options, noneLabel = 'Select…', action }) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    function onDoc(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    function onEsc(e) { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onEsc)
    return () => { document.removeEventListener('mousedown', onDoc); document.removeEventListener('keydown', onEsc) }
  }, [open])

  const item = (selected) => ({
    width: '100%', textAlign: 'left', background: selected ? 'rgba(242,184,198,0.14)' : 'none',
    border: 'none', color: '#ddd', padding: '8px 10px', borderRadius: 6, fontSize: 13, cursor: 'pointer',
    fontFamily: "'Source Serif 4', Georgia, serif", display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
  })
  const all = value && !options.includes(value) ? [value, ...options] : options

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button type="button" onClick={() => setOpen(o => !o)}
        style={{ ...sideSelect, backgroundImage: 'none', textAlign: 'left', display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: value ? '#e0e0e0' : '#777' }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value || noneLabel}</span>
        <svg width="10" height="6" viewBox="0 0 10 6" fill="none" style={{ flexShrink: 0, marginLeft: 8, transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.12s' }}><path d="M1 1l4 4 4-4" stroke="#999" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {open && (
        <div style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 200, background: '#1c1c1c', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 8, boxShadow: '0 14px 36px rgba(0,0,0,0.55)', maxHeight: 264, overflowY: 'auto', padding: 4 }}>
          <button type="button" onClick={() => { onChange(''); setOpen(false) }} style={{ ...item(!value), color: '#999' }}>{noneLabel}</button>
          {all.map(opt => (
            <button key={opt} type="button" onClick={() => { onChange(opt); setOpen(false) }} style={item(opt === value)}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{opt}</span>
              {opt === value && <span style={{ color: '#f2b8c6' }}>✓</span>}
            </button>
          ))}
          {action && (
            <>
              <div style={{ height: 1, background: 'rgba(255,255,255,0.08)', margin: '4px 6px' }} />
              <button type="button" onClick={() => { setOpen(false); action.onClick() }} style={{ ...item(false), color: '#f2b8c6' }}>{action.label}</button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

function SideInput({ label, value, onChange, placeholder, type = 'text' }) {
  return (
    <div style={{ marginBottom: '12px' }}>
      {label && <SideLabel>{label}</SideLabel>}
      <input type={type} value={value ?? ''} onChange={e => onChange(e.target.value)}
        placeholder={placeholder} style={sideInput} />
    </div>
  )
}

function SideTextarea({ label, value, onChange, placeholder, rows = 3 }) {
  return (
    <div style={{ marginBottom: '12px' }}>
      {label && <SideLabel>{label}</SideLabel>}
      <textarea value={value ?? ''} onChange={e => onChange(e.target.value)}
        placeholder={placeholder} rows={rows}
        style={{ ...sideInput, resize: 'vertical' }} />
    </div>
  )
}

function SectionDivider({ label }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: '32px 0 18px' }}>
      <span style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.16em', color: '#bbb', whiteSpace: 'nowrap' }}>
        {label}
      </span>
      <div style={{ flex: 1, height: '1px', background: '#eee' }} />
    </div>
  )
}

// ── Calendar (custom-styled date picker) ───────────────────

function pad2(n) { return String(n).padStart(2, '0') }
function dateKey(y, m, d) { return `${y}-${pad2(m + 1)}-${pad2(d)}` }

function CalendarGrid({ selected, onSelect, onClear, onDone, minDate }) {
  const seed = selected ? new Date(selected + 'T00:00:00') : new Date()
  const [viewYear, setViewYear] = useState(seed.getFullYear())
  const [viewMonth, setViewMonth] = useState(seed.getMonth())

  const today = new Date()
  const todayKey = dateKey(today.getFullYear(), today.getMonth(), today.getDate())
  const min = minDate ? minDate.slice(0, 10) : null

  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay()
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
  const cells = [...Array(firstWeekday).fill(null), ...Array(daysInMonth).keys()].map(v => v === null ? null : v + 1)

  function shiftMonth(delta) {
    let m = viewMonth + delta, y = viewYear
    if (m < 0) { m = 11; y -= 1 }
    else if (m > 11) { m = 0; y += 1 }
    setViewMonth(m)
    setViewYear(y)
  }

  const navBtnStyle = {
    width: '22px', height: '22px', border: 'none', borderRadius: '5px',
    background: 'transparent', color: '#999', fontSize: '15px', cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1,
  }

  return (
    <div style={{
      background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)',
      borderRadius: '10px', padding: '14px', width: '236px',
      boxShadow: '0 12px 32px rgba(0,0,0,0.5)',
      fontFamily: "'Source Serif 4', Georgia, serif",
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
        <button type="button" onClick={() => shiftMonth(-1)} style={navBtnStyle}>‹</button>
        <span style={{ fontSize: '13px', color: '#e0e0e0' }}>
          {new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
        </span>
        <button type="button" onClick={() => shiftMonth(1)} style={navBtnStyle}>›</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', marginBottom: '2px' }}>
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
          <div key={i} style={{ fontSize: '10px', color: '#555', textAlign: 'center' }}>{d}</div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', rowGap: '2px' }}>
        {cells.map((day, i) => {
          if (day == null) return <div key={i} />
          const key = dateKey(viewYear, viewMonth, day)
          const isSelected = key === selected
          const isToday = key === todayKey
          const disabled = min ? key < min : false
          return (
            <button
              key={i}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(key)}
              style={{
                width: '28px', height: '28px', margin: '0 auto', borderRadius: '50%', border: 'none',
                background: isSelected ? '#f2b8c6' : 'transparent',
                color: disabled ? '#3a3a3a' : isSelected ? '#0a0a0a' : isToday ? '#f2b8c6' : '#ccc',
                fontSize: '12px', cursor: disabled ? 'not-allowed' : 'pointer',
                fontWeight: isSelected || isToday ? 700 : 400,
                boxShadow: isToday && !isSelected ? 'inset 0 0 0 1px rgba(242,184,198,0.45)' : 'none',
                fontFamily: 'inherit',
              }}
            >
              {day}
            </button>
          )
        })}
      </div>
      <div style={{ marginTop: '10px', paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '10px' }}>
          <button type="button" onClick={onClear} style={{ background: 'none', border: 'none', color: '#666', fontSize: '11px', cursor: 'pointer', fontFamily: 'inherit', padding: 0 }}>
            Clear
          </button>
          <button type="button" onClick={() => onSelect(todayKey)} style={{ background: 'none', border: 'none', color: '#f2b8c6', fontSize: '11px', cursor: 'pointer', fontFamily: 'inherit', padding: 0 }}>
            Today
          </button>
        </div>
        <button
          type="button"
          onClick={onDone}
          style={{
            width: '100%', padding: '7px', background: '#f2b8c6', border: 'none',
            borderRadius: '6px', color: '#0a0a0a', fontSize: '12px', fontWeight: '600',
            cursor: 'pointer', fontFamily: 'inherit',
          }}
        >
          Done
        </button>
      </div>
    </div>
  )
}

function SideDatePicker({ value, onChange, placeholder = 'Select date…', minDate }) {
  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState(null)
  const ref = useRef(null)
  const triggerRef = useRef(null)
  const popupRef = useRef(null)

  useEffect(() => {
    function handler(e) {
      if (
        ref.current && !ref.current.contains(e.target) &&
        !e.target.closest('[data-calendar-popup]')
      ) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  useEffect(() => {
    if (!open) return
    function updatePosition() {
      const rect = triggerRef.current?.getBoundingClientRect()
      if (rect) setCoords({ top: rect.bottom + 6, left: rect.left })
    }
    updatePosition()
    window.addEventListener('scroll', updatePosition, true)
    window.addEventListener('resize', updatePosition)
    return () => {
      window.removeEventListener('scroll', updatePosition, true)
      window.removeEventListener('resize', updatePosition)
    }
  }, [open])

  // Clamp the popup so it never spills past the viewport edges
  useLayoutEffect(() => {
    if (!open || !coords || !popupRef.current) return
    const margin = 8
    const rect = popupRef.current.getBoundingClientRect()
    let top = coords.top
    let left = coords.left
    if (rect.right > window.innerWidth - margin) {
      left -= rect.right - (window.innerWidth - margin)
    }
    if (left < margin) left = margin
    if (rect.bottom > window.innerHeight - margin) {
      const triggerRect = triggerRef.current?.getBoundingClientRect()
      if (triggerRect) top = Math.max(margin, triggerRect.top - rect.height - 6)
    }
    if (top !== coords.top || left !== coords.left) setCoords({ top, left })
  }, [open, coords])

  const display = value
    ? new Date(value + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    : ''

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(v => !v)}
        style={{
          ...sideInput, width: '100%', textAlign: 'left', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          color: display ? '#e0e0e0' : '#555',
        }}
      >
        <span>{display || placeholder}</span>
        <svg width="13" height="13" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0, opacity: 0.6 }}>
          <rect x="2" y="3" width="12" height="11" rx="1.5" stroke="#999" strokeWidth="1.2" />
          <path d="M2 6.5h12M5 1.5v3M11 1.5v3" stroke="#999" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      </button>
      {open && coords && typeof document !== 'undefined' && createPortal(
        <div ref={popupRef} data-calendar-popup style={{ position: 'fixed', top: coords.top, left: coords.left, zIndex: 1000 }}>
          <CalendarGrid
            selected={value}
            minDate={minDate}
            onSelect={key => onChange(key)}
            onClear={() => onChange(null)}
            onDone={() => setOpen(false)}
          />
        </div>,
        document.body
      )}
    </div>
  )
}

const AutoTextarea = forwardRef(function AutoTextarea({ value, onChange, placeholder, style }, forwardedRef) {
  const innerRef = useRef(null)

  // Merge the forwarded ref with our internal ref so auto-resize always works
  const setRef = useCallback(node => {
    innerRef.current = node
    if (typeof forwardedRef === 'function') forwardedRef(node)
    else if (forwardedRef != null) forwardedRef.current = node
  }, [forwardedRef])

  useEffect(() => {
    const el = innerRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = el.scrollHeight + 'px'
  })

  return (
    <textarea ref={setRef} value={value ?? ''} onChange={onChange}
      placeholder={placeholder} rows={1}
      style={{ display: 'block', width: '100%', resize: 'none', overflow: 'hidden', border: 'none', outline: 'none', background: 'transparent', fontFamily: 'inherit', ...style }}
    />
  )
})

function PostStat({ label, value, mono }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
      <span style={{ fontSize: '10px', color: '#444', fontFamily: "'Source Serif 4', Georgia, serif", textTransform: 'uppercase', letterSpacing: '0.08em', flexShrink: 0 }}>
        {label}
      </span>
      <span style={{ fontSize: '12px', color: '#888', fontFamily: mono ? 'monospace' : "'Source Serif 4', Georgia, serif", textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {value}
      </span>
    </div>
  )
}

// ── Cover Image Picker ─────────────────────────────────────

export function CoverImagePicker({ value, onChange, folder = 'covers', addLabel = '+ Add cover image' }) {
  const supabase = createClient()
  const [open, setOpen] = useState(false)
  const [urlMode, setUrlMode] = useState(false)
  const [urlDraft, setUrlDraft] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [showLibrary, setShowLibrary] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const fileRef = useRef(null)
  const menuRef = useRef(null)
  const dedupeRef = useRef(null)

  useEffect(() => {
    function handler(e) {
      if (
        menuRef.current && !menuRef.current.contains(e.target) &&
        !e.target.closest('[data-calendar-popup]')
      ) {
        setOpen(false)
        setUrlMode(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  async function uploadFile(file) {
    if (!file || uploading) return
    if (!file.type.startsWith('image/')) { setUploadError('Please choose an image file.'); return }
    if (isDuplicateUpload(dedupeRef, file)) return
    setUploading(true)
    setUploadError('')
    setOpen(false)
    try {
      const { file: up, ext, contentType } = await prepareImageUpload(file)
      const storagePath = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
      const { error } = await supabase.storage.from('Media').upload(storagePath, up, {
        cacheControl: '31536000', contentType,
      })
      if (error) throw error
      const { data: { publicUrl } } = supabase.storage.from('Media').getPublicUrl(storagePath)
      onChange(publicUrl)
    } catch (error) {
      dedupeRef.current = null
      setUploadError(error?.message ? `Upload failed: ${error.message}` : 'Upload failed. Please try again.')
    } finally {
      setUploading(false)
    }
  }

  async function handleFile(e) {
    const input = e.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (file) await uploadFile(file)
  }

  function handleDrop(e) {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files?.[0]
    if (file) uploadFile(file)
  }

  const menuStyle = {
    position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 100,
    background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)',
    borderRadius: '8px', overflow: 'hidden',
    boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
  }
  const menuItemStyle = {
    display: 'block', width: '100%', textAlign: 'left',
    padding: '10px 14px', border: 'none', background: 'none',
    color: '#ccc', fontSize: '13px', cursor: 'pointer',
    fontFamily: "'Source Serif 4', Georgia, serif",
  }

  const Menu = () => (
    <div style={menuStyle}>
      {!urlMode ? (
        <>
          <button type="button" onClick={() => { fileRef.current?.click(); setOpen(false) }} style={menuItemStyle}>
            Upload image
          </button>
          <button type="button" onClick={e => { e.preventDefault(); setUrlMode(true) }} style={{ ...menuItemStyle, borderTop: '1px solid rgba(255,255,255,0.05)' }}>
            Paste URL
          </button>
          <button type="button" onMouseDown={e => { e.preventDefault(); setShowLibrary(true); setOpen(false) }} style={{ ...menuItemStyle, borderTop: '1px solid rgba(255,255,255,0.05)' }}>
            Choose from library
          </button>
        </>
      ) : (
        <div style={{ padding: '10px' }}>
          <input
            autoFocus
            type="text"
            value={urlDraft}
            onChange={e => setUrlDraft(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && urlDraft.trim()) { onChange(urlDraft.trim()); setUrlDraft(''); setUrlMode(false); setOpen(false) }
              if (e.key === 'Escape') { setUrlMode(false) }
            }}
            placeholder="https://…"
            style={{ ...sideInput, marginBottom: '8px' }}
          />
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              onMouseDown={e => { e.preventDefault(); if (urlDraft.trim()) { onChange(urlDraft.trim()); setUrlDraft(''); setUrlMode(false); setOpen(false) } }}
              style={{ flex: 1, padding: '7px', background: '#f2b8c6', border: 'none', borderRadius: '5px', color: '#0a0a0a', fontSize: '12px', fontWeight: '600', cursor: 'pointer', fontFamily: "'Source Serif 4', Georgia, serif" }}
            >
              Use URL
            </button>
            <button type="button" onMouseDown={e => { e.preventDefault(); setUrlMode(false) }} style={{ padding: '7px 10px', background: 'none', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '5px', color: '#666', fontSize: '12px', cursor: 'pointer', fontFamily: "'Source Serif 4', Georgia, serif" }}>
              ←
            </button>
          </div>
        </div>
      )}
    </div>
  )

  return (
    <>
      <input ref={fileRef} type="file" accept="image/*" aria-label="Upload cover image" onChange={handleFile} style={{ display: 'none' }} />
      {uploadError && <p role="alert" style={{ color: '#f2b8c6', fontSize: 12, margin: '0 0 8px' }}>{uploadError}</p>}
      {value ? (
        <div
          onDragOver={e => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
        >
          <div style={{ position: 'relative', borderRadius: '6px', overflow: 'hidden', marginBottom: '8px', border: `1.5px ${dragOver ? 'dashed #f2b8c6' : 'solid rgba(255,255,255,0.06)'}`, transition: 'border-color 0.15s' }}>
            <img
              src={value}
              alt="Cover"
              style={{ width: '100%', height: '130px', objectFit: 'cover', display: 'block' }}
              onError={e => { e.target.style.display = 'none' }}
            />
            {dragOver && (
              <div style={{ position: 'absolute', inset: 0, background: 'rgba(242,184,198,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', color: '#f2b8c6', fontFamily: "'Source Serif 4', Georgia, serif", pointerEvents: 'none' }}>
                Drop image here
              </div>
            )}
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            <div ref={menuRef} style={{ position: 'relative', flex: 1 }}>
              <button
                type="button"
                onClick={() => { setUrlMode(false); setOpen(v => !v) }}
                style={{ width: '100%', padding: '7px', background: 'rgba(242,184,198,0.12)', border: '1px solid rgba(242,184,198,0.2)', borderRadius: '6px', color: '#f2b8c6', fontSize: '12px', cursor: uploading ? 'not-allowed' : 'pointer', fontFamily: "'Source Serif 4', Georgia, serif", opacity: uploading ? 0.6 : 1 }}
              >
                {uploading ? 'Uploading…' : 'Change'}
              </button>
              {open && Menu()}
            </div>
            <button
              type="button"
              onClick={() => onChange('')}
              style={{ padding: '7px 12px', background: 'none', border: '1px solid rgba(255,255,255,0.07)', borderRadius: '6px', color: '#555', fontSize: '12px', cursor: 'pointer', fontFamily: "'Source Serif 4', Georgia, serif" }}
            >
              Remove
            </button>
          </div>
        </div>
      ) : (
        <div
          ref={menuRef}
          style={{ position: 'relative' }}
          onDragOver={e => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
        >
          <button
            type="button"
            onClick={() => { setUrlMode(false); setOpen(v => !v) }}
            style={{
              width: '100%', padding: '28px 0',
              border: `1.5px dashed ${dragOver ? '#f2b8c6' : 'rgba(255,255,255,0.1)'}`,
              borderRadius: '8px',
              background: dragOver ? 'rgba(242,184,198,0.06)' : 'transparent',
              color: dragOver ? '#f2b8c6' : '#444', fontSize: '13px',
              cursor: uploading ? 'not-allowed' : 'pointer',
              fontFamily: "'Source Serif 4', Georgia, serif",
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px',
              opacity: uploading ? 0.6 : 1,
              transition: 'border-color 0.15s, background 0.15s, color 0.15s',
              pointerEvents: dragOver ? 'none' : 'auto',
            }}
          >
            {uploading ? 'Uploading…' : dragOver ? 'Drop image here' : addLabel}
          </button>
          {dragOver && (
            <div
              style={{ position: 'absolute', inset: 0, borderRadius: '8px' }}
              onDragOver={e => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
            />
          )}
          {open && Menu()}
        </div>
      )}

      {showLibrary && (
        <MediaLibraryModal
          defaultFolder={folder}
          onSelect={url => { onChange(url); setShowLibrary(false) }}
          onClose={() => setShowLibrary(false)}
        />
      )}
    </>
  )
}

// ── Add Writer Modal ────────────────────────────────────────

function AddWriterModal({ supabase, onSave, onClose }) {
  const [name, setName] = useState('')
  const [photoUrl, setPhotoUrl] = useState('')
  const [bio, setBio] = useState('')
  const [profileUrl, setProfileUrl] = useState('')
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const photoFileRef = useRef(null)
  const dedupeRef = useRef(null)

  async function uploadFile(file) {
    if (!file || !file.type.startsWith('image/')) return
    if (isDuplicateUpload(dedupeRef, file)) return
    setUploading(true)
    const { file: up, ext, contentType } = await prepareImageUpload(file)
    const filePath = `authors/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
    const { error: uploadError } = await supabase.storage.from('Media').upload(filePath, up, {
      cacheControl: '31536000', contentType,
    })
    if (!uploadError) {
      const { data: { publicUrl } } = supabase.storage.from('Media').getPublicUrl(filePath)
      setPhotoUrl(publicUrl)
    }
    setUploading(false)
  }

  async function handlePhotoUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    await uploadFile(file)
    e.target.value = ''
  }

  function handleDragOver(e) {
    e.preventDefault()
    setDragging(true)
  }

  function handleDragLeave() {
    setDragging(false)
  }

  function handleDrop(e) {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file) uploadFile(file)
  }

  async function handleSave() {
    if (!name.trim()) { setError('Name is required'); return }
    setSaving(true)
    setError('')
    const slug = slugify(name)
    const { data, error: saveError } = await supabase
      .from('writers')
      .insert([{ name: name.trim(), slug, photo_url: photoUrl || null, bio: bio || null, profile_url: profileUrl || null }])
      .select()
      .single()
    if (saveError) { setError(saveError.message); setSaving(false); return }
    onSave(data)
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,0.72)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onClose}>
      <div onClick={e => e.stopPropagation()} style={{ width: '440px', background: '#111', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.08)', padding: '28px', boxShadow: '0 24px 64px rgba(0,0,0,0.6)', fontFamily: "'Source Serif 4', Georgia, serif" }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px' }}>
          <span style={{ fontSize: '16px', fontWeight: '600', color: '#e0e0e0', fontFamily: "'Playfair Display', Georgia, serif" }}>Add writer</span>
          <button type="button" onClick={onClose} style={{ background: 'none', border: 'none', color: '#555', cursor: 'pointer', fontSize: '20px', lineHeight: 1 }}>×</button>
        </div>

        {/* Photo */}
        <div style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            title="Drag an image here to upload"
            style={{
              width: '52px', height: '52px', borderRadius: '50%', overflow: 'hidden',
              background: dragging ? 'rgba(242,184,198,0.12)' : '#1c1c1c',
              border: `1.5px ${dragging ? 'dashed #f2b8c6' : 'solid rgba(255,255,255,0.07)'}`,
              flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
              transition: 'border-color 0.15s, background 0.15s',
              cursor: 'copy',
            }}
          >
            {uploading
              ? <span style={{ fontSize: '10px', color: '#f2b8c6' }}>…</span>
              : photoUrl
                ? <img src={photoUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                : <span style={{ fontSize: '20px', color: dragging ? '#f2b8c6' : '#333' }}>👤</span>
            }
          </div>
          <div style={{ flex: 1 }}>
            <SideLabel>Photo</SideLabel>
            <div style={{ display: 'flex', gap: '6px' }}>
              <input
                type="text"
                value={photoUrl}
                onChange={e => setPhotoUrl(e.target.value)}
                placeholder="Photo URL…"
                style={{ ...sideInput, flex: 1, marginBottom: 0 }}
              />
              <input ref={photoFileRef} type="file" accept="image/*" onChange={handlePhotoUpload} style={{ display: 'none' }} />
              <button type="button" onClick={() => photoFileRef.current?.click()} disabled={uploading} style={{ padding: '0 12px', background: 'rgba(242,184,198,0.15)', border: '1px solid rgba(242,184,198,0.25)', borderRadius: '6px', color: '#f2b8c6', fontSize: '12px', cursor: 'pointer', opacity: uploading ? 0.6 : 1, fontFamily: "'Source Serif 4', Georgia, serif" }}>
                {uploading ? '…' : 'Upload'}
              </button>
            </div>
          </div>
        </div>

        {/* Name */}
        <div style={{ marginBottom: '12px' }}>
          <SideLabel>Name *</SideLabel>
          <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Full name" style={sideInput} autoFocus />
        </div>

        {/* Bio */}
        <div style={{ marginBottom: '12px' }}>
          <SideLabel>Bio</SideLabel>
          <textarea value={bio} onChange={e => setBio(e.target.value)} placeholder="Short bio…" rows={2} style={{ ...sideInput, resize: 'vertical' }} />
        </div>

        {/* Profile URL */}
        <div style={{ marginBottom: '20px' }}>
          <SideLabel>Profile URL</SideLabel>
          <input type="text" value={profileUrl} onChange={e => setProfileUrl(e.target.value)} placeholder="https://…" style={sideInput} />
        </div>

        {error && <div style={{ color: '#e07070', fontSize: '12px', marginBottom: '14px' }}>{error}</div>}

        <div style={{ display: 'flex', gap: '8px' }}>
          <button type="button" onClick={handleSave} disabled={saving} style={{ flex: 1, padding: '10px', background: '#f2b8c6', border: 'none', borderRadius: '7px', color: '#0a0a0a', fontSize: '13px', fontWeight: '600', cursor: saving ? 'not-allowed' : 'pointer', fontFamily: "'Source Serif 4', Georgia, serif", opacity: saving ? 0.7 : 1 }}>
            {saving ? 'Saving…' : 'Add writer'}
          </button>
          <button type="button" onClick={onClose} style={{ padding: '10px 18px', background: 'none', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '7px', color: '#666', fontSize: '13px', cursor: 'pointer', fontFamily: "'Source Serif 4', Georgia, serif" }}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Writer Selector ─────────────────────────────────────────

function WriterSelector({ supabase, authorId, onSelect }) {
  const [writers, setWriters] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [open, setOpen] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const dropdownRef = useRef(null)

  useEffect(() => {
    supabase.from('writers').select('*').order('name').then(({ data }) => {
      setWriters(data || [])
      setLoaded(true)
    })
  }, [])

  useEffect(() => {
    function handler(e) {
      if (
        dropdownRef.current && !dropdownRef.current.contains(e.target) &&
        !e.target.closest('[data-calendar-popup]')
      ) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const selected = writers.find(w => w.id === authorId)

  return (
    <>
      <div ref={dropdownRef} style={{ position: 'relative', marginBottom: '8px' }}>
        {/* Trigger */}
        <button
          type="button"
          onClick={() => setOpen(v => !v)}
          style={{
            width: '100%', padding: '8px 11px',
            background: '#1c1c1c', border: `1px solid ${open ? 'rgba(242,184,198,0.3)' : 'rgba(255,255,255,0.07)'}`,
            borderRadius: '6px', cursor: 'pointer',
            display: 'flex', alignItems: 'center', gap: '8px',
            fontFamily: "'Source Serif 4', Georgia, serif",
          }}
        >
          {selected ? (
            <>
              {selected.photo_url
                ? <img src={selected.photo_url} alt="" style={{ width: '20px', height: '20px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                : <div style={{ width: '20px', height: '20px', borderRadius: '50%', background: '#2e2e2e', flexShrink: 0 }} />
              }
              <span style={{ fontSize: '13px', color: '#e0e0e0', flex: 1, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {selected.name}
              </span>
            </>
          ) : (
            <span style={{ fontSize: '13px', color: '#555', flex: 1, textAlign: 'left' }}>
              {loaded ? 'Select author…' : 'Loading…'}
            </span>
          )}
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" style={{ flexShrink: 0 }}>
            <path d="M2 3.5l3 3 3-3" stroke="#555" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        </button>

        {/* Dropdown */}
        {open && (
          <div style={{
            position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 100,
            background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)',
            borderRadius: '8px', overflow: 'hidden', boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
            maxHeight: '240px', overflowY: 'auto',
          }}>
            {writers.length === 0 ? (
              <div style={{ padding: '14px', fontSize: '13px', color: '#555', fontFamily: "'Source Serif 4', Georgia, serif", textAlign: 'center', fontStyle: 'italic' }}>
                No writers yet
              </div>
            ) : (
              writers.map(w => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => { onSelect(w); setOpen(false) }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '10px',
                    width: '100%', padding: '10px 14px', border: 'none',
                    background: w.id === authorId ? 'rgba(242,184,198,0.1)' : 'transparent',
                    cursor: 'pointer', fontFamily: "'Source Serif 4', Georgia, serif",
                    borderBottom: '1px solid rgba(255,255,255,0.04)',
                  }}
                >
                  {w.photo_url
                    ? <img src={w.photo_url} alt="" style={{ width: '28px', height: '28px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                    : <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: '#2e2e2e', flexShrink: 0 }} />
                  }
                  <div style={{ flex: 1, textAlign: 'left' }}>
                    <div style={{ fontSize: '13px', color: '#e0e0e0' }}>{w.name}</div>
                    {w.bio && <div style={{ fontSize: '11px', color: '#555', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '180px' }}>{w.bio}</div>}
                  </div>
                  {w.id === authorId && <span style={{ color: '#f2b8c6', fontSize: '11px' }}>✓</span>}
                </button>
              ))
            )}
            <button
              type="button"
              onClick={() => { setOpen(false); setShowAdd(true) }}
              style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '10px 14px', border: 'none', borderTop: '1px solid rgba(255,255,255,0.07)', background: 'transparent', cursor: 'pointer', fontSize: '12px', color: '#f2b8c6', fontFamily: "'Source Serif 4', Georgia, serif" }}
            >
              + Add new writer
            </button>
          </div>
        )}
      </div>

      {/* Clear + Manage link */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        {selected && (
          <button type="button" onClick={() => onSelect(null)} style={{ background: 'none', border: 'none', color: '#444', fontSize: '11px', cursor: 'pointer', padding: 0, fontFamily: "'Source Serif 4', Georgia, serif" }}>
            Clear
          </button>
        )}
        <Link href="/admin/writers" style={{ marginLeft: 'auto', fontSize: '11px', color: '#444', textDecoration: 'none' }}>
          Manage writers →
        </Link>
      </div>

      {showAdd && (
        <AddWriterModal
          supabase={supabase}
          onSave={writer => {
            setWriters(prev => [...prev, writer].sort((a, b) => a.name.localeCompare(b.name)))
            onSelect(writer)
            setShowAdd(false)
          }}
          onClose={() => setShowAdd(false)}
        />
      )}
    </>
  )
}

// ── Issue Picker ────────────────────────────────────────────

function IssuePicker({ supabase, issueId, onSelect }) {
  const [enabled, setEnabled] = useState(!!issueId)
  const [issues, setIssues] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [open, setOpen] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newNumber, setNewNumber] = useState('')
  const [newDate, setNewDate] = useState('')
  const [addSaving, setAddSaving] = useState(false)
  const [addError, setAddError] = useState('')
  const dropdownRef = useRef(null)

  useEffect(() => {
    if (!enabled || loaded) return
    supabase.from('issues').select('*').order('number', { ascending: false }).then(({ data }) => {
      setIssues(data || [])
      setLoaded(true)
    })
  }, [enabled])

  useEffect(() => {
    function handler(e) {
      if (
        dropdownRef.current && !dropdownRef.current.contains(e.target) &&
        !e.target.closest('[data-calendar-popup]')
      ) {
        setOpen(false)
        setShowAdd(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const selected = issues.find(i => i.id === issueId)

  async function handleSaveNewIssue() {
    if (!newTitle.trim()) { setAddError('Title is required'); return }
    setAddSaving(true)
    setAddError('')
    const { data, error } = await supabase
      .from('issues')
      .insert([{
        title: newTitle.trim(),
        number: newNumber ? parseInt(newNumber, 10) : null,
        publication_date: newDate || null,
      }])
      .select()
      .single()
    if (error) { setAddError(error.message); setAddSaving(false); return }
    setIssues(prev => [data, ...prev])
    onSelect(data.id)
    setOpen(false)
    setShowAdd(false)
    setNewTitle('')
    setNewNumber('')
    setNewDate('')
    setAddSaving(false)
  }

  function handleToggle(checked) {
    setEnabled(checked)
    if (!checked) {
      onSelect(null)
      setOpen(false)
      setShowAdd(false)
    } else if (!loaded) {
      supabase.from('issues').select('*').order('number', { ascending: false }).then(({ data }) => {
        setIssues(data || [])
        setLoaded(true)
      })
    }
  }

  const labelText = selected
    ? (selected.number ? `Issue #${selected.number} — ${selected.title}` : selected.title)
    : 'Select issue…'

  return (
    <div>
      <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', marginBottom: enabled ? '12px' : 0 }}>
        <input
          type="checkbox"
          checked={enabled}
          onChange={e => handleToggle(e.target.checked)}
          style={{ width: '14px', height: '14px', accentColor: '#f2b8c6', cursor: 'pointer', flexShrink: 0 }}
        />
        <span style={{ fontSize: '13px', color: '#888', fontFamily: "'Source Serif 4', Georgia, serif" }}>
          Appears in quarterly issue
        </span>
      </label>

      {enabled && (
        <div ref={dropdownRef} style={{ position: 'relative' }}>
          <button
            type="button"
            onClick={() => { setOpen(v => !v); setShowAdd(false) }}
            style={{
              width: '100%', padding: '8px 11px',
              background: '#1c1c1c', border: `1px solid ${open ? 'rgba(242,184,198,0.3)' : 'rgba(255,255,255,0.07)'}`,
              borderRadius: '6px', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              fontFamily: "'Source Serif 4', Georgia, serif",
            }}
          >
            <span style={{ fontSize: '13px', color: selected ? '#e0e0e0' : '#555', textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
              {selected ? labelText : (loaded ? 'Select issue…' : 'Loading…')}
            </span>
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" style={{ flexShrink: 0, marginLeft: '6px' }}>
              <path d="M2 3.5l3 3 3-3" stroke="#555" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>

          {open && (
            <div style={{
              position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 200,
              background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: '8px', overflow: 'hidden',
              boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
              maxHeight: '280px', overflowY: 'auto',
            }}>
              {!showAdd ? (
                <>
                  {!loaded ? (
                    <div style={{ padding: '14px', fontSize: '12px', color: '#555', textAlign: 'center', fontFamily: "'Source Serif 4', Georgia, serif" }}>
                      Loading…
                    </div>
                  ) : issues.length === 0 ? (
                    <div style={{ padding: '14px', fontSize: '12px', color: '#555', textAlign: 'center', fontStyle: 'italic', fontFamily: "'Source Serif 4', Georgia, serif" }}>
                      No issues yet
                    </div>
                  ) : (
                    issues.map(issue => (
                      <button
                        key={issue.id}
                        type="button"
                        onClick={() => { onSelect(issue.id); setOpen(false) }}
                        style={{
                          display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px',
                          width: '100%', padding: '10px 14px', border: 'none',
                          background: issue.id === issueId ? 'rgba(242,184,198,0.1)' : 'transparent',
                          borderBottom: '1px solid rgba(255,255,255,0.04)',
                          cursor: 'pointer', fontFamily: "'Source Serif 4', Georgia, serif",
                          textAlign: 'left',
                        }}
                      >
                        <span style={{ fontSize: '13px', color: '#e0e0e0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                          {issue.number ? `#${issue.number} — ` : ''}{issue.title}
                        </span>
                        <span style={{ fontSize: '11px', color: '#555', flexShrink: 0 }}>
                          {issue.publication_date
                            ? new Date(issue.publication_date).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
                            : ''}
                          {issue.id === issueId && <span style={{ color: '#f2b8c6', marginLeft: '6px' }}>✓</span>}
                        </span>
                      </button>
                    ))
                  )}
                  <button
                    type="button"
                    onClick={() => setShowAdd(true)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: '6px',
                      width: '100%', padding: '10px 14px', border: 'none',
                      borderTop: issues.length > 0 ? '1px solid rgba(255,255,255,0.07)' : 'none',
                      background: 'transparent', cursor: 'pointer',
                      fontSize: '12px', color: '#f2b8c6',
                      fontFamily: "'Source Serif 4', Georgia, serif",
                    }}
                  >
                    + Add new issue
                  </button>
                </>
              ) : (
                <div style={{ padding: '14px' }}>
                  <div style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.12em', color: '#555', marginBottom: '12px', fontFamily: "'Source Serif 4', Georgia, serif" }}>
                    New issue
                  </div>
                  <div style={{ marginBottom: '8px' }}>
                    <SideLabel>Title</SideLabel>
                    <input
                      autoFocus
                      type="text"
                      value={newTitle}
                      onChange={e => setNewTitle(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleSaveNewIssue()}
                      placeholder="Issue title"
                      style={sideInput}
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', marginBottom: '10px' }}>
                    <div>
                      <SideLabel>Number</SideLabel>
                      <input type="number" value={newNumber} onChange={e => setNewNumber(e.target.value)} placeholder="1" style={sideInput} />
                    </div>
                    <div>
                      <SideLabel>Pub date</SideLabel>
                      <SideDatePicker value={newDate} onChange={val => setNewDate(val || '')} />
                    </div>
                  </div>
                  {addError && (
                    <div style={{ fontSize: '11px', color: '#e07070', marginBottom: '8px', fontFamily: "'Source Serif 4', Georgia, serif" }}>
                      {addError}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={handleSaveNewIssue}
                      disabled={addSaving || !newTitle.trim()}
                      style={{
                        flex: 1, padding: '8px', background: '#f2b8c6', border: 'none',
                        borderRadius: '5px', color: '#0a0a0a', fontSize: '12px', fontWeight: '600',
                        cursor: (addSaving || !newTitle.trim()) ? 'not-allowed' : 'pointer',
                        fontFamily: "'Source Serif 4', Georgia, serif",
                        opacity: (addSaving || !newTitle.trim()) ? 0.5 : 1,
                      }}
                    >
                      {addSaving ? 'Creating…' : 'Create issue'}
                    </button>
                    <button
                      type="button"
                      onClick={() => { setShowAdd(false); setAddError('') }}
                      style={{
                        padding: '8px 10px', background: 'none',
                        border: '1px solid rgba(255,255,255,0.1)', borderRadius: '5px',
                        color: '#666', fontSize: '12px', cursor: 'pointer',
                        fontFamily: "'Source Serif 4', Georgia, serif",
                      }}
                    >
                      ←
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Clear selection */}
          {selected && (
            <button
              type="button"
              onClick={() => onSelect(null)}
              style={{ background: 'none', border: 'none', color: '#444', fontSize: '11px', cursor: 'pointer', padding: '4px 0 0', fontFamily: "'Source Serif 4', Georgia, serif" }}
            >
              Clear
            </button>
          )}
        </div>
      )}
    </div>
  )
}

// ── Section Picker ──────────────────────────────────────────

function SectionPicker({ supabase, issueId, sectionId, onSelect }) {
  const [sections, setSections] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [open, setOpen] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newSubtitle, setNewSubtitle] = useState('')
  const [newIllustration, setNewIllustration] = useState('')
  const [addSaving, setAddSaving] = useState(false)
  const [addError, setAddError] = useState('')
  const [editingId, setEditingId] = useState(null)
  const dropdownRef = useRef(null)

  useEffect(() => {
    setLoaded(false)
    supabase.from('sections').select('*').eq('issue_id', issueId)
      .order('position', { ascending: true, nullsFirst: false })
      .order('title', { ascending: true })
      .then(({ data }) => {
        setSections(data || [])
        setLoaded(true)
      })
  }, [issueId])

  useEffect(() => {
    function handler(e) {
      if (
        dropdownRef.current && !dropdownRef.current.contains(e.target) &&
        !e.target.closest('[data-calendar-popup]')
      ) {
        setOpen(false)
        setShowAdd(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const selected = sections.find(s => s.id === sectionId)

  function resetSectionForm() {
    setShowAdd(false)
    setEditingId(null)
    setNewTitle('')
    setNewSubtitle('')
    setNewIllustration('')
    setAddError('')
    setAddSaving(false)
  }

  function startEditSection(section) {
    setEditingId(section.id)
    setNewTitle(section.title || '')
    setNewSubtitle(section.subtitle || '')
    setNewIllustration(section.illustration_url || '')
    setAddError('')
    setShowAdd(true)
  }

  async function handleSaveSection() {
    if (!newTitle.trim()) { setAddError('Title is required'); return }
    setAddSaving(true)
    setAddError('')
    // Keep the slug stable when editing so existing section URLs don't break.
    const fields = {
      title: newTitle.trim(),
      subtitle: newSubtitle.trim() || null,
      illustration_url: newIllustration || null,
    }
    if (editingId) {
      const { data, error } = await supabase
        .from('sections').update(fields).eq('id', editingId).select().single()
      if (error) { setAddError(error.message); setAddSaving(false); return }
      setSections(prev => prev.map(s => (s.id === editingId ? data : s)))
    } else {
      const { data, error } = await supabase
        .from('sections')
        .insert([{ issue_id: issueId, slug: slugify(newTitle.trim()), ...fields }])
        .select().single()
      if (error) { setAddError(error.message); setAddSaving(false); return }
      setSections(prev => [...prev, data])
      onSelect(data.id)
    }
    setOpen(false)
    resetSectionForm()
  }

  async function handleDeleteSection() {
    if (!editingId) return
    if (!(await confirmDialog('Delete this section? Articles assigned to it will need a new section.'))) return
    setAddSaving(true)
    setAddError('')
    const { error } = await supabase.from('sections').delete().eq('id', editingId)
    if (error) { setAddError(error.message); setAddSaving(false); return }
    setSections(prev => prev.filter(s => s.id !== editingId))
    if (sectionId === editingId) onSelect(null)
    setOpen(false)
    resetSectionForm()
  }

  return (
    <div ref={dropdownRef} style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={() => { setOpen(v => !v); setShowAdd(false) }}
        style={{
          width: '100%', padding: '8px 11px',
          background: '#1c1c1c', border: `1px solid ${open ? 'rgba(242,184,198,0.3)' : 'rgba(255,255,255,0.07)'}`,
          borderRadius: '6px', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          fontFamily: "'Source Serif 4', Georgia, serif",
        }}
      >
        <span style={{ fontSize: '13px', color: selected ? '#e0e0e0' : '#555', textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
          {selected ? selected.title : (loaded ? 'Select section…' : 'Loading…')}
        </span>
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" style={{ flexShrink: 0, marginLeft: '6px' }}>
          <path d="M2 3.5l3 3 3-3" stroke="#555" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>

      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 200,
          background: '#1a1a1a', border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: '8px', overflow: 'hidden',
          boxShadow: '0 8px 24px rgba(0,0,0,0.5)',
          maxHeight: '320px', overflowY: 'auto',
        }}>
          {!showAdd ? (
            <>
              {!loaded ? (
                <div style={{ padding: '14px', fontSize: '12px', color: '#555', textAlign: 'center', fontFamily: "'Source Serif 4', Georgia, serif" }}>
                  Loading…
                </div>
              ) : sections.length === 0 ? (
                <div style={{ padding: '14px', fontSize: '12px', color: '#555', textAlign: 'center', fontStyle: 'italic', fontFamily: "'Source Serif 4', Georgia, serif" }}>
                  No sections yet
                </div>
              ) : (
                sections.map(section => (
                  <div
                    key={section.id}
                    style={{
                      display: 'flex', alignItems: 'center',
                      background: section.id === sectionId ? 'rgba(242,184,198,0.1)' : 'transparent',
                      borderBottom: '1px solid rgba(255,255,255,0.04)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => { onSelect(section.id); setOpen(false) }}
                      style={{
                        display: 'flex', alignItems: 'center', gap: '10px',
                        flex: 1, minWidth: 0, padding: '10px 4px 10px 14px', border: 'none',
                        background: 'transparent', cursor: 'pointer',
                        fontFamily: "'Source Serif 4', Georgia, serif", textAlign: 'left',
                      }}
                    >
                      {section.illustration_url
                        ? <img src={section.illustration_url} alt="" style={{ width: '28px', height: '28px', borderRadius: '4px', objectFit: 'cover', flexShrink: 0 }} />
                        : <div style={{ width: '28px', height: '28px', borderRadius: '4px', background: '#2e2e2e', flexShrink: 0 }} />
                      }
                      <span style={{ fontSize: '13px', color: '#e0e0e0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                        {section.title}
                      </span>
                      {section.id === sectionId && <span style={{ color: '#f2b8c6', fontSize: '11px', flexShrink: 0 }}>✓</span>}
                    </button>
                    <button
                      type="button"
                      onClick={() => startEditSection(section)}
                      title="Edit section"
                      style={{
                        flexShrink: 0, padding: '10px 14px', border: 'none', background: 'transparent',
                        cursor: 'pointer', display: 'flex', alignItems: 'center',
                      }}
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#888" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M12 20h9" />
                        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z" />
                      </svg>
                    </button>
                  </div>
                ))
              )}
              <button
                type="button"
                onClick={() => { setEditingId(null); setNewTitle(''); setNewSubtitle(''); setNewIllustration(''); setAddError(''); setShowAdd(true) }}
                style={{
                  display: 'flex', alignItems: 'center', gap: '6px',
                  width: '100%', padding: '10px 14px', border: 'none',
                  borderTop: sections.length > 0 ? '1px solid rgba(255,255,255,0.07)' : 'none',
                  background: 'transparent', cursor: 'pointer',
                  fontSize: '12px', color: '#f2b8c6',
                  fontFamily: "'Source Serif 4', Georgia, serif",
                }}
              >
                + Add new section
              </button>
            </>
          ) : (
            <div style={{ padding: '14px' }}>
              <div style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.12em', color: '#555', marginBottom: '12px', fontFamily: "'Source Serif 4', Georgia, serif" }}>
                {editingId ? 'Edit section' : 'New section'}
              </div>
              <div style={{ marginBottom: '8px' }}>
                <SideLabel>Title</SideLabel>
                <input
                  autoFocus
                  type="text"
                  value={newTitle}
                  onChange={e => setNewTitle(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleSaveSection()}
                  placeholder="Section title"
                  style={sideInput}
                />
              </div>
              <div style={{ marginBottom: '8px' }}>
                <SideLabel>Subtitle</SideLabel>
                <input
                  type="text"
                  value={newSubtitle}
                  onChange={e => setNewSubtitle(e.target.value)}
                  placeholder="Optional subtitle"
                  style={sideInput}
                />
              </div>
              <div style={{ marginBottom: '10px' }}>
                <SideLabel>Illustration</SideLabel>
                <CoverImagePicker
                  value={newIllustration}
                  onChange={setNewIllustration}
                  folder="sections"
                  addLabel="+ Add section illustration"
                />
              </div>
              {addError && (
                <div style={{ fontSize: '11px', color: '#e07070', marginBottom: '8px', fontFamily: "'Source Serif 4', Georgia, serif" }}>
                  {addError}
                </div>
              )}
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  onClick={handleSaveSection}
                  disabled={addSaving || !newTitle.trim()}
                  style={{
                    flex: 1, padding: '8px', background: '#f2b8c6', border: 'none',
                    borderRadius: '5px', color: '#0a0a0a', fontSize: '12px', fontWeight: '600',
                    cursor: (addSaving || !newTitle.trim()) ? 'not-allowed' : 'pointer',
                    fontFamily: "'Source Serif 4', Georgia, serif",
                    opacity: (addSaving || !newTitle.trim()) ? 0.5 : 1,
                  }}
                >
                  {addSaving ? 'Saving…' : (editingId ? 'Save changes' : 'Create section')}
                </button>
                <button
                  type="button"
                  onClick={resetSectionForm}
                  style={{
                    padding: '8px 10px', background: 'none',
                    border: '1px solid rgba(255,255,255,0.1)', borderRadius: '5px',
                    color: '#666', fontSize: '12px', cursor: 'pointer',
                    fontFamily: "'Source Serif 4', Georgia, serif",
                  }}
                >
                  ←
                </button>
              </div>
              {editingId && (
                <button
                  type="button"
                  onClick={handleDeleteSection}
                  disabled={addSaving}
                  style={{
                    width: '100%', marginTop: '8px', padding: '7px', background: 'none',
                    border: '1px solid rgba(224,112,112,0.35)', borderRadius: '5px',
                    color: '#e07070', fontSize: '11px', cursor: addSaving ? 'not-allowed' : 'pointer',
                    fontFamily: "'Source Serif 4', Georgia, serif",
                  }}
                >
                  Delete section
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Clear selection */}
      {selected && (
        <button
          type="button"
          onClick={() => onSelect(null)}
          style={{ background: 'none', border: 'none', color: '#444', fontSize: '11px', cursor: 'pointer', padding: '4px 0 0', fontFamily: "'Source Serif 4', Georgia, serif" }}
        >
          Clear
        </button>
      )}
    </div>
  )
}

// ── Main component ──────────────────────────────────────────

export default function ArticleEditor({ initialData = null, articleId = null }) {
  const supabase = createClient()
  const router = useRouter()

  const [form, setForm] = useState(() => initForm(initialData))
  const [cardPositionReady, setCardPositionReady] = useState(Object.prototype.hasOwnProperty.call(initialData || {}, 'card_image_position'))
  useEffect(() => {
    let active = true
    supabase.from('articles').select('card_image_position').limit(1)
      .then(({ error }) => { if (active) setCardPositionReady(!error) })
      .catch(() => { if (active) setCardPositionReady(false) })
    return () => { active = false }
  }, [])
  const [republicationReady, setRepublicationReady] = useState(Object.keys(REPUBLICATION_DEFAULTS).every(key => Object.prototype.hasOwnProperty.call(initialData || {}, key)) ? true : null)
  const [republicationAuthorsReady, setRepublicationAuthorsReady] = useState(Array.isArray(initialData?.republication_authors) ? true : null)
  useEffect(() => {
    if (Array.isArray(initialData?.republication_authors)) return
    let active = true
    supabase.from('articles').select('republication_authors').limit(1)
      .then(({ error }) => { if (active) setRepublicationAuthorsReady(!error) })
      .catch(() => { if (active) setRepublicationAuthorsReady(false) })
    return () => { active = false }
  }, [])
  useEffect(() => {
    if (Object.keys(REPUBLICATION_DEFAULTS).every(key => Object.prototype.hasOwnProperty.call(initialData || {}, key))) return
    let active = true
    supabase.from('articles').select(Object.keys(REPUBLICATION_DEFAULTS).join(',')).limit(1)
      .then(({ error }) => { if (active) setRepublicationReady(!error) })
      .catch(() => { if (active) setRepublicationReady(false) })
    return () => { active = false }
  }, [])
  const [savedId, setSavedId] = useState(articleId)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [previewUrl, setPreviewUrl] = useState(null)
  const [lastSavedAt, setLastSavedAt] = useState(null)
  const [savedDisplay, setSavedDisplay] = useState('')
  const [isDirty, setIsDirty] = useState(false)
  const [postInfoOpen, setPostInfoOpen] = useState(false)
  const [schedulingOpen, setSchedulingOpen] = useState(false)
  const [scheduleDraft, setScheduleDraft] = useState('')
  const [stripeStatus, setStripeStatus] = useState(
    () => initialData?.stripe_product_id ? 'done' : ''
  )
  const [stripeError, setStripeError] = useState('')
  const [libraryThemes, setLibraryThemes] = useState([])
  const saveDraftRef = useRef(null)

  // Load the curated Library themes for the Theme dropdown.
  useEffect(() => {
    let cancelled = false
    supabase
      .from('library_themes')
      .select('name')
      .order('sort_order', { ascending: true })
      .then(({ data }) => { if (!cancelled && data) setLibraryThemes(data.map(t => t.name)) })
    return () => { cancelled = true }
  }, [])

  // Create a new Library theme inline from the Theme dropdown (styled modal).
  const [showThemeModal, setShowThemeModal] = useState(false)
  const [themeInput, setThemeInput] = useState('')
  const [themeDesc, setThemeDesc] = useState('')
  const [themeBusy, setThemeBusy] = useState(false)
  const [themeError, setThemeError] = useState('')

  function addTheme() { setThemeInput(''); setThemeDesc(''); setThemeError(''); setShowThemeModal(true) }

  async function submitTheme() {
    const name = themeInput.trim()
    if (!name || themeBusy) return
    setThemeBusy(true); setThemeError('')
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch('/api/admin/themes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
        body: JSON.stringify({ name, description: themeDesc.trim() }),
      })
      const d = await res.json()
      if (res.ok && d.theme) {
        setLibraryThemes(prev => prev.includes(d.theme.name) ? prev : [...prev, d.theme.name])
        update('theme', d.theme.name)
        setShowThemeModal(false)
      } else {
        setThemeError(d.error || 'Could not add theme')
      }
    } catch { setThemeError('Could not add theme') } finally { setThemeBusy(false) }
  }

  const [shareCard, setShareCard] = useState('')
  const [shareCardError, setShareCardError] = useState('')
  const [shareCardBusy, setShareCardBusy] = useState(false)
  const [shareCardRetry, setShareCardRetry] = useState(0)

  // Generate as soon as the first save creates an article, and refresh on saves.
  // The authenticated PNG stays local to the editor until the article publishes.
  useEffect(() => {
    if (!savedId) return
    const controller = new AbortController()
    let objectUrl
    setShareCardBusy(true); setShareCardError(''); setShareCard('')
    async function generate() {
      try {
        const { data: { session } } = await supabase.auth.getSession()
        const response = await fetch('/api/admin/article-share-card', {
          method: 'POST', signal: controller.signal,
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
          body: JSON.stringify({ article_id: savedId }),
        })
        if (!response.ok) throw new Error('Could not generate the share card. Your article is saved.')
        const blob = await response.blob()
        if (!controller.signal.aborted) { objectUrl = URL.createObjectURL(blob); setShareCard(objectUrl) }
      } catch (error) { if (!controller.signal.aborted) setShareCardError(error.message) }
      finally { if (!controller.signal.aborted) setShareCardBusy(false) }
    }
    generate()
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [savedId, lastSavedAt, shareCardRetry])

  const formRef = useRef(form)
  const parlorAuthorRef = useRef(initialData?.is_republished ? null : {
    author_id: initialData?.author_id || null, author_name: initialData?.author_name || '',
    author_photo_url: initialData?.author_photo_url || '', author_profile_url: initialData?.author_profile_url || '', author_bio: initialData?.author_bio || '',
  })
  const originalAuthorRef = useRef(initialData?.is_republished ? initialData.author_name || '' : '')
  const savedIdRef = useRef(articleId)
  const isDirtyRef = useRef(false)
  const slugTouchedRef = useRef(!!articleId)

  useEffect(() => { formRef.current = form }, [form])
  useEffect(() => {
    savedIdRef.current = savedId
    setSavedId(savedId)
  }, [savedId])

  useEffect(() => {
    setSavedDisplay(relativeTime(lastSavedAt))
    const t = setInterval(() => setSavedDisplay(relativeTime(lastSavedAt)), 15000)
    return () => clearInterval(t)
  }, [lastSavedAt])

  const update = useCallback((key, val) => {
    setForm(prev => ({ ...prev, [key]: val }))
    isDirtyRef.current = true
    setIsDirty(true)
  }, [])

  const batchUpdate = useCallback((updates) => {
    setForm(prev => ({ ...prev, ...updates }))
    isDirtyRef.current = true
    setIsDirty(true)
  }, [])

  useEffect(() => {
    if (!slugTouchedRef.current && form.title) {
      setForm(prev => ({ ...prev, slug: slugify(prev.title) }))
    }
  }, [form.title])

  // Autosave every 30s — skip if no title (prevents "null value in column title" error)
  useEffect(() => {
    const interval = setInterval(async () => {
      if (!isDirtyRef.current) return
      if (!formRef.current.title?.trim()) return
      const payload = buildPayload(formRef.current)
      const id = savedIdRef.current

      if (id) {
        const { error } = await supabase.from('articles').update(payload).eq('id', id)
        if (!error) {
          setLastSavedAt(new Date())
          isDirtyRef.current = false
          setIsDirty(false)
        }
      } else {
        const { data: art, error } = await supabase
          .from('articles').insert([{ ...payload, published: false }]).select().single()
        if (!error && art) {
          savedIdRef.current = art.id
          setSavedId(art.id)
          setLastSavedAt(new Date())
          isDirtyRef.current = false
          setIsDirty(false)
          window.history.replaceState({}, '', `/admin/articles/${art.id}/edit`)
        }
      }
    }, 30000)
    return () => clearInterval(interval)
  }, [])

  async function performSave(overrides = {}) {
    setSaving(true)
    setSaveError('')
    if (((overrides.published ?? formRef.current.published) || (overrides.scheduled_at ?? formRef.current.scheduled_at)) && republicationError(formRef.current)) {
      setSaveError(republicationError(formRef.current)); setSaving(false); return false
    }
    const payload = buildPayload(formRef.current, overrides)
    const id = savedIdRef.current

    let newId = id
    if (id) {
      const { error } = await supabase.from('articles').update(payload).eq('id', id)
      if (error) { setSaveError(error.message); setSaving(false); return false }
    } else {
      const { data: art, error } = await supabase
        .from('articles').insert([payload]).select().single()
      if (error) { setSaveError(error.message); setSaving(false); return false }
      newId = art.id
      savedIdRef.current = art.id
      setSavedId(art.id)
      window.history.replaceState({}, '', `/admin/articles/${art.id}/edit`)
    }

    setLastSavedAt(new Date())
    setSavedDisplay('Saved just now')
    isDirtyRef.current = false
    setIsDirty(false)
    setSaving(false)
    return newId
  }

  async function handleSaveDraft() {
    await performSave({ published: false })
  }

  const [approvalBusy, setApprovalBusy] = useState(false)
  async function requestAuthorApproval() {
    const id = savedIdRef.current
    if (!id) { setSaveError('Save the article first.'); return }
    setApprovalBusy(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch('/api/admin/request-author-approval', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
        body: JSON.stringify({ article_id: id }),
      })
      if (!res.ok) { const d = await res.json().catch(() => ({})); setSaveError(d.error || 'Could not notify author.') }
      else setSaveError('')
    } finally { setApprovalBusy(false) }
  }

  async function handlePublish() {
    const f = formRef.current
    const creditError = republicationError(f)
    if (creditError) { setSaveError(creditError); return }
    // Member posts have two hard gates before they can go live.
    if (f.media_type === 'member_post') {
      if (!hasDisclaimerBlock(f.body)) {
        const fix = await confirmDialog('This member post is missing the required disclaimer block. Re-insert it now? (You’ll then need to click Publish again.)')
        if (fix) { update('body', withDisclaimer(f.body)); await performSave({}) }
        setSaveError('Member posts must include the disclaimer block before publishing.')
        return
      }
      if (!f.author_approved_at) {
        setSaveError('This member post can’t be published until the author approves the final version. Use “Request author approval” below.')
        return
      }
    }
    // Set date_published to today if not already set
    const publishDate = form.date_published || new Date().toISOString().slice(0, 10)
    if (!form.date_published) update('date_published', publishDate)
    const ok = await performSave({ published: true, date_published: new Date(publishDate).toISOString() })
    if (ok) {
      setForm(prev => ({ ...prev, published: true, date_published: publishDate }))
      // Member post just went live → reveal the linked community post too.
      if (f.media_type === 'member_post' && savedIdRef.current) {
        try {
          const { data: { session } } = await supabase.auth.getSession()
          await fetch('/api/admin/member-post-published', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
            body: JSON.stringify({ article_id: savedIdRef.current }),
          })
        } catch {}
      }
    }
  }

  saveDraftRef.current = handleSaveDraft

  useEffect(() => {
    function onKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault()
        saveDraftRef.current?.()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    function onMessage(e) {
      if (e.data === 'close-preview') setPreviewUrl(null)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  async function handlePreview() {
    const slug = formRef.current.slug
    if (!slug || slug === 'article-slug') {
      setSaveError('A slug is required before previewing.')
      return
    }
    const saved = await performSave({ published: false })
    if (!saved) return
    if (formRef.current.template === 'custom') {
      try {
        await fetch('/api/save-custom-component', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug, code: formRef.current.body || '' }),
        })
      } catch {}
    }
    setPreviewUrl(`/preview/${slug}`)
  }

  async function handleDelete() {
    const title = formRef.current.title || 'this article'
    if (!(await confirmDialog(`Delete "${title}"? This cannot be undone.`))) return
    if (savedIdRef.current) {
      await supabase.from('articles').delete().eq('id', savedIdRef.current)
    }
    router.push('/admin/articles')
  }

  async function handlePaywallTypeChange(value) {
    update('paywall_type', value)

    if (value !== 'paywall') return

    // Already has a Stripe product
    if (formRef.current.stripe_product_id) {
      setStripeStatus('done')
      return
    }

    // Need a title to name the product
    if (!formRef.current.title?.trim()) {
      setSaveError('Add a title before enabling paywall pricing')
      return
    }

    setStripeStatus('creating')
    setStripeError('')

    // Ensure the article is saved so we have an ID
    let id = savedIdRef.current
    if (!id) {
      const result = await performSave({ published: false })
      if (!result) { setStripeStatus('error'); setStripeError('Could not save the article'); return }
      id = result
    }

    try {
      const res = await fetch('/api/create-paywall-product', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          articleId: id,
          title: formRef.current.title,
          itemType: 'article',
          price: parseFloat(formRef.current.paywall_price) || 2.50,
        }),
      })
      const data = await res.json()
      if (res.ok && data.stripe_product_id) {
        setForm(prev => ({
          ...prev,
          stripe_product_id: data.stripe_product_id,
          stripe_price_id: data.stripe_price_id,
        }))
        formRef.current = {
          ...formRef.current,
          stripe_product_id: data.stripe_product_id,
          stripe_price_id: data.stripe_price_id,
        }
        setStripeStatus('done')
      } else {
        setStripeStatus('error')
        setStripeError(data.error || 'Unknown error')
      }
    } catch (err) {
      setStripeStatus('error')
      setStripeError(err.message || 'Network error')
    }
  }

  function setRepublicationAuthors(authors) {
    const primary = authors[0] || { name: '', bio: '', photo_url: '', profile_url: '' }
    batchUpdate({ republication_authors: authors,
      author_name: republicationAuthorNames(authors), author_bio: primary.bio || '',
      author_photo_url: primary.photo_url || '', author_profile_url: primary.profile_url || '',
    })
  }
  function editRepublicationAuthor(index, patch) {
    const authors = republicationAuthors(formRef.current)
    if (!authors.length) authors.push({ name: '', bio: '', photo_url: '', profile_url: '' })
    setRepublicationAuthors(authors.map((a, i) => i === index ? { ...a, ...patch } : a))
  }

  function handleToggleRepublication(checked) {
    const f = formRef.current
    const emptyAuthor = { author_id: null, author_name: '', author_photo_url: '', author_profile_url: '', author_bio: '' }
    if (checked) {
      parlorAuthorRef.current = Object.fromEntries(Object.keys(emptyAuthor).map(k => [k, f[k] || emptyAuthor[k]]))
      batchUpdate({ ...emptyAuthor, is_republished: true, author_name: originalAuthorRef.current })
    } else {
      originalAuthorRef.current = f.author_name || ''
      batchUpdate({ ...emptyAuthor, ...parlorAuthorRef.current, is_republished: false })
    }
  }

  function handleSelectWriter(writer) {
    if (!writer) {
      batchUpdate({ author_id: null, author_name: '', author_photo_url: '', author_profile_url: '', author_bio: '' })
    } else {
      batchUpdate({
        author_id: writer.id,
        author_name: writer.name || '',
        author_photo_url: writer.photo_url || '',
        author_profile_url: writer.profile_url || '',
        author_bio: writer.bio || '',
      })
    }
  }

  function toLocalInput(iso) {
    if (!iso) return ''
    const d = new Date(iso)
    const pad = n => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  }

  function formatScheduled(iso) {
    if (!iso) return ''
    const d = new Date(iso)
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: EASTERN_TIME_ZONE }) +
      ' · ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: EASTERN_TIME_ZONE, timeZoneName: 'shortGeneric' })
  }

  async function handleSchedule() {
    if (!scheduleDraft || saving) return
    const creditError = republicationError(formRef.current)
    if (creditError) { setSaveError(creditError); return }
    const isoDate = new Date(scheduleDraft).toISOString()
    const ok = await performSave({ scheduled_at: isoDate, published: false })
    if (ok) {
      setForm(prev => ({ ...prev, scheduled_at: isoDate, published: false }))
      setSchedulingOpen(false)
    }
  }

  async function handleClearSchedule() {
    const ok = await performSave({ scheduled_at: null })
    if (ok) setForm(prev => ({ ...prev, scheduled_at: null }))
  }

  const { words, chars, mins } = getTextStats(form.body)
  const isScheduled = !!form.scheduled_at && !form.published

  return (
    <div style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: '#0a0a0a' }}>

      {/* ─── Top bar ─────────────────────────────────────────── */}
      <div style={{
        height: '52px', flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 20px',
        borderBottom: '1px solid rgba(242,184,198,0.1)',
        background: '#0a0a0a',
        gap: '16px',
      }}>
        {/* Left: breadcrumb */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexShrink: 0 }}>
          <Link href="/admin/articles" style={{ color: '#aaa', textDecoration: 'none', fontSize: '12px', letterSpacing: '0.02em' }}>
            ← Articles
          </Link>
          {form.title && (
            <>
              <span style={{ color: '#555', fontSize: '12px' }}>/</span>
              <span style={{ fontSize: '12px', color: '#aaa', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {form.title}
              </span>
            </>
          )}
        </div>

        {/* Center: word count */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontSize: '11px', color: '#aaa' }}>
          {words > 0 && (
            <span style={{ fontFamily: "'Source Serif 4', Georgia, serif" }}>
              {words.toLocaleString()} words · {mins} min read
            </span>
          )}
          {saveError && (
            <span style={{ color: '#e07070', maxWidth: '220px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {saveError}
            </span>
          )}
        </div>

        {/* Right: autosave + badge + buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
          <span style={{
            fontSize: '11px', fontFamily: "'Source Serif 4', Georgia, serif",
            color: saving ? '#666' : isDirty ? '#8a6f2a' : '#3a5a3a',
            minWidth: '100px', textAlign: 'right',
          }}>
            {saving ? 'Saving…' : isDirty ? 'Unsaved changes' : (savedDisplay || '')}
          </span>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: '5px',
            padding: '4px 10px', borderRadius: '20px', fontSize: '11px',
            background: form.published ? 'rgba(242,184,198,0.12)' : isScheduled ? 'rgba(160,180,242,0.12)' : 'rgba(255,255,255,0.05)',
            color: form.published ? '#f2b8c6' : isScheduled ? '#a0b4f2' : '#555',
          }}>
            <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: form.published ? '#f2b8c6' : isScheduled ? '#a0b4f2' : '#444' }} />
            {form.published ? 'Published' : isScheduled ? 'Scheduled' : 'Draft'}
          </span>
          <button onClick={handleSaveDraft} disabled={saving} style={{ background: 'none', border: '1px solid rgba(255,255,255,0.12)', color: '#888', padding: '7px 16px', borderRadius: '6px', fontSize: '12px', cursor: saving ? 'not-allowed' : 'pointer', fontFamily: "'Source Serif 4', Georgia, serif", opacity: saving ? 0.6 : 1 }}>
            Save Draft
          </button>
          <button onClick={handlePreview} disabled={saving} style={{ background: 'none', border: '1px solid rgba(255,255,255,0.12)', color: '#888', padding: '7px 16px', borderRadius: '6px', fontSize: '12px', cursor: saving ? 'not-allowed' : 'pointer', fontFamily: "'Source Serif 4', Georgia, serif", opacity: saving ? 0.6 : 1 }}>
            Preview
          </button>
          <button onClick={handlePublish} disabled={saving} style={{ background: '#f2b8c6', color: '#0a0a0a', border: 'none', padding: '7px 18px', borderRadius: '6px', fontSize: '12px', fontWeight: '600', cursor: saving ? 'not-allowed' : 'pointer', fontFamily: "'Source Serif 4', Georgia, serif", opacity: saving ? 0.7 : 1 }}>
            {form.published ? 'Save & Publish' : 'Publish'}
          </button>
        </div>
      </div>

      {/* ─── Content row ─────────────────────────────────────── */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden', minHeight: 0 }}>

        {/* Writing surface */}
        <div style={{ flex: 1, overflowY: 'auto', background: '#fff', padding: '56px 40px 80px' }}>
          <div>

            <AutoTextarea
              value={form.title}
              onChange={e => update('title', e.target.value)}
              placeholder="Article title…"
              style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: '46px', fontWeight: '700', color: '#0a0a0a', lineHeight: '1.15', letterSpacing: '-0.02em', marginBottom: '10px' }}
            />

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '28px' }}>
              <span style={{ fontSize: '11px', color: '#bbb', fontFamily: "'Source Serif 4', Georgia, serif" }}>/</span>
              <input
                type="text"
                value={form.slug}
                onChange={e => { slugTouchedRef.current = true; update('slug', e.target.value) }}
                placeholder="article-slug"
                style={{ flex: 1, border: 'none', outline: 'none', background: 'transparent', fontSize: '13px', color: '#aaa', fontFamily: "'Source Serif 4', Georgia, serif" }}
              />
            </div>

            <AutoTextarea
              value={form.subtitle}
              onChange={e => update('subtitle', e.target.value)}
              placeholder="Subtitle…"
              style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: '22px', fontWeight: '400', color: '#333', lineHeight: '1.4', marginBottom: '16px' }}
            />

            <AutoTextarea
              value={form.excerpt}
              onChange={e => update('excerpt', e.target.value)}
              placeholder="Excerpt — shown in article previews and cards…"
              style={{ fontFamily: "'Source Serif 4', Georgia, serif", fontSize: '16px', color: '#666', lineHeight: '1.65', marginBottom: '8px' }}
            />

            <SectionDivider label={form.template === 'custom' ? 'Custom React' : 'Body'} />
            {form.template === 'custom' ? (
              <div>
                <textarea
                  value={form.body || ''}
                  onChange={e => update('body', e.target.value)}
                  placeholder={'// Custom React component code\n// This overrides the standard article template\n// File will be saved to app/post/_custom/[slug].jsx'}
                  style={{
                    width: '100%', minHeight: '420px',
                    background: '#1a1a1a', color: '#e0e0e0',
                    fontFamily: 'monospace', fontSize: '13px', lineHeight: '1.65',
                    padding: '16px', border: '1px solid rgba(255,255,255,0.08)',
                    borderRadius: '8px', resize: 'vertical', outline: 'none',
                    boxSizing: 'border-box', tabSize: 2,
                  }}
                  onKeyDown={e => {
                    if (e.key === 'Tab') {
                      e.preventDefault()
                      const { selectionStart: s, selectionEnd: end, value: v } = e.target
                      const next = v.slice(0, s) + '  ' + v.slice(end)
                      update('body', next)
                      requestAnimationFrame(() => { e.target.selectionStart = e.target.selectionEnd = s + 2 })
                    }
                  }}
                />
                <div style={{ marginTop: '10px', fontSize: '12px', color: '#555', fontStyle: 'italic', fontFamily: "'Source Serif 4', Georgia, serif" }}>
                  Place your component at app/post/_custom/{form.slug || '[slug]'}.jsx — the body field is not used for custom React articles
                </div>
              </div>
            ) : (
              <RichTextEditor
                content={form.body}
                onChange={val => update('body', val)}
                placeholder="Write your article…"
              />
            )}
          </div>
        </div>

        {/* ─── Sidebar (right) ───────────────────────────────── */}
        <aside style={{ width: '292px', flexShrink: 0, overflowY: 'auto', background: '#111', borderLeft: '1px solid #1c1c1c' }}>

          {/* Member post — gating checklist */}
          {form.media_type === 'member_post' && (
            <div style={{ padding: '14px 16px', borderBottom: '1px solid #1c1c1c', background: 'rgba(196,54,74,0.10)' }}>
              <div style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.1em', color: '#f2b8c6', fontWeight: 700, marginBottom: '8px' }}>Member post</div>
              <div style={{ fontSize: '11.5px', color: '#999', lineHeight: 1.5, marginBottom: '10px' }}>Needs the disclaimer block and the author’s approval before it can publish. It won’t appear in the hero, featured slots, or print.</div>

              <div style={{ fontSize: '12px', color: hasDisclaimerBlock(form.body) ? '#6ec99a' : '#e07070', marginBottom: '4px' }}>
                {hasDisclaimerBlock(form.body) ? '✓ Disclaimer block present' : '✗ Disclaimer block missing'}
              </div>
              {!hasDisclaimerBlock(form.body) && (
                <button onClick={async () => { update('body', withDisclaimer(formRef.current.body)); await performSave({}) }} style={{ background: 'none', border: '1px solid rgba(242,184,198,0.4)', color: '#f2b8c6', padding: '5px 12px', borderRadius: '6px', fontSize: '11.5px', cursor: 'pointer', fontFamily: "'Source Serif 4', Georgia, serif", marginBottom: '4px' }}>Re-insert disclaimer</button>
              )}

              <div style={{ fontSize: '12px', color: form.author_approved_at ? '#6ec99a' : '#e0b070', margin: '10px 0 4px' }}>
                {form.author_approved_at ? `✓ Author approved` : '⧗ Awaiting author approval'}
              </div>
              {!form.author_approved_at && (
                <button onClick={requestAuthorApproval} disabled={approvalBusy} style={{ background: 'none', border: '1px solid rgba(255,255,255,0.15)', color: '#bbb', padding: '5px 12px', borderRadius: '6px', fontSize: '11.5px', cursor: 'pointer', fontFamily: "'Source Serif 4', Georgia, serif" }}>{approvalBusy ? 'Sending…' : 'Request author approval'}</button>
              )}
            </div>
          )}

          {/* Status */}
          <SideSection title="Status">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '13px', color: form.published ? '#f2b8c6' : '#666', fontFamily: "'Source Serif 4', Georgia, serif" }}>
                {form.published ? 'Published' : 'Draft'}
              </span>
              <Toggle checked={form.published} onChange={v => update('published', v)} />
            </div>
            <div style={{ marginTop: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: form.featured ? '#f2b8c6' : '#666', fontFamily: "'Source Serif 4', Georgia, serif" }}>
                Featured
                <span
                  title="Marks this article as the featured piece for its Vertical. Only one article per vertical can be featured at a time — enabling this automatically demotes the previous featured article. Make sure the Vertical is set below for this to take effect."
                  style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '15px', height: '15px', borderRadius: '50%', border: '1px solid #6a6a6a', color: '#9a9a9a', fontSize: '10px', fontStyle: 'italic', fontFamily: 'Georgia, serif', cursor: 'help', flexShrink: 0 }}
                >i</span>
              </span>
              <Toggle checked={form.featured} onChange={v => update('featured', v)} />
            </div>

            {/* Publish date */}
            <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid rgba(255,255,255,0.04)' }}>
              <SideLabel>Publish date</SideLabel>
              <div style={{ marginTop: '6px' }}>
                <SideDatePicker
                  value={form.date_published || ''}
                  onChange={val => update('date_published', val)}
                />
              </div>
            </div>

            {/* Schedule */}
            <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid rgba(255,255,255,0.04)' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={isScheduled || schedulingOpen}
                  onChange={e => {
                    if (e.target.checked) {
                      setSchedulingOpen(true)
                      setScheduleDraft(form.scheduled_at ? toLocalInput(form.scheduled_at) : '')
                    } else {
                      setSchedulingOpen(false)
                      setScheduleDraft('')
                      if (form.scheduled_at) handleClearSchedule()
                    }
                  }}
                  style={{ width: '14px', height: '14px', accentColor: '#f2b8c6', cursor: 'pointer', flexShrink: 0 }}
                />
                <span style={{ fontSize: '13px', color: isScheduled && !schedulingOpen ? '#a0b4f2' : '#888', fontFamily: "'Source Serif 4', Georgia, serif" }}>
                  {isScheduled && !schedulingOpen
                    ? `Scheduled: ${formatScheduled(form.scheduled_at)}`
                    : 'Schedule for later'}
                </span>
              </label>
              {schedulingOpen && (
                <div style={{ marginTop: '12px' }}>
                  <SideDatePicker
                    value={scheduleDraft ? scheduleDraft.split('T')[0] : ''}
                    minDate={toLocalInput(new Date().toISOString()).slice(0, 10)}
                    placeholder="Select date…"
                    onChange={dateVal => {
                      if (!dateVal) { setScheduleDraft(''); return }
                      const time = scheduleDraft.split('T')[1] || '12:00'
                      setScheduleDraft(`${dateVal}T${time}`)
                    }}
                  />
                  <input
                    type="time"
                    value={scheduleDraft ? scheduleDraft.split('T')[1] || '' : ''}
                    onChange={e => {
                      const datePart = scheduleDraft.split('T')[0] || toLocalInput(new Date().toISOString()).slice(0, 10)
                      setScheduleDraft(`${datePart}T${e.target.value}`)
                    }}
                    style={{ ...sideInput, marginTop: '8px', marginBottom: '8px', accentColor: '#f2b8c6' }}
                  />
                  {scheduleDraft && (
                    <button
                      type="button"
                      onClick={handleSchedule}
                      disabled={saving}
                      style={{
                        width: '100%', padding: '8px',
                        background: 'rgba(160,180,242,0.15)',
                        border: '1px solid rgba(160,180,242,0.3)',
                        borderRadius: '6px', color: '#a0b4f2',
                        fontSize: '12px', fontWeight: '600',
                        cursor: saving ? 'not-allowed' : 'pointer',
                        fontFamily: "'Source Serif 4', Georgia, serif",
                        opacity: saving ? 0.7 : 1,
                      }}
                    >
                      {saving ? 'Saving…' : isScheduled ? 'Reschedule' : 'Schedule'}
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Template */}
            <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid rgba(255,255,255,0.04)' }}>
              <SideLabel>Template</SideLabel>
              {[
                { value: 'standard', label: 'Standard' },
                { value: 'custom', label: 'Custom React' },
              ].map(({ value, label }) => (
                <label key={value} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name="template"
                    value={value}
                    checked={form.template === value}
                    onChange={() => update('template', value)}
                    style={{ accentColor: '#f2b8c6', cursor: 'pointer', flexShrink: 0 }}
                  />
                  <span style={{ fontSize: '13px', color: '#888', fontFamily: "'Source Serif 4', Georgia, serif" }}>
                    {label}
                  </span>
                </label>
              ))}
              {form.template === 'custom' && (
                <div style={{ fontSize: '10px', color: '#3a3a3a', fontFamily: "'Source Serif 4', Georgia, serif", lineHeight: '1.5', marginTop: '4px' }}>
                  Place component at app/post/_custom/{form.slug || '<slug>'}.jsx
                </div>
              )}
            </div>

            {/* Article-level paywall */}
            <div style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid rgba(255,255,255,0.04)' }}>
              <SideLabel>Access</SideLabel>
              <div style={{ display: 'flex', gap: '4px', marginBottom: '10px' }}>
                {[
                  { value: 'free', label: 'Free' },
                  { value: 'paywall', label: 'Paywall' },
                ].map(({ value, label }) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => handlePaywallTypeChange(value)}
                    style={{
                      flex: 1, padding: '6px 4px', border: 'none', borderRadius: '5px',
                      cursor: 'pointer', fontSize: '11px',
                      background: form.paywall_type === value ? 'rgba(242,184,198,0.2)' : 'rgba(255,255,255,0.04)',
                      color: form.paywall_type === value ? '#f2b8c6' : '#555',
                      fontFamily: "'Source Serif 4', Georgia, serif",
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {form.paywall_type === 'paywall' && (
                <>
                  <div style={{ marginBottom: '8px' }}>
                    <SideLabel>Single Use Access Price</SideLabel>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '3px' }}>
                      <span style={{ fontSize: '12px', color: '#555' }}>$</span>
                      <input
                        type="text"
                        value={form.paywall_price}
                        onChange={e => update('paywall_price', e.target.value)}
                        placeholder="2.50"
                        style={{ ...sideInput, width: '80px', padding: '5px 8px', textAlign: 'right' }}
                      />
                    </div>
                  </div>
                  {/* Stripe status */}
                  {stripeStatus && (
                    <div style={{
                      fontSize: '10px', fontFamily: "'Source Serif 4', Georgia, serif",
                      color: stripeStatus === 'done' ? '#4a7a4a' : stripeStatus === 'error' ? '#c05050' : '#666',
                      marginBottom: '8px',
                    }}>
                      {stripeStatus === 'creating' && 'Creating payment…'}
                      {stripeStatus === 'done' && 'Payment set up ✓'}
                      {stripeStatus === 'error' && `Payment setup failed — ${stripeError}`}
                    </div>
                  )}
                  {/* Plan inclusion */}
                  <div style={{ paddingTop: '10px', borderTop: '1px solid rgba(255,255,255,0.04)' }}>
                    <div style={{ fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.14em', color: '#444', marginBottom: '8px', fontFamily: "'Source Serif 4', Georgia, serif" }}>
                      Included in plans
                    </div>
                    {["Reader's Circle", 'Printing Press'].map(plan => {
                      const checked = (form.plan_access || []).includes(plan)
                      return (
                        <label key={plan} style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const current = form.plan_access || []
                              update('plan_access', checked
                                ? current.filter(p => p !== plan)
                                : [...current, plan]
                              )
                            }}
                            style={{ width: '13px', height: '13px', accentColor: '#f2b8c6', cursor: 'pointer', flexShrink: 0 }}
                          />
                          <span style={{ fontSize: '12px', color: '#888', fontFamily: "'Source Serif 4', Georgia, serif" }}>
                            {plan}
                          </span>
                        </label>
                      )
                    })}
                    <div style={{ fontSize: '10px', color: '#3a3a3a', fontFamily: "'Source Serif 4', Georgia, serif", lineHeight: '1.5', marginTop: '6px' }}>
                      Members with these plans get free access to this content
                    </div>
                  </div>
                </>
              )}
            </div>
          </SideSection>

          {/* Cover Image */}
          <SideSection title="Cover Image">
            <CoverImagePicker value={form.cover_image_url} onChange={v => update('cover_image_url', v)} />
            {form.cover_image_url && (
              <div style={{ marginTop: '10px' }}>
                <CardImagePositionPicker src={form.cover_image_url} value={form.card_image_position} disabled={!cardPositionReady} onChange={v => update('card_image_position', v)} />
                <SideInput label="Alt Text" value={form.cover_image_alt} onChange={v => update('cover_image_alt', v)} placeholder="Describe the image…" />
                <SideInput label="Caption" value={form.cover_image_caption} onChange={v => update('cover_image_caption', v)} placeholder="Optional caption…" />
              </div>
            )}
          </SideSection>

          {/* Author */}
          <SideSection title="Author">
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 12, color: '#ccc', lineHeight: 1.6, marginBottom: 14 }}>
              <input type="checkbox" disabled={republicationReady !== true} checked={!!form.is_republished} onChange={e => handleToggleRepublication(e.target.checked)} style={{ accentColor: '#f2b8c6', marginTop: 3 }} />
              Republished Article
            </label>
            {republicationReady === false && <p style={{ color: '#bbb', fontSize: 11, lineHeight: 1.5 }}>Republication is unavailable. Check its database migration or connection, then reload. Ordinary articles can still be saved.</p>}
            {!form.is_republished && <>
              <WriterSelector supabase={supabase} authorId={form.author_id} onSelect={handleSelectWriter} />
              {!form.author_id && !form.author_name && <p style={{ color: '#888', fontSize: 11, lineHeight: 1.5 }}>The Parlor Editors</p>}
            </>}
            {form.is_republished && <>
              {republicationAuthorsReady === true ? <>
                {(republicationAuthors(form).length ? republicationAuthors(form) : [{ name: '', bio: '', photo_url: '', profile_url: '' }]).map((author, index) => <div key={index} style={{ borderBottom: '1px solid rgba(255,255,255,.08)', paddingBottom: 14, marginBottom: 14 }} data-republication-author-editor>
                  <SideInput label={`Original author ${index + 1}`} value={author.name} onChange={v => editRepublicationAuthor(index, { name: v })} placeholder={index === 0 ? 'Original author’s full name' : 'Additional author’s full name'} />
                  <SideTextarea label="Author bio (optional)" value={author.bio} onChange={v => editRepublicationAuthor(index, { bio: v })} placeholder="About this author…" rows={5} />
                  <SideLabel>Author photo (optional)</SideLabel>
                  <CoverImagePicker value={author.photo_url} onChange={v => editRepublicationAuthor(index, { photo_url: v })} folder="republished-authors" addLabel={`+ Add author ${index + 1} photo`} />
                  <SideInput label="Author website or profile (optional)" value={author.profile_url} onChange={v => editRepublicationAuthor(index, { profile_url: v })} placeholder="https://…" />
                  {index > 0 && <button type="button" onClick={() => setRepublicationAuthors(republicationAuthors(formRef.current).filter((_, i) => i !== index))} style={{ background: 'none', color: '#e5a7b8', border: '1px solid #59434a', borderRadius: 6, padding: '6px 10px', cursor: 'pointer' }}>Remove author {index + 1}</button>}
                </div>)}
                <button type="button" onClick={() => { const authors = republicationAuthors(formRef.current); if (!authors.length) authors.push({ name: '', bio: '', photo_url: '', profile_url: '' }); setRepublicationAuthors([...authors, { name: '', bio: '', photo_url: '', profile_url: '' }]) }} style={{ background: 'none', color: '#f2b8c6', border: '1px solid #59434a', borderRadius: 6, padding: '8px 12px', marginBottom: 16, cursor: 'pointer' }}>+ Add another author</button>
              </> : <>
                <SideInput label="Original author" value={form.author_name} onChange={v => update('author_name', v)} placeholder="Original author’s full name" />
                {republicationAuthorsReady === false && <p style={{ color: '#bbb', fontSize: 11, lineHeight: 1.5 }}>Additional authors and bios require the republication authors migration. Existing single-author editing still works.</p>}
              </>}

              <SideInput label="Republished from: publication name" value={form.original_publication_name} onChange={v => update('original_publication_name', v)} placeholder="Publication name" />
              <SideLabel>Publication logo (optional)</SideLabel>
              <CoverImagePicker value={form.original_publication_logo_url} onChange={v => update('original_publication_logo_url', v)} folder="publication-logos" addLabel="+ Add publication logo" />
              <SideInput label="Publication website (optional)" value={form.original_publication_url} onChange={v => update('original_publication_url', v)} placeholder="https://…" />
              <SideInput label="Original article link (optional)" value={form.original_article_url} onChange={v => update('original_article_url', v)} placeholder="https://…" />
              <SideInput label="Original publication date (optional)" type="date" value={form.original_publication_date} onChange={v => update('original_publication_date', v)} />
              <SideInput label="License or permission (optional)" value={form.republication_license} onChange={v => update('republication_license', v)} placeholder="e.g. Republished with permission" />
              <SideInput label="License link (optional)" value={form.republication_license_url} onChange={v => update('republication_license_url', v)} placeholder="https://…" />
            </>}
          </SideSection>

          {/* Classification */}
          <SideSection title="Classification">
            <div style={{ marginBottom: '12px' }}>
              <SideLabel>Vertical</SideLabel>
              <DarkSelect value={form.vertical} onChange={v => update('vertical', v)} options={VERTICALS} noneLabel="Select vertical" />
            </div>
            <div style={{ marginBottom: '12px' }}>
              <SideLabel>Category</SideLabel>
              <DarkSelect value={form.article_category} onChange={v => update('article_category', v)} options={ARTICLE_CATEGORIES} noneLabel="Select category" />
            </div>
            <div style={{ marginBottom: '12px' }}>
              <SideLabel>Theme</SideLabel>
              <DarkSelect value={form.theme} onChange={v => update('theme', v)} options={libraryThemes} noneLabel="No theme" action={{ label: '+ Add a theme…', onClick: addTheme }} />
              {showThemeModal && (
                <div onClick={() => setShowThemeModal(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
                  <div onClick={e => e.stopPropagation()} style={{ background: '#161616', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12, padding: 24, width: 380, maxWidth: '92vw', boxShadow: '0 20px 60px rgba(0,0,0,0.5)' }}>
                    <div style={{ fontFamily: "'Playfair Display', Georgia, serif", fontSize: 19, fontWeight: 700, color: '#fff', marginBottom: 5 }}>New theme</div>
                    <div style={{ fontSize: 12.5, color: '#888', marginBottom: 16, fontFamily: "'Source Serif 4', Georgia, serif" }}>Adds a Library theme, available on every article.</div>
                    <input autoFocus value={themeInput}
                      onChange={e => { setThemeInput(e.target.value); setThemeError('') }}
                      onKeyDown={e => { if (e.key === 'Enter') submitTheme(); if (e.key === 'Escape') setShowThemeModal(false) }}
                      placeholder="Theme name" style={{ ...sideInput, padding: '10px 12px', fontSize: 14 }} />
                    <textarea value={themeDesc}
                      onChange={e => setThemeDesc(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Escape') setShowThemeModal(false) }}
                      placeholder="Description — shown on the Library theme page (optional)" rows={3}
                      style={{ ...sideInput, padding: '10px 12px', fontSize: 14, marginTop: 10, resize: 'vertical' }} />
                    {themeError && <div style={{ color: '#e88', fontSize: 12.5, marginTop: 9, fontFamily: "'Source Serif 4', Georgia, serif" }}>{themeError}</div>}
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
                      <button onClick={() => setShowThemeModal(false)} style={{ background: 'none', border: '1px solid rgba(255,255,255,0.14)', color: '#bbb', borderRadius: 7, padding: '8px 16px', fontSize: 13, cursor: 'pointer', fontFamily: "'Source Serif 4', Georgia, serif" }}>Cancel</button>
                      <button onClick={submitTheme} disabled={themeBusy || !themeInput.trim()} style={{ background: '#f2b8c6', border: 'none', color: '#0a0a0a', borderRadius: 7, padding: '8px 18px', fontSize: 13, fontWeight: 600, cursor: themeInput.trim() ? 'pointer' : 'default', opacity: themeInput.trim() ? 1 : 0.6, fontFamily: "'Source Serif 4', Georgia, serif" }}>{themeBusy ? 'Adding…' : 'Add theme'}</button>
                    </div>
                  </div>
                </div>
              )}
            </div>
            <SideInput label="Tags" value={form.tags} onChange={v => update('tags', v)} placeholder="comma, separated" />
            <label style={{ display: 'flex', alignItems: 'center', gap: '9px', marginTop: '14px', cursor: 'pointer', userSelect: 'none' }}>
              <input
                type="checkbox"
                checked={!!form.in_library}
                onChange={e => update('in_library', e.target.checked)}
                style={{ width: '15px', height: '15px', accentColor: '#f2b8c6', cursor: 'pointer' }}
              />
              <span style={{ fontSize: '12.5px', color: '#bbb', fontFamily: "'Source Serif 4', Georgia, serif" }}>
                Include in member Library
              </span>
            </label>
            <div style={{ marginTop: '16px' }}>
              <SideLabel>Editor’s note <span style={{ color: '#555', textTransform: 'none', letterSpacing: 0 }}>· optional</span></SideLabel>
              <textarea value={form.editor_note} onChange={e => update('editor_note', e.target.value)} rows={3}
                placeholder="A note from the editors, shown on the Library page."
                style={{ ...sideInput, resize: 'vertical', lineHeight: 1.5, minHeight: '64px' }} />
            </div>
            <div style={{ marginTop: '12px' }}>
              <SideLabel>Discussion prompt <span style={{ color: '#555', textTransform: 'none', letterSpacing: 0 }}>· optional</span></SideLabel>
              <textarea value={form.discussion_prompt} onChange={e => update('discussion_prompt', e.target.value)} rows={3}
                placeholder="A question to spark discussion in the Reading Room."
                style={{ ...sideInput, resize: 'vertical', lineHeight: 1.5, minHeight: '64px' }} />
            </div>
          </SideSection>

          {/* Issue */}
          <SideSection title="Issue">
            <IssuePicker
              supabase={supabase}
              issueId={form.issue_id}
              onSelect={id => batchUpdate({ issue_id: id, section_id: null })}
            />
            {form.issue_id && (
              <div style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid rgba(255,255,255,0.04)' }}>
                <SideLabel>Section</SideLabel>
                <div style={{ marginTop: '6px' }}>
                  <SectionPicker
                    supabase={supabase}
                    issueId={form.issue_id}
                    sectionId={form.section_id}
                    onSelect={id => update('section_id', id)}
                  />
                </div>
              </div>
            )}
          </SideSection>

          {/* SEO */}
          <SideSection title="SEO">
            <SideInput label="Meta Title" value={form.meta_title} onChange={v => update('meta_title', v)} placeholder="Override page title" />
            <SideTextarea label="Meta Description" value={form.meta_description} onChange={v => update('meta_description', v)} placeholder="For search engines…" rows={3} />
          </SideSection>

          {/* Post Info */}
          <div style={{ borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
            <button type="button" onClick={() => setPostInfoOpen(v => !v)} style={{ width: '100%', padding: '14px 20px', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.18em', color: '#444', fontFamily: "'Source Serif 4', Georgia, serif" }}>
                Post Info
              </span>
              <span style={{ fontSize: '10px', color: '#333' }}>{postInfoOpen ? '▾' : '▸'}</span>
            </button>
            {postInfoOpen && (
              <div style={{ padding: '0 20px 16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <PostStat label="Words" value={words > 0 ? words.toLocaleString() : '0'} />
                <PostStat label="Reading time" value={words > 0 ? `${mins} min` : '—'} />
                <PostStat label="Characters" value={chars > 0 ? chars.toLocaleString() : '0'} />
                <PostStat label="Last modified" value={lastSavedAt ? easternDateTime(lastSavedAt, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : form.updated_at ? easternDateTime(form.updated_at, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'} />
                <PostStat label="Created" value={form.created_at ? new Date(form.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—'} />
                {savedId && <PostStat label="Article ID" value={savedId.slice(0, 8) + '…'} mono />}
              </div>
            )}
          </div>

          <section style={{ padding: 20, borderTop: '1px solid #333' }}>
            <h3 style={{ fontSize: 14, margin: '0 0 12px' }}>Social post graphic</h3>
            <p style={{ fontSize: 12, color: '#aaa', lineHeight: 1.5 }}>Download for manual social posts. Shared article links use the cover image, headline, and subtitle.</p>
            {!savedId && <p style={{ fontSize: 12, color: '#aaa' }}>Generated automatically when you first save this article.</p>}
            {shareCardBusy && <p role="status" style={{ fontSize: 12, color: '#aaa' }}>Generating share card…</p>}
            {shareCard && <><img src={shareCard} alt="Article social share card preview" style={{ display: 'block', width: '100%', borderRadius: 6 }} /><a href={shareCard} download={`${form.slug || 'article'}-share.png`} style={{ display: 'inline-block', marginTop: 10, color: '#f2b8c6', fontSize: 12 }}>Download share card</a></>}
            {shareCardError && <><p role="alert" style={{ color: '#e07070', fontSize: 12 }}>{shareCardError}</p><button type="button" onClick={() => setShareCardRetry(value => value + 1)}>Retry share card</button></>}
          </section>

          {/* Delete */}
          {savedId && (
            <div style={{ padding: '20px' }}>
              <button onClick={handleDelete} style={{ width: '100%', background: 'none', border: '1px solid rgba(224,112,112,0.2)', color: '#7a4040', padding: '9px', borderRadius: '6px', fontSize: '12px', cursor: 'pointer', fontFamily: "'Source Serif 4', Georgia, serif" }}>
                Delete Article
              </button>
            </div>
          )}
        </aside>
      </div>

      {/* Preview modal */}
      {previewUrl && (
        <div style={{
          position: 'fixed', inset: 0, zIndex: 9999,
          display: 'flex', flexDirection: 'column',
          background: '#000',
        }}>
          <iframe
            src={previewUrl}
            style={{ flex: 1, width: '100%', border: 'none', background: '#fff' }}
          />
        </div>
      )}
    </div>
  )
}
