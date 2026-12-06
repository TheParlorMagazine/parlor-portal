'use client'

import { useCallback, useId, useRef, useState } from 'react'
import { publicEventPath, publicEventWhen } from '../../lib/publicEvents'
import styles from './publicEvents.module.css'

export default function FeaturedEvents({ events = [], upcoming = [], scrolling = false }) {
  const drawerId = useId()
  const toggleRef = useRef(null)
  const [hovering, setHovering] = useState(false)
  const [pinned, setPinned] = useState(false)
  const open = hovering || pinned
  const setDrawerPanel = useCallback(panel => {
    if (panel) panel.inert = !open
  }, [open])

  const [featured] = events
  if (!featured) return null
  const others = [...new Map([...upcoming, ...events].map(event => [event.id, event])).values()]
    .filter(event => event.id !== featured.id)
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
    .slice(0, 2)

  return (
    <section className={styles.home} aria-label="Upcoming events">
      <div className={scrolling ? `${styles.homeLayout} ${styles.stripScrolling}` : styles.homeLayout}>
        <article className={styles.feature}>
          {featured.cover_image_url && <img className={styles.poster} src={featured.cover_image_url} alt={featured.title} />}
          <div className={styles.copy}>
            <h2>Featured event</h2>
            {!featured.cover_image_url && <p>{featured.title}</p>}
            <time className={styles.date} dateTime={featured.starts_at}>{publicEventWhen(featured.starts_at)}</time>
            {featured.blurb && <p className={styles.featureBlurb}>{featured.blurb}</p>}
            <div className={styles.featureActions}>
              <a className={styles.action} href={publicEventPath(featured)} aria-label={`Event details for ${featured.title}`}>Event details →</a>
              {!others.length && <a className={styles.all} href="/events">All events →</a>}
            </div>
          </div>
        </article>
        {others.length > 0 && (
          <div
            className={styles.upcomingDrawer}
            data-open={open}
            onPointerEnter={event => { if (event.pointerType === 'mouse') setHovering(true) }}
            onPointerLeave={event => {
              setHovering(false)
              const focused = document.activeElement
              if (focused !== toggleRef.current && event.currentTarget.contains(focused)) setPinned(true)
            }}
            onKeyDown={event => {
              if (event.key !== 'Escape' || !open) return
              setHovering(false)
              setPinned(false)
              toggleRef.current?.focus()
            }}
          >
            <button
              ref={toggleRef}
              type="button"
              className={styles.drawerToggle}
              aria-label={open ? "Close upcoming events" : "Upcoming events"}
              aria-expanded={open}
              aria-controls={drawerId}
              onClick={() => { setPinned(!pinned); setHovering(false) }}
            >
              <span className={styles.drawerChevron} aria-hidden="true" />
              {!open && <span>Upcoming events</span>}
            </button>
            <section id={drawerId} className={styles.other} aria-label="Other upcoming events" aria-hidden={!open} ref={setDrawerPanel}>
              <h2>Other upcoming events</h2>
              <ul>
                {others.map((event, index) => (
                  <li key={event.id}>
                    <a href={publicEventPath(event)}>
                      {index === 0 && event.cover_image_url && <img className={styles.banner} src={event.cover_image_url} alt="" />}
                      {event.title}
                    </a>
                    <time className={styles.date} dateTime={event.starts_at}>{publicEventWhen(event.starts_at)}</time>
                  </li>
                ))}
              </ul>
              <a className={styles.action} href="/events">All events →</a>
            </section>
          </div>
        )}
      </div>
    </section>
  )
}
