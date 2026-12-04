export const EASTERN_TIME_ZONE = 'America/New_York'

export function easternDateTime(value, options = {}) {
  return new Date(value).toLocaleString('en-US', {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit', timeZoneName: 'shortGeneric',
    ...options,
    timeZone: EASTERN_TIME_ZONE,
  })
}
