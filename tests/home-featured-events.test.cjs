const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'), vm = require('node:vm')
async function helper(name = 'homeFeaturedEvents') {
  const mod = new vm.SourceTextModule(fs.readFileSync('lib/homeFeaturedEvents.js', 'utf8'))
  await mod.link(() => {}); await mod.evaluate(); return mod.namespace[name]
}
function fixture(rows, error = null) {
  const calls = []
  return { calls, from() {
    let data = rows.slice()
    const q = { select() { return q }, eq(k,v) { calls.push([k,v]); data=data.filter(r=>r[k]===v); return q }, gte(k,v) { data=data.filter(r=>r[k]>=v); return q }, order(k) { data.sort((a,b)=>a[k].localeCompare(b[k])); return q }, limit(n) { data=data.slice(0,n); return q }, then(resolve) { return Promise.resolve({data,error}).then(resolve) } }
    return q
  } }
}
const event = (id, overrides={}) => ({id,featured_home:true,status:'published',is_public:true,starts_at:'2099-01-02',...overrides})
test('homepage shows only explicitly featured public published future events, soonest first up to three', async () => {
  const db=fixture([event('unchecked',{featured_home:false}),event('null',{featured_home:null}),event('draft',{status:'draft'}),event('private',{is_public:false}),event('past',{starts_at:'2000-01-01'}),event('later',{starts_at:'2099-02-01'}),event('first'),event('second',{starts_at:'2099-01-03'}),event('last',{starts_at:'2099-03-01'})])
  assert.deepEqual((await (await helper())(db,'2026-01-01')).map(e=>e.id),['first','second','later'])
  assert.ok(db.calls.some(([k,v])=>k==='featured_home'&&v===true))
})
test('no checked events or missing promotion column never falls back to other events', async () => {
  const get=await helper()
  assert.deepEqual(await get(fixture([event('unchecked',{featured_home:false})])),[])
  assert.deepEqual(await get(fixture([event('unavailable')],{code:'42703'})),[])
})

test('see-all link requires more than three upcoming public published events', async () => {
  const countEvents = await helper('hasMoreUpcomingEvents')
  for (const count of [0, 1, 2, 3, 4, 10]) {
    const calls = []
    const db = { from() { const q = { select(fields, options) { assert.equal(options.head, true); assert.equal(options.count, 'exact'); return q }, eq(k,v) { calls.push([k,v]); return q }, gte() { return q }, then(resolve) { return Promise.resolve({ count }).then(resolve) } }; return q } }
    assert.equal(await countEvents(db), count > 3)
    assert.deepEqual(calls, [['status','published'],['is_public',true]])
  }
})
