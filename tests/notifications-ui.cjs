// Browser test with a mocked API: agent cards show who is working (black), who is next
// (yellow, waiting) and where work is stuck (red sign); stuck RFQs pop up one by one.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist'),user={id:'u1',name:'Sales Owner',email:'owner@example.test',role:'administrator',platform_role:'tenant'};
const bootstrap={user,workspace:{id:'ws',name:'Workspace',onboarded:true},settings:{automation:true,currency:'AED'},rfqs:[],products:[],customers:[],team:[user],jobs:[{id:'a1',status:'running'}],mailboxes:[],employees:[],employee_runs:[],integrations:{},requirements:[]};
const ago=new Date(Date.now()-3600e3).toISOString(),soon=new Date(Date.now()+9*60e3).toISOString();
const emp=(id,name,title,stage,status,task)=>({id,name,title,stage,status,task,kind:'chat',color:'blue',queued_count:0,completed_today:2,completed_week:5,success_rate:null,typical_ms:null,rfq_id:null});
const stuck=(id,number,stage,explain)=>({job_id:id,rfq_id:'r'+id,number,customer:'Athar Ahmad',subject:'Office chairs',job_status:'needs_attention',stage,attention:{issues:[explain.technical]},explain,retries:0,updated_at:ago,steps:[]});
const help=(msg)=>({kind:'needs_you',title:'ShivAi needs your help',message:msg,next:'Open the RFQ and fix the problem. Then press “Try again”.',retry_at:null,auto_retries:0,technical:msg});
const operations={metrics:{running:1,queued:0,completed_today:7,completed_week:20,average_ms:0},recent:[],triage:{received_today:10,requirements_today:10,filtered_today:0,awaiting_pickup:0},monitor:{employee:{name:'Vera'},checks_today:0,retries_today:0,escalated_today:3,max_attempts:3},
  employees:[emp('e1','Maya','RFQ Intake Specialist','intake','working','Extract the requested items · RFQ-2612-1070'),emp('e2','Arjun','Product & Matching Specialist','matching','available','Ready for the next RFQ'),emp('e3','Nora','Quotation Specialist','quotation','available','Ready for the next RFQ'),emp('e4','Vera','Workflow Monitor','monitor','working','Watching 1 workflow')],
  active:[{job_id:'a1',rfq_id:'ra1',number:'RFQ-2612-1070',customer:'Acme',subject:'Desks',status:'running',stage:'extraction',stage_label:'Extract the requested items',employee:'Maya',steps:[],progress:35,remaining_ms:120000,stage_started_at:new Date(Date.now()-14000).toISOString()}],
  feed:[{id:'f1',at:new Date(Date.now()-3000).toISOString(),type:'stage_started',rfq_id:'ra1',rfq_number:'RFQ-2612-1070',text:'Maya started to extract the requested items'},{id:'f2',at:new Date(Date.now()-90000).toISOString(),type:'completed',rfq_id:'ra2',rfq_number:'RFQ-2612-1069',text:'Workflow finished. Ready for your review'}],
  attention:[
    stuck('s1','RFQ-2612-1061','matching',{...help('2 of 4 items have no matching product in your catalogue.'),why:'The items may be missing from your catalogue, or named very differently.',steps:['Press “Fix it myself” to open the RFQ.','For each item, press “Match manually” and pick the right product.','Press “Confirm all items”.']}),
    stuck('s2','RFQ-2612-1062','pricing',help('One product has no price.')),
    // An older backend sent a raw technical error as if the person had to fix it.
    stuck('s4','RFQ-2612-1064','stock',{kind:'needs_you',title:'ShivAi needs your help',message:"API endpoint '/api/v1/appointment-crm/sales-agent/jobs/s4/start' not found",next:'Press “Retry”.',technical:"API endpoint '/api/v1/appointment-crm/sales-agent/jobs/s4/start' not found"}),
    stuck('s3','RFQ-2612-1063','intake',{kind:'system',title:'Small connection problem on our side',message:'ShivAi lost connection. This is not your mistake. Nothing is lost.',next:'',retry_at:soon,auto_retries:0,technical:'CRM request failed'}),
  ]};
