import { publicEventPath, publicEventWhen } from '../../lib/publicEvents'
import EventSeriesHost from './EventSeriesHost'
import styles from './publicEvents.module.css'

export default function FeaturedEvents({ events = [], upcoming = [], series }) {
  const [featured] = events
  if (!featured) return null
  const others = [...new Map([...upcoming, ...events].map(event => [event.id, event])).values()]
    .filter(event => event.id !== featured.id)
    .sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))
    .slice(0, 2)

  return (
    <section className={styles.home} aria-label="Upcoming events">
      <div className={styles.homeLayout}>
        <article className={styles.feature}>
          {featured.cover_image_url && <img className={styles.poster} src={featured.cover_image_url} alt="" />}
          <div className={styles.copy}>
            <time className={styles.date} dateTime={featured.starts_at}>{publicEventWhen(featured.starts_at)}</time>
            {!series && <h2>{featured.title}</h2>}
            {featured.blurb && <p className={styles.featureBlurb}>{featured.blurb}</p>}
            {series && <EventSeriesHost series={series} showDescription={false} />}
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
