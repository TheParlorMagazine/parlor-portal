import { syncScreeningRooms } from '../../../../lib/filmRoomMembership'
import { filmClubRooms, filmClubSummary } from '../../../../lib/filmClubCommunity'
import { requireUser, serviceClient, memberOf } from '../../../../lib/apiAuth'

// GET → { forums: [...] }  — active forums the member can see
export async function GET(request) {
  const user = await requireUser(request)
  if (!user) return Response.json({ error: 'Not signed in' }, { status: 401 })
  const db = serviceClient()
  if (new URL(request.url).searchParams.get('scope') === 'mine') {
    try {
      const rooms = await filmClubRooms(db)
      await syncScreeningRooms(db, user.id, rooms)
      const { data: memberships, error: membershipError } = await db.from('forum_members').select('forum_id,role').eq('member_id', user.id)
      if (membershipError) throw membershipError
      const ids = (memberships || []).map(m => m.forum_id)
      if (!ids.length) return Response.json({ forums: [] })
      const [{ data: personalForums, error: forumError }, { data: screeningLinks, error: screeningError }] = await Promise.all([
        db.from('forums').select('id,slug,name,description,member_count,thread_count').in('id', ids).eq('status', 'active').order('name'),
        db.from('film_club_screenings').select('forum_id'),
      ])
      if (forumError || screeningError) throw forumError || screeningError
      const allRoomIds = new Set((screeningLinks || []).map(r => r.forum_id))
      const visibleRoomIds = new Set(rooms.map(r => r.forum_id))
      const summary = await filmClubSummary(db, rooms.filter(r => ids.includes(r.forum_id)), user.id)
      const roles = new Map((memberships || []).map(m => [m.forum_id,m.role]))
      return Response.json({ forums: (personalForums || []).filter(f => f.slug !== 'film-club' && (!allRoomIds.has(f.id) || visibleRoomIds.has(f.id))).map(f => ({
        ...f, joined: true, my_role: roles.get(f.id), film_club: allRoomIds.has(f.id), thread_count: (f.thread_count || 0) + (summary.postCounts?.[f.id] || 0),
      })) }, { headers: { 'Cache-Control': 'private, no-store' } })
    } catch { return Response.json({ error: 'Could not load your forums.' }, { status: 503 }) }
  }
  const me = await memberOf(db, user.id)

  const [{ data: forumsData }, { data: myMemberships }] = await Promise.all([
    db.from('forums')
      .select('id, slug, name, description, member_count, thread_count, avatar_url, cover_image_url')
      .eq('status', 'active')
      .order('member_count', { ascending: false })
      .limit(50),
    me ? db.from('forum_members').select('forum_id').eq('member_id', me.id) : Promise.resolve({ data: [] }),
  ])

  const { data: hiddenRooms } = await db.from('film_club_screenings').select('forum_id')

  const hiddenIds = new Set((hiddenRooms || []).map(room => room.forum_id))
  const visibleForums = (forumsData || []).filter(forum => !hiddenIds.has(forum.id))

  const joinedIds = new Set((myMemberships || []).map(m => m.forum_id))

  // Get recent thread count (last 7 days) per forum
  const forumIds = visibleForums.map(f => f.id)
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
  const { data: recentThreads } = forumIds.length
    ? await db.from('forum_threads')
        .select('forum_id')
        .in('forum_id', forumIds)
        .eq('status', 'live')
        .gte('created_at', since)
    : { data: [] }

  const recentCounts = {}
  for (const t of recentThreads || []) recentCounts[t.forum_id] = (recentCounts[t.forum_id] || 0) + 1

  const forums = visibleForums.map(f => ({
    ...f,
    joined: joinedIds.has(f.id),
    new_posts: recentCounts[f.id] || 0,
  }))

  try {
    const rooms = await filmClubRooms(db)
    const summary = await filmClubSummary(db, rooms.filter(r => r.discussion_active), user.id)
    const regular = forums.filter(f => f.slug !== 'film-club')
    if (summary.member_count > 0 && summary.new_posts > 0) regular.push({
      id: summary.parent?.id || 'film-club', slug: 'film-club', name: 'Film Club',
      description: 'Screening rooms and film conversations', member_count: summary.member_count,
      thread_count: summary.thread_count, new_posts: summary.new_posts,
    })
    return Response.json({ forums: regular.sort((a,b) => (b.new_posts || 0) - (a.new_posts || 0) || (b.member_count || 0) - (a.member_count || 0)) })
  } catch { return Response.json({ forums: forums.filter(f => f.slug !== 'film-club') }) }
}
