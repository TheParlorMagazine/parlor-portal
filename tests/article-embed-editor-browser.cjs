const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict')
const {build}=require('/tmp/parlor-tour-validation/node_modules/esbuild'),{chromium}=require('/tmp/parlor-tour-validation/node_modules/playwright-core')
;(async()=>{
 const out=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'embed-editor-')),'ui.js')
 await build({stdin:{resolveDir:process.cwd(),loader:'jsx',contents:`import React from 'react';import{createRoot}from'react-dom/client';import{useEditor,EditorContent}from'@tiptap/react';import StarterKit from '@tiptap/starter-kit';import{EmbedBlock}from './app/admin/articles/_components/EmbedBlockExtension';function Draft(){const editor=useEditor({extensions:[StarterKit,EmbedBlock],content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Saved draft'}]},{type:'embedBlock',attrs:{html:window.embedHtml}},{type:'paragraph',content:[{type:'text',text:'Text after embed'}]}]}});return <EditorContent editor={editor}/>};createRoot(document.getElementById('root')).render(<Draft/>);`},outfile:out,bundle:true,jsx:'automatic',loader:{'.js':'jsx'}})
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']})
 try{for(const width of [390,1440])for(const html of ['', '<iframe title="Map" src="about:blank" height="500"></iframe>', '<!doctype html><html><body style="margin:0"><main style="height:900px">Interactive map</main></body></html>']){
 const p=await browser.newPage({viewport:{width,height:1100}}),errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.setContent('<div id="root"></div>');await p.evaluate(html=>window.embedHtml=html,html)
 await p.addScriptTag({path:out});await p.getByText('Saved draft',{exact:true}).waitFor();await p.getByText('Text after embed',{exact:true}).waitFor()
 assert.equal(await p.locator('textarea').inputValue(),html)
 if(html.startsWith('<!doctype'))await p.waitForFunction(()=>document.querySelector('iframe').style.height==='900px')
 await p.locator('textarea').fill('<iframe title="Edited map" src="about:blank"></iframe>')
 await p.locator('iframe[title="Edited map"]').waitFor()
 assert.deepEqual(errors,[])
 await p.close()
 } console.log('PASS saved drafts with empty, iframe and full HTML embeds open and remain editable on mobile/desktop without runtime errors') }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})
