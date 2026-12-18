// Update the stock of the short products straight from the quotation warning.
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist');
// Stock shortages on an approved quotation: update just the short products, right where the warning is.
const user={id:'owner',name:'Owner',email:'owner@example.test',role:'administrator'};
let products=[{id:'p1',sku:'NEMO-GREY',name:'NEMO CHAIR – Grey',price:50000,stock:8,kind:'chair',color:'grey',bom:null},{id:'p2',sku:'WARREN-SG2',name:'WARREN – Barstool SG2 Leather',price:90000,stock:0,kind:'chair',color:'',bom:null},{id:'p3',sku:'KIT',name:'Meeting kit',price:100000,stock:0,kind:'table',color:'',bom:[{sku:'LEG',quantity:4}]},{id:'p4',sku:'OKAY',name:'Enough chair',price:100,stock:50,kind:'chair',color:'',bom:null}];
const base={review:'approved',omitted:false,specs:{},source:{file:'',excerpt:''},match:{by:'person'},differences:[],candidates:[],unit:'pcs',score:null,discount:0,price_override:null,price:50000};
const stock=id=>products.find(p=>p.id===id).stock;
const lineOf=(id,name,pid,quantity)=>({...base,id,description:name,product_id:pid,product_name:name,sku:pid,quantity,availability:{available:stock(pid)}});
const lines=()=>[lineOf('l1','NEMO CHAIR – Grey','p1',10),lineOf('l2','WARREN – Barstool SG2 Leather','p2',6),lineOf('l3','Meeting kit','p3',2),lineOf('l4','Enough chair','p4',5)];
const quote=()=>({id:'q1',rfq_id:'r1',number:'QT-1',version:1,status:'approved',lines:lines(),totals:{subtotal:1,discount:0,delivery:0,installation:0,vat_bps:500,vat:0,total:1},digest:'d',valid_until:'2027-01-01',approvals:[{id:'a1',decision:'approved',user:'Tester',at:new Date().toISOString()}]});
let schedule={status:'failed',error:'Insufficient availability for NEMO CHAIR – Grey: 8 available, 10 requested. Split the quantity or select another product.',scheduled_for:new Date().toISOString()},queueCalls=[],queueMode='sent';
const rfq=()=>({id:'r1',quotation_schedule:schedule,number:'RFQ-1',subject:'Stock test',status:'approved',customer:'Buyer',contact:'Buyer',customer_email:'buyer@example.test',owner:'Owner',received_at:new Date().toISOString(),lines:lines(),quote:quote(),attachments:[],comments:[],history:[],jobs:[],job_events:[],body:'Please quote'});
const bootstrap=()=>({user,workspace:{id:'w1',name:'Workspace',onboarded:true},version:1,features:{quotation_send_queue:true,rfq_review_checkpoint:true},settings:{company:'Company',automation:true},products,rfqs:[],customers:[],team:[user],jobs:[],employees:[],employee_runs:[],mailboxes:[],integrations:{},requirements:[]});
const server=http.createServer((req,res)=>{const f=path.join(root,req.url.startsWith('/assets/')?req.url:'index.html');res.setHeader('Content-Type',f.endsWith('.css')?'text/css':f.endsWith('.js')?'application/javascript':'text/html');try{res.end(fs.readFileSync(f))}catch{res.statusCode=404;res.end()}});
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const page=await browser.newPage({viewport:{width:1440,height:1100}}),puts=[];
 await page.addInitScript(()=>localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test'})));
 await page.route('**/api/v1/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  const m=p.match(/\/catalogue\/products\/(p\d)$/);if(m&&req.method()==='PUT'){const body=JSON.parse(req.postData());puts.push({id:m[1],body});products=products.map(x=>x.id===m[1]?{...x,...body}:x);return route.fulfill({headers,json:{data:{id:m[1],changed:['stock']}}})}
  if(p.endsWith('/rfqs/r1/queue')&&req.method()==='POST'){queueCalls.push(JSON.parse(req.postData()));if(queueMode==='review')return route.fulfill({status:409,headers,json:{message:'Open and review the PDF for this version before approval.'}});if(queueMode==='fail'){schedule={...schedule,status:'failed'};return route.fulfill({headers,json:{data:{status:'failed',message:'Insufficient availability for NEMO CHAIR – Grey. Update stock.'}}})}schedule={...schedule,status:'sent'};return route.fulfill({headers,json:{data:{status:'sent',message:'Approved and sent to the customer.'}}})}
  return route.fulfill({headers,json:{data:p.endsWith('/rfqs/r1')?rfq():p.endsWith('/changes')?{version:1,changed:false}:p.includes('/discussion')?[]:bootstrap()}})});
 await page.goto(`http://127.0.0.1:${server.address().port}/#/rfqs/r1?tab=quotation`);
 const box=page.locator('.stock-shortages');await box.waitFor();
 assert.match(await box.innerText(),/Not enough stock to send this quotation/);
 assert.equal(await box.locator('li').count(),3,'only the three short products are listed; the one with enough stock is not');
 const nemo=box.locator('li',{hasText:'NEMO CHAIR'});assert.match(await nemo.innerText(),/8 available · 10 needed · short by 2/);
 assert.equal(await nemo.getByLabel('New total stock for NEMO CHAIR – Grey').inputValue(),'10','suggests exactly what is needed: 8 in stock + 2 short');
 assert.equal(await box.locator('li',{hasText:'WARREN'}).getByLabel(/New total stock/).inputValue(),'6');
 assert.match(await box.locator('li',{hasText:'Meeting kit'}).innerText(),/Built from parts/,'a bundle points to its parts');
 assert.equal(await box.locator('li',{hasText:'Enough chair'}).count(),0);
 if(process.env.SHOTS)await box.screenshot({path:path.join(process.env.SHOTS,'stock-shortages.png')});
 // Update only the NEMO chair, with a bigger number than suggested.
 await nemo.getByLabel('New total stock for NEMO CHAIR – Grey').fill('12');
 await nemo.getByRole('button',{name:'Update stock'}).click();
 await page.locator('.stock-shortages li',{hasText:'NEMO CHAIR'}).waitFor({state:'detached'});
 assert.deepEqual(puts,[{id:'p1',body:{stock:12}}],'only that product was changed, with only the stock field');
 assert.equal(await box.locator('li').count(),2,'the other short products are still listed');
 // Update the last editable one: the warning for it goes away.
 await box.locator('li',{hasText:'WARREN'}).getByRole('button',{name:'Update stock'}).click();await page.locator('.stock-shortages li',{hasText:'WARREN'}).waitFor({state:'detached'});
 assert.deepEqual(puts.map(x=>[x.id,x.body.stock]),[['p1',12],['p2',6]]);
 // The old failed-send bar stays; its button waits until nothing is short. The bundle is fixed in the catalogue.
 const bar=page.locator('.notice',{hasText:'Insufficient availability for NEMO CHAIR'}).last(),again=bar.getByRole('button',{name:'Try sending again'});
 await again.waitFor();assert.equal(await again.isDisabled(),true,'disabled while the kit is still short');
 products=products.map(x=>x.id==='p3'?{...x,stock:5}:x);await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 // Refresh the page data the way the app does after any change.
 await page.reload();const bar2=page.locator('.notice',{hasText:'Insufficient availability for NEMO CHAIR'}).last(),again2=bar2.getByRole('button',{name:'Try sending again'});await again2.waitFor();
 assert.equal(await page.locator('.stock-shortages').count(),0,'no shortage left');assert.equal(await again2.isDisabled(),false,'enabled once nothing is short');
 // If the server wants the PDF reviewed again, the review dialog opens instead of an error.
 queueMode='review';await again2.click();await page.getByRole('dialog',{name:'Review and approve quotation'}).waitFor();await page.getByRole('button',{name:'Cancel'}).click();
 // Still failing: the answer says so.
 queueMode='fail';await again2.click();await page.getByText('Insufficient availability for NEMO CHAIR – Grey. Update stock.').first().waitFor();
 // Success: no regenerate needed.
 queueMode='sent';await again2.click();await page.getByText('Approved and sent to the customer.').waitFor();
 assert.deepEqual(queueCalls.map(c=>c.quote_id),['q1','q1','q1'],'it re-queues the same approved quotation; nothing was regenerated');
 console.log('PASS: short products can be restocked one by one from the quotation warning, bundles point to their parts.');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
