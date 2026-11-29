const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os')
const { build } = require('/tmp/parlor-tour-validation/node_modules/esbuild')
const room = '11111111-1111-4111-8111-111111111111', parent = '22222222-2222-4222-8222-222222222222'
let compiled
async function modules() {
  return compiled ||= (async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'film-community-')), result = {}
    for (const [name, entry] of Object.entries({ groups: 'app/api/portal/groups/route.js', club: 'app/api/portal/film-club/route.js', forum: 'app/api/portal/forums/[slug]/route.js', thread: 'app/api/portal/threads/[id]/route.js', vote: 'app/api/portal/threads/[id]/vote/route.js', directory: 'app/api/portal/forums/route.js', feed: 'app/api/portal/feed/route.js' })) {
      const out = path.join(dir, name + '.cjs')
      await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', outfile: out, packages: 'external', plugins: [{ name: 'auth', setup(b) {
        b.onResolve({ filter: /lib\/apiAuth$/ }, () => ({ path: 'auth', namespace: 'fixture' }))
        b.onResolve({ filter: /lib\/notify$/ }, () => ({ path: 'notify', namespace: 'fixture' }))
        b.onLoad({ filter: /.*/, namespace: 'fixture' }, a => ({ contents: a.path === 'notify' ? 'export const notifyMember=async()=>{};export const notifyAdmins=async()=>{};' : 'export const requireUser=async()=>global.communityUser;export const serviceClient=()=>global.communityDB;export const memberOf=async()=>({id:global.communityUser.id,plan:"free"});' }))
      } }] })
      result[name] = require(out)
    }
    return result
  })()
}
function fixture({ joined = false, active = true, archived = false, threads = true, memberCount = true, canonical = true, privateForum = false } = {}) {
  const tables = {
    forums: [{ id: room, slug: 'screening', name: 'Screening', status: 'active', join_policy: 'open', thread_count: threads ? 1 : 0, member_count: 1 }, ...(canonical ? [{ id: parent, slug: 'film-club', name: 'Film Club', status: 'active', join_policy: 'open' }] : [])],
    film_club_screenings: privateForum ? [] : [{ event_id: 'event', forum_id: room, discussion_active: active, discussion_archived: archived, commenting_open: true, event: { status: 'published', is_public: true, title: 'Film', starts_at: new Date().toISOString() }, forum: { status: 'active', join_policy: 'open', thread_count: threads ? 1 : 0 } }],
    forum_threads: threads ? [{ id: 'thread', forum_id: room, title: 'Discussion', status: 'live', created_at: new Date().toISOString(), last_activity_at: new Date().toISOString(), member_id: 'someone', forums: { status: 'active', name: 'Film' } }] : [],
    forum_members: [...(memberCount ? [{ forum_id: room, member_id: 'someone', role: 'member' }] : []), ...(joined ? [{ forum_id: parent, member_id: 'visitor', role: 'member' }] : [])],
    members: [{ id: 'visitor', role: 'member' }],
  }, writes = [], calls = []
  const get = (row, key) => key.split('.').reduce((o, k) => o?.[k], row)
  const db = { from(table) {
    let rows = (tables[table] || []).slice(), single = false
    const q = {
      select() { return q }, eq(k, v) { calls.push([table, k, v]); rows = rows.filter(r => get(r,k) === v); return q },
      neq(k,v) { rows = rows.filter(r => get(r,k) !== v); return q }, in(k,v) { calls.push([table,k,v]); rows = rows.filter(r => v.includes(get(r,k))); return q },
      gte(k,v) { rows = rows.filter(r => get(r,k) >= v); return q }, is() { return q }, order() { return q }, limit(n) { rows = rows.slice(0,n); return q },
      upsert(value) { writes.push({table,value}); tables[table] ||= []; if (!tables[table].some(r => table === 'forums' ? r.slug === value.slug : r.forum_id === value.forum_id && r.member_id === value.member_id)) tables[table].push({id: parent,...value}); return q },
      maybeSingle() { single = true; return q }, single() { single = true; return q },
      then(resolve,reject) { return Promise.resolve({ data: single ? rows[0] || null : rows, error: null }).then(resolve,reject) },
    }
    return q
  } }
  global.communityUser = { id: 'visitor' }; global.communityDB = db
  return { tables, calls, writes }
}
const request = () => new Request('https://example.com', { method: 'POST', body: '{}' })
test('portal visitors can read film rooms and threads, but cannot post, reply or vote before joining', async () => {
  const m = await modules(); fixture()
  assert.equal((await m.forum.GET(request(), {params:{slug:room}})).status,200)
  const thread = await m.thread.GET(request(), {params:{id:'thread'}})
  assert.equal(thread.status,200); const data = await thread.json(); assert.equal(data.commenting_open,false); assert.equal(data.thread.my_role,null)
  for (const [api,params] of [[m.forum,{slug:room}],[m.thread,{id:'thread'}],[m.vote,{id:'thread'}]]) assert.equal((await api.POST(request(),{params})).status,403)
})
test('club membership enables participation across rooms without opening ordinary private forums', async () => {
  const m = await modules(); fixture({joined:true})
  // Empty message validation means authorization passed, without writing a message.
  assert.equal((await m.forum.POST(request(),{params:{slug:room}})).status,400)
  assert.equal((await m.thread.POST(request(),{params:{id:'thread'}})).status,400)
  fixture({privateForum:true})
  assert.equal((await m.forum.GET(request(),{params:{slug:room}})).status,403)
})
test('archived rooms stay hidden and club reads never create membership', async () => {
  const m = await modules(); fixture({archived:true})
  assert.equal((await m.forum.GET(request(),{params:{slug:room}})).status,404)
  const f = fixture(); assert.equal((await m.club.GET(request())).status,200); assert.equal(f.writes.length,0)
})
test('explicit joining creates the shared parent once and membership is idempotent', async () => {
  const m = await modules(), f = fixture({canonical:false})
  assert.equal((await m.club.POST(request())).status,200)
  assert.equal((await m.club.POST(request())).status,200)
  assert.equal(f.tables.forums.filter(r=>r.slug==='film-club').length,1)
  assert.equal(f.tables.forum_members.filter(r=>r.member_id==='visitor').length,1)
})
test('sidebar groups screening rooms as Film Club and requires members plus recent activity', async () => {
  const m = await modules(); fixture()
  const data = await (await m.directory.GET(request())).json()
  assert.deepEqual(data.forums.map(f=>f.slug),['film-club'])
  for (const options of [{threads:false},{memberCount:false},{active:false},{archived:true}]) {
    fixture(options); const result = await (await m.directory.GET(request())).json()
    assert.equal(result.forums.some(f=>f.slug==='film-club'),false)
    assert.equal(result.forums.some(f=>f.id===room),false)
  }
})
test('Film Club threads enter the main feed for nonmembers, archived rooms do not', async () => {
  const m = await modules(); fixture()
  const data = await (await m.feed.GET(request())).json()
  assert.equal(data.items.find(i=>i.kind==='forum').forum_name,'Film Club')
  fixture({archived:true}); const hidden = await (await m.feed.GET(request())).json()
  assert.equal(hidden.items.some(i=>i.kind==='forum'),false)
})

test('unpublished screenings cannot be exposed through room or thread URLs', async () => {
  const m = await modules(), f = fixture()
  f.tables.film_club_screenings[0].event.status = 'draft'
  assert.equal((await m.forum.GET(request(),{params:{slug:room}})).status,404)
  assert.equal((await m.thread.GET(request(),{params:{id:'thread'}})).status,404)
})
test('general Film Club threads are readable to portal visitors and still require joining to reply', async () => {
  const m = await modules(), f = fixture()
  f.tables.forum_threads[0].forum_id = parent
  const response = await m.thread.GET(request(), {params:{id:'thread'}})
  assert.equal(response.status,200)
  assert.equal((await response.json()).commenting_open,false)
  assert.equal((await m.thread.POST(request(),{params:{id:'thread'}})).status,403)
})

test('Forums directory excludes screening rooms and duplicate Film Club parent cards', async () => {
  const m = await modules(), f = fixture()
  f.tables.forums.push({id:'ordinary',slug:'ordinary',status:'active',name:'Community forum'})
  const response = await m.groups.GET(request())
  assert.equal(response.status,200)
  const data = await response.json()
  assert.deepEqual(data.groups.map(g=>g.id),['ordinary'])
})
