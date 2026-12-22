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
const shots=process.env.SHOTS;
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{const page=await browser.newPage({viewport:{width:1440,height:1000}}),calls=[];
  await page.addInitScript(()=>{localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test',email:'owner@example.test'}))});
  await page.route('**/api/v1/sales/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});let data=bootstrap;
   if(p.endsWith('/operations'))data=operations;else if(p.endsWith('/activity'))data=[];else if(p.endsWith('/changes'))data={changed:false};else if(p.endsWith('/assistant/history'))data=[];
   else if(p.endsWith('/assistant/chat')){calls.push(req.postDataJSON().message);data={answer:'I looked at it.',steps:[],files:[],action:null}}
   else if(p.endsWith('/retry')){calls.push(p);data={ok:true,status:'running',message:'The workflow is running again.'}}
   return route.fulfill({headers,json:{data}})});
  await page.goto(`http://127.0.0.1:${server.address().port}/#/today`);
  const cards=page.locator('.reference-stage-wrap');await cards.first().waitFor();
  // Cards: Maya works (black), Arjun is next (waiting), stuck steps carry the red sign.
  assert.match(await cards.nth(0).locator('.reference-stage').getAttribute('class'),/working/);
  // Something is really happening: a live timer and progress on the working card, a live header and a feed.
  const progress=cards.nth(0).locator('.stage-progress');assert.match(await progress.innerText(),/Working for 0:1\d · about 2 min left/);
  const width=await progress.locator('.stage-progress-bar i').evaluate(e=>e.style.width);assert.equal(width,'35%');
  const before=await progress.innerText();await page.waitForTimeout(2100);assert.notEqual(await progress.innerText(),before,'the timer ticks');
  assert.match(await page.locator('.reference-live').innerText(),/Working on 1 RFQ/);assert.match(await page.locator('.reference-updated').innerText(),/Updated|Updating/);
  // The small "Updating…" / "Updated" label never stretches the header (a clashing class once made it 220px tall).
  const headerHeight=await page.locator('.reference-operations-title').evaluate(e=>e.getBoundingClientRect().height);assert.ok(headerHeight<90,'header stays compact: '+headerHeight);
  const feed=page.getByLabel('What the AI team just did');assert.match(await feed.innerText(),/Happening now/i);
  assert.match(await feed.locator('li').first().innerText(),/Maya started to extract the requested items\s*RFQ-2612-1070/);assert.match(await feed.locator('li').first().getAttribute('class'),/new/);
  assert.match(await cards.nth(1).locator('.reference-stage').getAttribute('class'),/waiting/,'Arjun is next in line after Maya');
  assert.doesNotMatch(await page.locator('.reference-stage.checkpoint').getAttribute('class'),/waiting/,'people are not next while Nora is not working');
  assert.match(await cards.nth(2).locator('.reference-stage').getAttribute('class'),/problem/,'Nora has a stuck RFQ');
  assert.equal(await page.locator('.stage-alert').count(),3,'red sign on intake, matching and quote cards');
  // Popups: only the two that need a person, one by one. The connection problem retries by itself.
  const dialog=page.getByRole('dialog');await dialog.waitFor();
  if(shots)await page.screenshot({path:path.join(shots,'popup-1.png')});
  // The popup sits in the middle of the screen, above everything.
  const box=await page.locator('.modal').first().boundingBox(),view=page.viewportSize();
  assert.ok(Math.abs(box.x+box.width/2-view.width/2)<4,'popup is centred left to right: '+JSON.stringify({box,view}));
  assert.ok(box.y>=0&&box.y+box.height<=view.height+1,'popup fits on the screen: '+JSON.stringify({box,view}));
  assert.equal(await page.evaluate(()=>document.querySelector('.modal-backdrop').parentElement===document.body),true,'popup is not inside a page section');
  assert.match(await dialog.innerText(),/RFQ-2612-1061 is stuck/);assert.match(await dialog.innerText(),/1 of 3/);assert.match(await dialog.innerText(),/What happened\?/);
  // A known problem says why it stopped and lists numbered steps to follow.
  assert.match(await dialog.innerText(),/Why did it stop\?/);assert.match(await dialog.innerText(),/What to do now/);
  const steps=dialog.locator('.stuck-steps li');assert.equal(await steps.count(),3);assert.match(await steps.nth(1).innerText(),/Match manually/);
  assert.equal(await steps.first().evaluate(li=>getComputedStyle(li,'::before').content),'counter(step)','steps carry a number badge');
  await dialog.getByRole('button',{name:/Next \(2 more\)/}).click();
  assert.match(await dialog.innerText(),/RFQ-2612-1062 is stuck/);assert.match(await dialog.innerText(),/2 of 3/);
  await dialog.getByRole('button',{name:/Next \(1 more\)/}).click();
  const raw=await dialog.innerText();assert.match(raw,/RFQ-2612-1064 is stuck/);assert.match(raw,/Small connection problem on our side/);assert.match(raw,/not your mistake/);
  assert.doesNotMatch(raw.split('Details for support')[0],/API endpoint|appointment-crm/,'no technical text outside the support details');
  await dialog.getByRole('button',{name:/Ask ShivAi to fix it/}).click();
  await page.waitForFunction(()=>!document.querySelector('[role=dialog]'));
  await page.waitForTimeout(500);assert.match(calls.find(c=>typeof c==='string'&&c.includes('RFQ-2612-1064'))||'',/Please help me fix RFQ-2612-1064/);
  // After a reload in the same visit, seen popups do not come back.
  await page.reload();await cards.first().waitFor();await page.waitForTimeout(1500);assert.equal(await page.getByRole('dialog').count(),0);
  // The red sign opens the reason again; Try again calls retry.
  await cards.nth(0).locator('.stage-alert').click();await dialog.waitFor();assert.match(await dialog.innerText(),/RFQ-2612-1063 is stuck/);assert.match(await dialog.innerText(),/try again by itself at \d\d:\d\d/);
  await dialog.getByRole('button',{name:/^Try again$/}).click();await page.waitForTimeout(500);assert.ok(calls.some(c=>c==='/api/v1/sales/workflows/s3/retry'));
  if(shots){await page.getByRole('dialog').count()&&await page.keyboard.press('Escape');await page.locator('.reference-operations').screenshot({path:path.join(shots,'cards.png')})}
  // Nothing running: an RFQ is only lined up and the backend calls later employees "queued". No card is yellow or black.
  operations.employees=operations.employees.map(e=>({...e,status:e.name==='Maya'||e.name==='Vera'?'available':'queued',task:e.name==='Maya'||e.name==='Vera'?'Ready for the next RFQ':'1 RFQ waiting'}));
  operations.active=[{...operations.active[0],status:'dispatching'}];operations.attention=[];
  await page.reload();await cards.first().waitFor();await page.waitForTimeout(800);
  assert.equal(await page.locator('.reference-stage.waiting,.reference-stage.working').count(),0,'no yellow or black card when nothing is running');
  assert.match(await cards.nth(1).innerText(),/Ready for the next RFQ/);assert.doesNotMatch(await cards.nth(1).innerText(),/Waiting/);
  if(shots)await page.locator('.reference-operations').screenshot({path:path.join(shots,'cards-idle.png')});
  console.log('PASS: working, waiting and stuck cards; stuck RFQs pop up one by one in easy words, with Try again and Ask ShivAi.');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
