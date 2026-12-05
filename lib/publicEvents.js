import { EASTERN_TIME_ZONE } from './easternTime'

const PUBLIC_EVENT_FIELDS = 'id, title, blurb, cover_image_url, location_type, location, starts_at, ends_at, host_name'

function publicEvents(db, fields = PUBLIC_EVENT_FIELDS) {
  return db.from('events').select(fields).eq('status', 'published').eq('is_public', true)
}

export async function listPublicEvents(db, now = new Date().toISOString(), limit = 100) {
  const { data, error } = await publicEvents(db)
    .gte('starts_at', now).order('starts_at', { ascending: true }).limit(limit)
  if (error) throw error
  return data || []
}

export async function getPublicEvent(db, id) {
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) return null
  const { data, error } = await publicEvents(db, PUBLIC_EVENT_FIELDS + ', description').eq('id', id).maybeSingle()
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
