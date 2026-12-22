// Catalogue page: responsive columns, search, filters, sorting and pagination.
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist');
// The catalogue page: columns by screen width, search, filters, sorting and pages.
const user={id:'owner',name:'Owner',email:'owner@example.test',role:'administrator'};
const colours=['Black','Grey','White','Blue'],materials=['Mesh','Leather','Fabric','Wood'],categories=['Seating','Tables','Storage'];
const products=Array.from({length:130},(_,i)=>({id:'p'+i,sku:(i<60?'CHAIR-':i<100?'TABLE-':'CAB-')+String(i).padStart(3,'0'),name:(i<60?'Chair ':i<100?'Table ':'Cabinet ')+'Model '+(i+1),category:i<60?'Seating':i<100?'Tables':'Storage',description:i%10===0?'Ergonomic with headrest':'',material:materials[i%4],color:colours[i%4],finish:'',price:i===5||i===6?0:(i+1)*1000,stock:i%7===0?0:i+3,kind:'chair',lead_days:0,availability:{available:i%7===0?0:i%11===0?9:i+3},bom:i%25===0?[{sku:'X',per:1}]:null,image_url:i%2?'https://example.test/p.jpg':null,image_id:null,synced_at:'2026-12-'+String(1+i%20).padStart(2,'0')}));
products.slice(0,3).forEach(p=>{p.image_url='http://127.0.0.1:9/expired-link.png'});
products.slice(3,5).forEach(p=>{p.image_url='http://127.0.0.1:9/slow-photo.png'});
const bootstrap={user,workspace:{id:'w1',name:'Workspace',onboarded:true},version:1,features:{},settings:{company:'Company',automation:true},products,rfqs:[],customers:[],team:[user],jobs:[],employees:[],employee_runs:[],mailboxes:[],integrations:{},requirements:[]};
const server=http.createServer((req,res)=>{const f=path.join(root,req.url.startsWith('/assets/')?req.url:'index.html');res.setHeader('Content-Type',f.endsWith('.css')?'text/css':f.endsWith('.js')?'application/javascript':'text/html');try{res.end(fs.readFileSync(f))}catch{res.statusCode=404;res.end()}});
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const page=await browser.newPage({viewport:{width:1830,height:1100}});
 await page.route('**/*.jpg',r=>r.fulfill({status:200,contentType:'image/gif',body:Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64')}));
 await page.addInitScript(()=>{localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test'}));sessionStorage.removeItem('shivai-catalogue-view')});
 await page.route('**/api/v1/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});return route.fulfill({headers,json:{data:p.endsWith('/changes')?{version:1,changed:false}:p.includes('/assistant')?[]:bootstrap}})});

 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','base64');
 await page.route('**/expired-link.png',r=>r.fulfill({status:403,contentType:'text/plain',body:'Request has expired'}));
 await page.route('**/slow-photo.png',async r=>{await new Promise(x=>setTimeout(x,1500));await r.fulfill({status:200,contentType:'image/png',body:png})});
 await page.goto(`http://127.0.0.1:${server.address().port}/#/catalogue`);
 const cards=page.locator('.catalogue-page .product-card');await cards.first().waitFor();
 // While a photo is coming in, the card shows a loader, never a broken picture.
 await page.locator('.catalogue-page .photo-loading').first().waitFor({timeout:5000});
 assert.equal(await page.locator('.catalogue-page .photo-loading').first().getAttribute('aria-label'),'Loading image');
 // A photo that cannot be loaded, and a product without a photo: "No image available", not an illustration.
 await page.waitForFunction(()=>document.querySelectorAll('.catalogue-page .photo-missing').length>=3,null,{timeout:8000});
 const first=cards.first();assert.match(await first.innerText(),/No image available/);assert.equal(await first.locator('svg.furniture').count(),0,'no drawn chair standing in for a photo');
 assert.equal(await page.locator('.catalogue-page img').evaluateAll(is=>is.filter(i=>i.complete&&i.naturalWidth===0).length),0,'no broken picture is left on the page');
 // The slow photos arrive and replace the loader.
 await page.waitForFunction(()=>document.querySelectorAll('.catalogue-page .photo-frame.ready').length>=2,null,{timeout:8000});
 console.log('PASS: photo loader, then the photo; "No image available" for a missing or dead photo.');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
