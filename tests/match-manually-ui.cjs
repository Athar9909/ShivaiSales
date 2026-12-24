// Line buttons: Match manually, plain names, and a clear Confirm all lines.
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist');

// Browser test of the line buttons: a line with no product shows a centred "Match manually" button,
// the footer says how many lines still need a product, and "Confirm all N lines" appears once all are matched.
const user={id:'owner',name:'Owner',email:'owner@example.test',role:'administrator'};
const product={id:'p1',sku:'TABLE',name:'Meeting table',price:5000,kind:'table',color:'white',stock:10};
const base={review:'pending',omitted:false,specs:{},source:{file:'',excerpt:''},match:null,differences:[],candidates:[],availability:{available:1000},discount:0,price_override:null,unit:'pcs',score:null};
const puts=[];let lines=[
 {...base,id:'l1',description:'white meeting tables (1800 x 900 mm)',quantity:5,product_id:null,price:0},
 {...base,id:'l3',description:'Round coffee table',quantity:2,product_id:null,price:0,candidates:[{id:'p1',name:'Meeting table',sku:'TABLE',color:'white',score:62,differences:['Requested round; catalogue shape is rectangular.'],availability:{available:1000}},{id:'p9',name:'Low score chair',sku:'CH',color:'black',score:36,differences:[],availability:{available:1}}]},
 {...base,id:'l2',description:'Black mesh task chair',quantity:45,product_id:'p1',product_name:'Meeting table',sku:'TABLE',price:5000,match:{by:'vertex',reason:'ok'},score:80},
];
const rfq=()=>({id:'r1',number:'RFQ-1',subject:'Test enquiry',status:'needs_review',customer:'Buyer',contact:'Buyer',customer_email:'buyer@example.test',owner:'Owner',received_at:new Date().toISOString(),lines,quote:null,attachments:[],comments:[],history:[],jobs:[],job_events:[],body:'Please quote'});
const bootstrap={user,workspace:{id:'w1',name:'Workspace',onboarded:true},version:1,features:{rfq_review_checkpoint:true},settings:{company:'Company',automation:true},products:[product],rfqs:[],customers:[],team:[user],jobs:[],employees:[],employee_runs:[],mailboxes:[],integrations:{},requirements:[]};
const server=http.createServer((req,res)=>{const f=path.join(root,req.url.startsWith('/assets/')?req.url:'index.html');res.setHeader('Content-Type',f.endsWith('.css')?'text/css':f.endsWith('.js')?'application/javascript':'text/html');try{res.end(fs.readFileSync(f))}catch{res.statusCode=404;res.end()}});
// Items on the RFQ page are closed until clicked: open them all before checking their details.
async function openItems(page){await page.locator('.requirement').first().waitFor();const all=page.getByRole('button',{name:'Expand all'});if(await all.count())await all.click();else{const one=page.locator('.requirement-chevron[aria-expanded="false"]').first();if(await one.count())await one.click()}await page.locator('.requirement-body').first().waitFor()}
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const page=await browser.newPage({viewport:{width:1440,height:1100}});
 await page.addInitScript(()=>localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test'})));
 await page.route('**/api/v1/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(p.match(/\/lines\/l[13]$/)&&req.method()==='PUT'){const body=JSON.parse(req.postData()),id=p.endsWith('l1')?'l1':'l3';puts.push({id,body});lines=lines.map(l=>l.id===id?{...l,...body,product_name:'Meeting table',sku:'TABLE',price:5000}:l);await new Promise(r=>setTimeout(r,1500));return route.fulfill({headers,json:{data:{ok:true}}})}
  return route.fulfill({headers,json:{data:p.endsWith('/rfqs/r1')?rfq():p.endsWith('/changes')?{version:1,changed:false}:p.includes('/discussion')?[]:bootstrap}})});
 await page.goto(`http://127.0.0.1:${server.address().port}/#/rfqs/r1`);await openItems(page);
 const first=page.locator('#line-l1');await first.waitFor();
 // The unmatched line: a centred call to action, plain button names.
 const box=first.locator('.no-match');await box.waitFor();assert.match(await box.innerText(),/No product matched yet/);
 const matchBtn=box.getByRole('button',{name:'Match manually'});const a=await box.boundingBox(),b=await box.locator('.no-match-actions').boundingBox();assert.ok(Math.abs((b.x+b.width/2)-(a.x+a.width/2))<6,'Match manually and Mark as not available are centred');assert.equal(await box.getByRole('button',{name:'Mark as not available'}).count(),1);
 assert.equal(await first.getByRole('button',{name:'Change details'}).count(),1);assert.equal(await page.getByText('Edit line').count(),0,'old wording is gone');
 assert.equal(await first.getByRole('button',{name:'Confirm this item'}).isDisabled(),true,'cannot confirm a line with no product');
 // The footer says what is missing and offers the next step instead of a button that fails.
 const footer=page.locator('.requirements-footer');assert.match(await footer.innerText(),/2 items need a product/);const confirmAll=footer.getByRole('button',{name:/Confirm all/});assert.equal(await confirmAll.isDisabled(),true,'Confirm all is shown but disabled');assert.match(await footer.locator('.confirm-all-reason').innerText(),/Choose a product for items 01 and 02, or mark them as not available/);
 if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'match-manually.png')});
 // A line with reasonable catalogue candidates shows them right there, one click to use; weak ones are left out.
 const closest=page.locator('#line-l3 .closest-products');await closest.waitFor();assert.equal(await closest.locator('.closest-product').count(),1,'only candidates scoring 50+ are shown');
 assert.match(await closest.innerText(),/Meeting table/);assert.match(await closest.innerText(),/Requested round/);assert.equal(await page.locator('#line-l1 .closest-products').count(),0,'no suggestions when there is nothing close');
 await closest.getByRole('button',{name:'Use this product'}).click();
 // While the product is being added the item says so, with a spinner, and nothing else can be clicked on it.
 const updating=page.locator('#line-l3 .line-updating');await updating.waitFor({timeout:1000});assert.match(await updating.innerText(),/Adding product…/);assert.equal(await updating.locator('.spin').count(),1);
 await page.locator('#line-l3 .closest-products').waitFor({state:'detached'});await updating.waitFor({state:'detached'});
 assert.deepEqual(puts.map(x=>[x.id,x.body.product_id,x.body.review]),[['l3','p1','pending']],'chosen but not yet confirmed');
 assert.match(await footer.innerText(),/1 item needs a product/);
 // Match manually opens the dialog on the product choice.
 await matchBtn.click();const dialog=page.getByRole('dialog',{name:'Match a product to this item'});await dialog.waitFor();assert.match(await dialog.innerText(),/Step 1\. Pick the catalogue product/);
 await dialog.getByLabel('Catalogue match').selectOption('p1');await dialog.getByRole('button',{name:'Add product'}).click();
 const status=dialog.locator('.adding-product-status');await status.waitFor({timeout:1000});assert.match(await status.innerText(),/Adding product…/);assert.equal(await dialog.getByRole('button',{name:'Adding product…'}).isDisabled(),true);
 assert.match(await page.locator('#line-l1 .line-updating').innerText(),/Adding product…/);if(process.env.SHOTS)await page.screenshot({path:require('node:path').join(process.env.SHOTS,'adding-product.png')});
 await dialog.waitFor({state:'detached'});assert.equal(await page.locator('#line-l1 .line-updating').count(),0);
 // Everything matched: one clear button to confirm all lines.
 await footer.locator('.footer-warning').waitFor({state:'detached'});assert.equal(await footer.getByRole('button',{name:'Confirm all 3 items'}).isDisabled(),false,'enabled once every item has a product');assert.equal(await footer.locator('.confirm-all-reason').count(),0);
 await footer.getByRole('button',{name:'Confirm all 3 items'}).click();const confirm=page.getByRole('dialog');assert.match(await confirm.innerText(),/checked all 3 items/);assert.match(await confirm.innerText(),/Nothing is approved or sent/);
 await confirm.getByRole('button',{name:'Yes, confirm all items'}).waitFor();
 console.log('PASS: Match manually is centred on a line with no product, button names are plain, and Confirm all lines explains what is missing.');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
