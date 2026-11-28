const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
async function helper() {
  const m = new vm.SourceTextModule(fs.readFileSync('lib/articleCardImage.js', 'utf8'))
  await m.link(() => {}); await m.evaluate(); return m.namespace
}
test('card crop validates CSS values and clamps positions', async () => {
  const { cardImagePosition: position } = await helper()
  assert.equal(position(null), '50% 50%')
  assert.equal(position('0% 100%'), '0% 100%')
  assert.equal(position('200% 25%'), '100% 25%')
  assert.equal(position('top; color:red'), '50% 50%')
})
test('missing migration never hides articles; successful enrichment preserves other fields', async () => {
  const h = await helper(), articles = [{ slug: 'story', title: 'Story', cover_image_position: 'top' }]
  const db = result => ({ from: () => ({ select: () => ({ eq: () => ({ in: async () => result }) }) }) })
  assert.equal(await h.withCardImagePositions(db({ error: { code: '42703' } }), articles), articles)
  const rows = await h.withCardImagePositions(db({ data: [{ slug: 'story', card_image_position: '40% 80%' }] }), articles)
  assert.equal(rows[0].card_image_position, '40% 80%')
  assert.equal(rows[0].cover_image_position, 'top')
  assert.equal(articles[0].card_image_position, undefined)
})
test('editor persists card positioning separately and leaves legacy saves compatible', async () => {
  const h = await helper()
  const source = fs.readFileSync('app/admin/articles/_components/ArticleEditor.js', 'utf8')
  const payloadSource = source.slice(source.indexOf('function buildPayload('), source.indexOf('// ── Sub-components'))
  const buildPayload = vm.runInNewContext(payloadSource + '\nbuildPayload', { cardImagePosition: h.cardImagePosition, republicationPayload: () => ({}) })
  const legacy = buildPayload({ title: 'Story' })
  assert.equal(Object.hasOwn(legacy, 'card_image_position'), false)
  const edited = buildPayload({ title: 'Story', cover_image_url: 'https://image.example/photo.jpg', card_image_position: '20% 80%', cover_image_position: 'top' })
  assert.equal(edited.card_image_position, '20% 80%')
  assert.equal(Object.hasOwn(edited, 'cover_image_position'), false)
  assert.equal(edited.cover_image_url, 'https://image.example/photo.jpg')
})
