// A discount on the whole quotation from the charges popup.
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist');
// A discount on the whole quotation, from the "Charges & validity" popup.
const user={id:'owner',name:'Owner',email:'owner@example.test',role:'administrator'};
const products=[{id:'p1',sku:'CH',name:'Chair',price:100000,stock:50,kind:'chair',color:'',bom:null}];
const base={review:'approved',omitted:false,specs:{},source:{file:'',excerpt:''},match:{by:'person'},differences:[],candidates:[],unit:'pcs',score:null,discount:0,price_override:null,price:100000,product_id:'p1',product_name:'Chair',sku:'CH',quantity:2,availability:{available:50}};
let totals={subtotal:200000,discount:0,delivery:0,installation:0,net:200000,vat:10000,vat_bps:500,total:210000};
const quote=()=>({id:'q1',rfq_id:'r1',number:'QT-1',version:1,status:'draft',lines:[{...base,id:'l1',description:'Chair',total:200000}],totals,digest:'d',valid_until:'2027-01-01',created_at:new Date().toISOString(),approvals:[]});
const rfq=()=>({id:'r1',number:'RFQ-1',subject:'Discount test',status:'needs_review',customer:'Buyer',contact:'Buyer',customer_email:'buyer@example.test',owner:'Owner',received_at:new Date().toISOString(),lines:[{...base,id:'l1',description:'Chair'}],quote:quote(),attachments:[],comments:[],history:[],jobs:[],job_events:[],body:'Please quote'});
const bootstrap=()=>({user,workspace:{id:'w1',name:'Workspace',onboarded:true},version:1,features:{rfq_review_checkpoint:true},settings:{company:'Company',automation:true,currency:'AED'},products,rfqs:[],customers:[],team:[user],jobs:[],employees:[],employee_runs:[],mailboxes:[],integrations:{},requirements:[]});
const server=http.createServer((req,res)=>{const f=path.join(root,req.url.startsWith('/assets/')?req.url:'index.html');res.setHeader('Content-Type',f.endsWith('.css')?'text/css':f.endsWith('.js')?'application/javascript':'text/html');try{res.end(fs.readFileSync(f))}catch{res.statusCode=404;res.end()}});
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const page=await browser.newPage({viewport:{width:1440,height:1100}}),drafts=[];
 await page.addInitScript(()=>localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test'})));
 await page.route('**/api/v1/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(p.endsWith('/rfqs/r1/draft')&&req.method()==='POST'){const body=JSON.parse(req.postData());drafts.push(body);
   const after=200000;const off=body.discount_value>0?(body.discount_type==='percent'?Math.round(after*body.discount_value/10000):Math.min(after,body.discount_value)):0;const net=after-off+body.delivery+body.installation,vat=Math.round(net*0.05);
   totals={subtotal:200000,discount:0,...(off?{order_discount:off,order_discount_type:body.discount_type,order_discount_value:body.discount_value}:{}),delivery:body.delivery,installation:body.installation,net,vat,vat_bps:500,total:net+vat};return route.fulfill({headers,json:{data:quote()}})}
  return route.fulfill({headers,json:{data:p.endsWith('/rfqs/r1')?rfq():p.endsWith('/changes')?{version:1,changed:false}:p.includes('/discussion')?[]:bootstrap()}})});
 await page.goto(`http://127.0.0.1:${server.address().port}/#/rfqs/r1?tab=quotation`);
 await page.getByRole('button',{name:'Charges & validity'}).click();
 const dialog=page.getByRole('dialog',{name:'Quotation charges & validity'});await dialog.waitFor();
 // Percent: 10% of 2,000.00 is 200.00; the popup says so.
 assert.match(await dialog.innerText(),/Discount on the whole quotation/);
 await dialog.getByLabel('Discount type').selectOption('percent');await dialog.getByPlaceholder('No discount').fill('10');
 assert.match(await dialog.innerText(),/Takes .*200\.00.* off the .*2,000\.00/,'a live preview of what it takes off');
 if(process.env.SHOTS)await dialog.screenshot({path:path.join(process.env.SHOTS,'whole-discount.png')});
 await dialog.getByRole('button',{name:'Save changes'}).click();await page.waitForFunction(()=>!document.querySelector('[role=dialog]'));
 assert.deepEqual({t:drafts[0].discount_type,v:drafts[0].discount_value},{t:'percent',v:1000},'10% is sent as 1000 basis points');
 // The totals show a "Quotation discount (10%)" row.
 await page.locator('.quote-totals').waitFor();const totalsText=await page.locator('.quote-totals').innerText();assert.match(totalsText,/Quotation discount \(10%\)/);assert.match(totalsText,/200\.00/);
 // Reopening shows the saved value; switch to a fixed amount.
 await page.getByRole('button',{name:'Charges & validity'}).click();const again=page.getByRole('dialog',{name:'Quotation charges & validity'});await again.waitFor();
 assert.equal(await again.getByPlaceholder('No discount').inputValue(),'10');assert.equal(await again.getByLabel('Discount type').inputValue(),'percent');
 await again.getByLabel('Discount type').selectOption('amount');assert.equal(await again.getByPlaceholder('No discount').inputValue(),'','changing the type clears the number');
 await again.getByPlaceholder('No discount').fill('150');await again.getByRole('button',{name:'Save changes'}).click();await page.waitForFunction(()=>!document.querySelector('[role=dialog]'));
 assert.deepEqual({t:drafts[1].discount_type,v:drafts[1].discount_value},{t:'amount',v:15000},'150.00 is sent in minor units');
 await page.waitForFunction(()=>/Quotation discount\s*-?.*150\.00/.test(document.querySelector('.quote-totals')?.innerText||'')&&!/\(10%\)/.test(document.querySelector('.quote-totals')?.innerText||''),null,{timeout:10000});
 // Removing it.
 await page.getByRole('button',{name:'Charges & validity'}).click();const third=page.getByRole('dialog',{name:'Quotation charges & validity'});await third.getByPlaceholder('No discount').fill('');await third.getByRole('button',{name:'Save changes'}).click();await page.waitForFunction(()=>!document.querySelector('[role=dialog]'));
 assert.equal(drafts[2].discount_value,0);await page.waitForFunction(()=>!/Quotation discount/.test(document.querySelector('.quote-totals')?.innerText||''),null,{timeout:10000});
 console.log('PASS: a discount on the whole quotation (percent or amount) can be set, previewed, changed and removed.');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
