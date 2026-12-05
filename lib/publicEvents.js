import { EASTERN_TIME_ZONE } from './easternTime'

const PUBLIC_EVENT_FIELDS = 'id, slug, title, blurb, cover_image_url, location_type, location, starts_at, ends_at, host_name'

function publicEvents(db, fields = PUBLIC_EVENT_FIELDS) {
  return db.from('events').select(fields).eq('status', 'published').eq('is_public', true)
}

export async function listPublicEvents(db, now = new Date().toISOString(), limit = 100) {
  const { data, error } = await publicEvents(db)
    .gte('starts_at', now).order('starts_at', { ascending: true }).limit(limit)
  if (error) throw error
  return data || []
}

export function publicEventPath(event) {
  return `/events/${event.slug || event.id}`
}

export async function getPublicEvent(db, key) {
  if (typeof key !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(key) || key.length > 120) return null
  const isId = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(key)
  const { data, error } = await publicEvents(db, PUBLIC_EVENT_FIELDS + ', description')
    .eq(isId ? 'id' : 'slug', key).maybeSingle()
  if (error) throw error
  return data
}

export function publicEventWhen(startsAt) {
  if (!startsAt) return ''
  return new Date(startsAt).toLocaleString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', timeZone: EASTERN_TIME_ZONE, timeZoneName: 'shortGeneric',
  })
}

export function publicEventLocation(event) {
  if (event.location_type === 'in_person') return event.location || 'In person'
  if (event.location_type === 'hybrid') return 'Hybrid'
  return 'Online'
}

const SERIES_NAME = 'Thinkers, Shakers, Movers & Makers'
const SERIES_DESCRIPTION = 'Hands-on conversations and practical insights with leading thinkers, culture-shapers, change-makers, and creators.'

export function isRecurringEvent(hostName) {
  return hostName?.trim().toLowerCase() === SERIES_NAME.toLowerCase()
}

export async function loadEventSeries(db, hostName) {
  if (!isRecurringEvent(hostName)) return null
  const { data } = await db.from('forums')
    .select('slug, description, avatar_url, cover_image_url')
    .eq('status', 'active')
    .in('slug', ['thinkers-shakers-movers-makers', 'democracy-salons'])
  const forum = data?.find(row => row.slug === 'thinkers-shakers-movers-makers') || data?.[0]
  return {
    name: SERIES_NAME,
    description: forum?.description || SERIES_DESCRIPTION,
    image: forum?.avatar_url || forum?.cover_image_url || null,
  }
}
