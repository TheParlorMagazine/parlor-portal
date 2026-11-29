const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {build}=require('/tmp/parlor-tour-validation/node_modules/esbuild'),{chromium}=require('/tmp/parlor-tour-validation/node_modules/playwright-core')
;(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'film-community-ui-')),out=path.join(dir,'ui.js')
 await build({stdin:{resolveDir:process.cwd(),loader:'jsx',contents:`import React from 'react';import{createRoot}from'react-dom/client';import Published from './app/portal/film-club/PublishedFilmClub';import Profile from './app/portal/profile/page';import Groups from './app/portal/groups/page';import Discussions from './app/portal/_components/FilmClubDiscussions';createRoot(document.getElementById('root')).render(window.view==='profile'?<Profile/>:window.view==='directory'?<Groups/>:window.view==='forum'?<Discussions showEmpty/>:<Published screeningId={window.view==='detail'?'event-1':null}/>);`},outfile:out,bundle:true,jsx:'automatic',loader:{'.js':'jsx'},plugins:[{name:'fixture',setup(b){
 b.onResolve({filter:/lib\/filmClubRequest$|lib\/supabase$|FilmTicketPurchase$|PortalShell$|^next\/link$/},a=>({path:a.path,namespace:'fixture'}))
 b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:a.path.endsWith('supabase')?`export const createClient=()=>({auth:{getSession:async()=>({data:{session:{access_token:'fixture'}}})}});`:a.path.endsWith('filmClubRequest')?`export const filmClubRequest=(...args)=>window.filmRequest(...args);`:a.path.endsWith('FilmTicketPurchase')?`export default function Purchase(){return <button>Buy ticket</button>};export const FilmTicketOrders=()=> <section><h2>Your screening tickets</h2><p>Refund requests are not available for screening tickets.</p><p>No screening tickets purchased yet.</p></section>;export const filmTicketRequest=(...args)=>window.filmRequest(...args);`:a.path.endsWith('PortalShell')?`export default function Shell({children}){return <>{children}</>}export const usePortal=()=>({user:{id:'reader'},member:{id:'reader',plan:'free',full_name:'Reader'}});`:`export default function Link({children,...props}){return <a {...props}>{children}</a>}`,loader:'jsx',resolveDir:process.cwd()}))
 }}]})
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']})
 try{for(const width of [390,1440])for(const view of ['landing','detail','forum','directory','profile']){
 const page=await browser.newPage({viewport:{width,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.setContent('<style>body{margin:20px;--border:#ecd7dc;--ink:#111;--cream:#faf6f4}*{box-sizing:border-box}</style><div id="root"></div>')
 await page.evaluate(view=>{
 window.view=view;window.joined=false;window.joinedRooms=new Set();window.profileCalls=[];window.fetch=async(url)=>{window.profileCalls.push(url);return{ok:true,json:async()=>url.includes('/events/mine')?{events:[{id:'event-1',title:'My screening',starts_at:'2099-01-21T18:00:00Z',attendance:'Ticket purchased',href:'/portal/film-club/event-1'}]}:url.includes('scope=mine')?{forums:[{id:'room-1',name:'Screening 1',film_club:true,thread_count:2,my_role:'member'}]}:{groups:[],posts:[],articles:[],blog_posts:[]}}}
 const image='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450"><rect width="800" height="450" fill="pink"/></svg>')
 const screenings=[3,1,2].map(n=>({event_id:'event-'+n,forum_id:'room-'+n,trailer_url:'https://youtu.be/fixture123',synopsis:'A full film synopsis.',filmmaker:'Film Director',runtime:36,event:{title:'Screening '+n,starts_at:'2099-12-0'+n+'T19:00:00Z',ends_at:'2099-12-0'+n+'T21:00:00Z',cover_image_url:image,blurb:'An upcoming documentary.'}}))
 window.filmRequest=async(url,method='GET',body)=>{if(method==='POST')window.joinedRooms.add(body.forumId);if(url.endsWith('/screenings'))return{screenings,eligible:false};return{joined:window.joined,member_count:2,new_posts:1,discussions:screenings.map(s=>({...s,joined:window.joinedRooms.has(s.forum_id),discussion_active:true,commenting_open:true,forum:{thread_count:1}})),threads:[{id:'thread-1',title:'Our conversation',forum_id:'room-1',reply_count:2}]}}
 },view)
 await page.addStyleTag({path:out.replace(/\.js$/,'.css')});await page.addScriptTag({path:out})
 if(view==='profile'){
 await page.locator('.pg-groups:visible .pg-group').waitFor();await page.locator('.my-events:visible .my-event').waitFor();assert.equal(await page.locator('.my-events:visible .my-event').getAttribute('href'),'/portal/film-club/event-1');const eventsBox=await page.locator('.my-events:visible').boundingBox(),forumsBox=await page.locator('.pg-groups:visible').boundingBox();assert.ok(eventsBox.y+eventsBox.height<=forumsBox.y); assert.equal(await page.locator('.pg-groups:visible .pg-group').getAttribute('href'),'/portal/forums/room-1');assert.equal(await page.locator('.pg-groups:visible .pg-group-count').textContent(),'2 threads');assert.ok(await page.evaluate(()=>window.profileCalls.includes('/api/portal/forums?scope=mine')))
 }else if(view==='directory'){
 await page.getByRole('heading',{name:'Forums',exact:true}).waitFor();
 assert.equal(await page.getByRole('link',{name:/The Film Club/}).getAttribute('href'),'/portal/forums/film-club');
 assert.equal(await page.getByRole('heading',{name:'Screening rooms',exact:true}).count(),0);
 assert.equal(await page.getByText('Screening 1',{exact:true}).count(),0);
 }else if(view==='landing'){
 await page.getByRole('heading',{name:'The Film Club',exact:true}).waitFor();await page.getByRole('link',{name:'Explore screening →'}).waitFor()
 assert.equal(await page.getByRole('link',{name:'Explore screening →'}).getAttribute('href'),'/portal/film-club/event-1')
 assert.equal(await page.locator('section[aria-label="Screenings"] a').count(),2)
 assert.equal(await page.locator('section[aria-label="Screenings"] a').first().getAttribute('href'),'/portal/film-club/event-2')
 const catalog=await page.locator('section[aria-label="Screenings"]').boundingBox(),sidebar=await page.getByRole('complementary',{name:'Your tickets and discussions'}).boundingBox()
 if(width>900){assert.ok(sidebar.x>catalog.x+catalog.width,'Information sits to the right of screening cards');const cards=await page.locator('section[aria-label="Screenings"] a').all();const first=await cards[0].boundingBox(),second=await cards[1].boundingBox();assert.ok(second.x>first.x && Math.abs(second.y-first.y)<2,'Two chronological cards share a desktop row');assert.equal(await cards[1].getAttribute('href'),'/portal/film-club/event-3')}
 else assert.ok(sidebar.y>=catalog.y+catalog.height,'Sidebar stacks below cards on phones')
 assert.equal(await page.getByRole('heading',{name:'Trailer',exact:true}).count(),0)
 }else if(view==='detail'){
 await page.getByRole('heading',{name:'Trailer',exact:true}).waitFor();await page.getByText('A full film synopsis.').waitFor()
 assert.equal(await page.getByRole('button',{name:'Buy ticket'}).count(),1)
 }else{
 await page.getByRole('heading',{name:'Screening rooms',exact:true}).waitFor();await page.getByRole('link',{name:/Our conversation/}).waitFor()
 await page.getByRole('button',{name:'Join',exact:true}).first().click();await page.getByRole('link',{name:'Enter',exact:true}).first().waitFor();assert.equal(await page.getByText('✓ You’re a Film Club member').count(),0);assert.equal(await page.getByRole('link',{name:'Enter',exact:true}).count(),1);assert.equal(await page.getByText('✓ You’re a member of this screening room').count(),0);assert.equal(await page.getByRole('button',{name:'Join',exact:true}).count(),2);assert.equal(await page.locator('.fr-room-count').first().textContent(),'1 thread');assert.equal(await page.getByText(/Screening room ·/).count(),0)
 }
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal overflow at '+width+' '+view)
 assert.deepEqual(errors,[])
 if(view==='landing')await page.screenshot({path:'/tmp/film-community-'+width+'.png',fullPage:true})
 await page.close()
 }console.log('PASS: Film Club hero/cards, separate screening details, nested rooms and explicit join at phone/desktop')}
 finally{await browser.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1})
