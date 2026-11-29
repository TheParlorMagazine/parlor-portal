import { syncScreeningRooms, joinScreeningRoom } from '../../../../lib/filmRoomMembership'
import { requireUser, serviceClient } from '../../../../lib/apiAuth'
import { filmClubRooms, filmClubSummary } from '../../../../lib/filmClubCommunity'

export async function GET(request) {
  const user = await requireUser(request)
  if (!user) return Response.json({ error: 'Sign in' }, { status: 401 })
  try {
    const db = serviceClient()
    const discussions = await filmClubRooms(db)
    await syncScreeningRooms(db, user.id, discussions)
    const { data: mine, error: membershipError } = await db.from('forum_members').select('forum_id').eq('member_id', user.id)
    if (membershipError) throw membershipError
    const joined = new Set((mine || []).map(m => m.forum_id))
    const summary = await filmClubSummary(db, discussions.filter(r => r.discussion_active), user.id)
    return Response.json({ discussions: discussions.map(r => ({ ...r, joined: joined.has(r.forum_id), forum: { ...r.forum, thread_count: (r.forum.thread_count || 0) + (summary.postCounts?.[r.forum_id] || 0) } })), ...summary }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch { return Response.json({ error: 'Could not load Film Club discussions.' }, { status: 503 }) }
}

export async function POST(request) {
  const user = await requireUser(request)
  if (!user) return Response.json({ error: 'Sign in' }, { status: 401 })
  try {
    const db = serviceClient()
    const { forumId } = await request.json()
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(forumId || '')) return Response.json({ error: 'Choose a screening room.' }, { status: 400 })
    const rooms = await filmClubRooms(db)
    const room = rooms.find(r => r.forum_id === forumId)
    if (!room || !room.discussion_active) return Response.json({ error: 'Screening room is unavailable.' }, { status: 404 })
    await joinScreeningRoom(db, forumId, user.id)
    return Response.json({ joined: true })
  } catch { return Response.json({ error: 'Could not join the screening room. Please try again.' }, { status: 503 }) }
}
