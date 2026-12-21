// Confirm all items: out-of-stock popup before the normal confirm step.
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist');
// "Confirm all items" first checks stock: a popup lists what is out of stock, lets you restock it or go on without stock.
const user={id:'owner',name:'Owner',email:'owner@example.test',role:'administrator'};
let products,reviewed;
const reset=()=>{products=[{id:'p1',sku:'NEMO-GREY',name:'NEMO CHAIR – Grey',price:50000,stock:8,kind:'chair',color:'grey',bom:null},{id:'p2',sku:'WARREN-SG2',name:'WARREN – Barstool SG2 Leather',price:90000,stock:0,kind:'chair',color:'',bom:null},{id:'p4',sku:'OKAY',name:'Enough chair',price:100,stock:50,kind:'chair',color:'',bom:null}];reviewed=0};
reset();
const base=()=>({review:reviewed?'approved':'pending',omitted:false,specs:{},source:{file:'',excerpt:''},match:{by:'person'},differences:[],candidates:[],unit:'pcs',score:null,discount:0,price_override:null,price:50000});
const stock=id=>products.find(p=>p.id===id).stock;
const lineOf=(id,name,pid,quantity)=>({...base(),id,description:name,product_id:pid,product_name:name,sku:pid,quantity,availability:{available:stock(pid)}});
const lines=()=>[lineOf('l1','NEMO CHAIR – Grey','p1',10),lineOf('l2','WARREN – Barstool SG2 Leather','p2',6),lineOf('l4','Enough chair','p4',5)];
const rfq=()=>({id:'r1',number:'RFQ-1',subject:'Stock test',status:'needs_review',customer:'Buyer',contact:'Buyer',customer_email:'buyer@example.test',owner:'Owner',received_at:new Date().toISOString(),lines:lines(),quote:null,attachments:[],comments:[],history:[],jobs:[],job_events:[],body:'Please quote'});
const bootstrap=()=>({user,workspace:{id:'w1',name:'Workspace',onboarded:true},version:1,features:{rfq_review_checkpoint:true},settings:{company:'Company',automation:true},products,rfqs:[],customers:[],team:[user],jobs:[],employees:[],employee_runs:[],mailboxes:[],integrations:{},requirements:[]});
const server=http.createServer((req,res)=>{const f=path.join(root,req.url.startsWith('/assets/')?req.url:'index.html');res.setHeader('Content-Type',f.endsWith('.css')?'text/css':f.endsWith('.js')?'application/javascript':'text/html');try{res.end(fs.readFileSync(f))}catch{res.statusCode=404;res.end()}});
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const page=await browser.newPage({viewport:{width:1440,height:1100}}),puts=[];
 await page.addInitScript(()=>localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test'})));
 await page.route('**/api/v1/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  const m=p.match(/\/catalogue\/products\/(p\d)$/);if(m&&req.method()==='PUT'){const body=JSON.parse(req.postData());puts.push({id:m[1],body});products=products.map(x=>x.id===m[1]?{...x,...body}:x);return route.fulfill({headers,json:{data:{id:m[1],changed:['stock']}}})}
  if(p.endsWith('/rfqs/r1/review-all')&&req.method()==='POST'){reviewed++;return route.fulfill({headers,json:{data:{ok:true}}})}
  return route.fulfill({headers,json:{data:p.endsWith('/rfqs/r1')?rfq():p.endsWith('/changes')?{version:1,changed:false}:p.includes('/discussion')?[]:bootstrap()}})});
 const url=`http://127.0.0.1:${server.address().port}/#/rfqs/r1`;
 // 1. Out-of-stock items: the popup comes before the normal confirm step.
 await page.goto(url);const confirmAll=page.locator('.requirements-footer').getByRole('button',{name:/Confirm all 3 items/});await confirmAll.click();
 const dialog=page.getByRole('dialog',{name:'Some products are out of stock'});await dialog.waitFor();
 assert.equal(await dialog.locator('.stock-shortages li').count(),2,'only the two short products are listed');
 assert.equal(await dialog.getByRole('button',{name:'Continue',exact:true}).isDisabled(),true,'cannot "continue" while something is short');
 assert.equal(await dialog.getByRole('button',{name:'Continue without stock'}).isDisabled(),false);
 if(process.env.SHOTS)await dialog.screenshot({path:path.join(process.env.SHOTS,'stock-check-dialog.png')});
 assert.equal(await page.getByRole('dialog',{name:/Yes, confirm all|Confirm review/}).count(),0,'the normal confirm step has not started yet');
 // 2. Restock inside the popup; when nothing is short, Continue works and the normal confirm step follows.
 await dialog.locator('li',{hasText:'NEMO'}).getByRole('button',{name:'Update stock'}).click();await dialog.locator('li',{hasText:'NEMO'}).waitFor({state:'detached'});
 await dialog.locator('li',{hasText:'WARREN'}).getByRole('button',{name:'Update stock'}).click();
 await page.getByRole('dialog',{name:'Stock is fine now'}).waitFor();
 assert.deepEqual(puts.map(x=>[x.id,x.body.stock]),[['p1',10],['p2',6]]);
 await page.getByRole('dialog').getByRole('button',{name:'Continue',exact:true}).click();
 const confirmDialog=page.getByRole('dialog').filter({hasText:'checked all 3 items'});await confirmDialog.waitFor();
 await confirmDialog.getByRole('button',{name:'Yes, confirm all items'}).click();await page.waitForFunction(()=>!document.querySelector('[role=dialog]'));
 assert.equal(reviewed,1,'the lines were confirmed after restocking');
 // 3. Go on without stock: the confirm step follows and the lines are confirmed; the quotation page deals with the stock later.
 reset();await page.reload();await page.locator('.requirements-footer').getByRole('button',{name:/Confirm all 3 items/}).click();
 const again=page.getByRole('dialog',{name:'Some products are out of stock'});await again.waitFor();
 await again.getByRole('button',{name:'Continue without stock'}).click();
 const second=page.getByRole('dialog').filter({hasText:'checked all 3 items'});await second.waitFor();await second.getByRole('button',{name:'Yes, confirm all items'}).click();
 await page.waitForFunction(()=>!document.querySelector('[role=dialog]'));assert.equal(reviewed,1,'confirmed once more without any stock update');assert.equal(puts.length,2,'no stock was changed');
 // 4. Nothing short: no popup at all.
 products=products.map(x=>({...x,stock:100}));reviewed=0;await page.reload();await page.locator('.requirements-footer').getByRole('button',{name:/Confirm all 3 items/}).click();
 await page.getByRole('dialog').filter({hasText:'checked all 3 items'}).waitFor();assert.equal(await page.getByRole('dialog',{name:'Some products are out of stock'}).count(),0);
 console.log('PASS: Confirm all items shows an out-of-stock popup: restock there, continue, or go on without stock.');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
