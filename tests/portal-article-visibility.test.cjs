const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'), vm = require('node:vm')
const articles = [
  { slug: 'live', published: true, in_library: true, theme: 'Culture' },
  { slug: 'related-live', published: true, in_library: true, theme: 'Culture' },
  { slug: 'draft', published: false, in_library: true, theme: 'Culture' },
  { slug: 'scheduled', published: false, scheduled_at: '2030-01-01', in_library: true, theme: 'Culture' },
  { slug: 'community-draft', published: false, media_type: 'member_post', in_library: true, theme: 'Culture' },
  { slug: 'outside-library', published: true, in_library: false, theme: 'Culture' },
]
async function load(file, signedIn = true) {
  const calls = []
  const db = { from(table) {
    let rows = table === 'articles' ? articles.slice() : [], single = false
    const q = {
      select() { return q },
      eq(key, value) { calls.push([table, key, value]); rows = rows.filter(r => r[key] === value); return q },
      neq(key, value) { rows = rows.filter(r => r[key] !== value); return q },
      order() { return q }, limit(n) { rows = rows.slice(0, n); return q },
      maybeSingle() { single = true; return q },
      then(resolve, reject) { return Promise.resolve({ data: single ? rows[0] || null : rows, error: null }).then(resolve, reject) },
    }
    return q
  }, auth: { getUser: async () => ({ data: { user: signedIn ? { id: 'member' } : null } }) } }
  const context = vm.createContext({ Response, process: { env: {} } })
  const mod = new vm.SourceTextModule(fs.readFileSync(file, 'utf8'), { context })
  await mod.link(async spec => {
    const values = spec === '@supabase/supabase-js'
      ? { createClient: () => db }
      : { requireUser: async () => signedIn ? { id: 'member' } : null, serviceClient: () => db }
    const dep = new vm.SyntheticModule(Object.keys(values), function () { for (const [key, value] of Object.entries(values)) this.setExport(key, value) }, { context })
    return dep
  })
  await mod.evaluate()
  return { get: mod.namespace.GET, calls }
}
const request = () => new Request('https://example.com', { headers: { authorization: 'Bearer test' } })
test('portal library list contains only published library articles of every media type', async () => {
  const { get, calls } = await load('app/api/member-library/route.js')
  const result = await (await get(request())).json()
  assert.deepEqual(result.items.map(a => a.slug), ['live', 'related-live'])
  assert.ok(calls.some(([table, key, value]) => table === 'articles' && key === 'published' && value === true))
})
for (const slug of ['draft', 'scheduled', 'community-draft', 'outside-library']) test(`direct portal URL does not expose ${slug}`, async () => {
  const { get } = await load('app/api/portal/library/[slug]/route.js')
  const response = await get(request(), { params: Promise.resolve({ slug }) })
  assert.equal(response.status, 404)
  assert.equal((await response.json()).item, undefined)
})
test('published article remains readable and related recommendations exclude drafts and scheduled articles', async () => {
  const { get } = await load('app/api/portal/library/[slug]/route.js')
  const response = await get(request(), { params: Promise.resolve({ slug: 'live' }) })
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.equal(result.item.slug, 'live')
  assert.deepEqual(result.related.map(a => a.slug), ['related-live'])
})
test('both library endpoints still require sign-in', async () => {
  for (const file of ['app/api/member-library/route.js', 'app/api/portal/library/[slug]/route.js']) {
    const { get } = await load(file, false)
    assert.equal((await get(request(), { params: Promise.resolve({ slug: 'live' }) })).status, 401)
  }
})
test('portal feed comments require an inner join to published articles', async () => {
  const calls = []
  const db = { from(table) {
    const q = { or() { return q }, is() { return q }, select(fields) { calls.push([table, 'select', fields]); return q }, eq(key, value) { calls.push([table, key, value]); return q }, order() { return q }, limit() { return q }, then(resolve, reject) { return Promise.resolve({ data: [] }).then(resolve, reject) } }
    return q
  } }
  const context = vm.createContext({ Response })
  const mod = new vm.SourceTextModule(fs.readFileSync('app/api/portal/feed/route.js', 'utf8'), { context })
  await mod.link(async spec => {
    const values = spec.endsWith('/filmClubCommunity') ? { filmClubRooms: async () => [], filmClubParent: async () => null } : spec.endsWith('/plans') ? { hasPaidAccess: () => false } : { requireUser: async () => ({ id: 'member' }), serviceClient: () => db, memberOf: async () => ({}) }
    return new vm.SyntheticModule(Object.keys(values), function () { for (const [key, value] of Object.entries(values)) this.setExport(key, value) }, { context })
  })
  await mod.evaluate()
  assert.equal((await mod.namespace.GET(request())).status, 200)
  assert.ok(calls.some(([table, key, value]) => table === 'article_comments' && key === 'articles.published' && value === true))
  assert.ok(calls.some(([table, key, value]) => table === 'article_comments' && key === 'select' && value.includes('article_comments_article_id_fkey!inner(')))
})
