// Items not in the catalogue: match % on the closest products, an in-app online search (no Google link), choosing a found product,
// the "Sourced online" highlight on the RFQ, and the Online products tab on the Stock page.
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist');

const user={id:'owner',name:'Owner',email:'owner@example.test',role:'administrator'};
const product={id:'p1',sku:'LILO',name:'LILO UH',price:78900,kind:'chair',color:'black',stock:10};
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGP4z8DAwMDAxMDAAAAMBAEBkGmyoQAAAABJRU5ErkJggg==','base64');
const base={review:'pending',omitted:false,omit_reason:'',specs:{},match:null,differences:[],candidates:[],availability:{available:100},discount:0,price_override:null,unit:'pcs',score:null,discussion:[],source:{type:'email',excerpt:'see list'}};
let lines;
const reset=()=>{lines=[
 {...base,id:'l1',description:'Task chair',quantity:4,product_id:'p1',product_name:'LILO UH',sku:'LILO',price:78900,score:90},
 {...base,id:'l2',description:'Glass whiteboard 120 x 90',quantity:2,product_id:null,price:null,candidates:[{id:'p1',name:'LILO UH',sku:'LILO',kind:'chair',color:'black',score:68,differences:['A chair, not a board']}]},
]};
reset();
const server=http.createServer((req,res)=>{
 if(req.url.startsWith('/shop/')){res.setHeader('Content-Type','image/svg+xml');return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"><rect width="80" height="60" rx="6" fill="#2563eb"/><rect x="8" y="8" width="64" height="44" fill="#dbeafe"/></svg>')}
 const f=path.join(root,req.url.startsWith('/assets/')?req.url:'index.html');res.setHeader('Content-Type',f.endsWith('.css')?'text/css':f.endsWith('.js')?'application/javascript':'text/html');try{res.end(fs.readFileSync(f))}catch{res.statusCode=404;res.end()}});
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const origin=`http://127.0.0.1:${server.address().port}`;
 const results=[
  {title:'Magnetic Glass Board 120x90',url:'https://boards.example/p/glass-120',seller:'Boards UAE',image_url:origin+'/shop/a.png',price:65000,currency:'AED'},
  {title:'Frameless Glass Whiteboard',url:'https://shop.example/glass',seller:'shop.example',image_url:origin+'/shop/b.png',price:null,currency:null},
  {title:'Glass Dry Erase Board',url:'https://us.example/board',seller:'US Store',image_url:origin+'/shop/c.png',price:19900,currency:'USD'},
 ];
 let polls=0,searchState={status:'none',results:[]};const posts=[];
 const rfq=()=>({id:'r1',number:'RFQ-1',subject:'Test enquiry',status:'needs_review',customer:'Buyer',contact:'Buyer',customer_email:'buyer@example.test',owner:'Owner',received_at:new Date().toISOString(),lines,quote:null,attachments:[],comments:[],history:[],jobs:[],job_events:[],body:'Please quote'});
 const bootstrap={user,workspace:{id:'w1',name:'Workspace',onboarded:true},version:1,features:{rfq_review_checkpoint:true},settings:{company:'Company',automation:true,currency:'AED'},products:[product],rfqs:[],customers:[],team:[user],jobs:[],employees:[],employee_runs:[],mailboxes:[],integrations:{},requirements:[]};
 const onlineRows=[{quote_id:'q1',quote_number:'QT-1',version:2,status:'sent',sent_at:new Date().toISOString(),rfq_id:'r1',rfq_number:'RFQ-1',customer:'Buyer',line_id:'l2',description:'Glass whiteboard',quantity:2,unit:'pcs',price:65000,total:130000,title:'Magnetic Glass Board 120x90',url:'https://boards.example/p/glass-120',seller:'Boards UAE',image_url:origin+'/shop/a.png'}];
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 await page.addInitScript(()=>localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test'})));
 await page.route('**/api/v1/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,DELETE,OPTIONS'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  const json=data=>route.fulfill({headers,json:{data}});
  if(p.endsWith('/lines/l2/online-search')){
   if(req.method()==='POST'){posts.push(['search']);searchState={status:'searching',results:[],started_at:new Date().toISOString()};polls=0;return json(searchState)}
   if(searchState.status==='searching'&&++polls>=2)searchState={status:'done',results,started_at:searchState.started_at};
   return json(searchState)}
  if(p.endsWith('/lines/l2/online-choice')){const body=req.postDataJSON();posts.push(['choice',body]);const r=results[body.index];
   const online={...r,price:body.price!==undefined?body.price:(r.currency==='AED'?r.price:null),currency:'AED',found_price:r.price,found_currency:r.currency};
   lines[1]={...lines[1],online,product_name:r.title,kind:'online',price:online.price,match:{by:'person',online:true}};return json({ok:true,online})}
  if(p.endsWith('/lines/l2/online')&&req.method()==='DELETE'){posts.push(['remove']);lines[1]={...lines[1],online:null,product_name:null,kind:null,price:null};return json({ok:true})}
  if(p.endsWith('/online-products'))return json(onlineRows);
  if(p.endsWith('/holds'))return json([]);
  return json(p.endsWith('/rfqs/r1')?rfq():p.endsWith('/changes')?{version:1,changed:false}:p.includes('/discussion')?[]:bootstrap)});
 await page.goto(origin+'/#/rfqs/r1');
 const item=page.locator('#line-l2');await item.waitFor();

 // 1. Match % on the closest catalogue products, and no Google link anywhere.
 await item.getByText('68% match').waitFor();
 assert.equal(await page.locator('a[href*="google.com/search"]').count(),0,'no Google search link');

 // 2. Search online inside ShivAi: a progress message, then three checked shop pages.
 await item.getByRole('button',{name:'Search online'}).click();
 await item.getByText(/Searching online shops/).waitFor();
 await item.locator('.online-result').nth(2).waitFor({timeout:20000});
 assert.equal(await item.locator('.online-result').count(),3);
 const firstText=await item.locator('.online-result').nth(0).innerText();
 assert.match(firstText,/Magnetic Glass Board 120x90/);assert.match(firstText,/Boards UAE/);assert.match(firstText,/650/);
 assert.match(await item.locator('.online-result').nth(1).innerText(),/No price on the page/);
 assert.match(await item.locator('.online-result').nth(2).innerText(),/USD 199/);
 assert.equal(await item.locator('.online-result a').first().getAttribute('href'),'https://boards.example/p/glass-120','links open the shop page itself');
 assert.equal(await item.locator('.online-result').nth(0).locator('input').count(),0,'a priced AED result needs no price');
 await page.waitForFunction(()=>{const i=document.querySelector('#line-l2 .online-result img');return i&&i.complete&&i.naturalWidth>0});
 if(process.env.SHOTS)await item.screenshot({path:path.join(process.env.SHOTS,'online-results.png')});

 // 3. A result without a usable price takes the seller's price before it is used.
 await item.locator('.online-result').nth(1).locator('input').fill('750');
 await item.locator('.online-result').nth(1).getByRole('button',{name:'Use this product'}).click();
 await item.locator('[data-testid="online-choice"]').waitFor();
 assert.deepEqual(posts.find(p=>p[0]==='choice')[1],{index:1,price:75000});
 assert.match(await item.getAttribute('class'),/sourced-online/,'the item is highlighted');
 const choice=await item.locator('[data-testid="online-choice"]').innerText();
 assert.match(choice,/Sourced online/);assert.match(choice,/Frameless Glass Whiteboard/);assert.match(choice,/The customer does not see this label/);
 assert.match(await item.locator('.requirement-summary').innerText(),/Sourced online/);
 assert.equal(await page.locator('.footer-line-chip').count(),0,'a chosen online product no longer counts as unmatched');
 const confirm=item.getByRole('button',{name:/Confirm|Approve|correct/i}).last();
 if(await confirm.count())assert.equal(await confirm.isDisabled(),false,'a priced online item can be confirmed');
 if(process.env.SHOTS)await item.screenshot({path:path.join(process.env.SHOTS,'online-chosen.png')});

 // 4. Removing it brings the item back to unmatched.
 await item.getByRole('button',{name:'Remove'}).click();
 await item.getByText('No product matched yet').waitFor();
 assert.doesNotMatch(await item.getAttribute('class'),/sourced-online/);

 // 5. Stock page: online products on sent quotations.
 await page.goto(origin+'/#/stock');
 await page.getByRole('tab',{name:'Online products'}).click();
 const table=page.locator('[data-testid="online-products"]');await table.getByText('Magnetic Glass Board 120x90').waitFor();
 const row=await table.innerText();
 assert.match(row,/Buyer/);assert.match(row,/QT-1 v2/);assert.match(row,/Sourced online/);assert.match(row,/1 to fulfil/);
 if(process.env.SHOTS)await table.screenshot({path:path.join(process.env.SHOTS,'online-stock.png')});
 console.log('PASS: match %, in-app online search, choosing and removing a found product, highlight, and the Stock tab.');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
