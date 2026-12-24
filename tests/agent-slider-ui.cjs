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

// Slider: one card per employee in pages. The slider follows whoever is working on another page,
// then comes back to page 1 a few seconds after that work ends.
operations.employees=[emp('e1','Maya','RFQ Intake Specialist','intake','available','Ready for the next RFQ'),emp('e2','Arjun','Product & Matching Specialist','matching','available','Ready for the next RFQ'),emp('e5','Ishaan','Stock & BOM Analyst','stock','available','Ready for the next RFQ'),emp('e3','Nora','Quotation Specialist','quotation','available','Ready for the next RFQ'),
  emp('e6','Zara','Customer Follow-up Specialist','followup','working','Drafting a reply · RFQ-2612-1070'),emp('e4','Vera','Workflow Monitor','monitor','working','Watching 1 workflow'),emp('e7','Ava','Voice Clarification Specialist','clarification','available','Ready for the next RFQ'),emp('e8','Rohan','Custom helper','custom','available','Ready for the next RFQ')];
const job=operations.active[0];operations.attention=[];operations.feed=[];operations.active=[];
const shots=process.env.SHOTS;
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{const page=await browser.newPage({viewport:{width:1440,height:1000}});
  await page.addInitScript(()=>{localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test',email:'owner@example.test'}))});
  await page.route('**/api/v1/sales/**',async route=>{const p=new URL(route.request().url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PATCH,DELETE,OPTIONS'};
   if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});let data=bootstrap;
   if(p.endsWith('/operations'))data=operations;else if(p.endsWith('/activity'))data=[];else if(p.endsWith('/changes'))data={changed:false};else if(p.endsWith('/assistant/history'))data=[];
   return route.fulfill({headers,json:{data}})});
  await page.goto(`http://127.0.0.1:${server.address().port}/#/today`);
  const slider=page.locator('.agent-slider');await slider.waitFor();
  const visibleNames=()=>page.locator('.agent-slider-page:not([aria-hidden="true"]) .reference-stage-person strong').allInnerTexts();
  const pages=page.locator('.agent-slider-page');assert.equal(await pages.count(),3,'9 cards, 4 per page');
  assert.equal(await page.locator('.agent-slider-page').first().locator('.reference-stage-wrap').count(),4);
  // Workflow order first, then your team, then the other employees.
  const order=await page.locator('.reference-stage-person strong').allInnerTexts();
  assert.deepEqual(order.map(t=>t.replace(' - Live now','')),['Maya','Arjun','Ishaan','Nora','Your sales team','Zara','Ava','Vera','Rohan']);
  assert.deepEqual(order.slice(0,5).map(t=>t.replace(' - Live now','')),['Maya','Arjun','Ishaan','Nora','Your sales team']);
  // Zara is working on page 2: the slider goes there by itself. Vera watching does not move it.
  await page.waitForFunction(()=>document.querySelector('.agent-slider-page:nth-child(2)')?.getAttribute('aria-hidden')==='false',null,{timeout:5000});
  const names=await visibleNames();assert.ok(names.some(n=>/Zara - Live now/.test(n)),'Zara is shown live: '+names);
  assert.match(await page.locator('.agent-slider-dots button').nth(1).getAttribute('class'),/active/);
  await page.waitForTimeout(700);if(shots)await page.locator('.reference-operations').screenshot({path:path.join(shots,'slider-zara.png')});
  // Zara finishes: a few seconds later the slider is back on page 1.
  operations.employees=operations.employees.map(e=>e.name==='Zara'?{...e,status:'available',task:'Ready for the next RFQ'}:e);
  await page.waitForFunction(()=>document.querySelector('.agent-slider-page:nth-child(1)')?.getAttribute('aria-hidden')==='false',null,{timeout:30000});
  assert.ok((await visibleNames()).includes('Maya'));
  // Work on page 1 and page 2 at the same time: the slider shows each page in turn.
  operations.active=[job];operations.employees=operations.employees.map(e=>e.name==='Zara'?{...e,status:'working',task:'Drafting a reply · RFQ-2612-1071'}:e);
  await page.reload();await slider.waitFor();
  await page.waitForFunction(()=>document.querySelector('.agent-slider-page:nth-child(2)')?.getAttribute('aria-hidden')==='false',null,{timeout:12000});
  await page.waitForFunction(()=>document.querySelector('.agent-slider-page:nth-child(1)')?.getAttribute('aria-hidden')==='false',null,{timeout:12000});
  operations.active=[];operations.employees=operations.employees.map(e=>['Zara','Vera'].includes(e.name)?{...e,status:'available',task:'Ready for the next RFQ'}:e);
  await page.reload();await slider.waitFor();await page.waitForTimeout(800);
  // The arrows and dots still work by hand, and a hidden page cannot be tabbed into.
  await page.getByRole('button',{name:'Next employees'}).click();await page.waitForTimeout(600);
  assert.ok((await visibleNames()).includes('Zara'));assert.equal(await page.locator('.agent-slider-page').first().getAttribute('inert'),'');
  await page.locator('.agent-slider-dots button').nth(2).click();await page.waitForTimeout(600);assert.deepEqual(await visibleNames(),['Rohan']);
  // Smaller screens: fewer cards side by side.
  await page.setViewportSize({width:900,height:1000});await page.waitForTimeout(400);
  const cols=await page.locator('.agent-slider-page').first().evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length);assert.ok(cols<=3,'cols at 900px: '+cols);
  await page.setViewportSize({width:390,height:900});await page.waitForTimeout(400);
  const one=await page.locator('.agent-slider-page').first().evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length);assert.equal(one,1);
  if(shots)await page.locator('.reference-operations').screenshot({path:path.join(shots,'slider-mobile.png')});
  console.log('PASS: every employee has a card; the slider follows the working employee and comes back to page 1.');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
