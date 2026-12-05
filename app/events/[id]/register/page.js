import { notFound, permanentRedirect, redirect } from 'next/navigation'
import SiteHeader from '../../../_components/SiteHeader'
import SiteFooter from '../../../_components/SiteFooter'
import styles from '../../../_components/publicEvents.module.css'
import { serviceClient } from '../../../../lib/apiAuth'
import { getPublicEvent, publicEventLocation, publicEventPath, publicEventWhen } from '../../../../lib/publicEvents'
import EventRegistration from './EventRegistration'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Event registration | The Parlor' }

function googleCalendarUrl(event) {
  const start = Date.parse(event.starts_at)
  if (!Number.isFinite(start)) return null
  const end = Date.parse(event.ends_at)
  const format = time => new Date(time).toISOString().replace(/[-:]|\.\d{3}/g, '')
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${format(start)}/${format(end > start ? end : start + 3600000)}`,
    location: publicEventLocation(event),
  })
  return `https://calendar.google.com/calendar/render?${params}`
}

export default async function RegistrationPage({ params, searchParams }) {
  const { id } = await params
  const db = serviceClient()
  const event = await getPublicEvent(db, id)
  if (!event) notFound()
  const confirmation = (await searchParams).confirmed === '1'
  const eventPath = publicEventPath(event)
  if (id !== event.slug) permanentRedirect(`${eventPath}/register${confirmation ? '?confirmed=1' : ''}`)

  const { data: screening, error } = await db.from('film_club_screenings')
    .select('event_id').eq('event_id', event.id).maybeSingle()
  if (error && !['42P01', 'PGRST205'].includes(error.code)) throw error
  if (screening) redirect(`/portal/events/${event.id}`)

  const ended = Date.parse(event.ends_at || event.starts_at) <= Date.now()
  return (
    <>
      <SiteHeader />
      <main className={styles.page}>
        <a href={eventPath}>← Event details</a>
        <h1>{event.title}</h1>
        {event.starts_at && <time dateTime={event.starts_at}>{publicEventWhen(event.starts_at)}</time>}
        {ended && !confirmation ? <p>This event has ended.</p> : (
          <EventRegistration
            key={`${id}:${confirmation}`}
            id={event.id}
            eventPath={eventPath}
            confirmation={confirmation}
            googleUrl={googleCalendarUrl(event)}
          />
        )}
      </main>
      <SiteFooter />
    </>
  )
}
