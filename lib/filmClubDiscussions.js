// Returns null for ordinary forums and for deployments before Film Club exists.
export async function filmClubDiscussion(db, forumId) {
  const { data, error } = await db.from('film_club_screenings')
    .select('commenting_open,discussion_archived,forum:forums!inner(status,join_policy),event:events!inner(status,is_public,cover_image_url)')
    .eq('forum_id', forumId).maybeSingle()
  if (error && !['42P01', 'PGRST205'].includes(error.code)) throw error
  if (data || error) return data
  const { data: parent, error: parentError } = await db.from('forums')
    .select('status,join_policy,commenting_open').eq('id', forumId).eq('slug', 'film-club').maybeSingle()
  if (parentError) throw parentError
  return parent ? { club_parent: true, discussion_archived: false, commenting_open: parent.commenting_open !== false, forum: parent } : null
}

export function filmClubDiscussionVisible(discussion) {
  return !discussion.discussion_archived && discussion.forum.status === 'active' && (discussion.club_parent || (discussion.event?.status === 'published' && discussion.event?.is_public === true))
}
