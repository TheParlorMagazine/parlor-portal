const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert/strict')
const { build } = require('/tmp/parlor-tour-validation/node_modules/esbuild')
const { chromium } = require('/tmp/parlor-tour-validation/node_modules/playwright-core')
async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'audio-progress-'))
  await build({ stdin: { resolveDir: process.cwd(), loader: 'jsx', contents: `import React from 'react';import{createRoot}from'react-dom/client';import Player from './app/post/[slug]/_components/PublicAudioPlayer';createRoot(document.getElementById('root')).render(<Player url="" title="Interview" duration="72:47" hasAccess={true}/>);` }, bundle: true, loader: { '.js': 'jsx' }, outfile: dir + '/bundle.js', jsx: 'automatic' })
  const browser = await chromium.launch({ executablePath: '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] })
  try {
    const page = await browser.newPage()
    for (const width of [375, 1100]) {
      await page.setViewportSize({ width, height: 800 })
      await page.setContent('<div id="root"></div>')
      await page.addScriptTag({ path: dir + '/bundle.js' })
      await page.locator('audio').waitFor({ state: 'attached' })
      await page.evaluate(() => { const a = document.querySelector('audio'); a.currentTime = 95; a.dispatchEvent(new Event('timeupdate', { bubbles: true })) })
      await page.getByText('1:35', { exact: true }).waitFor()
      const readProgress = () => page.evaluate(() => {
        const bar = [...document.querySelectorAll('div')].find(el => el.style.transition === 'width 0.1s linear')
        return { percent: parseFloat(bar.style.width), within: bar.getBoundingClientRect().right <= bar.parentElement.getBoundingClientRect().right + 1 }
      })
      assert.ok(Math.abs((await readProgress()).percent - 95 / 4367 * 100) < 0.001)
      await page.evaluate(() => { const a = document.querySelector('audio'); Object.defineProperty(a, 'duration', { configurable: true, value: 200 }); a.dispatchEvent(new Event('loadedmetadata', { bubbles: true })) })
      await page.getByText('3:20', { exact: true }).waitFor()
      assert.equal((await readProgress()).percent, 47.5)
      await page.evaluate(() => { const a = document.querySelector('audio'); a.currentTime = 250; a.dispatchEvent(new Event('timeupdate', { bubbles: true })) })
      await page.getByText('4:10', { exact: true }).waitFor()
      const final = await readProgress()
      assert.equal(final.percent, 100); assert.equal(final.within, true)
    }
    console.log('PASS: real player uses mm:ss, updates from media metadata, and contains progress on mobile and desktop')
  } finally { await browser.close(); fs.rmSync(dir, { recursive: true, force: true }) }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
