const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict')
const {build}=require('/tmp/parlor-tour-validation/node_modules/esbuild'),{chromium}=require('/tmp/parlor-tour-validation/node_modules/playwright-core')
;(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'auth-confirmation-')),out=path.join(dir,'ui.js')
 await build({stdin:{resolveDir:process.cwd(),loader:'jsx',contents:`import React from 'react';import{createRoot}from'react-dom/client';import Login from './app/login/page';import Signup from './app/signup/page';createRoot(document.getElementById('root')).render(location.pathname==='/login'?<Login/>:<Signup/>);`},bundle:true,outfile:out,jsx:'automatic',loader:{'.js':'jsx'},plugins:[{name:'fixture',setup(b){
 b.onResolve({filter:/lib\/supabase$|^next\/navigation$/},a=>({path:a.path,namespace:'fixture'}))
 b.onLoad({filter:/.*/,namespace:'fixture'},a=>({contents:a.path.endsWith('supabase')?`export const createClient=()=>({auth:{signUp:async()=>window.signupFails?{error:{message:'Could not create account'}}:{data:{user:{identities:[{}]}}},signInWithPassword:async()=>({error:{code:'invalid_credentials',message:'Invalid credentials'}})}});`:`export const useSearchParams=()=>new URLSearchParams(location.search);export const useRouter=()=>({push:()=>{}});`}))
 }}]})
 const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']})
 try{for(const width of [390,1440]){
 const page=await browser.newPage({viewport:{width,height:1000}})
 await page.route('http://fixture.test/**',r=>r.request().url().includes('/api/auth/')?r.fulfill({json:{exists:false,ok:true}}):r.fulfill({contentType:'text/html',body:'<style>*{box-sizing:border-box}</style><div id="root"></div>'}))
 async function load(path){await page.goto('http://fixture.test'+path);await page.addStyleTag({path:out.replace(/\.js$/,'.css')});await page.addScriptTag({path:out})}
 await load('/login');await page.getByRole('button',{name:'Sign in',exact:true}).waitFor();assert.equal(await page.getByText(/Didn’t get the confirmation email/).count(),0)
 await load('/signup');await page.getByRole('button',{name:'Create account',exact:true}).waitFor();assert.equal(await page.getByText(/Didn’t get the confirmation email/).count(),0)
 await page.getByPlaceholder('Your name').fill('Test Reader');await page.getByPlaceholder('you@example.com').fill('reader@example.com');await page.getByPlaceholder('At least 8 characters').fill('fixture-password')
 await page.evaluate(()=>window.signupFails=true);await page.getByRole('button',{name:'Create account',exact:true}).click();await page.getByText('Could not create account',{exact:true}).waitFor();assert.equal(await page.getByText(/Didn’t get the confirmation email/).count(),0)
 await page.evaluate(()=>window.signupFails=false);await page.getByRole('button',{name:'Create account',exact:true}).click();await page.getByText('Check your email',{exact:true}).waitFor()
 const toggle=page.getByRole('button',{name:'Didn’t get the confirmation email? Resend',exact:true});await toggle.waitFor();await toggle.click()
 const email=page.getByRole('textbox',{name:'Email address',exact:true});assert.equal(await email.inputValue(),'reader@example.com')
 const button=page.getByRole('button',{name:'Resend confirmation email',exact:true});assert.equal(await button.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(10, 10, 10)')
 assert.equal(await email.evaluate(e=>getComputedStyle(e).borderRadius),'8px')
 await button.click();await page.getByRole('status').waitFor();assert.equal(await page.getByRole('button',{name:/Try again in/}).isDisabled(),true)
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await page.screenshot({path:'/tmp/auth-confirmation-'+width+'.png',fullPage:true});await page.close()
 }console.log('PASS: login and unfinished/failed signup hide resend; confirmation success shows styled resend with email prefill and cooldown on mobile/desktop')}
 finally{await browser.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1})
