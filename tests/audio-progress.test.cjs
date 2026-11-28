const { test } = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm'), fs = require('node:fs')
async function helper() {
  const m = new vm.SourceTextModule(fs.readFileSync('lib/audioProgress.js', 'utf8'))
  await m.link(() => {}); await m.evaluate(); return m.namespace
}
test('CMS durations parse seconds and colon-separated minutes/hours without truncating', async () => {
  const h = await helper()
  assert.equal(h.audioDurationSeconds('72:47'), 4367)
  assert.equal(h.audioDurationSeconds('1:12:47'), 4367)
  assert.equal(h.audioDurationSeconds('4367'), 4367)
  for (const value of [null, '', 'bad', Infinity, -3, '1:99']) assert.equal(h.audioDurationSeconds(value), 0)
})
test('audio progress is proportional and stays inside the player for invalid or stale metadata', async () => {
  const h = await helper()
  assert.equal(h.audioProgressPercent(95, 4367), 95 / 4367 * 100)
  assert.equal(h.audioProgressPercent(50, 100), 50)
  assert.equal(h.audioProgressPercent(105, 100), 100)
  assert.equal(h.audioProgressPercent(-5, 100), 0)
  assert.equal(h.audioProgressPercent(5, Infinity), 0)
  assert.equal(h.audioProgressPercent(5, 0), 0)
})
