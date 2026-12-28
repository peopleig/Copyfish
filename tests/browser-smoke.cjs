/* Optional browser fixture test, 2026-12-28. GPL-2.0; see LICENSE.
 * Supply PLAYWRIGHT_MODULE and CHROMIUM_PATH if they are not on your usual paths.
 * Uses a temporary profile and fake native/OCR boundaries; never spends OCR quota.
 */
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const repo = path.resolve(__dirname, '..');
const manifest = require('../manifest.json');
const extensionId = [...crypto.createHash('sha256').update(Buffer.from(manifest.key, 'base64')).digest('hex').slice(0, 32)]
 .map(n => String.fromCharCode(97 + parseInt(n, 16))).join('');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'copyfish-qa-'));
(async()=>{
 const c=await chromium.launchPersistentContext(profile,{executablePath:process.env.CHROMIUM_PATH,headless:true,viewport:null,ignoreDefaultArgs:['--disable-extensions'],args:['--disable-extensions-except='+repo,'--load-extension='+repo,'--no-sandbox']});
 try {
 const w=c.serviceWorkers()[0]||await c.waitForEvent('serviceworker');
 const errors=[];c.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})});
 const page=await c.newPage();await page.goto('chrome-extension://'+extensionId+'/options.html');
 await page.locator('#quick-enabled').waitFor();await page.waitForFunction(()=>document.querySelector('#quick-enabled').checked);
 assert.equal(await page.locator('h1:visible').textContent(),'Quick Translate');
 console.log('Initial pages',c.pages().length);
 await page.locator('#quick-target').selectOption('hi');
 assert.equal((await w.evaluate(()=>chrome.storage.local.get('quickTranslateTarget'))).quickTranslateTarget,'hi');
 await page.locator('#quick-reset').click();
 await page.locator('#quick-reset-status').filter({hasText:'Popup reset'}).waitFor();
 await page.screenshot({path:path.join(os.tmpdir(),'copyfish-options.png')});
 const image=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=400;c.height=120;const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,400,120);ctx.fillStyle='black';ctx.font='24px sans-serif';ctx.fillText('Fixture screenshot',20,60);return c.toDataURL()});
 await w.evaluate(image=>{
  globalThis.fixture={image,text:'कर्मण्येवाधिकारस्ते + & # %\nHindi हिन्दी',requests:[],native:[],delay:0,mode:'success'};
  xmodule2Port={postMessage:({id,method,params})=>{
   fixture.native.push(method);
   const png=fixture.image.split(',')[1];
   const results={select_region:{x:10,y:20,width:400,height:120},capture_desktop:'C:\\Temp\\fixture.png',get_file_size:atob(png).length,read_file_range:{rangeEnd:atob(png).length,buffer:png},delete_file:true};
   queueMicrotask(()=>{const pending=xmodule2ResolveList[id];delete xmodule2ResolveList[id];if(method==='select_region'&&fixture.mode==='cancel')pending.reject('cancelled');else pending.resolve(results[method]);});
  },disconnect:()=>{}};
  const original=globalThis.fetch;
  globalThis.fetch=async(url,opts)=>{
   if(!String(url).includes('.ocr.space'))return original(url,opts);
   if(fixture.mode==='offline') throw new TypeError('Fixture network failure');
   fixture.requests.push({engine:opts.body.get('OCREngine'),language:opts.body.get('language'),overlay:opts.body.get('isOverlayRequired')});
   if(fixture.delay)await new Promise((resolve,reject)=>{const t=setTimeout(resolve,fixture.delay);opts.signal.addEventListener('abort',()=>{clearTimeout(t);reject(new DOMException('Aborted','AbortError'))})});
   return new Response(JSON.stringify({OCRExitCode:1,ParsedResults:[{ParsedText:fixture.mode==='empty'?'':fixture.text}]}),{headers:{'Content-Type':'application/json'}});
  };
 },image);
 // Keep Google website requests separate from OCR. This test proves navigation, not Google's service.
 await c.route('https://translate.google.com/**',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Google navigation fixture</title><p>Translation navigation reached</p>'}));
 const popupEvent=c.waitForEvent('page');
 await w.evaluate(()=>quickTranslate.start());
 const popup=await popupEvent;
 await popup.waitForURL('https://translate.google.com/**',{timeout:10000});
 assert.equal(new URL(popup.url()).searchParams.get('text'),'कर्मण्येवाधिकारस्ते + & # %\nHindi हिन्दी');
 const data=await w.evaluate(()=>({requests:fixture.requests,native:fixture.native}));
 console.log('First lookup:',JSON.stringify(data));assert.deepEqual(data.requests,[{engine:'3',language:'auto',overlay:null}]);
 const pageCount=c.pages().length;
 const firstWindow=await w.evaluate(()=>chrome.storage.session.get('quickTranslateOwner'));
 for(let i=0;i<10;i++) {
  await w.evaluate(i=>{fixture.text='हिन्दी lookup '+i;},i);
  await w.evaluate(()=>quickTranslate.start());
  await popup.waitForURL(url=>url.origin==='https://translate.google.com' && url.searchParams.get('text')==='हिन्दी lookup '+i);
  assert.equal(c.pages().length,pageCount);
 }
 assert.deepEqual(await w.evaluate(()=>chrome.storage.session.get('quickTranslateOwner')),firstWindow);
 // Show processing long enough to inspect it, then cancel without website navigation.
 await w.evaluate(()=>{fixture.delay=3000;});
 await w.evaluate(()=>quickTranslate.start());
 await popup.waitForURL('**/quick-translate.html?*');
 await popup.locator('#quick-cancel').waitFor();
 await popup.screenshot({path:path.join(os.tmpdir(),'copyfish-processing.png')});
 await popup.locator('#quick-cancel').click();
 await popup.locator('#quick-status').filter({hasText:'Cancelled'}).waitFor();
 await popup.screenshot({path:path.join(os.tmpdir(),'copyfish-cancelled.png')});
 // Empty OCR is actionable, never forwarded to Google.
 await w.evaluate(()=>{fixture.delay=0;fixture.mode='empty';});
 await w.evaluate(()=>quickTranslate.start());
 await popup.locator('#quick-status').filter({hasText:'No text found'}).waitFor();
 // Service errors stay in the processing window, never become Google text.
 await w.evaluate(()=>{fixture.mode='offline';});
 await w.evaluate(()=>quickTranslate.start());
 await popup.locator('#quick-status').filter({hasText:'No internet connection'}).waitFor();
 // Closing a processing popup aborts/ignores the late response.
 await w.evaluate(()=>{fixture.mode='success';fixture.delay=3000;});
 await w.evaluate(()=>quickTranslate.start());
 await popup.waitForURL('**/quick-translate.html?*');
 await popup.close();
 await page.waitForTimeout(100);
 assert.equal(c.pages().length,pageCount-1);
 await w.evaluate(()=>{fixture.delay=0;});
 const replacementEvent=c.waitForEvent('page');
 await w.evaluate(()=>quickTranslate.start());
 const replacement=await replacementEvent;
 await replacement.waitForURL('https://translate.google.com/**');
 assert.equal(c.pages().length,pageCount);
 console.log('Ten lookups reused one popup; cancel, empty text, close and replacement passed.');
 // Exercise the preserved manual interface without an extra selector.
 await page.locator('#quick-enabled').uncheck();
 assert.equal((await w.evaluate(()=>chrome.storage.local.get('quickTranslateEnabled'))).quickTranslateEnabled,false);
 await page.locator('#quick-enabled').check();
 console.log('Popup success; page count remained',pageCount);
 await w.evaluate(()=>{Object.defineProperty(navigator,'platform',{value:'Win32',configurable:true});return chrome.storage.sync.set({ocrEngine:'OcrSpaceThird'})});
 const legacyEvent=c.waitForEvent('page');
 await w.evaluate(()=>captureScreen());
 const legacy=await legacyEvent;
 await legacy.waitForFunction(()=>document.querySelector('.ocrext-ocr-message')?.value.startsWith('हिन्दी lookup'));
 console.log('Released legacy results screen also received fixture OCR.');
 assert.deepEqual(await w.evaluate(()=>Object.keys(xmodule2ResolveList)),[]);
 assert.equal(await w.evaluate(()=>quickOcrRequests.size),0);
 console.log('Errors:',JSON.stringify(errors));assert.deepEqual(errors,[]);
 }finally{await c.close();fs.rmSync(profile,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
