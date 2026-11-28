// CMS durations may be seconds, mm:ss, or hh:mm:ss. Media metadata wins once loaded.
export function audioDurationSeconds(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : 0
  const text = String(value ?? '').trim()
  if (!text) return 0
  if (!text.includes(':')) {
    const seconds = Number(text)
    return Number.isFinite(seconds) && seconds > 0 ? seconds : 0
  }
  const parts = text.split(':')
  if (parts.length < 2 || parts.length > 3 || parts.some(p => !/^\d+$/.test(p))) return 0
  if (parts.slice(1).some(p => Number(p) >= 60)) return 0
  return parts.reduce((total, part) => total * 60 + Number(part), 0)
}

export function audioProgressPercent(time, duration) {
  if (!Number.isFinite(time) || !Number.isFinite(duration) || duration <= 0) return 0
  return Math.max(0, Math.min(100, time / duration * 100))
}
