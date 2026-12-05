import { cache } from 'react'
import { notFound } from 'next/navigation'
import SiteHeader from '../../_components/SiteHeader'
import PublicEventHero from '../../_components/PublicEventHero'
import SiteFooter from '../../_components/SiteFooter'
import styles from '../../_components/publicEvents.module.css'
import { serviceClient } from '../../../lib/apiAuth'
import { getPublicEvent, publicEventLocation, publicEventWhen } from '../../../lib/publicEvents'

export const dynamic = 'force-dynamic'
const loadEvent = cache(id => getPublicEvent(serviceClient(), id))

export async function generateMetadata({ params }) {
  const event = await loadEvent((await params).id)
  return event ? {
    title: `${event.title} | The Parlor`,
    ...(event.blurb ? { description: event.blurb } : {}),
  } : { title: 'Event not found | The Parlor' }
}

export default async function PublicEventPage({ params }) {
  const event = await loadEvent((await params).id)
  if (!event) notFound()
  const ended = Date.parse(event.ends_at || event.starts_at) < Date.now()
  return (
    <>
      <SiteHeader />
      <main className={styles.page}>
        <a href="/events">← All events</a>
        <article>
          <PublicEventHero key={event.cover_image_url} image={event.cover_image_url}>
            <h1>{event.title}</h1>
            <time dateTime={event.starts_at}>{publicEventWhen(event.starts_at)}</time>
            <p>{publicEventLocation(event)}{event.host_name && ` · Hosted by ${event.host_name}`}</p>
          </PublicEventHero>
          {(event.description || event.blurb) && <p className={styles.description}>{event.description || event.blurb}</p>}
          {ended ? <p>This event has ended.</p> : (
            <a className={styles.action} href={`/portal/events/${event.id}`}>Registration →</a>
          )}
        </article>
      </main>
      <SiteFooter />
    </>
  )
}
