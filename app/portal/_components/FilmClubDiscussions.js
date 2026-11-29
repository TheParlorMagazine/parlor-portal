'use client'

import { useEffect, useState } from 'react'
import { filmClubRequest } from '../../../lib/filmClubRequest'
import { forumCss } from '../forums/forumCss'

export default function FilmClubDiscussions({ dashboard = false, showEmpty = false, eventId = null, heading = 'Film Club' }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let current = true
    filmClubRequest('/api/portal/film-club').then(result => { if (current) setData(result) })
      .catch(() => { if (current) setError('Couldn’t load Film Club discussions.') })
    return () => { current = false }
  }, [])
  async function join() {
    setBusy(true); setError('')
    try {
      await filmClubRequest('/api/portal/film-club', 'POST')
      setData(await filmClubRequest('/api/portal/film-club'))
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  if (!data) return showEmpty ? <p role={error ? 'alert' : 'status'}>{error || 'Loading Film Club…'}</p> : null
  if (dashboard && !(data.member_count > 0 && data.new_posts > 0)) return null
  const rooms = (data.discussions || []).filter(r => !eventId || r.event_id === eventId)
  const active = rooms.filter(r => r.discussion_active)
  const past = rooms.filter(r => !r.discussion_active)
  const renderRooms = items => <div className="fr-list">{items.map(room => <a className="fr-card" key={room.forum_id} href={`/portal/forums/${room.forum_id}`}>
    <div className="fr-card-name">{room.event.title}</div>
    <div className="fr-card-meta">Screening room · {room.forum.thread_count || 0} threads{!room.commenting_open && ' · Commenting closed'}</div>
  </a>)}</div>
  return <section className="film-club-discussions" style={{ margin: '24px 0' }}>
    <style>{forumCss + '.film-club-discussions .fr-card{text-decoration:none;color:inherit}.film-club-discussions h3{margin:24px 0 12px}.film-club-discussions p{margin:10px 0 16px}'}</style>
    <h2>{heading}</h2>
    <p>Screening rooms and film conversations. All portal members can read; join Film Club to start threads and reply. No screening ticket is required.</p>
    {!data.joined ? <button type="button" className="fr-postbtn" disabled={busy} onClick={join}>{busy ? 'Joining…' : 'Join Film Club'}</button> : <p>✓ You’re a Film Club member</p>}
    {error && <p role="alert">{error}</p>}
    <h3>Screening rooms</h3>
    {active.length ? renderRooms(active) : <p>No active screening rooms yet.</p>}
    {past.length > 0 && <details><summary>Past screening rooms</summary>{renderRooms(past)}</details>}
    <h3>Latest threads</h3>
    <div className="fr-list">{(data.threads || []).filter(t => !eventId || rooms.some(r => r.forum_id === t.forum_id)).map(thread => <a className="fr-card" key={thread.id} href={thread.kind === 'post' ? `/portal/forums/${thread.forum_id}#post-${thread.id}` : `/portal/forums/${thread.forum_id}/${thread.id}`}>
      <div className="fr-card-name">{thread.title}</div><div className="fr-card-meta">{rooms.find(r => r.forum_id === thread.forum_id)?.event.title || 'Film Club'} · {thread.reply_count || 0} replies</div>
    </a>)}</div>
    {!(data.threads || []).some(t => !eventId || rooms.some(r => r.forum_id === t.forum_id)) && <p>No discussions yet. Join and start a conversation in a screening room.</p>}
  </section>
}
