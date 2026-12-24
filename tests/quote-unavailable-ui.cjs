// Items marked "Not available" are listed on the quotation, without a price and outside the totals,
// in the read-only quotation and in the quotation editor.
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist');

const user={id:'owner',name:'Owner',email:'owner@example.test',role:'administrator'};
const product={id:'p1',sku:'LILO',name:'LILO UH',price:78900,kind:'chair',color:'black',stock:10};
const base={review:'approved',omitted:false,omit_reason:'',specs:{},match:null,differences:[],candidates:[],availability:{available:100},discount:0,price_override:null,unit:'pcs',score:90,discussion:[],source:{type:'email',excerpt:'see list'}};
const lines=[
 {...base,id:'l1',description:'Task chair',quantity:4,product_id:'p1',product_name:'LILO UH',sku:'LILO',price:78900},
 {...base,id:'l2',description:'Laptop for office use',quantity:10,product_id:null,price:null,review:'pending',omitted:true,omit_reason:'Not available',score:null},
];
const quoteOf=status=>({id:'q1',number:'QT-1',version:1,status,valid_until:'2027-01-31',created_at:new Date().toISOString(),approvals:[],
 lines:[{...lines[0],gross:315600,discount_amount:0,total:315600}],unavailable:[{id:'l2',position:2,description:'Laptop for office use',quantity:10,unit:'pcs',specs:{}}],
 totals:{subtotal:315600,discount:0,delivery:0,installation:0,net:315600,vat:15780,vat_bps:500,total:331380}});
const server=http.createServer((req,res)=>{const f=path.join(root,req.url.startsWith('/assets/')?req.url:'index.html');res.setHeader('Content-Type',f.endsWith('.css')?'text/css':f.endsWith('.js')?'application/javascript':'text/html');try{res.end(fs.readFileSync(f))}catch{res.statusCode=404;res.end()}});
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const origin=`http://127.0.0.1:${server.address().port}`;
 let status='approved';
 const rfq=()=>({id:'r1',number:'RFQ-1',subject:'Electronics',status:'needs_review',customer:'Zebb',contact:'Zebb',customer_email:'zebb@example.test',owner:'Owner',received_at:new Date().toISOString(),lines,quote:quoteOf(status),attachments:[],comments:[],history:[],jobs:[],job_events:[],body:'Please quote'});
 const bootstrap={user,workspace:{id:'w1',name:'Workspace',onboarded:true},version:1,features:{rfq_review_checkpoint:true},settings:{company:'Company',automation:true,currency:'AED',payment_terms:'30 days',warranty:'1 year'},products:[product],rfqs:[],customers:[],team:[user],jobs:[],employees:[],employee_runs:[],mailboxes:[],integrations:{},requirements:[]};
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 await page.addInitScript(()=>localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test'})));
 await page.route('**/api/v1/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,DELETE,OPTIONS'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  const json=data=>route.fulfill({headers,json:{data}});
  if(p.endsWith('/holds'))return json([]);
  return json(p.endsWith('/rfqs/r1')?rfq():p.endsWith('/changes')?{version:1,changed:false}:p.includes('/discussion')?[]:bootstrap)});
 for(const s of ['approved','draft']){
  status=s;await page.goto(origin+'/#/rfqs/r1');await page.reload();
  await page.locator('button',{hasText:/^Quotation(?!s)/}).first().click();
  const row=page.locator('.quote-table tr.unavailable-row');await row.first().waitFor({timeout:15000});
  assert.equal(await row.count(),1,s+': one not-available row');
  const text=await row.innerText();
  assert.match(text,/Laptop for office use/,s+': the item is named');assert.match(text,/Not available/,s+': it is marked not available');assert.match(text,/10/);
  assert.doesNotMatch(text,/AED/,s+': it has no price');
  if(process.env.SHOTS)await page.locator('.quote-table').first().screenshot({path:path.join(process.env.SHOTS,`quote-unavailable-${s}.png`)});
 }
 console.log('PASS: not-available items are listed on the quotation without a price.');
 }finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
