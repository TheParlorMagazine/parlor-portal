import SiteHeader from '../_components/SiteHeader'
import SiteFooter from '../_components/SiteFooter'
import styles from '../_components/publicEvents.module.css'
import { serviceClient } from '../../lib/apiAuth'
import { listPublicEvents, publicEventWhen } from '../../lib/publicEvents'

export const metadata = { title: 'Events | The Parlor' }
export const dynamic = 'force-dynamic'

export default async function PublicEventsPage() {
  const events = await listPublicEvents(serviceClient())
  return (
    <>
      <SiteHeader />
      <main className={styles.page}>
        <h1>Upcoming events</h1>
        {events.length ? (
          <ul className={styles.list}>
            {events.map(event => (
              <li key={event.id}>
                {event.cover_image_url && (
                  <a className={styles.listArt} href={`/events/${event.id}`} aria-label={event.title} tabIndex={-1}>
                    <img src={event.cover_image_url} alt="" />
                  </a>
                )}
                <div className={styles.listCopy}>
                  <h2><a href={`/events/${event.id}`}>{event.title}</a></h2>
                  <time dateTime={event.starts_at}>{publicEventWhen(event.starts_at)}</time>
                  {event.blurb && <p>{event.blurb}</p>}
                </div>
              </li>
            ))}
          </ul>
        ) : <p>No upcoming events are scheduled.</p>}
      </main>
      <SiteFooter />
    </>
  )
}