const types={'.css':'text/css','.js':'application/javascript','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{const name=req.url.startsWith('/assets/')?req.url:'index.html',file=path.join(root,name);res.setHeader('Content-Type',types[path.extname(file)]||'text/html');try{res.end(fs.readFileSync(file))}catch{res.statusCode=404;res.end()}});

// Bell, tab counters and success colours: finished AI work shows up in the bell, tabs count what waits.
const rfq=(id,number,status,extra={})=>({id,number,customer:'Acme Furniture',customer_id:'c1',customer_email:'',contact:'',subject:'Chairs',status,owner:'',owner_id:'u1',received_at:ago,delivery_date:'',body:'',line_count:2,pending_lines:0,quote_totals:null,quote_status:'',quote_id:'',quote_version:0,...extra});
bootstrap.rfqs=[rfq('r1','RFQ-2612-1001','awaiting_approval'),rfq('r2','RFQ-2612-1002','ready_to_send'),rfq('r3','RFQ-2612-1003','ready_to_send',{send_queue_status:'queued'}),rfq('r4','RFQ-2612-1004','new')];
bootstrap.mailboxes=[{id:'m1',email:'sales@example.test',unread:3}];
bootstrap.features={quotation_send_queue:true};
bootstrap.jobs=[{id:'j1',rfq_id:'r1',status:'completed',completed_at:new Date(Date.now()-600e3).toISOString()},{id:'a1',rfq_id:'r4',status:'running'}];
operations.attention=[];
const shots=process.env.SHOTS;
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{const page=await browser.newPage({viewport:{width:1440,height:1000}});let version=1;
  await page.addInitScript(()=>{localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test',email:'owner@example.test'}))});
  await page.route('**/api/v1/sales/**',async route=>{const p=new URL(route.request().url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PATCH,DELETE,OPTIONS'};
   if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});let data={...bootstrap,version};
   if(p.endsWith('/operations'))data=operations;else if(p.endsWith('/activity'))data=[];else if(p.endsWith('/changes'))data={changed:true,version};else if(p.endsWith('/assistant/history'))data=[];else if(p.endsWith('/inbox/refresh'))data={added:0};
   return route.fulfill({headers,json:{data}})});
  await page.goto(`http://127.0.0.1:${server.address().port}/#/today`);
  const nav=page.getByRole('navigation',{name:'Quick navigation'});await nav.waitFor();
  const count=async name=>(await nav.getByRole('button',{name:new RegExp('^'+name)}).locator('.tab-count').allInnerTexts())[0]||'';
  assert.equal(await count('Inbox'),'3','unread emails');assert.equal(await count('Quotations'),'2','ready to send');assert.equal(await count('Approvals'),'1');
  assert.equal(await count('Send queue'),'1','scheduled');assert.equal(await count('AI employees'),'1','working now');
  // The bell counts what needs you plus finished work not seen yet.
  const bell=page.getByRole('button',{name:'Notifications'});assert.equal(await bell.locator('.notification-count').innerText(),'2');
  await bell.click();const menu=page.locator('.notification-menu');await menu.waitFor();
  assert.match(await menu.innerText(),/Finished by your AI team/);assert.match(await menu.locator('.notification-done.unread').innerText(),/Quotation ready · RFQ-2612-1001[\s\S]*New/);
  if(shots)await page.screenshot({path:path.join(shots,'bell.png'),clip:{x:880,y:0,width:560,height:520}});
  await bell.click();await page.waitForTimeout(200);assert.equal(await bell.locator('.notification-count').innerText(),'1','finished work is read once seen');
  // Finished work in the live feed is green.
  const done=page.locator('.live-feed-item.completed').first();await done.waitFor();
  assert.equal(await done.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(236, 253, 243)');assert.equal(await done.locator('.live-feed-icon').count(),1);
  // A workflow finishing while the page is open: green toast and a new item in the bell.
  bootstrap.jobs=[...bootstrap.jobs,{id:'j2',rfq_id:'r2',status:'completed',completed_at:new Date().toISOString()}];version=2;
  const toast=page.locator('.toast');await toast.waitFor({timeout:25000});assert.match(await toast.innerText(),/RFQ-2612-1002/);
  assert.equal(await toast.evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(6, 118, 71)');
  assert.equal(await bell.locator('.notification-count').innerText(),'2');
  console.log('PASS: tab counters, bell with finished AI work and read state, green success feed and toast.');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
