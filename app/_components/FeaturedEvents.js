import { useEffect, useRef } from 'react'
import { publicEventPath, publicEventWhen } from '../../lib/publicEvents'
import styles from './publicEvents.module.css'

export default function FeaturedEvents({ events = [], upcoming = [] }) {
  const [featured] = events
  const strip = useRef(null)
  const featuredId = featured?.id

  useEffect(() => {
    const element = strip.current
    if (!element || !('IntersectionObserver' in window) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      element.classList.add(styles.eventStripVisible)
      observer.disconnect()
    }, { threshold: 0.1 })
    observer.observe(element)
    return () => observer.disconnect()
  }, [featuredId])

  if (!featured) return null
  const others = [...new Map([...upcoming, ...events].map(event => [event.id, event])).values()]
    .filter(event => event.id !== featured.id)
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
    .slice(0, 2)

  return (
    <section className={styles.home} aria-label="Upcoming events">
      <div ref={strip} className={styles.homeLayout}>
        <article className={styles.feature}>
          {featured.cover_image_url && <img className={styles.poster} src={featured.cover_image_url} alt="" />}
          <div className={styles.copy}>
            <h2>{featured.title}</h2>
            <time className={styles.date} dateTime={featured.starts_at}>{publicEventWhen(featured.starts_at)}</time>
            {featured.blurb && <p className={styles.featureBlurb}>{featured.blurb}</p>}
            <div className={styles.featureActions}>
              <a className={styles.action} href={publicEventPath(featured)} aria-label={`Event details for ${featured.title}`}>Event details →</a>
              {!others.length && <a className={styles.all} href="/events">All events →</a>}
            </div>
          </div>
        </article>
        {others.length > 0 && (
          <section className={styles.other} aria-label="Other upcoming events">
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
        )}
      </div>
    </section>
  )
}
