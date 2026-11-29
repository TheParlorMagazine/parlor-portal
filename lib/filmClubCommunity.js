import { effectiveForumRole } from './forums'

export const FILM_CLUB_SLUG = 'film-club'

export async function filmClubParent(db) {
  const { data, error } = await db.from('forums').select('id,slug,name,status').eq('slug', FILM_CLUB_SLUG).maybeSingle()
  if (error) throw error
  return data?.status === 'active' ? data : null
}

// Existing screening-room memberships continue to count. New members join the
// club once and can participate across its screening rooms.
export async function filmClubRole(db, roomId, memberId) {
  const roomRole = await effectiveForumRole(db, roomId, memberId)
  if (roomRole) return roomRole
  const parent = await filmClubParent(db)
  if (parent) {
    const parentRole = await effectiveForumRole(db, parent.id, memberId)
    if (parentRole) return parentRole
  }
  const rooms = await filmClubRooms(db)
  if (!rooms.length) return null
  const { data, error } = await db.from('forum_members').select('member_id').eq('member_id', memberId).in('forum_id', rooms.map(r => r.forum_id)).limit(1)
  if (error) throw error
  return data?.length ? 'member' : null
}

export async function filmClubRooms(db) {
  const { data, error } = await db.from('film_club_screenings')
    .select('event_id,forum_id,discussion_active,commenting_open,event:events!inner(title,starts_at,status,is_public),forum:forums!inner(status,thread_count)')
    .eq('discussion_archived', false).eq('forum.status', 'active').eq('event.status', 'published').eq('event.is_public', true)
  if (error && !['42P01', 'PGRST205'].includes(error.code)) throw error
  return data || []
}

export async function filmClubSummary(db, rooms, memberId) {
  const parent = await filmClubParent(db)
  const ids = [...new Set([parent?.id, ...rooms.map(r => r.forum_id)].filter(Boolean))]
  if (!ids.length) return { parent, joined: false, member_count: 0, thread_count: 0, new_posts: 0, threads: [] }
  const [{ data: memberships, error: membershipError }, { data: threads, error: threadError }] = await Promise.all([
    db.from('forum_members').select('member_id').in('forum_id', ids),
    db.from('forum_threads').select('id,title,body,forum_id,reply_count,last_activity_at,created_at,member_id,members!forum_threads_member_id_fkey(full_name,avatar_url)')
      .in('forum_id', ids).eq('status', 'live').order('last_activity_at', { ascending: false }).limit(100),
  ])
  if (membershipError || threadError) throw membershipError || threadError
  const members = new Set((memberships || []).map(m => m.member_id))
  const since = Date.now() - 7 * 86400000
  return { parent, joined: members.has(memberId), member_count: members.size, thread_count: (threads || []).length,
    new_posts: (threads || []).filter(t => Date.parse(t.last_activity_at || t.created_at) >= since).length, threads: threads || [] }
}
