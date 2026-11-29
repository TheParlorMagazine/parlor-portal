const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os')
const { build } = require('/tmp/parlor-tour-validation/node_modules/esbuild')
const room = '11111111-1111-4111-8111-111111111111', parent = '22222222-2222-4222-8222-222222222222'
let compiled
async function modules() {
  return compiled ||= (async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'film-community-')), result = {}
    for (const [name, entry] of Object.entries({ membership: 'lib/filmRoomMembership.js', posts: 'app/api/portal/posts/route.js', comments: 'app/api/portal/posts/[id]/comments/route.js', groups: 'app/api/portal/groups/route.js', club: 'app/api/portal/film-club/route.js', forum: 'app/api/portal/forums/[slug]/route.js', thread: 'app/api/portal/threads/[id]/route.js', vote: 'app/api/portal/threads/[id]/vote/route.js', directory: 'app/api/portal/forums/route.js', feed: 'app/api/portal/feed/route.js' })) {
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
    forum_members: [...(memberCount ? [{ forum_id: room, member_id: 'someone', role: 'member' }] : []), ...(joined ? [{ forum_id: room, member_id: 'visitor', role: 'member' }] : [])],
    members: [{ id: 'visitor', role: 'member' }],
  }, writes = [], calls = []
  const get = (row, key) => key.split('.').reduce((o, k) => o?.[k], row)
  const db = { from(table) {
    let rows = (tables[table] || []).slice(), single = false
    const q = {
      ilike(k,v) { rows = rows.filter(r => String(get(r,k)).toLowerCase()===v.toLowerCase()); return q }, or() { return q }, select() { return q }, eq(k, v) { calls.push([table, k, v]); rows = rows.filter(r => get(r,k) === v); return q },
      neq(k,v) { rows = rows.filter(r => get(r,k) !== v); return q }, in(k,v) { calls.push([table,k,v]); rows = rows.filter(r => v.includes(get(r,k))); return q },
      gte(k,v) { rows = rows.filter(r => get(r,k) >= v); return q }, is() { return q }, order() { return q }, limit(n) { rows = rows.slice(0,n); return q },
      insert(value) { writes.push({table,value}); rows = [{id:'new-row',status:'live',created_at:new Date().toISOString(),...value}]; return q },
      upsert(value) { writes.push({table,value}); tables[table] ||= []; for(const entry of Array.isArray(value)?value:[value]) { if (!tables[table].some(r => table === 'forums' ? r.slug === entry.slug : r.forum_id === entry.forum_id && r.member_id === entry.member_id)) tables[table].push({id:parent,...entry}) } return q },
      maybeSingle() { single = true; return q }, single() { single = true; return q },
      then(resolve,reject) { return Promise.resolve({ data: single ? rows[0] || null : rows, error: null }).then(resolve,reject) },
    }
    return q
  } }
  global.communityUser = { id: 'visitor' }; global.communityDB = db
  return { tables, calls, writes }
}
const request = (body = {}) => new Request('https://example.com', { method: 'POST', body: JSON.stringify(body) })
test('portal visitors can read film rooms and threads, but cannot post, reply or vote before joining', async () => {
  const m = await modules(); fixture()
  assert.equal((await m.forum.GET(request(), {params:{slug:room}})).status,200)
  const thread = await m.thread.GET(request(), {params:{id:'thread'}})
  assert.equal(thread.status,200); const data = await thread.json(); assert.equal(data.commenting_open,false); assert.equal(data.thread.my_role,null)
  for (const [api,params] of [[m.forum,{slug:room}],[m.thread,{id:'thread'}],[m.vote,{id:'thread'}]]) assert.equal((await api.POST(request(),{params})).status,403)
})
test('screening room membership enables participation without opening ordinary private forums', async () => {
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
test('explicit joining is scoped to the screening room, immediate and idempotent', async () => {
  const m = await modules(), f = fixture({canonical:false})
  assert.equal((await m.club.POST(request({forumId:room}))).status,200)
  assert.equal((await m.club.POST(request({forumId:room}))).status,200)
  assert.equal(f.tables.forums.filter(r=>r.slug==='film-club').length,0)
  assert.equal(f.tables.forum_members.filter(r=>r.member_id==='visitor'&&r.forum_id===room).length,1)
  assert.equal((await m.club.POST(request())).status,400)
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

test('screening forums inherit the film banner and expose no separate thumbnail', async () => {
  const m = await modules(), f = fixture()
  f.tables.film_club_screenings[0].event.cover_image_url = 'https://film.example/banner.jpg'
  f.tables.forums[0].cover_image_url = 'https://old.example/old.jpg'
  f.tables.forums[0].avatar_url = 'https://old.example/thumbnail.jpg'
  const data = await (await m.forum.GET(request(),{params:{slug:room}})).json()
  assert.equal(data.forum.cover_image_url,'https://film.example/banner.jpg')
  assert.equal(data.forum.avatar_url,null)
})
test('nonmembers can read screening posts and comments but cannot submit either', async () => {
  const m = await modules(), f = fixture()
  f.tables.member_posts = [{id:'post',forum_id:room,status:'live',member_id:'someone',body:'A film conversation'}]
  assert.equal((await m.posts.GET(new Request('https://example.com?forum_id='+room))).status,200)
  assert.equal((await m.comments.GET(request(),{params:{id:'post'}})).status,200)
  const req = body => new Request('https://example.com',{method:'POST',body:JSON.stringify(body)})
  assert.equal((await m.posts.POST(req({body:'Hello',forum_id:room}))).status,403)
  assert.equal((await m.comments.POST(req({body:'Reply'}),{params:{id:'post'}})).status,403)
  assert.equal(f.writes.length,0)
})
test('new screening posts contribute to Film Club activity and room links', async () => {
  const m = await modules(), f = fixture({threads:false})
  f.tables.member_posts = [{id:'post',forum_id:room,status:'live',created_at:new Date().toISOString(),body:'A new film conversation'}]
  const data = await (await m.club.GET(request())).json()
  assert.equal(data.threads[0].kind,'post')
  assert.equal(data.new_posts,1)
  assert.equal(data.discussions[0].forum.thread_count,1)
})

test('Screening room members can publish media posts and reply; closed rooms reject both', async () => {
  const m = await modules(), f = fixture({joined:true})
  f.tables.member_posts = [{id:'post',forum_id:room,status:'live',member_id:'visitor',body:'A film conversation'}]
  const req = body => new Request('https://example.com',{method:'POST',body:JSON.stringify(body)})
  assert.equal((await m.posts.POST(req({body:'Hello',image_url:'https://media.example/image.jpg',forum_id:room}))).status,200)
  assert.equal(f.writes[0].value.forum_id,room)
  assert.equal((await m.comments.POST(req({body:'Reply'}),{params:{id:'post'}})).status,200)
  f.tables.film_club_screenings[0].commenting_open = false
  assert.equal((await m.posts.POST(req({body:'Hello',forum_id:room}))).status,403)
  assert.equal((await m.comments.POST(req({body:'Reply'}),{params:{id:'post'}})).status,403)
})
test('replies keep existing film posts active and display accurate reply counts', async () => {
  const m = await modules(), f = fixture({threads:false})
  f.tables.member_posts = [{id:'post',forum_id:room,status:'live',created_at:'2020-01-01',body:'A film conversation'}]
  f.tables.member_post_comments = [{post_id:'post',status:'live',created_at:new Date().toISOString()}]
  const data = await (await m.club.GET(request())).json()
  assert.equal(data.new_posts,1)
  assert.equal(data.threads[0].reply_count,1)
})

test('old Film Club container membership and unrelated screening memberships grant no room access', async () => {
  const m = await modules(), f = fixture()
  f.tables.forum_members.push({forum_id:parent,member_id:'visitor',role:'member'},{forum_id:'other-room',member_id:'visitor',role:'member'})
  assert.equal((await m.forum.POST(request(),{params:{slug:room}})).status,403)
})
test('existing paid tickets and matching mailing-list contacts automatically join only the associated room', async () => {
  const m = await modules()
  for (const source of ['ticket','mail']) {
    const f = fixture()
    f.tables.members[0].email = 'visitor@example.com'
    if(source==='ticket')f.tables.film_club_tickets=[{event_id:'event',member_id:'visitor',payment_status:'paid'}]
    else f.tables.film_club_ticket_buyers=[{event_id:'event',email:'visitor@example.com'}]
    const response = await m.club.GET(request())
    assert.equal(response.status,200)
    assert.equal((await response.json()).discussions[0].joined,true)
    assert.ok(f.tables.forum_members.some(r=>r.forum_id===room && r.member_id==='visitor'))
    assert.equal(f.tables.forum_members.some(r=>r.forum_id===parent && r.member_id==='visitor'),false)
  }
})

test('pending tickets and unrelated mailing-list addresses never auto-enroll a visitor', async () => {
  const m = await modules(), f = fixture()
  f.tables.members[0].email = 'visitor@example.com'
  f.tables.film_club_tickets = [{event_id:'event',member_id:'visitor',payment_status:'pending'}]
  f.tables.film_club_ticket_buyers = [{event_id:'event',email:'other@example.com'}]
  const data = await (await m.club.GET(request())).json()
  assert.equal(data.discussions[0].joined,false)
  assert.equal(f.tables.forum_members.some(r=>r.member_id==='visitor'),false)
})
test('screening room joins bypass moderator approval and use the authenticated member identity', async () => {
  const m = await modules(), f = fixture()
  f.tables.forums[0].join_policy = 'request'
  assert.equal((await m.club.POST(request({forumId:room,memberId:'another-user'}))).status,200)
  assert.equal(f.tables.forum_members.some(r=>r.member_id==='visitor' && r.forum_id===room),true)
  assert.equal(f.tables.forum_members.some(r=>r.member_id==='another-user'),false)
  assert.equal(f.writes.some(w=>w.table==='forum_join_requests'),false)
})

test('bulk screening mailing lists enroll existing accounts once and preserve room hosts', async () => {
  const m = await modules(), f = fixture({joined:true})
  f.tables.forum_members.find(r=>r.member_id==='visitor').role='host'
  f.tables.members[0].email='visitor@example.com'
  f.tables.members.push({id:'second',email:'second@example.com'})
  await m.membership.enrollScreeningMailingList(global.communityDB,'event',['VISITOR@example.com','second@example.com','unknown@example.com'])
  await m.membership.enrollScreeningMailingList(global.communityDB,'event',['visitor@example.com','second@example.com'])
  assert.equal(f.tables.forum_members.find(r=>r.member_id==='visitor').role,'host')
  assert.equal(f.tables.forum_members.filter(r=>r.member_id==='second' && r.forum_id===room).length,1)
  assert.equal(f.tables.forum_members.some(r=>r.forum_id===parent),false)
})

test('profile My forums includes only actual memberships and surfaces joined screening rooms separately', async () => {
  const m = await modules(), f = fixture({joined:true})
  f.tables.forums.push({id:'not-joined',slug:'unjoined',name:'Other forum',status:'active'})
  const response = await m.directory.GET(new Request('https://example.com/api/portal/forums?scope=mine'))
  assert.equal(response.status,200)
  const data = await response.json()
  assert.deepEqual(data.forums.map(r=>r.id),[room])
  assert.equal(data.forums[0].film_club,true)
  assert.equal(data.forums[0].my_role,'member')
  assert.equal((await (await m.directory.GET(request())).json()).forums.some(r=>r.id===room),false)
})
test('admin oversight alone adds no screening membership or profile room', async () => {
  const m = await modules(), f = fixture()
  f.tables.members[0].role='admin'
  const data = await (await m.directory.GET(new Request('https://example.com/api/portal/forums?scope=mine'))).json()
  assert.equal(data.forums.length,0)
  assert.equal(f.tables.forum_members.some(r=>r.member_id==='visitor'),false)
})
test('screening hosts are actual room members and appear in My forums with their host role', async () => {
  const m = await modules(), f = fixture({joined:true})
  f.tables.forum_members.find(r=>r.member_id==='visitor').role='host'
  const club = await (await m.club.GET(request())).json()
  assert.equal(club.discussions[0].joined,true)
  const profile = await (await m.directory.GET(new Request('https://example.com/api/portal/forums?scope=mine'))).json()
  assert.equal(profile.forums[0].my_role,'host')
})
