// Homepage promotion is explicitly opt-in, independent of event publication.
export async function homeFeaturedEvents(db, nowISO = new Date().toISOString()) {
  const { data, error } = await db.from('events')
    .select('id, slug, title, blurb, cover_image_url, location_type, location, starts_at, host_name, featured_home')
    .eq('status', 'published').eq('is_public', true).eq('featured_home', true)
    .gte('starts_at', nowISO)
    .order('starts_at', { ascending: true }).limit(3)
  // Older schemas without the promotion flag must not promote events implicitly.
  if (error) return []
  return (data || []).filter(event => event.featured_home === true)
}

export async function hasMoreUpcomingEvents(db, nowISO = new Date().toISOString()) {
  const { count, error } = await db.from('events').select('id', { count: 'exact', head: true })
    .eq('status', 'published').eq('is_public', true).gte('starts_at', nowISO)
  return !error && count > 3
}
