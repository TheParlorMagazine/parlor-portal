const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {build}=require('/tmp/parlor-tour-validation/node_modules/esbuild'),{chromium}=require('/tmp/parlor-tour-validation/node_modules/playwright-core')
;(async()=>{
 const out=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'featured-events-')),'ui.js')
 await build({stdin:{resolveDir:process.cwd(),loader:'jsx',contents:`import React from 'react';import{createRoot}from'react-dom/client';import Featured from './app/_components/FeaturedEvents';createRoot(document.getElementById('root')).render(<Featured events={window.events} hasMore={window.more}/>);`},outfile:out,bundle:true,jsx:'automatic',loader:{'.js':'jsx'}})
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']})
 try {for(const width of [1440,390])for(const count of [1,2,3])for(const more of [false,true]){
  const page=await browser.newPage({viewport:{width,height:1100}})
  await page.setContent('<style>body{margin:0;--black:#0a0a0a;--white:white;--pink:#f2b8c6;--border:#333;--card-border:#333;--muted:#aaa;--grey:#ccc}</style><div id="root"></div>')
  await page.evaluate(({count,more})=>{window.more=more;window.events=Array.from({length:count},(_,i)=>({id:String(i),title:'A Butterfly has Been Released',blurb:'Documentaries and conversations beyond the credits.',starts_at:'2099-01-21T18:00:00Z',cover_image_url:'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="800" height="450"%3E%3Crect width="800" height="450" fill="%23813b54"/%3E%3C/svg%3E'}))},{count,more})
  await page.addScriptTag({path:out});await page.locator('.event-card').first().waitFor()
  assert.equal(await page.locator('.events-all').count(),more?1:0)
  assert.equal(await page.locator('.event-card').count(),count)
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  const cover=await page.locator('.event-cover').first().boundingBox(),body=await page.locator('.event-body').first().boundingBox()
  if(width===1440&&count===1)assert.ok(body.x>=cover.x+cover.width-1)
  else assert.ok(body.y>=cover.y+cover.height-1)
  if(width===1440&&count>1){const grid=await page.locator('.events-grid').boundingBox();assert.ok(Math.abs(grid.x-(width-grid.width)/2)<2);const a=await page.locator('.event-card').nth(0).boundingBox(),b=await page.locator('.event-card').nth(1).boundingBox();assert.ok(Math.abs(a.y-b.y)<2);if(count===2)assert.ok(a.width>450)}
  await page.close()
 } console.log('PASS: one split event, two/three centered cards, mobile stacking and conditional see-all link') }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})
