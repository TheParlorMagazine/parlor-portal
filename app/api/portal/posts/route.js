import { sanitizePostHtml, formattedPostText, postLink } from '../../../../lib/postFormatting'
import { filmClubRole } from '../../../../lib/filmClubCommunity'
import { filmClubDiscussion, filmClubDiscussionVisible } from '../../../../lib/filmClubDiscussions'
import { requireUser, serviceClient } from '../../../../lib/apiAuth'
import { fetchLinkPreview } from '../../../../lib/linkPreview'
import { toEmbedUrl } from '../../../../lib/videoEmbed'
import { notifyAdmins } from '../../../../lib/notify'
import { forumRole } from '../../../../lib/forums'

const SEL = 'id, body, body_html, image_url, video_url, link_url, link_title, link_description, link_image, created_at, edited_at, member_id, forum_id, members!member_posts_member_id_fkey(full_name, avatar_url, headline)'

function shape(p, counts) {
  return {
    id: p.id, body: p.body, body_html: p.body_html, image_url: p.image_url, video_url: p.video_url,
    link: p.link_url ? { url: p.link_url, title: p.link_title, description: p.link_description, image: p.link_image } : null,
    created_at: p.created_at, edited_at: p.edited_at, member_id: p.member_id, forum_id: p.forum_id || null,
    author_name: p.members?.full_name || 'Member', author_avatar: p.members?.avatar_url || null, author_headline: p.members?.headline || null,
    comment_count: counts ? (counts[p.id] || 0) : 0,
  }
}

// Count live comments for a set of post ids → { [postId]: n }.
async function commentCounts(db, ids) {
  if (!ids.length) return {}
  const { data } = await db.from('member_post_comments').select('post_id').eq('status', 'live').in('post_id', ids)
  const out = {}
  for (const r of data || []) out[r.post_id] = (out[r.post_id] || 0) + 1
  return out
}

// GET → community posts, ?member_id= for one member's wall, or ?forum_id= for a
// forum feed. Forum posts (forum_id set) never leak into walls or the community
// feed; a forum feed is visible only to that forum's members.
export async function GET(request) {
  const user = await requireUser(request)
  if (!user) return Response.json({ error: 'Not signed in' }, { status: 401 })
  const db = serviceClient()
  const params = new URL(request.url).searchParams
  if (params.has('preview')) {
    const url = postLink(params.get('preview'))
    const preview = url ? await fetchLinkPreview(url) : null
    return Response.json({ preview }, { headers: { 'Cache-Control': 'private, no-store' } })
  }
  const memberId = params.get('member_id')
  const forumId = params.get('forum_id')

  if (forumId) {
    const discussion = await filmClubDiscussion(db, forumId)
    if (discussion && !filmClubDiscussionVisible(discussion)) return Response.json({ error: 'Forum not found' }, { status: 404 })
    if (!discussion && !(await forumRole(db, forumId, user.id))) {
      // Admins/super-mods can still oversee; others get nothing.
      const { data: m } = await db.from('members').select('role').eq('id', user.id).maybeSingle()
      if (!m || !['admin', 'social_admin'].includes(m.role)) return Response.json({ error: 'Not a member of this forum' }, { status: 403 })
    }
  }

  function list(columns, hasForumColumn = true) {
    let query = db.from('member_posts').select(columns).eq('status', 'live').order('created_at', { ascending: false }).limit(50)
    if (forumId) return query.eq('forum_id', forumId)
    if (memberId) query = query.eq('member_id', memberId)
    return hasForumColumn ? query.is('forum_id', null) : query
  }

  let columns = SEL
  let hasForumColumn = true
  let { data, error } = await list(columns)
  while (error && ['42703', 'PGRST204'].includes(error.code)) {
    const missing = ['edited_at', 'body_html', 'forum_id'].find(column =>
      columns.includes(`, ${column},`) && String(error.message).includes(column))
    if (!missing || (missing === 'forum_id' && forumId)) break
    columns = columns.replace(`, ${missing},`, ',')
    if (missing === 'forum_id') hasForumColumn = false
    const result = await list(columns, hasForumColumn)
    data = result.data
    error = result.error
  }
  if (error) return Response.json({ error: error.message }, { status: 500 })
  const counts = await commentCounts(db, (data || []).map(p => p.id))
  return Response.json({ posts: (data || []).map(p => shape(p, counts)) })
}

