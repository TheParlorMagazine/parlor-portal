const start = item => Date.parse(item.event?.starts_at)
export function screeningSchedule(items, now = Date.now()) {
  const dated = items.filter(item => Number.isFinite(start(item)))
  const upcoming = dated.filter(item => start(item) >= now).sort((a,b) => start(a)-start(b))
  const featured = upcoming[0] || null
  const remaining = dated.filter(item => item.event_id !== featured?.event_id).sort((a,b) => {
    const aUpcoming = start(a) >= now, bUpcoming = start(b) >= now
    return aUpcoming !== bUpcoming ? (aUpcoming ? -1 : 1) : aUpcoming ? start(a)-start(b) : start(b)-start(a)
  })
  return { featured, remaining }
}
export function screeningWhen(value) {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return 'Date to be announced'
  return date.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' })
}
