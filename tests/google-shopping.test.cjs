const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {build}=require('/tmp/parlor-tour-validation/node_modules/esbuild')
const {renderToStaticMarkup}=require('react-dom/server')
const product=(extra={})=>({id:'11111111-1111-4111-8111-111111111111',active:true,name:'Tea & Print',description:'<p>A <b>lovely</b> gift &amp; magazine.</p>',price:12.5,images:['https://images.example/cover.png?a=1&b=2'],fulfillment:'manual',inventory:null,...extra})
let modules
async function api(){if(!modules)modules=(async()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'parlor-shopping-'));const result={};for(const [key,entry] of Object.entries({helper:'lib/googleShopping.js',feed:'app/api/feeds/google-shopping.xml/route.js',layout:'app/shop/[id]/layout.js',page:'app/shop/[id]/page.js'})){const out=path.join(dir,key+'.cjs');await build({entryPoints:[entry],bundle:true,outfile:out,platform:'node',format:'cjs',packages:'external',jsx:'automatic',loader:{'.js':'jsx'},plugins:[{name:'mock',setup(b){b.onResolve({filter:/lib\/apiAuth$|^next\/(headers|navigation)$|^\.\/ProductPage$/},a=>({path:a.path,namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path==='next/headers'?`export const headers=async()=>new Headers(global.shoppingHeaders||{});`:a.path==='next/navigation'?`export const permanentRedirect=path=>{throw new Error(path)};`:a.path==='./ProductPage'?`export default function ProductPage(){}`:`export const serviceClient=()=>global.shoppingDB;`}))}}]});result[key]=require(out)}return result})();return modules}

test('feed and Product offer agree with the default selected variant, not a misleading minimum price',async()=>{const {helper:h}=await api();const p=product({price:5,variants:[{name:'Large',price:19.95,printify_variant_id:9},{name:'Small',price:5,printify_variant_id:8}]});const xml=h.googleShoppingFeed([p]);assert.match(xml,/<g:price>19.95 USD<\/g:price>/);assert.match(xml,/https:\/\/theparlormagazine.com\/shop\/11111111/);const schema=h.productStructuredData(p);assert.equal(schema.offers.price,'19.95');assert.equal(schema.offers.priceCurrency,'USD');assert.equal(schema.url,h.shoppingProduct(p).url);assert.equal(schema.offers.availability,'https://schema.org/InStock');assert.equal(schema.description,'A lovely gift & magazine.');assert.equal(schema.brand,undefined);assert.equal(schema.gtin,undefined)})
test('inactive, incomplete, digital, external, configurable and unfulfillable products are omitted',async()=>{const {helper:h}=await api();for(const extra of [{active:false},{id:'bad'},{price:0},{price:'NaN'},{description:''},{images:['javascript:alert(1)']},{external_url:'https://partner.example'},{fulfillment:'digital'},{bundle_config:{qty:3}},{fulfillment:'printify'},{inventory:-1},{variants:[{inventory:'bad'}]},{ships_to:['GB']}])assert.equal(h.shoppingProduct(product(extra)),null,JSON.stringify(extra));assert.ok(h.shoppingProduct(product({fulfillment:'printify',printify_product_id:'provider',printify_variant_id:123})));assert.equal(h.productStructuredData(product({ships_to:'us_only'}),{country:'GB'}),null)})
test('parent and selected-variant inventory both affect availability without hiding sold-out products',async()=>{const {helper:h}=await api();for(const extra of [{inventory:0},{inventory:2,variants:[{price:12.5,inventory:0}]}]){const p=product(extra);assert.match(h.googleShoppingFeed([p]),/<g:availability>out_of_stock<\/g:availability>/);assert.equal(h.productStructuredData(p).offers.availability,'https://schema.org/OutOfStock')}assert.equal(h.shoppingProduct(product({inventory:2,variants:[{price:12.5,inventory:3}]})).available,true)})
test('XML escapes unsafe text, removes HTML/control characters and only uses real safe images',async()=>{const {helper:h}=await api();const xml=h.googleShoppingFeed([product({name:'<b>Print</b> & "Tea"\u0001',description:'A </description><script>alert(1)</script> &amp; tea',images:['https://images.example/a.png?a=1&b=2','javascript:alert(1)','https://images.example/b.png']})]);assert.match(xml,/Print &amp; &quot;Tea&quot;/);assert.match(xml,/a=1&amp;b=2/);assert.match(xml,/<g:additional_image_link>https:\/\/images.example\/b.png/);assert.doesNotMatch(xml,/javascript:|<script|alert\(1\)|\u0001/);assert.match(xml,/xmlns:g="http:\/\/base.google.com\/ns\/1.0"/)})
function db(pages,{fail=false}={}){const calls=[];return{calls,from(table){assert.equal(table,'shop_products');const q={select(fields){assert.doesNotMatch(fields,/printify_data|stripe|email|secret/);return q},eq(k,v){calls.push(['eq',k,v]);return q},order(k){assert.equal(k,'id');return q},range(a,b){calls.push(['range',a,b]);return Promise.resolve(fail?{error:{message:'private database error'}}:{data:pages[a/500]||[]})},maybeSingle(){return Promise.resolve(fail?{error:{message:'offline'}}:{data:pages[0]?.[0]||null})}};return q}}}
test('public endpoint paginates beyond Supabase page limits and fails with an uncached 503 on outage',async()=>{const {feed}=await api();global.shoppingDB=db([Array.from({length:500},()=>product()),[product()]]);let r=await feed.GET();assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'application/xml; charset=utf-8');assert.match(r.headers.get('cache-control'),/max-age=300/);assert.equal(((await r.text()).match(/<item>/g)||[]).length,501);assert.deepEqual(global.shoppingDB.calls.filter(x=>x[0]==='range'),[['range',0,499],['range',500,999]]);assert.ok(global.shoppingDB.calls.some(x=>x[0]==='eq'&&x[1]==='active'&&x[2]===true));global.shoppingDB=db([],{fail:true});r=await feed.GET();assert.equal(r.status,503);assert.equal(r.headers.get('cache-control'),'no-store');assert.doesNotMatch(await r.text(),/private database error/);global.shoppingDB=db([]);r=await feed.GET();assert.equal(r.status,200);assert.doesNotMatch(await r.text(),/<item>/)})
test('server product layout emits parseable safe JSON-LD and preserves storefront children on missing data',async()=>{const {layout}=await api();global.shoppingHeaders={'x-country':'US'};global.shoppingDB=db([[product({description:'Gift &lt;/script&gt;&lt;script&gt;alert(1)&lt;/script&gt;'})]]);let html=renderToStaticMarkup(await layout.default({params:Promise.resolve({id:product().id}),children:'Existing storefront'}));assert.match(html,/Existing storefront/);const match=html.match(/<script type="application\/ld\+json">(.*?)<\/script>/);assert.ok(match);assert.equal(JSON.parse(match[1]).offers.priceCurrency,'USD');assert.doesNotMatch(match[1],/<\/script>/);assert.equal((html.match(/<script/g)||[]).length,1);for(const fail of [false,true]){global.shoppingDB=db([],{fail});html=renderToStaticMarkup(await layout.default({params:Promise.resolve({id:product().id}),children:'Existing storefront'}));assert.equal(html,'Existing storefront')}})

