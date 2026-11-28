'use client'

import { useRef } from 'react'
import { cardImagePosition } from '../../../../lib/articleCardImage'

export default function CardImagePositionPicker({ src, value, onChange, disabled }) {
  const drag = useRef(null)
  const [x, y] = cardImagePosition(value).split(' ').map(Number.parseFloat)
  const set = (nextX, nextY) => onChange(`${Math.round(Math.max(0, Math.min(100, nextX)))}% ${Math.round(Math.max(0, Math.min(100, nextY)))}%`)
  return <fieldset disabled={disabled} style={{ border: 0, padding: 0, margin: '16px 0', color: '#ccc', fontSize: 12 }}>
    <legend style={{ marginBottom: 8 }}>Content card crop</legend>
    <div style={{ overflow: 'hidden', aspectRatio: '16 / 9', background: '#222', cursor: disabled ? 'default' : 'grab', touchAction: 'none' }}
      onPointerDown={e => {
        if (disabled) return
        const image = e.currentTarget.firstChild
        const rect = e.currentTarget.getBoundingClientRect()
        const scale = Math.max(rect.width / image.naturalWidth, rect.height / image.naturalHeight)
        drag.current = { px: e.clientX, py: e.clientY, x, y, overflowX: image.naturalWidth * scale - rect.width, overflowY: image.naturalHeight * scale - rect.height }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={e => {
        const d = drag.current
        if (!d) return
        set(d.overflowX > 1 ? d.x - (e.clientX - d.px) / d.overflowX * 100 : d.x, d.overflowY > 1 ? d.y - (e.clientY - d.py) / d.overflowY * 100 : d.y)
      }} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}>
      <img src={src} alt="Content card crop preview" draggable={false} style={{ width: '100%', height: '100%', display: 'block', objectFit: 'cover', objectPosition: cardImagePosition(value) }} />
    </div>
    <p style={{ lineHeight: 1.5 }}>Drag the image or use the sliders. Only content cards change.</p>
    {[['Horizontal position', x, n => set(n, y)], ['Vertical position', y, n => set(x, n)]].map(([label, n, change]) => <label key={label} style={{ display: 'block', marginTop: 8 }}>{label}<input aria-label={label} type="range" min="0" max="100" value={n} onChange={e => change(Number(e.target.value))} style={{ width: '100%', accentColor: '#f2b8c6' }} /></label>)}
    <button type="button" onClick={() => set(50, 50)} style={{ fontSize: 12, color: '#f2b8c6', background: 'none', border: '1px solid #59434a', borderRadius: 4, padding: '5px 10px', marginTop: 8 }}>Reset to center</button>
    {disabled && <p>Card positioning requires the article card image database migration.</p>}
  </fieldset>
}
