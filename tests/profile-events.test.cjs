const { test } = require('node:test')
const assert = require('node:assert/strict')
const { build } = require('/tmp/parlor-tour-validation/node_modules/esbuild')
const fs = require('node:fs'), os = require('node:os'), path = require('node:path')
let route
async function load() {
  if (route) return route
  const outfile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'profile-events-')), 'route.cjs')
  await build({ entryPoints: ['app/api/portal/events/mine/route.js'], bundle: true, platform: 'node', outfile, plugins: [{ name: 'auth', setup(b) {
    b.onResolve({ filter: /lib\/apiAuth$/ }, () => ({ path: 'auth', namespace: 'fixture' }))
    b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const requireUser=async()=>global.eventsUser; export const serviceClient=()=>global.eventsDB;' }))
  } }] })
  return route = require(outfile)
}
function fixture(failed = false) {
  global.eventsUser = { id: 'me' }
  const tables = {
    event_rsvps: [{ event_id: 'both', member_id: 'me', status: 'going' }, { event_id: 'past', member_id: 'me', status: 'going' }, { event_id: 'draft', member_id: 'me', status: 'going' }, { event_id: 'other', member_id: 'someone', status: 'going' }, { event_id: 'wait', member_id: 'me', status: 'waitlist' }],
    film_club_tickets: [{ event_id: 'both', member_id: 'me', payment_status: 'paid' }, { event_id: 'ticket', member_id: 'me', payment_status: 'partially_refunded' }, { event_id: 'refund', member_id: 'me', payment_status: 'refunded' }],
    events: ['both','ticket','other','wait','refund','past','draft'].map((id,i) => ({ id, title: id, starts_at: id === 'past' ? '2000-01-01' : `2099-01-0${i+1}`, status: id === 'draft' ? 'draft' : 'published' })),
    film_club_screenings: [{ event_id: 'ticket' }],
  }
  global.eventsDB = { from(table) {
    let rows = tables[table]
    const q = { select() { return q }, eq(k,v) { rows = rows.filter(r=>r[k]===v); return q }, in(k,v) { rows=rows.filter(r=>v.includes(r[k])); return q }, gte(k,v) { rows=rows.filter(r=>r[k]>=v); return q }, order(k) { rows.sort((a,b)=>a[k].localeCompare(b[k])); return q }, then(resolve) { return Promise.resolve({ data: rows, error: failed ? {} : null }).then(resolve) } }
    return q
  } }
}
test('My events combines own going RSVPs and paid tickets without duplicates or unpublished/past events', async () => {
  fixture(); const r = await (await load()).GET(new Request('https://example.com'))
  assert.equal(r.status, 200)
  assert.equal(r.headers.get('Cache-Control'), 'private, no-store')
  const { events } = await r.json()
  assert.deepEqual(events.map(e=>e.id), ['both','ticket'])
  assert.equal(events[0].attendance, 'Ticket purchased')
  assert.equal(events[0].href, '/portal/events/both')
  assert.equal(events[1].href, '/portal/film-club/ticket')
})
test('My events requires authentication and reports query failures', async () => {
  fixture(); global.eventsUser=null
  assert.equal((await (await load()).GET(new Request('https://example.com'))).status,401)
  fixture(true)
  assert.equal((await route.GET(new Request('https://example.com'))).status,503)
})
