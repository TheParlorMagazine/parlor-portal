import SiteHeader from '../_components/SiteHeader'
import SiteFooter from '../_components/SiteFooter'
import styles from '../_components/publicEvents.module.css'
import { serviceClient } from '../../lib/apiAuth'
import { EASTERN_TIME_ZONE } from '../../lib/easternTime'
import { isRecurringEvent, listPublicEvents, publicEventPath, publicEventWhen } from '../../lib/publicEvents'

export const metadata = { title: 'Events | The Parlor' }
export const dynamic = 'force-dynamic'

function EventDateCard({ startsAt }) {
  const date = new Date(startsAt)
  const options = { timeZone: EASTERN_TIME_ZONE }
  return (
    <time className={styles.dateCard} dateTime={startsAt} aria-label={publicEventWhen(startsAt)}>
      <span>{date.toLocaleDateString('en-US', { ...options, month: 'short' })}</span>
      <strong>{date.toLocaleDateString('en-US', { ...options, day: 'numeric' })}</strong>
      <span>{date.toLocaleTimeString('en-US', { ...options, hour: 'numeric', minute: '2-digit', timeZoneName: 'shortGeneric' })}</span>
    </time>
  )
}

export default async function PublicEventsPage({ searchParams }) {
  const { type } = await searchParams
  const db = serviceClient()
  const upcoming = await listPublicEvents(db)
  let events = upcoming
  let heading = 'Upcoming events'

  if (type === 'screenings') {
    heading = 'Upcoming screenings'
    if (upcoming.length) {
      const { data, error } = await db.from('film_club_screenings')
        .select('event_id').in('event_id', upcoming.map(event => event.id))
      if (error && !['42P01', 'PGRST205'].includes(error.code)) throw error
      const screeningIds = new Set((data || []).map(screening => screening.event_id))
      events = upcoming.filter(event => screeningIds.has(event.id))
    }
  } else if (type === 'recurring-series') {
    heading = 'Recurring series'
    events = upcoming.filter(event => isRecurringEvent(event.host_name))
  }
  return (
    <>
      <SiteHeader />
      <main className={styles.page}>
        <h1>{heading}</h1>
        {events.length ? (
          <ul className={styles.list}>
            {events.map(event => (
              <li key={event.id}>
                <EventDateCard startsAt={event.starts_at} />
                <div className={styles.listCopy}>
                  <h2><a href={publicEventPath(event)}>{event.title}</a></h2>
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
