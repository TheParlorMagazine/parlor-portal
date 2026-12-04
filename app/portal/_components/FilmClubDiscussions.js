'use client'

import { useEffect, useState } from 'react'
import { filmClubRequest } from '../../../lib/filmClubRequest'
import ScreeningRoomJoin from './ScreeningRoomJoin'
import { forumCss } from '../forums/forumCss'

export default function FilmClubDiscussions({ dashboard = false, showEmpty = false, eventId = null, heading = 'Film Club', compact = false, threadsOnly = false }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let current = true
    filmClubRequest('/api/portal/film-club').then(result => { if (current) setData(result) })
      .catch(() => { if (current) setError('Couldn’t load Film Club discussions.') })
    return () => { current = false }
  }, [])
  if (!data) return showEmpty ? <p role={error ? 'alert' : 'status'}>{error || 'Loading Film Club…'}</p> : null
  if (dashboard && !(data.member_count > 0 && data.new_posts > 0)) return null
  const rooms = (data.discussions || []).filter(r => !eventId || r.event_id === eventId)
  const active = rooms.filter(r => r.discussion_active)
  const past = rooms.filter(r => !r.discussion_active)
  const renderRooms = items => <div className="fr-list">{items.map(room => <div className="fr-card fr-room-card" key={room.forum_id}>
    <a className="fr-room-info" style={{ textDecoration: 'none', color: 'inherit' }} href={`/portal/forums/${room.forum_id}`}>
      <div className="fr-card-name">{room.event.title}</div>
      <div className="fr-room-count">{room.forum.thread_count || 0} {room.forum.thread_count === 1 ? 'thread' : 'threads'}</div>
      {!room.commenting_open && <div className="fr-card-meta">Commenting closed</div>}
    </a>
    <div className="fr-room-actions">{room.joined ? <a className="fr-postbtn fr-room-enter" href={`/portal/forums/${room.forum_id}`}>Enter</a> : room.discussion_active && <ScreeningRoomJoin forumId={room.forum_id} onJoined={async () => setData(await filmClubRequest('/api/portal/film-club'))} />}</div>
  </div>)}</div>
  return <section className={`film-club-discussions${compact ? ' film-club-discussions-compact' : ''}`} style={{ margin: compact ? 0 : '24px 0' }}>
    <style>{forumCss + '.film-club-discussions .fr-card{text-decoration:none;color:inherit}.film-club-discussions .fr-room-card{display:flex;align-items:center;justify-content:space-between;gap:14px}.film-club-discussions .fr-room-info{flex:1;min-width:0;overflow-wrap:anywhere}.film-club-discussions .fr-room-actions{flex-shrink:0}.film-club-discussions .fr-room-actions .fr-postbtn{margin:0;white-space:nowrap}.film-club-discussions .fr-room-count{font-size:12px;font-weight:400;color:#777;margin:4px 0 0}.film-club-discussions .fr-room-enter{display:inline-block;text-decoration:none;color:#fff}.film-club-discussions h3{margin:24px 0 12px}.film-club-discussions p{margin:10px 0 16px}'}</style>
    {!threadsOnly && <>
    <h2>{heading}</h2>
    <p>{compact ? 'Join a screening room for its discussions and updates. Ticket buyers and screening mailing-list contacts join automatically.' : <>All portal members can read. Join an individual screening room to post and reply—no moderator approval is needed. Ticket buyers and people added to that screening’s mailing list join its room automatically.</>}</p>
    {error && <p role="alert">{error}</p>}
    <h3>Screening rooms</h3>
    {active.length ? renderRooms(compact ? active.slice(0, 3) : active) : <p>No active screening rooms yet.</p>}
    {(!compact || eventId) && past.length > 0 && <details><summary>Past screening rooms</summary>{renderRooms(past)}</details>}
    </>}
    <h3>Latest threads</h3>
    <div className="fr-list">{(data.threads || []).filter(t => !eventId || rooms.some(r => r.forum_id === t.forum_id)).slice(0, compact ? 3 : undefined).map(thread => <a className="fr-card" key={thread.id} href={thread.kind === 'post' ? `/portal/forums/${thread.forum_id}#post-${thread.id}` : `/portal/forums/${thread.forum_id}/${thread.id}`}>
      <div className="fr-card-name">{thread.title}</div><div className="fr-card-meta">{rooms.find(r => r.forum_id === thread.forum_id)?.event.title || 'Film Club'} · {thread.reply_count || 0} replies</div>
    </a>)}</div>
    {!(data.threads || []).some(t => !eventId || rooms.some(r => r.forum_id === t.forum_id)) && <p>{threadsOnly ? 'No discussions yet. Join the screening room and start a conversation.' : 'No discussions yet. Join a screening room and start a conversation.'}</p>}
    {compact && !threadsOnly && <a className="film-club-all-rooms" href="/portal/forums/film-club">Explore all screening rooms →</a>}
  </section>
}