test('product metadata declares a clean per-product canonical independent of query parameters and catalogue availability',async()=>{
 const {layout}=await api()
 for(const id of ['b74421b5-6a78-44eb-8557-e49f66394dd7','31d562fb-a27d-4339-86fa-980082cddec5',product().id]){
  const metadata=await layout.generateMetadata({params:Promise.resolve({id}),searchParams:Promise.resolve({utm_source:'newsletter',currency:'EUR'})})
  assert.equal(metadata.alternates.canonical,`https://theparlormagazine.com/shop/${id}`)
 }
 for(const id of ['order-confirmed','bad-id','<script>']) assert.deepEqual(await layout.generateMetadata({params:Promise.resolve({id})}),{})
})

test('named product URLs are shared by canonical metadata and structured data', async()=>{
 const {layout}=await api()
 const named=product({slug:'assorted-teas'})
 global.shoppingDB=db([[named]])
 const canonical='https://theparlormagazine.com/shop/assorted-teas'
 for(const id of [named.id,named.slug]){
  const params=Promise.resolve({id})
  assert.equal((await layout.generateMetadata({params})).alternates.canonical,canonical)
  const html=renderToStaticMarkup(await layout.default({params,children:'Shop product'}))
  assert.equal(JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]).offers.url,canonical)
 }
 assert.ok(global.shoppingDB.calls.some(call=>call[0]==='eq'&&call[1]==='slug'&&call[2]===named.slug))
})

test('old product URLs redirect and preserve repeated query parameters',async()=>{
 const {page}=await api()
 const named=product({slug:'assorted-teas'})
 global.shoppingDB=db([[named]])
 await assert.rejects(page.default({params:Promise.resolve({id:named.id}),searchParams:Promise.resolve({utm_source:'newsletter',tag:['x','y']})}),{message:'/shop/assorted-teas?utm_source=newsletter&tag=x&tag=y'})
 const element=await page.default({params:Promise.resolve({id:named.slug})})
 assert.equal(element.props.id,named.id)
})
