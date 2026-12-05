import { cache } from 'react'
import { notFound, permanentRedirect } from 'next/navigation'
import SiteHeader from '../../_components/SiteHeader'
import PublicEventHero from '../../_components/PublicEventHero'
import FilmTrailer, { getTrailerEmbed } from '../../_components/FilmTrailer'
import FilmTicketPurchase from '../../_components/FilmTicketPurchase'
import EventSeriesHost from '../../_components/EventSeriesHost'
import SiteFooter from '../../_components/SiteFooter'
import styles from '../../_components/publicEvents.module.css'
import { serviceClient } from '../../../lib/apiAuth'
import { getPublicEvent, loadEventSeries, publicEventLocation, publicEventPath, publicEventWhen } from '../../../lib/publicEvents'

export const dynamic = 'force-dynamic'
const loadEvent = cache(id => getPublicEvent(serviceClient(), id))

export async function generateMetadata({ params }) {
  const event = await loadEvent((await params).id)
  return event ? {
    title: `${event.title} | The Parlor`,
    alternates: { canonical: publicEventPath(event) },
    ...(event.blurb ? { description: event.blurb } : {}),
  } : { title: 'Event not found | The Parlor' }
}

export default async function PublicEventPage({ params }) {
  const { id } = await params
  const event = await loadEvent(id)
  if (!event) notFound()
  if (id !== event.slug) permanentRedirect(publicEventPath(event))
  const [series, { data: screening, error: screeningError }] = await Promise.all([
    loadEventSeries(serviceClient(), event.host_name),
    serviceClient().from('film_club_screenings').select('event_id,trailer_url').eq('event_id', event.id).maybeSingle(),
  ])
  if (screeningError && !['42P01', 'PGRST205'].includes(screeningError.code)) throw screeningError
  const trailer = getTrailerEmbed(screening?.trailer_url)
  const location = publicEventLocation(event)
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
            <p className={styles.location}>
              {location === 'Online' && <span className={styles.onlineDot} aria-hidden="true" />}
              {location}
            </p>
            {series ? (
              <EventSeriesHost series={series} />
            ) : event.host_name && <p>Hosted by {event.host_name}</p>}
          </PublicEventHero>
          <div className={trailer ? styles.screeningBody : undefined}>
            <div>
              {(event.description || event.blurb) && <p className={styles.description}>{event.description || event.blurb}</p>}
              {ended ? <p>This event has ended.</p> : screening ? (
                <FilmTicketPurchase key={event.id} eventId={event.id} purchaseLabel="Purchase tickets" />
              ) : (
                <a className={styles.action} href={`${publicEventPath(event)}/register`}>Registration →</a>
              )}
            </div>
            {trailer && (
              <aside className={styles.screeningTrailer} aria-labelledby="event-trailer-title">
                <h2 id="event-trailer-title">Trailer</h2>
                <FilmTrailer src={trailer} title={event.title} poster={event.cover_image_url} />
              </aside>
            )}
          </div>
        </article>
      </main>
      <SiteFooter />
    </>
  )
}
