// "Customer sent" shows the picture ShivAi cut from the customer's PDF for the item, even before (or without) the PDF itself loading.
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist');

const user={id:'owner',name:'Owner',email:'owner@example.test',role:'administrator'};
const product={id:'p1',sku:'LILO',name:'LILO UH',price:789,kind:'chair',color:'black',stock:10};
// A 2×2 red PNG standing in for the saved cut.
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGP4z8DAwMDAxMDAAAAMBAEBkGmyoQAAAABJRU5ErkJggg==','base64');
const base={review:'pending',omitted:false,omit_reason:'',specs:{},match:null,differences:[],candidates:[],availability:{available:100},discount:0,price_override:null,unit:'pcs',score:null,discussion:[]};
const lines=[
 {...base,id:'l1',description:'Black mesh office task chair with headrest',quantity:24,product_id:'p1',product_name:'LILO UH',sku:'LILO',price:789,match:{by:'vertex',reason:'ok'},score:90,
  source:{type:'attachment',attachment_id:'a1',file:'RFQ-ZAF-images.pdf',page:1,excerpt:'Item 1 | Qty: 24 Pcs',picture:{page:1,n:1,method:'layout'}},picture_url:'CUT_URL'},
 {...base,id:'l2',description:'Glass whiteboard',quantity:2,product_id:null,price:0,source:{type:'attachment',attachment_id:'a1',file:'RFQ-ZAF-images.pdf',page:1,excerpt:'Item 3 | Qty: 2 Pcs'}},
];
let cutRequests=0;const puts=[];
const server=http.createServer((req,res)=>{
 if(req.url.startsWith('/cut/')){cutRequests++;res.setHeader('Content-Type','image/png');return res.end(png)}
 // A slow picture, and an expired link.
 if(req.url.startsWith('/slow/')){setTimeout(()=>{res.setHeader('Content-Type','image/png');res.end(png)},2500);return}
 if(req.url.startsWith('/gone/')){res.statusCode=403;return res.end('expired')}
 const f=path.join(root,req.url.startsWith('/assets/')?req.url:'index.html');res.setHeader('Content-Type',f.endsWith('.css')?'text/css':f.endsWith('.js')?'application/javascript':'text/html');try{res.end(fs.readFileSync(f))}catch{res.statusCode=404;res.end()}});
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const origin=`http://127.0.0.1:${server.address().port}`;
 for(const l of lines)if(l.picture_url)l.picture_url=origin+'/cut/l1.png';
 const rfq=()=>({id:'r1',number:'RFQ-1',subject:'Test enquiry',status:'needs_review',customer:'Buyer',contact:'Buyer',customer_email:'buyer@example.test',owner:'Owner',received_at:new Date().toISOString(),lines,quote:null,attachments:[{id:'a1',name:'RFQ-ZAF-images.pdf',mime:'application/pdf',sha256:'abc',pages:[{page:1}]}],comments:[],history:[],jobs:[],job_events:[],body:'Please quote'});
 const bootstrap={user,workspace:{id:'w1',name:'Workspace',onboarded:true},version:1,features:{rfq_review_checkpoint:true},settings:{company:'Company',automation:true},products:[product],rfqs:[],customers:[],team:[user],jobs:[],employees:[],employee_runs:[],mailboxes:[],integrations:{},requirements:[]};
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 await page.addInitScript(()=>localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test'})));
 await page.route('**/api/v1/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,OPTIONS'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(req.method()==='PUT')puts.push([p,req.postDataJSON()]);
  // The PDF itself cannot be loaded (as when the file is large or the request times out).
  if(p.includes('/attachments/'))return route.fulfill({status:503,headers,json:{error:'Service Unavailable'}});
  return route.fulfill({headers,json:{data:p.endsWith('/rfqs/r1')?rfq():p.endsWith('/changes')?{version:1,changed:false}:p.includes('/discussion')?[]:bootstrap}})});
 await page.goto(origin+'/#/rfqs/r1');
 const first=page.locator('#line-l1 .customer-reference');
 const img=first.getByAltText("Customer's product reference");await img.waitFor();
 assert.equal(await img.getAttribute('src'),origin+'/cut/l1.png','the saved cut is shown');
 await page.waitForFunction(()=>{const i=document.querySelector('#line-l1 .customer-reference img');return i&&i.complete&&i.naturalWidth>0});
 assert.ok(cutRequests>=1);
 const text=await first.innerText();
 assert.match(text,/Picture 1 on page 1 of RFQ-ZAF-images\.pdf, matched to this item by ShivAi/);
 assert.doesNotMatch(text,/No image was identified/);
 // An item without a saved cut still says what it can.
 const second=await page.locator('#line-l2 .customer-reference').innerText();
 assert.equal(await page.locator('#line-l2 .customer-reference img').count(),0);
 assert.match(second,/Item 3 \| Qty: 2 Pcs/);
 if(process.env.SHOTS)await page.locator('#line-l1').screenshot({path:path.join(process.env.SHOTS,'cut-picture.png')});
 // A slow picture: a spinner first, never a "no picture" message while it loads.
 lines[0].picture_url=origin+'/slow/l1.png';await page.reload();
 const spinner=page.locator('#line-l1 .reference-spinner');await spinner.waitFor({timeout:8000});
 assert.match(await spinner.innerText(),/Loading the picture|Looking for the customer's picture/);
 assert.doesNotMatch(await first.innerText(),/cannot be displayed|could not be loaded|No image/);
 await page.waitForFunction(()=>document.querySelector('#line-l1 .reference-photo.ready img'),null,{timeout:10000});
 assert.equal(await page.locator('#line-l1 .reference-spinner').count(),0);
 // An expired link: ShivAi tries the document; the browser's own wording is never shown.
 lines[0].picture_url=origin+'/gone/l1.png';await page.reload();await page.locator('#line-l1 .customer-reference').waitFor();await page.waitForTimeout(2500);
 const gone=await first.innerText();assert.doesNotMatch(gone,/cannot be displayed in this browser/);assert.doesNotMatch(gone,/Loading the picture/);
 // Not enough stock for the 24 ordered: highlighted in red, with Update stock right there.
 lines[0].picture_url=origin+'/cut/l1.png';lines[0].availability={available:0};await page.reload();
 const stock=page.locator('#line-l1 .stock-link');await stock.waitFor();
 assert.match(await stock.getAttribute('class'),/short/);assert.match(await stock.innerText(),/0 in stock\s*· 24 needed/);
 assert.match(await page.locator('#line-l1 .stock-short-row').innerText(),/Short by 24/);
 await page.locator('#line-l1').getByRole('button',{name:'Update stock'}).first().click();
 const input=page.getByLabel('New total stock for LILO UH');await input.waitFor();assert.equal(await input.inputValue(),'34','current 10 + 24 short');
 await page.locator('#line-l1 .stock-shortages').getByRole('button',{name:'Update stock'}).click();await page.waitForTimeout(400);
 assert.deepEqual(puts.find(([p])=>p.endsWith('/catalogue/products/p1'))?.[1],{stock:34});
 if(process.env.SHOTS)await page.locator('#line-l1').screenshot({path:path.join(process.env.SHOTS,'short-stock.png')});
 lines[0].availability={available:100};
 console.log('PASS: the picture ShivAi cut for an item is shown under "Customer sent" (spinner while loading, document as fallback); short stock is red with Update stock.');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
