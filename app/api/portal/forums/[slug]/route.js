import { filmClubRole } from '../../../../../lib/filmClubCommunity'
import { filmClubDiscussion, filmClubDiscussionVisible } from '../../../../../lib/filmClubDiscussions'
import { requireUser, serviceClient } from '../../../../../lib/apiAuth'
import { effectiveForumRole, excerpt } from '../../../../../lib/forums'
import { notifyMember } from '../../../../../lib/notify'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

async function forumBySlugOrId(db, slugOrId) {
  const col = UUID_RE.test(slugOrId) ? 'id' : 'slug'
  let { data: forum, error: fErr } = await db.from('forums').select('id, slug, name, description, guidelines, status, cover_image_url, avatar_url').eq(col, slugOrId).single()
  if (fErr) {
    const r = await db.from('forums').select('id, slug, name, description, guidelines, status, cover_image_url').eq(col, slugOrId).single()
    forum = r.data; fErr = r.error
  }
  if (fErr) {
    const r = await db.from('forums').select('id, slug, name, description, guidelines, status').eq(col, slugOrId).single()
    forum = r.data
  }
  return forum
}

// GET → forum meta + its threads (members only)
export async function GET(request, { params }) {
  const user = await requireUser(request)
  if (!user) return Response.json({ error: 'Not signed in' }, { status: 401 })
  const db = serviceClient()
  const { slug: slugOrId } = await params

  const forum = await forumBySlugOrId(db, slugOrId)
  if (!forum || forum.status !== 'active') return Response.json({ error: 'Forum not found' }, { status: 404 })
  const id = forum.id

  const discussion = await filmClubDiscussion(db, id)
  if (discussion && !filmClubDiscussionVisible(discussion)) return Response.json({ error: 'Forum not found' }, { status: 404 })
  const role = (discussion ? await filmClubRole(db, id, user.id) : await effectiveForumRole(db, id, user.id))
  if (!role && !discussion) return Response.json({ error: 'Not a member of this forum' }, { status: 403 })

  const { data: threads } = await db
    .from('forum_threads')
    .select('id, title, body, reply_count, upvote_count, pinned, last_activity_at, created_at, member_id, members!forum_threads_member_id_fkey(full_name, avatar_url)')
    .eq('forum_id', id).eq('status', 'live')
    .order('pinned', { ascending: false }).order('last_activity_at', { ascending: false })
    .limit(100)

  // Which of these threads has this member upvoted?
  const ids = (threads || []).map(t => t.id)
  let voted = new Set()
  if (ids.length) {
    const { data: votes } = await db.from('forum_thread_votes').select('thread_id').eq('member_id', user.id).in('thread_id', ids)
    voted = new Set((votes || []).map(v => v.thread_id))
  }

  const shaped = (threads || []).map(t => ({
    id: t.id, title: t.title, excerpt: excerpt(t.body),
    reply_count: t.reply_count, upvote_count: t.upvote_count, pinned: t.pinned,
    last_activity_at: t.last_activity_at, created_at: t.created_at,
    author_name: t.members?.full_name || 'Member', author_avatar: t.members?.avatar_url || null,
    upvoted: voted.has(t.id),
  }))
  // Members (for the sidebar) — hosts first, then members.
  const { data: fm } = await db.from('forum_members')
    .select('member_id, role, members!forum_members_member_id_fkey(full_name, avatar_url)')
    .eq('forum_id', id)
  const members = (fm || [])
    .map(m => ({ id: m.member_id, role: m.role, name: m.members?.full_name || 'Member', avatar: m.members?.avatar_url || null }))
    .sort((a, b) => (a.role === 'host' ? 0 : 1) - (b.role === 'host' ? 0 : 1) || a.name.localeCompare(b.name))

  // Events attached to this forum (a forum can hold a whole series), split
  // into upcoming / past.
  const { data: evs } = await db.from('events')
    .select('id, title, starts_at, status, cover_image_url')
    .eq('forum_id', id).eq('status', 'published')
    .order('starts_at', { ascending: true })
  const nowT = Date.now()
  const events = {
    upcoming: (evs || []).filter(e => e.starts_at && new Date(e.starts_at).getTime() >= nowT),
    past: (evs || []).filter(e => !e.starts_at || new Date(e.starts_at).getTime() < nowT).reverse(),
  }

  return Response.json({ forum: { ...forum, ...(discussion && !discussion.club_parent ? { cover_image_url: discussion.event.cover_image_url || null, avatar_url: null } : {}), my_role: role, film_club: Boolean(discussion), commenting_open: discussion ? Boolean(role && discussion.commenting_open) : true }, threads: shaped, members, events })
}

// POST { title, body } → start a thread (any forum member)
export async function POST(request, { params }) {
  const user = await requireUser(request)
  if (!user) return Response.json({ error: 'Not signed in' }, { status: 401 })
  const db = serviceClient()
  const { slug } = await params
  const forum = await forumBySlugOrId(db, slug)
  if (!forum || forum.status !== 'active') return Response.json({ error: 'Forum not found' }, { status: 404 })
  const id = forum.id
  const discussion = await filmClubDiscussion(db, id)
  if (discussion && !filmClubDiscussionVisible(discussion)) return Response.json({ error: 'Forum not found' }, { status: 404 })
  const role = (discussion ? await filmClubRole(db, id, user.id) : await effectiveForumRole(db, id, user.id))
  if (!role) return Response.json({ error: 'Not a member of this forum' }, { status: 403 })

  if (discussion && !discussion.commenting_open) return Response.json({ error: 'Commenting is closed.' }, { status: 403 })
  let b = {}
  try { b = await request.json() } catch {}
  const title = (b.title || '').trim()
  if (!title) return Response.json({ error: 'Title required' }, { status: 400 })

  const now = new Date().toISOString()
  const { data: thread, error } = await db.from('forum_threads')
    .insert({ forum_id: id, member_id: user.id, title, body: (b.body || '').trim() || null, last_activity_at: now })
    .select('id').single()
  if (error) return Response.json({ error: error.message }, { status: error.code === '42501' ? 403 : 500 })

  // Bump forum thread count.
  const { count } = await db.from('forum_threads').select('id', { count: 'exact', head: true }).eq('forum_id', id).eq('status', 'live')
  await db.from('forums').update({ thread_count: count || 1 }).eq('id', id)

  // Notify other forum members of the new thread.
  const { data: fm } = await db.from('forum_members').select('member_id').eq('forum_id', id)
  const { data: me } = await db.from('members').select('full_name').eq('id', user.id).single()
  for (const m of fm || []) {
    if (m.member_id === user.id) continue
    await notifyMember(db, { memberId: m.member_id, type: 'new_thread', message: `${me?.full_name || 'A member'} started “${title}” in ${forum?.name || 'a forum'}`, linkTo: 'forum', linkRef: `${id}/${thread.id}` })
  }
  return Response.json({ thread_id: thread.id })
}
