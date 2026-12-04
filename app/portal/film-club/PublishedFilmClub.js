'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import FilmTicketPurchase, { FilmTicketOrders, filmTicketRequest } from '../../_components/FilmTicketPurchase'
import FilmTrailer, { getTrailerEmbed } from '../../_components/FilmTrailer'
import FilmClubDiscussions from '../_components/FilmClubDiscussions'
import { usePortal } from '../_components/PortalShell'
import { screeningSchedule, screeningWhen } from '../../../lib/filmScreeningSchedule'
import styles from './filmClub.module.css'

function FilmClubSidebar({ member, publicView, eventId, children }) {
  return (
    <aside className={eventId ? styles.stack : styles.communitySidebar} aria-label="Screening resources">
      {children}
      {member && <section className={styles.sidebarCard}><FilmTicketOrders /></section>}
      <section className={styles.sidebarCard}>
        {publicView ? (
          <>
            <h2>Film conversations</h2>
            <p>Join a screening room to discuss the films and receive its updates.</p>
            <Link href="/portal/film-club">Sign in to explore rooms →</Link>
          </>
        ) : <FilmClubDiscussions compact showEmpty eventId={eventId} heading="Film conversations" />}
      </section>
    </aside>
  )
}

export default function PublishedFilmClub({ publicView = false, screeningId = null }) {
  const [screenings, setScreenings] = useState(null)
  const [returned, setReturned] = useState(false)
  const [error, setError] = useState('')
  const member = usePortal()?.member
  const [eligible, setEligible] = useState(false)

  useEffect(() => {
    setReturned(new URLSearchParams(window.location.search).get('checkout') === 'returned')
    let current = true
    filmTicketRequest('/api/portal/film-club/screenings').then(result => {
      if (current) { setScreenings(result.screenings); setEligible(result.eligible) }
    }).catch(error => {
      if (current) setError(error.message)
    })
    return () => { current = false }
  }, [])

  const { featured, remaining } = screeningSchedule(screenings || [])

  return (
    <div className={styles.club}>
      <header className={styles.header}>
        <div>
          <h1>{screeningId ? (screenings?.find(s => s.event_id === screeningId)?.event.title || 'Film Club screening') : 'The Film Club'}</h1>
          {screeningId && <Link href="/portal/film-club">← All screenings</Link>}
          <p>Documentaries, conversations, and perspectives beyond the credits.</p>
        </div>
      </header>
      {returned && <p role="status">Your payment is being checked. Your ticket will appear below after payment verification; returning from checkout alone does not confirm payment.</p>}
      {error && <p role="alert">{error}</p>}
      {!screenings && !error && <p role="status">Loading screenings…</p>}
      {!screeningId && screenings && !featured && <p>No upcoming screenings yet.</p>}
      {!screeningId && <>
        {featured && <>
        <section className={styles.hero}>
          {featured.event.cover_image_url && <img src={featured.event.cover_image_url} alt="" />}
          <div className={styles.heroCopy}>
            <p className={styles.eyebrow}>Next screening</p>
            <h2>{featured.event.title}</h2>
            <p>{screeningWhen(featured.event.starts_at)}</p>
            <p>{featured.event.blurb}</p>
            <Link className={styles.detailLink} href={`/portal/film-club/${featured.event_id}`}>Explore screening →</Link>
          </div>
        </section></>}
        <div className={styles.catalogLayout}>
        <section className={styles.catalog} aria-label="Screenings">
          <div className={styles.sectionHeading}><p className={styles.eyebrow}>On the calendar</p><h2>More screenings</h2></div>
          {!remaining.length && screenings && <div className={styles.emptySchedule}><h3>More films are on the way</h3><p>We’ll share the next screenings here as they’re announced.</p></div>}
          <div className={styles.eventGrid}>
          {remaining.map(item => <Link className={styles.eventCard} key={item.event_id} href={`/portal/film-club/${item.event_id}`}>
            {item.event.cover_image_url && <img src={item.event.cover_image_url} alt="" loading="lazy" />}
            <div><p className={styles.eyebrow}>{Date.parse(item.viewing_end || item.event.ends_at || item.event.starts_at) < Date.now() ? 'Past screening' : 'Upcoming screening'}</p><h3>{item.event.title}</h3><p>{screeningWhen(item.event.starts_at)}</p><span>Screening details →</span></div>
          </Link>)}
          </div>
        </section>
        <FilmClubSidebar member={member} publicView={publicView} />
        </div>
      </>}
      {screeningId && screenings && !screenings.some(s => s.event_id === screeningId) && <p>Screening not found.</p>}
      <div className={styles.recent}>
        {(screeningId ? (screenings || []).filter(s => s.event_id === screeningId) : []).map(screening => { const { event_id: id, event, trailer_url: trailer } = screening; return (
          <div className={styles.columns} key={id}>
            <section className={styles.feature}>
              {event.cover_image_url && <img className={styles.screeningCover} src={event.cover_image_url} alt="" loading="lazy" decoding="async" />}
              <div className={styles.banner}>
                <div className={styles.eyebrow}>Film Club screening</div>
                <h2>{event.title}</h2>
                {event.blurb && <p>{event.blurb}</p>}
              </div>
              <div className={styles.screeningBody}>
                {event.starts_at && <time className={styles.screeningDate} dateTime={event.starts_at}>{screeningWhen(event.starts_at)}</time>}
                <FilmTicketPurchase screening={screening} eligible={eligible} />
                {(screening.synopsis || event.description) && <section>
                  <h3>About the film</h3>
                  <p className={styles.synopsis}>{screening.synopsis || event.description}</p>
                </section>}
                <section>
                  <h3>Screening details</h3>
                  <dl className={styles.details}>
                    {screening.filmmaker && <div><dt>Filmmaker</dt><dd>{screening.filmmaker}</dd></div>}
                    {screening.runtime && <div><dt>Runtime</dt><dd>{screening.runtime} minutes</dd></div>}
                    {screening.language && <div><dt>Language</dt><dd>{screening.language}</dd></div>}
                    {screening.subtitles && <div><dt>Subtitles</dt><dd>{screening.subtitles}</dd></div>}
                    {screening.format && <div><dt>Format</dt><dd>{screening.format === 'flex' ? 'Flex viewing' : 'Live screening'}</dd></div>}
                    {screening.viewing_start && <div><dt>Viewing window</dt><dd>{screeningWhen(screening.viewing_start)}{screening.viewing_end && <> – {screeningWhen(screening.viewing_end)}</>}</dd></div>}
                  </dl>
                  <Link className={styles.eventLink} href={`/portal/events/${id}`}>View event page →</Link>
                </section>
                {screening.qa && <section><h3>Post-screening Q&amp;A</h3><p>{screening.qa}</p></section>}
              </div>
            </section>
            <FilmClubSidebar member={member} publicView={publicView} eventId={id}>
              <section className={styles.card}>
                <h2>Trailer</h2>
                <div className={styles.trailerPlayer}>
                  <FilmTrailer src={getTrailerEmbed(trailer)} title={event.title} poster={event.cover_image_url} />
                </div>
              </section>
            </FilmClubSidebar>
          </div>
        )})}
      </div>
    </div>
  )
}