// POST { body?, image_url?, video_url?, link_url?, forum_id? } → create a post.
// A forum_id posts into that forum (must be a member); otherwise it's a wall post.
export async function POST(request) {
  const user = await requireUser(request)
  if (!user) return Response.json({ error: 'Sign in to post' }, { status: 401 })
  const db = serviceClient()
  let b = {}
  try { b = await request.json() } catch {}
  const html = typeof b.body_html === 'string' ? b.body_html : ''
  if (html.length > 50000) return Response.json({ error: 'Too long' }, { status: 400 })
  const sanitized = html ? sanitizePostHtml(html) : ''
  const body = sanitized ? formattedPostText(sanitized) : (typeof b.body === 'string' ? b.body.trim() : '')
  const imageUrl = (b.image_url || '').trim() || null
  const linkUrl = postLink(b.link_url) || null
  // Only accept embeddable YouTube/Vimeo URLs (normalized to a player URL).
  const videoUrl = b.video_url ? toEmbedUrl(b.video_url) : null
  const inlineImage = sanitized.includes('<img ')
  if (!body && !inlineImage && !imageUrl && !linkUrl && !videoUrl) return Response.json({ error: 'Say something first' }, { status: 400 })
  if (body.length > 5000) return Response.json({ error: 'Too long' }, { status: 400 })

  const editing = typeof b.edit_id === 'string' && b.edit_id
  let existing
  if (editing) {
    const result = await db.from('member_posts').select('forum_id, link_url, link_title, link_description, link_image')
      .eq('id', editing).eq('member_id', user.id).eq('status', 'live').maybeSingle()
    if (result.error) return Response.json({ error: 'Could not load post' }, { status: 500 })
    if (!result.data) return Response.json({ error: 'Post not found' }, { status: 404 })
    existing = result.data
  }
  const forumId = editing ? existing.forum_id : (b.forum_id || '').trim() || null
  if (forumId) {
    const discussion = await filmClubDiscussion(db, forumId)
    if (discussion) {
      if (!filmClubDiscussionVisible(discussion)) return Response.json({ error: 'Forum not found' }, { status: 404 })
      if (!await filmClubRole(db, forumId, user.id)) return Response.json({ error: 'Join this screening room to post.' }, { status: 403 })
      if (!discussion.commenting_open) return Response.json({ error: 'Commenting is closed.' }, { status: 403 })
    } else if (!await forumRole(db, forumId, user.id)) {
      const { data: m } = await db.from('members').select('role').eq('id', user.id).maybeSingle()
      if (!m || !['admin', 'social_admin'].includes(m.role)) return Response.json({ error: 'Not a member of this forum' }, { status: 403 })
    }
  }

  const row = { member_id: user.id, body: body || null, image_url: imageUrl, video_url: videoUrl, link_url: linkUrl }
  if (editing || sanitized) row.body_html = body || inlineImage ? sanitized || null : null
  if (forumId) row.forum_id = forumId
  const preview = linkUrl && (existing?.link_url === linkUrl
    ? { title: existing.link_title, description: existing.link_description, image: existing.link_image }
    : await fetchLinkPreview(linkUrl))
  row.link_title = preview?.title || null
  row.link_description = preview?.description || null
  row.link_image = linkUrl ? postLink(b.link_image) || preview?.image || null : null

  const write = editing
    ? db.from('member_posts').update({ ...row, edited_at: new Date().toISOString() })
      .eq('id', editing).eq('member_id', user.id).eq('status', 'live')
    : db.from('member_posts').insert(row)
  const { data, error } = await write.select(SEL).single()
  if (error && forumId && (String(error.message).includes('forum_id') || error.code === '42703')) {
    return Response.json({ error: 'Run the forum-posts migration first.' }, { status: 500 })
  }
  if (error) return Response.json({ error: error.message }, { status: error.code === '42501' ? 403 : 500 })
  return Response.json({ post: shape(data, {}) })
}

// DELETE { id } → remove your own post
export async function DELETE(request) {
  const user = await requireUser(request)
  if (!user) return Response.json({ error: 'Sign in' }, { status: 401 })
  const db = serviceClient()
  let b = {}
  try { b = await request.json() } catch {}
  if (!b.id) return Response.json({ error: 'id required' }, { status: 400 })
  // Author can always remove their own post; a forum moderator can remove any
  // post in their forum.
  let del = db.from('member_posts').update({ status: 'removed', removed_at: new Date().toISOString(), removed_by: user.id }).eq('id', b.id)
  const { data: row } = await db.from('member_posts').select('member_id, forum_id').eq('id', b.id).maybeSingle()
  const isMod = row?.forum_id && (await forumRole(db, row.forum_id, user.id)) === 'host'
  if (!isMod) del = del.eq('member_id', user.id)
  const { error } = await del
  if (error) return Response.json({ error: error.message }, { status: 500 })
  return Response.json({ ok: true })
}

// PATCH { id, action: 'report' } → flag someone else's post
export async function PATCH(request) {
  const user = await requireUser(request)
  if (!user) return Response.json({ error: 'Sign in' }, { status: 401 })
  const db = serviceClient()
  let b = {}
  try { b = await request.json() } catch {}
  if (!b.id || b.action !== 'report') return Response.json({ error: 'id and action required' }, { status: 400 })
  const { data: row } = await db.from('member_posts').select('report_count, status').eq('id', b.id).single()
  if (!row || row.status !== 'live') return Response.json({ error: 'Not found' }, { status: 404 })
  const next = (row.report_count || 0) + 1
  await db.from('member_posts').update({ report_count: next }).eq('id', b.id)
  if (next === 1) await notifyAdmins(db, { type: 'system', message: 'A member post was reported', linkTo: 'admin', linkRef: 'portal' })
  return Response.json({ ok: true })
}
