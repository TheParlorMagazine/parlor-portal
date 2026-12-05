import { cache } from 'react'
import { notFound, permanentRedirect } from 'next/navigation'
import SiteHeader from '../../_components/SiteHeader'
import PublicEventHero from '../../_components/PublicEventHero'
import FilmTrailer, { getTrailerEmbed } from '../../_components/FilmTrailer'
import SiteFooter from '../../_components/SiteFooter'
import styles from '../../_components/publicEvents.module.css'
import { serviceClient } from '../../../lib/apiAuth'
import { getPublicEvent, publicEventLocation, publicEventPath, publicEventWhen } from '../../../lib/publicEvents'

export const dynamic = 'force-dynamic'
const loadEvent = cache(id => getPublicEvent(serviceClient(), id))

const SERIES_NAME = 'Thinkers, Shakers, Movers & Makers'
const SERIES_DESCRIPTION = 'Hands-on conversations and practical insights with leading thinkers, culture-shapers, change-makers, and creators.'

async function loadSeries(hostName) {
  if (hostName?.trim().toLowerCase() !== SERIES_NAME.toLowerCase()) return null
  const { data } = await serviceClient().from('forums')
    .select('slug, description, avatar_url, cover_image_url')
    .eq('status', 'active')
    .in('slug', ['thinkers-shakers-movers-makers', 'democracy-salons'])
  return data?.find(forum => forum.slug === 'thinkers-shakers-movers-makers') || data?.[0] || {}
}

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
  const [series, { data: screening }] = await Promise.all([
    loadSeries(event.host_name),
    serviceClient().from('film_club_screenings').select('trailer_url').eq('event_id', event.id).maybeSingle(),
  ])
  const trailer = getTrailerEmbed(screening?.trailer_url)
  const seriesImage = series?.avatar_url || series?.cover_image_url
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
              <section className={styles.series} aria-labelledby="event-series-title">
                <span className={styles.seriesEyebrow}>Hosted by</span>
                <div className={styles.seriesContent}>
                  {seriesImage && <img className={styles.seriesImage} src={seriesImage} alt="" />}
                  <div>
                    <h2 id="event-series-title">{SERIES_NAME}</h2>
                    <p>A recurring series from The Parlor.</p>
                    <p>{series.description || SERIES_DESCRIPTION}</p>
                  </div>
                </div>
              </section>
            ) : event.host_name && <p>Hosted by {event.host_name}</p>}
          </PublicEventHero>
          <div className={trailer ? styles.screeningBody : undefined}>
            <div>
              {(event.description || event.blurb) && <p className={styles.description}>{event.description || event.blurb}</p>}
              {ended ? <p>This event has ended.</p> : (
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
