import { requireUser, serviceClient } from '../../../../../lib/apiAuth'

export async function GET(request) {
  const user = await requireUser(request)
  if (!user) return Response.json({ error: 'Not signed in' }, { status: 401 })
  const db = serviceClient()
  const [rsvps, tickets] = await Promise.all([
    db.from('event_rsvps').select('event_id').eq('member_id', user.id).eq('status', 'going'),
    db.from('film_club_tickets').select('event_id,fulfillment_status').eq('member_id', user.id).in('payment_status', ['paid', 'partially_refunded']),
  ])
  if (rsvps.error || tickets.error) return Response.json({ error: 'Could not load your events.' }, { status: 503 })
  const ticketIds = new Set((tickets.data || []).filter(t => t.fulfillment_status !== 'cancelled').map(t => t.event_id))
  const ids = [...new Set([...(rsvps.data || []).map(r => r.event_id), ...ticketIds])]
  let items = []
  if (ids.length) {
    const [events, screenings] = await Promise.all([
      db.from('events').select('id,title,starts_at').in('id', ids).eq('status', 'published').gte('starts_at', new Date().toISOString()).order('starts_at', { ascending: true }),
      db.from('film_club_screenings').select('event_id').in('event_id', ids),
    ])
    if (events.error || screenings.error) return Response.json({ error: 'Could not load your events.' }, { status: 503 })
    const filmIds = new Set((screenings.data || []).map(s => s.event_id))
    items = (events.data || []).map(e => ({ ...e, attendance: ticketIds.has(e.id) ? 'Ticket purchased' : 'Going', href: filmIds.has(e.id) ? `/portal/film-club/${e.id}` : `/portal/events/${e.id}` }))
  }
  return Response.json({ events: items }, { headers: { 'Cache-Control': 'private, no-store' } })
}
