'use client'
import { useState } from 'react'
import { filmClubRequest } from '../../../lib/filmClubRequest'
export default function ScreeningRoomJoin({ forumId, onJoined }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('')
  async function join() {
    setBusy(true); setError('')
    try { await filmClubRequest('/api/portal/film-club', 'POST', { forumId }); await onJoined?.() }
    catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  return <div><button type="button" className="fr-postbtn" disabled={busy} onClick={join}>{busy ? 'Joining…' : 'Join screening room'}</button>{error && <p role="alert">{error}</p>}</div>
}
