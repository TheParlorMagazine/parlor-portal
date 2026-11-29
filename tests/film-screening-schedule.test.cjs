const { test } = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm')
async function helper(){const m=new vm.SourceTextModule(fs.readFileSync('lib/filmScreeningSchedule.js','utf8'));await m.link(()=>{});await m.evaluate();return m.namespace}
const screening=(id,date)=>({event_id:id,event:{starts_at:date}})
test('the earliest future screening is featured once and remaining cards follow calendar order',async()=>{
 const h=await helper(),items=[screening('later','2030-04-01'),screening('old','2020-01-01'),screening('next','2030-01-01'),screening('middle','2030-02-01'),screening('recent','2025-01-01')]
 const {featured,remaining}=h.screeningSchedule(items,Date.parse('2026-01-01'))
 assert.equal(featured.event_id,'next');assert.deepEqual(Array.from(remaining,a=>a.event_id),['middle','later','recent','old']);assert.equal(remaining.some(a=>a.event_id===featured.event_id),false)
 assert.equal(items[0].event_id,'later')
})
test('ongoing and past events cannot displace the next scheduled screening',async()=>{
 const h=await helper(),live={...screening('live','2025-12-01'),viewing_end:'2030-01-01'}
 assert.equal(h.screeningSchedule([live,screening('next','2026-02-01')],Date.parse('2026-01-01')).featured.event_id,'next')
 assert.equal(h.screeningSchedule([live],Date.parse('2026-01-01')).featured,null)
 assert.equal(h.screeningSchedule([screening('invalid','bad-date')]).remaining.length,0)
})
