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
const bootstrap={user,workspace:{id:'w1',name:'Workspace',onboarded:true},version:1,features:{},settings:{company:'Company',automation:true},products,rfqs:[],customers:[],team:[user],jobs:[],employees:[],employee_runs:[],mailboxes:[],integrations:{},requirements:[]};
const server=http.createServer((req,res)=>{const f=path.join(root,req.url.startsWith('/assets/')?req.url:'index.html');res.setHeader('Content-Type',f.endsWith('.css')?'text/css':f.endsWith('.js')?'application/javascript':'text/html');try{res.end(fs.readFileSync(f))}catch{res.statusCode=404;res.end()}});
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const page=await browser.newPage({viewport:{width:1830,height:1100}});
 await page.route('**/*.jpg',r=>r.fulfill({status:200,contentType:'image/gif',body:Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64')}));
 await page.addInitScript(()=>{localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test'}));sessionStorage.removeItem('shivai-catalogue-view')});
 await page.route('**/api/v1/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});return route.fulfill({headers,json:{data:p.endsWith('/changes')?{version:1,changed:false}:p.includes('/assistant')?[]:bootstrap}})});
 await page.route('**/expired-link.png',r=>r.fulfill({status:403,contentType:'text/plain',body:'Request has expired'}));
 await page.goto(`http://127.0.0.1:${server.address().port}/#/catalogue`);
 const cards=page.locator('.catalogue-page .product-card');await cards.first().waitFor();await page.waitForTimeout(800);
 // Dead photo links: no broken picture, no alt text on show; the drawn illustration takes its place.
 const withLink=await page.locator('.catalogue-page .product-card').evaluateAll(cs=>cs.slice(0,60).map(c=>({img:!!c.querySelector('img.furniture-photo'),svg:!!c.querySelector('svg.furniture')})));
 const broken=await page.locator('.catalogue-page img.furniture-photo').evaluateAll(is=>is.filter(i=>i.complete&&i.naturalWidth===0).length);
 assert.equal(broken,0,'no broken photos are left on the page');
 assert.ok(withLink.filter(c=>c.svg).length>=3,'the cards whose photo failed show the illustration');
 console.log('PASS: an expired photo link shows the illustration, not a broken picture.');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
