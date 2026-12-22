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

operations.active.push(
 {job_id:'q1',rfq_id:'rq1',number:'RFQ-2612-1081',customer:'Northwind',subject:'Desks',status:'queued',stage:'intake',stage_label:'Read the enquiry',employee:'Maya',steps:[],progress:0,queue_position:1},
 {job_id:'q2',rfq_id:'rq2',number:'RFQ-2612-1082',customer:'Bright Academy',subject:'Stools',status:'dispatching',stage:'intake',stage_label:'Read the enquiry',employee:'Maya',steps:[],progress:0,queue_position:2},
 {job_id:'p1',rfq_id:'rp1',number:'RFQ-2612-1083',customer:'Skyline',subject:'Chairs',status:'paused',stage:'matching',stage_label:'Match the items',employee:'Arjun',steps:[],progress:40,paused_reason:'Paused by Alex Morgan'});
const types={'.css':'text/css','.js':'application/javascript','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{const name=req.url.startsWith('/assets/')?req.url:'index.html',file=path.join(root,name);res.setHeader('Content-Type',types[path.extname(file)]||'text/html');try{res.end(fs.readFileSync(file))}catch{res.statusCode=404;res.end()}});
const shots=process.env.SHOTS;
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{const page=await browser.newPage({viewport:{width:1440,height:1000}}),calls=[];
  await page.addInitScript(()=>{localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test',email:'owner@example.test'}))});
  await page.route('**/api/v1/sales/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});let data=bootstrap;
   if(p.endsWith('/operations'))data=operations;else if(p.endsWith('/activity'))data=[];else if(p.endsWith('/changes'))data={changed:false};else if(p.endsWith('/assistant/history'))data=[];
   else if(p.endsWith('/assistant/chat')){calls.push(req.postDataJSON().message);data={answer:'I looked at it.',steps:[],files:[],action:null}}
   else if(p.endsWith('/workflows/pause')){calls.push({pause:req.postDataJSON().job_ids});data={ok:true,paused:req.postDataJSON().job_ids.length,job_ids:req.postDataJSON().job_ids,skipped:0}}
   else if(p.endsWith('/retry')){calls.push(p);data={ok:true,status:'running',message:'The workflow is running again.'}}
   return route.fulfill({headers,json:{data}})});

  await page.goto(`http://127.0.0.1:${server.address().port}/#/today`);
  await page.locator('.reference-stage-wrap').first().waitFor();
  // The Pause button sits in the header and counts what can be paused (1 running + 2 waiting).
  const button=page.locator('.pause-work-button');await button.waitFor();
  // The stuck-RFQ pop-ups open by themselves on the dashboard; close them first.
  for(let i=0;i<5&&await page.locator('.modal-backdrop').count();i++){await page.getByRole('button',{name:'Close dialog'}).first().click();await page.waitForTimeout(250)}assert.equal((await button.innerText()).replace(/\s+/g,' ').trim(),'Pause 3');
  await button.click();const dialog=page.getByRole('dialog');await dialog.waitFor();
  const text=await dialog.innerText();
  assert.match(text,/Working now\s*1/);assert.match(text,/Coming up next\s*2/);assert.match(text,/Already paused\s*1/);
  assert.match(text,/RFQ-2612-1070/);assert.match(text,/number 1 in line/);assert.match(text,/Paused by Alex Morgan/);
  // Nothing is chosen yet, so nothing can be paused.
  const go=dialog.getByRole('button',{name:/^Pause selected/});assert.equal(await go.isDisabled(),true);
  // Choose two of the three; the button counts them.
  await dialog.getByLabel('Pause RFQ-2612-1070').check();await dialog.getByLabel('Pause RFQ-2612-1082').check();
  assert.match(await go.innerText(),/Pause selected \(2\)/);
  // "Select everything" chooses all that can be paused and can be undone.
  await dialog.getByLabel(/Select everything/).check();assert.match(await go.innerText(),/\(3\)/);await dialog.getByLabel(/Select everything/).uncheck();assert.equal(await go.isDisabled(),true);
  await dialog.getByLabel('Pause RFQ-2612-1070').check();await dialog.getByLabel('Pause RFQ-2612-1082').check();
  // Resuming a paused one works from the same window.
  await dialog.getByRole('button',{name:'Resume RFQ-2612-1083'}).click();await page.waitForFunction(()=>true);
  await page.waitForTimeout(200);assert.ok(calls.some(c=>typeof c==='string'&&c.endsWith('/workflows/p1/retry')),'resume calls the retry route');
  // Pausing sends exactly the chosen ones.
  await go.click();await dialog.waitFor({state:'detached'});
  assert.deepEqual(calls.find(c=>c&&c.pause).pause.sort(),['a1','q2']);
  assert.match(await page.locator('.toast').first().innerText(),/Paused 2 RFQs/);
  // Nothing chosen outside the window can be paused by accident: the sidebar card is gone too.
  assert.equal(await page.locator('.automation-status').count(),0,'the "Automation is active" card is removed from the menu');
  console.log('PASS: Pause work lists what is running and coming up, pauses only the chosen RFQs, and resumes paused ones.');
 }finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
