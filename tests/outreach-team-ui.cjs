// Browser test with a mocked API: the live AI outreach team. A whole day of 50 companies runs on a fast clock:
// every company must end up written to or set aside, and nothing may go out without approval.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
// Needs the build with the example team: VITE_OUTREACH_EXAMPLE=1 npx vite build --outDir <folder>, then DIST=<folder>.
const root=path.resolve(process.env.DIST||'dist'),shots=process.env.SHOTS;
const user={id:'u1',name:'Sales Owner',email:'owner@example.test',role:'administrator',platform_role:'tenant'};
const bootstrap={user,workspace:{id:'ws',name:'Workspace',onboarded:true},features:{outreach:true},settings:{automation:true,currency:'AED'},rfqs:[],products:[],customers:[],team:[user],jobs:[],mailboxes:[],employees:[],employee_runs:[],integrations:{},requirements:[]};
const types={'.css':'text/css','.js':'application/javascript','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{const name=req.url.startsWith('/assets/')?req.url:'index.html';res.setHeader('Content-Type',types[path.extname(name)]||'text/html');try{res.end(fs.readFileSync(path.join(root,name)))}catch{res.statusCode=404;res.end()}});
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[],writes=[];page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));
  await page.clock.install({time:new Date('2026-12-23T09:00:00')});
  await page.addInitScript(()=>localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test',email:'owner@example.test'})));
  await page.route('**/api/v1/sales/**',route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});if(req.method()!=='GET')writes.push(p);return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({data:p.endsWith('/bootstrap')?bootstrap:p.endsWith('/changes')?{changed:false}:[]})})});
  const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('shivai-outreach-preview:u1:ws')));
  const run=ms=>page.clock.runFor(ms),team=page.getByRole('region',{name:'Your AI outreach team'}),card=name=>team.locator('.reference-stage').filter({hasText:name}).first();
  const shot=async name=>{if(shots)await page.screenshot({path:path.join(shots,name+'.png'),fullPage:true})};
  const by=(s,stage)=>s.companies.filter(c=>c.pipeline===stage).length,made=s=>s.companies.filter(c=>c.pipeline);

  await page.goto('http://127.0.0.1:'+server.address().port+'/#/outreach');await team.waitFor();
  assert.equal(await team.locator('.reference-stage').count(),6,'five AI employees and the person who approves');
  // It starts by itself: Rayan first, the next one waits for him.
  await run(1000);assert.match(await card('Rayan').getAttribute('class'),/working/);assert.match(await card('Rayan').innerText(),/Searching for/);assert.match(await card('Sana').getAttribute('class'),/waiting/);
  await run(15000);assert.match(await team.innerText(),/Rayan found/);assert.match(await card('Rayan').innerText(),/\d of 50 companies today/);await shot('50-team-live');

  // Pause stops everything; resume continues.
  await team.getByRole('button',{name:'Pause team'}).click();let before=made(await state()).length;await run(20000);assert.equal(made(await state()).length,before);assert.match(await card('Rayan').getAttribute('class'),/paused/);
  await team.getByRole('button',{name:'Resume team'}).click();
  // It keeps working while another outreach page is open.
  await page.evaluate(()=>{location.hash='/outreach/leads'});await run(10000);assert.ok(made(await state()).length>before);await page.evaluate(()=>{location.hash='/outreach'});

  // The whole day.
  await run(200000);let s=await state();
  assert.equal(made(s).length,50,'exactly the daily target');assert.equal(by(s,'filter')+by(s,'check')+by(s,'write'),0,'nothing left behind');
  const drafts=s.outbox.filter(o=>o.campaign_id===s.campaigns.find(c=>c.name==='Daily outreach').id);
  console.log('day:',JSON.stringify(s.automation.done));
  assert.equal(by(s,'done'),drafts.length);assert.equal(by(s,'skipped')+drafts.length,50);assert.ok(by(s,'skipped')>0&&drafts.length>5);
  assert.ok(s.companies.filter(c=>c.pipeline==='skipped').every(c=>c.skip_reason));
  assert.equal(new Set(made(s).map(c=>c.name)).size,50,'no company twice');
  assert.ok(drafts.every(o=>o.status==='pending'),'nothing goes out without approval');assert.equal(s.automation.done.sent,0);
  await run(30000);assert.equal(made(await state()).length,50,'stops at the target');assert.match(await card('Rayan').innerText(),/50 companies found\. Starts again tomorrow/);await shot('51-team-done');

  // Approve one: Dana sends that one only.
  await page.evaluate(()=>{location.hash='/outreach/outbox'});await page.locator('.or-list button').last().click();await page.getByRole('button',{name:'Approve',exact:true}).click();await run(6000);
  s=await state();assert.equal(s.automation.done.sent,1);
  // Paused sending holds approved emails back.
  await page.getByRole('button',{name:'Pause sending'}).click();await page.getByRole('button',{name:'Approve',exact:true}).click();await run(8000);assert.equal((await state()).automation.done.sent,1);
  await page.getByRole('button',{name:'Resume sending'}).click();await run(6000);assert.equal((await state()).automation.done.sent,2);

  // Autopilot never goes past the daily email limit.
  await page.evaluate(()=>{const k='shivai-outreach-preview:u1:ws',s=JSON.parse(localStorage.getItem(k));s.rules.mode='autopilot';s.rules.daily_limit=5;s.outbox.forEach(o=>{if(o.status==='pending')o.status='approved'});localStorage.setItem(k,JSON.stringify(s))});
  await page.reload();await run(1000);await page.evaluate(()=>{location.hash='/outreach'});await team.waitFor();await run(60000);assert.equal((await state()).automation.done.sent,5);assert.match(await card('Dana').innerText(),/limit of 5 emails is reached/);

  // Set-aside companies keep their reason, and a new day starts a new search with the new plan.
  await page.evaluate(()=>{location.hash='/outreach/prospects?tab=skipped'});assert.match(await page.locator('#main-content table').innerText(),/below your minimum|No reason to contact/);
  await page.evaluate(()=>{location.hash='/outreach'});await team.getByRole('button',{name:'Daily plan'}).click();const dialog=page.getByRole('dialog');
  await dialog.getByLabel('Companies a day').fill('0');await dialog.getByRole('button',{name:'Save plan'}).click();assert.match(await dialog.getByRole('alert').innerText(),/between 1 and 200/);
  await dialog.getByLabel(/Your niche/).fill('Dental clinics');await dialog.getByLabel('Companies a day').fill('3');await dialog.getByRole('button',{name:'Save plan'}).click();
  await page.clock.fastForward(24*3600e3);await run(40000);s=await state();assert.equal(made(s).length,53);assert.equal(made(s).filter(c=>c.industry==='Dental clinics').length,3);

  await page.setViewportSize({width:390,height:844});await run(500);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.ok((await team.locator('.reference-operations-title').boundingBox()).width>250,'the heading keeps its width on a phone');await shot('52-team-phone');
  await page.setViewportSize({width:1100,height:900});await run(500);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await shot('53-team-narrow');
  assert.deepEqual(writes.filter(p=>!p.endsWith('/session')),[]);assert.deepEqual(errors,[]);
  console.log('PASS: the AI team finds 50 companies, filters, researches and writes; approval, limits, pause and the daily plan hold.');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
