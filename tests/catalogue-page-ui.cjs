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
const bootstrap={user,workspace:{id:'w1',name:'Workspace',onboarded:true},version:1,features:{},settings:{company:'Company',automation:true},products,rfqs:[],customers:[],team:[user],jobs:[],employees:[],employee_runs:[],mailboxes:[],integrations:{},requirements:[]};
const server=http.createServer((req,res)=>{const f=path.join(root,req.url.startsWith('/assets/')?req.url:'index.html');res.setHeader('Content-Type',f.endsWith('.css')?'text/css':f.endsWith('.js')?'application/javascript':'text/html');try{res.end(fs.readFileSync(f))}catch{res.statusCode=404;res.end()}});
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const page=await browser.newPage({viewport:{width:1830,height:1100}});
 await page.route('**/*.jpg',r=>r.fulfill({status:200,contentType:'image/gif',body:Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64')}));
 await page.addInitScript(()=>{localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test'}));sessionStorage.removeItem('shivai-catalogue-view')});
 await page.route('**/api/v1/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});return route.fulfill({headers,json:{data:p.endsWith('/changes')?{version:1,changed:false}:p.includes('/assistant')?[]:bootstrap}})});
 await page.goto(`http://127.0.0.1:${server.address().port}/#/catalogue`);
 const cards=page.locator('.catalogue-page .product-card');await cards.first().waitFor();
 // The count in the selected category pill is as readable as its name (it used to be dark grey on the dark pill).
 const pillColours=await page.locator('.catalogue-page .pills button.active').evaluate(b=>{const rgb=c=>c.match(/[\d.]+/g).slice(0,3).map(Number),lum=([r,g,b])=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(r)+.7152*f(g)+.0722*f(b)},bg=rgb(getComputedStyle(b).backgroundColor),fg=rgb(getComputedStyle(b.querySelector('span')).color),a=lum(bg),c=lum(fg);return {ratio:(Math.max(a,c)+.05)/(Math.min(a,c)+.05),same:getComputedStyle(b).color===getComputedStyle(b.querySelector('span')).color}});
 assert.ok(pillColours.ratio>=4.5,'selected pill count contrast '+pillColours.ratio.toFixed(1));assert.equal(pillColours.same,true);
 const columns=()=>page.locator('.catalogue-page .product-grid').evaluate(g=>getComputedStyle(g).gridTemplateColumns.split(' ').length);
 // Columns by screen width: 5 on a normal screen, fewer when small, 6-7 when very wide.
 const byWidth={};for(const w of [600,820,1100,1366,1830,2100,2560]){await page.setViewportSize({width:w,height:1100});await page.waitForTimeout(150);byWidth[w]=await columns()}
 console.log('columns by width',JSON.stringify(byWidth));
 assert.equal(byWidth[1830],5,'5 in a row on a normal wide screen (the 1830 px screen of the screenshot)');
 assert.ok(byWidth[600]<=2&&byWidth[820]>=2&&byWidth[820]<=3&&byWidth[1100]===4&&byWidth[1366]>=4&&byWidth[1366]<=5,'fewer columns on smaller screens');
 assert.ok(byWidth[2100]>=6&&byWidth[2560]===7,'6-7 on very wide screens');
 await page.setViewportSize({width:1830,height:1100});
 // Pages: 60 per page by default, 130 products -> 3 pages.
 assert.equal(await cards.count(),60);assert.match(await page.locator('.catalogue-summary').innerText(),/130 products/);
 const pager=page.getByRole('navigation',{name:'Catalogue pages'});assert.ok(await pager.getByRole('button',{name:'Page 3'}).count()===1);
 await pager.getByRole('button',{name:'Page 3'}).click();assert.equal(await cards.count(),10,'last page has the remaining 10');
 await pager.getByRole('button',{name:'Previous page'}).click();await pager.getByRole('button',{name:'Page 1'}).click();
 await pager.getByLabel('Per page').selectOption('30');assert.equal(await cards.count(),30);await pager.getByLabel('Per page').selectOption('0');assert.equal(await cards.count(),130,'All');await pager.getByLabel('Per page').selectOption('60');
 // Search: every word must match somewhere; SKU first; accents and case do not matter.
 const search=page.getByPlaceholder(/Search name, SKU/);
 await search.fill('chair-007');await page.waitForTimeout(100);assert.equal(await cards.count(),1);assert.match(await cards.first().innerText(),/CHAIR-007/);
 await search.fill('CHAIR black mesh');await page.waitForTimeout(100);const n=await cards.count();assert.ok(n>0&&n<60,'three words narrow it down: '+n);
 for(const t of await cards.allInnerTexts())assert.match(t,/Chair/i);
 await search.fill('ergonomic headrest');await page.waitForTimeout(100);assert.ok(await cards.count()>=5,'finds words in the description');
 await search.fill('zzzz nothing');await page.waitForTimeout(100);await page.getByText('No products match').waitFor();
 await page.getByRole('button',{name:'Clear filters'}).first().click();assert.equal(await search.inputValue(),'');assert.equal(await cards.count(),60);
 // Filters.
 await page.getByRole('tab',{name:/Tables/}).click();assert.equal(await cards.count(),40);await page.getByRole('tab',{name:/All products/}).click();
 await page.getByLabel('Colour filter').selectOption('Blue');for(const t of await cards.allInnerTexts())assert.match(t,/Blue/);await page.getByLabel('Colour filter').selectOption('');
 await page.getByLabel('Stock filter').selectOption('out');const out=await cards.count();assert.ok(out>0);for(const t of await cards.allInnerTexts())assert.match(t,/\b0 available/);
 await page.getByLabel('Stock filter').selectOption('low');for(const t of await cards.allInnerTexts()){const n=Number((t.match(/(\d+) available/)||[])[1]);assert.ok(n>0&&n<15,'low stock is 1-14 available, got '+n)}
 await page.getByLabel('Stock filter').selectOption('noprice');assert.equal(await cards.count(),2,'the two products without a price');await page.getByLabel('Stock filter').selectOption('all');
 await page.getByLabel('Lowest price').fill('500');await page.getByLabel('Highest price').fill('600');await page.waitForTimeout(100);assert.equal(await cards.count(),11,'prices 500 to 600 AED');
 await page.getByRole('button',{name:'Clear filters'}).first().click();
 await page.getByText('With photo').click();assert.equal(await cards.count(),60);assert.match(await page.locator('.catalogue-summary').innerText(),/65 of 130/);await page.getByText('With photo').click();
 await page.getByText('Built from parts').click();assert.equal(await cards.count(),6);await page.getByText('Built from parts').click();
 // Sorting.
 const names=async()=>page.locator('.catalogue-page .product-card h3').allInnerTexts();
 await page.getByLabel('Sort order').selectOption('price-desc');assert.equal((await names())[0],'Cabinet Model 130');
 await page.getByLabel('Sort order').selectOption('price');assert.equal((await names())[0],'Chair Model 1');
 await page.getByLabel('Sort order').selectOption('name-desc');assert.equal((await names())[0],'Table Model 100');
 await page.getByLabel('Sort order').selectOption('name');assert.equal((await names())[0],'Cabinet Model 101');
 await page.getByLabel('Sort order').selectOption('stock-desc');assert.equal((await names())[0],'Cabinet Model 130');
 if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'catalogue-page.png')});
 console.log('PASS: catalogue grid (5 / 4 / 6-7 by screen), search, filters, sorting and pages.');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
