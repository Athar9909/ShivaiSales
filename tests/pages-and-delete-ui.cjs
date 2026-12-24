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

// Lists in pages of 12, received and preparation times, and deleting emails from the ShivAi inbox.
const day=Date.parse('2026-12-23T09:00:00.000Z');
bootstrap.rfqs=Array.from({length:30},(_,i)=>({id:'r'+i,number:'RFQ-2612-'+(1100+i),customer:'Customer '+i,customer_id:'c',customer_email:'',contact:'',subject:i===3?'Office chairs':'Desks',status:'needs_review',owner:'Owner',owner_id:'u1',received_at:new Date(day-i*3600e3).toISOString(),delivery_date:'',body:'',line_count:2,pending_lines:0,quote_totals:null,quote_status:null,quote_id:null,quote_version:null,
  workflow_status:i===0?'running':'awaiting_review',preparation_ms:i===0?30000:80000,prepared_at:i===0?null:new Date(day-i*3600e3+95000).toISOString()}));
bootstrap.mailboxes=[{id:'m1',name:'Sales',email:'sales@example.test',provider:'Gmail',unread:0,owner_id:'u1'}];
let emails=Array.from({length:15},(_,i)=>({id:'e'+i,mailbox_id:'m1',mailbox:'Sales',mailbox_email:'sales@example.test',sender:'Sender '+i,sender_email:'s'+i+'@example.test',subject:'Email '+i,body:'Hello',received_at:new Date(day-i*60e3).toISOString(),is_read:true,direction:'received',classification:'Other',triage:'other',attachments:[]}));
const calls=[];
const shots=process.env.SHOTS;
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{const page=await browser.newPage({viewport:{width:1440,height:1000}});
  await page.addInitScript(()=>{localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test',email:'owner@example.test'}))});
  await page.route('**/api/v1/sales/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PATCH,DELETE,OPTIONS'};
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});let data=bootstrap;
   if(p.endsWith('/operations'))data=operations;else if(p.endsWith('/activity'))data=[];else if(p.endsWith('/changes'))data={changed:false};else if(p.endsWith('/assistant/history'))data=[];else if(p.endsWith('/inbox/refresh'))data={added:0};
   else if(p.endsWith('/inbox/emails/delete')){const ids=req.postDataJSON().ids;calls.push(['delete',ids]);emails=emails.filter(e=>!ids.includes(e.id));data={ok:true,deleted:ids.length}}
   else if(p.endsWith('/inbox/emails/restore')){calls.push(['restore',req.postDataJSON().ids]);data={ok:true}}
   else if(p.endsWith('/inbox/emails'))data=emails;else if(/\/read$/.test(p))data={ok:true};
   return route.fulfill({headers,json:{data}})});
  const base=`http://127.0.0.1:${server.address().port}/`;
  await page.goto(base+'#/rfqs');const rows=page.locator('.data-table tbody tr');await rows.first().waitFor();
  assert.equal(await rows.count(),12,'12 a page');assert.match(await page.locator('.pager').innerText(),/Showing 1–12 of 30 enquiries/);
  // Received date and time; preparation time and when it was ready.
  const first=rows.first();assert.match(await first.innerText(),/Preparing…\s*30s so far/);
  const second=rows.nth(1);assert.match(await second.innerText(),/1m 20s\s*Ready \d\d:\d\d/);assert.match(await second.innerText(),/23 Dec\s*\d\d:\d\d/);
  if(shots)await page.locator('.list-card').screenshot({path:path.join(shots,'rfq-pages.png')});
  await page.getByRole('button',{name:'Next page'}).click();assert.match(await page.locator('.pager').innerText(),/Showing 13–24 of 30/);assert.match(await rows.first().innerText(),/RFQ-2612-1112/);
  await page.getByRole('button',{name:'Page 3'}).click();assert.equal(await rows.count(),6);
  // A search starts again at page 1.
  await page.getByPlaceholder('Search customer, subject or RFQ...').fill('chairs');await page.waitForTimeout(200);assert.equal(await rows.count(),1);assert.match(await page.locator('.pager').innerText(),/Showing 1–1 of 1/);
  // Inbox: pages, delete one, undo, delete several.
  await page.goto(base+'#/inbox?tab=received');const list=page.locator('.email-row');await list.first().waitFor();
  assert.equal(await list.count(),12);assert.match(await page.locator('.inbox-messages .pager').innerText(),/Showing 1–12 of 15 emails/);
  await list.nth(2).click();await page.getByRole('button',{name:'Delete email'}).click();
  await page.locator('.inbox-undo').waitFor();assert.deepEqual(calls[0],['delete',['e2']]);assert.equal(await page.getByText('Email 2',{exact:true}).count(),0,'gone from the list');
  assert.match(await page.locator('.inbox-undo').innerText(),/stays in your mailbox/);
  if(shots)await page.locator('.inbox-card').screenshot({path:path.join(shots,'inbox-delete.png')});
  await page.locator('.inbox-undo').getByRole('button',{name:'Undo'}).click();await page.waitForTimeout(300);assert.deepEqual(calls[1],['restore',['e2']]);
  await page.getByRole('checkbox',{name:/Email 4/}).check();await page.getByRole('checkbox',{name:/Email 5/}).check();
  assert.match(await page.locator('.inbox-bulk').innerText(),/2 selected/);await page.locator('.inbox-bulk').getByRole('button',{name:/Delete 2/}).click();
  await page.waitForTimeout(300);assert.deepEqual(calls[2],['delete',['e4','e5']]);
  console.log('PASS: lists show 12 a page with received and preparation times; emails are deleted from the ShivAi inbox one or several at a time, with Undo.');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
