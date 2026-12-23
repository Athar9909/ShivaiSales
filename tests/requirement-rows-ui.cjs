// Requirement items: open by default, foldable to compact rows, "Mark as not available", and the footer's item numbers.
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist');

const user={id:'owner',name:'Owner',email:'owner@example.test',role:'administrator'};
const product={id:'p1',sku:'CH-1',name:'Mesh task chair',price:5000,kind:'chair',color:'black',stock:10};
const base={review:'pending',omitted:false,omit_reason:'',specs:{},source:{file:'RFQ_02.pdf',page:1,excerpt:''},match:null,differences:[],candidates:[],availability:{available:1000},discount:0,price_override:null,unit:'pcs',score:null,discussion:[]};
const puts=[];let lines=[
 {...base,id:'l1',description:'Laptop',quantity:10,product_id:null,price:0},
 {...base,id:'l2',description:'Mesh task chair',quantity:12,product_id:'p1',product_name:'Mesh task chair',sku:'CH-1',price:5000,match:{by:'vertex',reason:'ok'},score:88},
 {...base,id:'l3',description:'Monitor',quantity:10,product_id:null,price:0},
 {...base,id:'l4',description:'Wireless mouse',quantity:10,product_id:null,price:0},
];
const rfq=()=>({id:'r1',number:'RFQ-1',subject:'Test enquiry',status:'needs_review',customer:'Buyer',contact:'Buyer',customer_email:'buyer@example.test',owner:'Owner',received_at:new Date().toISOString(),lines,quote:null,attachments:[],comments:[],history:[],jobs:[],job_events:[],body:'Please quote'});
const bootstrap={user,workspace:{id:'w1',name:'Workspace',onboarded:true},version:1,features:{rfq_review_checkpoint:true},settings:{company:'Company',automation:true},products:[product],rfqs:[],customers:[],team:[user],jobs:[],employees:[],employee_runs:[],mailboxes:[],integrations:{},requirements:[]};
const server=http.createServer((req,res)=>{const f=path.join(root,req.url.startsWith('/assets/')?req.url:'index.html');res.setHeader('Content-Type',f.endsWith('.css')?'text/css':f.endsWith('.js')?'application/javascript':'text/html');try{res.end(fs.readFileSync(f))}catch{res.statusCode=404;res.end()}});
const shot=async(page,name)=>{if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,name),fullPage:true})};
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 await page.addInitScript(()=>localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test'})));
 await page.route('**/api/v1/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,OPTIONS'};
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  const put=p.match(/\/lines\/(l\d)$/);
  if(put&&req.method()==='PUT'){const body=JSON.parse(req.postData());puts.push({id:put[1],body});lines=lines.map(l=>l.id===put[1]?{...l,...body}:l);return route.fulfill({headers,json:{data:{ok:true}}})}
  return route.fulfill({headers,json:{data:p.endsWith('/rfqs/r1')?rfq():p.endsWith('/changes')?{version:1,changed:false}:p.includes('/discussion')?[]:bootstrap}})});
 await page.goto(`http://127.0.0.1:${server.address().port}/#/rfqs/r1`);
 await page.locator('#line-l1').waitFor();

 // Every item starts open; "Collapse all" folds them to compact rows: what was asked, the quantity and where the product stands.
 await page.waitForFunction(()=>document.querySelectorAll('.requirement-body').length===4);
 await page.getByRole('button',{name:'Collapse all'}).click();
 await page.waitForFunction(()=>document.querySelectorAll('.requirement-body').length===0);
 assert.match(await page.locator('#line-l1 .requirement-summary').innerText(),/No product yet/);
 assert.match(await page.locator('#line-l2 .requirement-summary').innerText(),/Mesh task chair/);
 const rowHeight=(await page.locator('#line-l1').boundingBox()).height;assert.ok(rowHeight<110,`a closed item is a short row (${rowHeight}px)`);
 await shot(page,'rows-closed.png');

 // The footer names the items still without a product by their numbers.
 const footer=page.locator('.requirements-footer');
 assert.match(await footer.innerText(),/3 items need a product/);
 assert.deepEqual(await footer.locator('.footer-line-chip').allInnerTexts(),['01','03','04']);
 assert.equal(await footer.getByRole('button',{name:'Confirm all 4 items'}).isDisabled(),true);assert.match(await footer.locator('.confirm-all-reason').innerText(),/items 01, 03 and 04/);

 // Clicking a number opens that item and brings it into view.
 await page.evaluate(()=>window.scrollTo(0,0));
 await footer.getByRole('button',{name:'04'}).click();
 const fourth=page.locator('#line-l4');await fourth.locator('.requirement-body').waitFor();
 await page.waitForFunction(()=>{const r=document.getElementById('line-l4').getBoundingClientRect();return r.top>=0&&r.top<window.innerHeight/2});
 assert.equal(await page.locator('.requirement-body').count(),1,'only that item opened');
 await shot(page,'row-opened-from-footer.png');

 // Clicking the row (or its arrow) opens and closes it.
 await page.locator('#line-l1 h3').click();await page.locator('#line-l1 .requirement-body').waitFor();
 await page.locator('#line-l1').getByRole('button',{name:'Hide details of Laptop'}).click();await page.locator('#line-l1 .requirement-body').waitFor({state:'detached'});

 // The chat with the AI team is one line until it is clicked.
 const chat=fourth.locator('.line-discussion');assert.equal(await chat.locator('textarea').count(),0,'composer hidden while closed');
 await chat.locator('.line-discussion-heading').click();await chat.locator('textarea').waitFor();

 // An item you do not sell: marked as not available, it leaves the quotation and the footer.
 await page.locator('#line-l3').getByRole('button',{name:'Not available'}).click();
 await page.locator('#line-l3 .requirement-summary.unavailable').waitFor();
 assert.deepEqual(puts.at(-1),{id:'l3',body:{...puts.at(-1).body,omitted:true,omit_reason:'Not available',review:'pending'}});
 assert.match(await page.locator('#line-l3').innerText(),/Not available/);
 assert.deepEqual(await footer.locator('.footer-line-chip').allInnerTexts(),['01','04']);
 assert.match(await footer.innerText(),/2 items need a product/);
 await shot(page,'row-not-available.png');

 // And it can be put back.
 await page.locator('#line-l3').getByRole('button',{name:'Put back'}).click();
 await page.waitForFunction(()=>document.querySelectorAll('.footer-line-chip').length===3);
 assert.equal(puts.at(-1).body.omitted,false);

 // "Expand all" opens every item at once.
 await page.getByRole('button',{name:'Expand all'}).click();
 await page.waitForFunction(()=>document.querySelectorAll('.requirement-body').length===4);
 console.log('PASS: items are open by default and fold to compact rows, can be marked not available, and the footer numbers open the right item.');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
