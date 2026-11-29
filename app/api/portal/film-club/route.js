import { requireUser, serviceClient } from '../../../../lib/apiAuth'
import { FILM_CLUB_SLUG, filmClubParent, filmClubRooms, filmClubSummary } from '../../../../lib/filmClubCommunity'

export async function GET(request) {
  const user = await requireUser(request)
  if (!user) return Response.json({ error: 'Sign in' }, { status: 401 })
  try {
    const db = serviceClient()
    const discussions = await filmClubRooms(db)
    const summary = await filmClubSummary(db, discussions.filter(r => r.discussion_active), user.id)
    return Response.json({ discussions: discussions.map(r => ({ ...r, forum: { ...r.forum, thread_count: (r.forum.thread_count || 0) + (summary.postCounts?.[r.forum_id] || 0) } })), ...summary }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch { return Response.json({ error: 'Could not load Film Club discussions.' }, { status: 503 }) }
}

export async function POST(request) {
  const user = await requireUser(request)
  if (!user) return Response.json({ error: 'Sign in' }, { status: 401 })
  try {
    const db = serviceClient()
    let parent = await filmClubParent(db)
    if (!parent) {
      // First explicit join creates the shared club. A unique slug makes this
      // safe for simultaneous joins; visiting a page never creates membership.
      const { error } = await db.from('forums').upsert({ slug: FILM_CLUB_SLUG, name: 'Film Club', description: 'Film conversations and screening rooms.', status: 'active', join_policy: 'open', tied_to_type: 'standalone' }, { onConflict: 'slug', ignoreDuplicates: true })
      if (error) throw error
      parent = await filmClubParent(db)
    }
    if (!parent) throw new Error('Film Club is unavailable')
    const { error } = await db.from('forum_members').upsert({ forum_id: parent.id, member_id: user.id, role: 'member' }, { onConflict: 'forum_id,member_id', ignoreDuplicates: true })
    if (error) throw error
    // Keep the normal forum directory's member counter in sync as well.
    const { count, error: countError } = await db.from('forum_members').select('member_id', { count: 'exact', head: true }).eq('forum_id', parent.id)
    if (!countError && Number.isInteger(count)) await db.from('forums').update({ member_count: count }).eq('id', parent.id)
    return Response.json({ joined: true })
  } catch { return Response.json({ error: 'Could not join Film Club. Please try again.' }, { status: 503 }) }
}
