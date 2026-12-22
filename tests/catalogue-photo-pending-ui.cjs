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
products.slice(0,3).forEach(p=>{p.image_id='img'+p.id;p.image_url='http://127.0.0.1:9/photo.png'});
const bootstrap={user,workspace:{id:'w1',name:'Workspace',onboarded:true},version:1,features:{},settings:{company:'Company',automation:true},products,rfqs:[],customers:[],team:[user],jobs:[],employees:[],employee_runs:[],mailboxes:[],integrations:{},requirements:[]};
const server=http.createServer((req,res)=>{const f=path.join(root,req.url.startsWith('/assets/')?req.url:'index.html');res.setHeader('Content-Type',f.endsWith('.css')?'text/css':f.endsWith('.js')?'application/javascript':'text/html');try{res.end(fs.readFileSync(f))}catch{res.statusCode=404;res.end()}});
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const page=await browser.newPage({viewport:{width:1830,height:1100}});
 await page.route('**/*.jpg',r=>r.fulfill({status:200,contentType:'image/gif',body:Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64')}));
 await page.addInitScript(()=>{localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test'}));sessionStorage.removeItem('shivai-catalogue-view')});
 await page.route('**/api/v1/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});return route.fulfill({headers,json:{data:p.endsWith('/changes')?{version:1,changed:false}:p.includes('/assistant')?[]:bootstrap}})});
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==','base64');
 await page.route('**/photo.png',r=>r.fulfill({status:200,contentType:'image/png',body:png}));
 await page.goto(`http://127.0.0.1:${server.address().port}/#/catalogue`);
 const cards=page.locator('.catalogue-page .product-card');await cards.first().waitFor();
 await page.waitForFunction(()=>document.querySelectorAll('.catalogue-page .photo-frame.ready').length>=3);
 await page.waitForTimeout(1200); // the workspace is saved on the device
 // Second visit: the page opens at once from the saved copy while the fresh data is slow to come.
 await page.route('**/sales/bootstrap*',async r=>{await new Promise(x=>setTimeout(x,3000));await r.fallback()});
 await page.reload();await cards.first().waitFor();
 const state=()=>page.evaluate(()=>({loading:document.querySelectorAll('.catalogue-page .photo-loading').length,none:document.querySelectorAll('.catalogue-page .photo-missing').length,first:[...document.querySelectorAll('.catalogue-page .product-card')].find(c=>/CHAIR-000/.test(c.innerText))?.innerText||''}));
 const early=await state();
 assert.ok(early.loading>=3,'photos that are on their way show the loader: '+JSON.stringify(early));
 assert.doesNotMatch(early.first,/No image available/,'the first product has a photo, so the tile must not show while it is on its way');
 assert.ok(early.none>=1,'products that really have no photo show the tile at once');
 // When the fresh data arrives the photos appear.
 await page.waitForFunction(()=>document.querySelectorAll('.catalogue-page .photo-frame.ready').length>=3,null,{timeout:10000});
 await page.waitForTimeout(500);
 assert.equal(await page.evaluate(()=>[...document.querySelectorAll('.catalogue-page .photo-loading')].filter(l=>{const r=l.getBoundingClientRect();return r.bottom>0&&r.top<innerHeight}).length),0,'no loader is left on the cards you can see (photos below the fold load as you scroll)');
 console.log('PASS: loader (not "No image available") until the fresh data confirms a product has no photo.');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
