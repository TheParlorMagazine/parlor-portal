'use client'

import { EASTERN_TIME_ZONE } from '../../lib/easternTime'

export default function FeaturedEvents({ events = [], hasMore = false }) {
  if (!events.length) return null
  events = events.slice(0, 3)
  return <>
    <style>{`
        /* ── FEATURED EVENTS ── */
        .events-section { background: var(--black); padding: 58px 40px 62px; border-top: 1px solid var(--border); }
        .events-head { display: flex; align-items: baseline; justify-content: space-between; max-width: 1280px; margin: 0 auto 26px; }
        .events-label { font-family: 'Playfair Display', Georgia, serif; font-size: 22px; font-weight: 700; letter-spacing: 0.2em; text-transform: uppercase; color: var(--pink); }
        .events-all { font-family: 'Source Serif 4', Georgia, serif; font-size: 13px; color: var(--muted); text-decoration: none; letter-spacing: 0.04em; }
        .events-all:hover { color: var(--pink); }
        .events-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 26px; max-width: 1280px; margin: 0 auto; }
        .event-card { display: flex; flex-direction: column; text-decoration: none; background: #111; border: 1px solid var(--card-border); border-radius: 6px; overflow: hidden; transition: transform 0.15s ease, border-color 0.15s ease; }
        .event-card:hover { transform: translateY(-3px); border-color: var(--pink); }
        .event-cover { aspect-ratio: 16 / 9; background-size: cover; background-position: center; background-color: #1a1a1a; display: flex; align-items: center; justify-content: center; }
        .event-cover-fallback { font-family: 'Alex Brush', cursive; font-size: 30px; color: rgba(242,184,198,0.5); }
        .event-body { padding: 16px 18px 20px; display: flex; flex-direction: column; gap: 7px; }
        .event-date { font-family: 'Source Serif 4', Georgia, serif; font-size: 11.5px; letter-spacing: 0.1em; text-transform: uppercase; color: var(--pink); }
        .event-title { font-family: 'Playfair Display', Georgia, serif; font-size: 20px; font-weight: 700; color: var(--white); line-height: 1.22; margin: 0; }
        .event-blurb { font-family: 'Source Serif 4', Georgia, serif; font-size: 14px; line-height: 1.55; color: var(--grey); margin: 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
        .event-meta { display: flex; flex-direction: column; align-items: flex-start; gap: 16px; margin-top: 5px; }
        .event-loc { font-family: 'Source Serif 4', Georgia, serif; font-size: 12px; color: var(--muted); }
        .event-details { align-self: flex-start; display: inline-block; padding: 10px 18px; border: 1px solid var(--pink); border-radius: 6px; background: var(--pink); font-family: 'Playfair Display', Georgia, serif; font-size: 13px; font-weight: 700; color: #111; text-decoration: none; }
        .event-details:hover { background: #f8d2dc; border-color: #f8d2dc; }
        .events-grid--1 { grid-template-columns: minmax(0, 1fr); }
        .events-grid--1 .event-card { display: grid; grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); }
        .events-grid--1 .event-cover { aspect-ratio: 16 / 9; }
        .events-grid--1 .event-body { padding: 32px; justify-content: center; gap: 14px; }
        .events-grid--1 .event-title { font-size: clamp(24px, 2.5vw, 36px); }
        .events-grid--2 { grid-template-columns: repeat(2, minmax(0, 1fr)); max-width: 1080px; }
        .events-grid--2 .event-body { padding: 22px 24px; }
        .events-grid--2 .event-title { font-size: 24px; }
        @media (max-width: 900px) { .events-section { padding: 42px 20px 46px; } .events-grid { grid-template-columns: 1fr; gap: 18px; max-width: 600px; } .events-grid--1 .event-card { display: flex; } .events-grid--1 .event-body { padding: 22px; } .events-head { gap: 16px; flex-wrap: wrap; } }
    `}</style>
        <section className="events-section">
          <div className="events-head">
            <div className="events-label">{events.length === 1 ? 'Featured Event' : 'Featured Events'}</div>
            {hasMore && <a href="/portal/events" className="events-all">See all events →</a>}
          </div>
          <div className={`events-grid events-grid--${events.length}`}>
            {events.map(ev => {
              const d = ev.starts_at ? new Date(ev.starts_at) : null
              const valid = d && !isNaN(d)
              const dateStr = valid ? d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: EASTERN_TIME_ZONE }) : ''
              const timeStr = valid ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: EASTERN_TIME_ZONE, timeZoneName: 'shortGeneric' }) : ''
              const loc = ev.location_type === 'in_person' ? (ev.location || 'In person') : ev.location_type === 'hybrid' ? 'Hybrid' : 'Online'
              return (
                <article key={ev.id} className="event-card">
                  <div className="event-cover" style={{ backgroundImage: ev.cover_image_url ? `url(${ev.cover_image_url})` : 'none' }}>
                    {!ev.cover_image_url && <span className="event-cover-fallback">The Parlor</span>}
                  </div>
                  <div className="event-body">
                    {dateStr && <div className="event-date">{dateStr}{timeStr ? ` · ${timeStr}` : ''}</div>}
                    <h3 className="event-title">{ev.title}</h3>
                    {ev.blurb && <p className="event-blurb">{ev.blurb}</p>}
                    <div className="event-meta">
                      <span className="event-loc">{loc}</span>
                      <a href={`/portal/events/${ev.id}`} className="event-details" aria-label={`Details for ${ev.title}`}>Details →</a>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        </section>

  </>
}
