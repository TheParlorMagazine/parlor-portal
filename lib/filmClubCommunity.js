import { syncScreeningRooms } from './filmRoomMembership'
import { effectiveForumRole } from './forums'

// A membership in the club container or another screening grants no access here.
export async function filmClubRole(db, roomId, memberId) {
  const role = await effectiveForumRole(db, roomId, memberId)
  if (role) return role
  const { data: screening, error } = await db.from('film_club_screenings').select('event_id,forum_id').eq('forum_id', roomId).maybeSingle()
  if (error) throw error
  if (!screening) return null
  await syncScreeningRooms(db, memberId, [screening])
  return effectiveForumRole(db, roomId, memberId)
}

export async function filmClubRooms(db) {
  const { data, error } = await db.from('film_club_screenings')
    .select('event_id,forum_id,discussion_active,commenting_open,event:events!inner(title,starts_at,status,is_public),forum:forums!inner(status,thread_count)')
    .eq('discussion_archived', false).eq('forum.status', 'active').eq('event.status', 'published').eq('event.is_public', true)
  if (error && !['42P01', 'PGRST205'].includes(error.code)) throw error
  return data || []
}

export async function filmClubSummary(db, rooms, memberId) {
  const ids = [...new Set(rooms.map(r => r.forum_id).filter(Boolean))]
  if (!ids.length) return { member_count: 0, thread_count: 0, new_posts: 0, threads: [] }
  const [{ data: memberships, error: membershipError }, { data: threads, error: threadError }, { data: posts, error: postError }] = await Promise.all([
    db.from('forum_members').select('member_id').in('forum_id', ids),
    db.from('forum_threads').select('id,title,body,forum_id,reply_count,last_activity_at,created_at,member_id,members!forum_threads_member_id_fkey(full_name,avatar_url)')
      .in('forum_id', ids).eq('status', 'live').order('last_activity_at', { ascending: false }).limit(100),
    db.from('member_posts').select('id,body,forum_id,created_at,member_id').in('forum_id', ids).eq('status', 'live').order('created_at', { ascending: false }).limit(100),
  ])
  if (membershipError || threadError || postError) throw membershipError || threadError || postError
  const { data: comments, error: commentError } = posts?.length
    ? await db.from('member_post_comments').select('post_id,created_at').in('post_id', posts.map(p => p.id)).eq('status', 'live').limit(2000)
    : { data: [] }
  if (commentError) throw commentError
  const replyCounts = {}, lastReply = {}
  for (const c of comments || []) {
    replyCounts[c.post_id] = (replyCounts[c.post_id] || 0) + 1
    if (!lastReply[c.post_id] || Date.parse(c.created_at) > Date.parse(lastReply[c.post_id])) lastReply[c.post_id] = c.created_at
  }
  const activity = [...(threads || []), ...(posts || []).map(p => ({ ...p, kind: 'post', title: (p.body || 'Shared a post').slice(0, 120), reply_count: replyCounts[p.id] || 0, last_activity_at: lastReply[p.id] || p.created_at }))]
    .sort((a,b) => Date.parse(b.last_activity_at || b.created_at) - Date.parse(a.last_activity_at || a.created_at))
  const postCounts = {}
  for (const post of posts || []) postCounts[post.forum_id] = (postCounts[post.forum_id] || 0) + 1
  const members = new Set((memberships || []).map(m => m.member_id))
  const since = Date.now() - 7 * 86400000
  return { member_count: members.size, thread_count: activity.length, postCounts,
    new_posts: activity.filter(t => Date.parse(t.last_activity_at || t.created_at) >= since).length, threads: activity.slice(0, 100) }
}
