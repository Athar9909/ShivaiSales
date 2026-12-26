// Browser test with a mocked API: switching between RFQ CRM and Outreach CRM, and the outreach flow from
// finding companies to handing a lead over. Also checks that the preview never writes to the live CRM.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
// Needs the build with the example team: VITE_OUTREACH_EXAMPLE=1 npx vite build --outDir <folder>, then DIST=<folder>.
const root=path.resolve(process.env.DIST||'dist'),shots=process.env.SHOTS;
const user={id:'u1',name:'Sales Owner',email:'owner@example.test',role:'administrator',platform_role:'tenant'};
const bootstrap={user,workspace:{id:'ws',name:'Workspace',onboarded:true},features:{outreach:true},settings:{automation:true,currency:'AED'},rfqs:[],products:[],customers:[],team:[user],jobs:[],mailboxes:[],employees:[{id:'e9',name:'Ava',title:'Voice',kind:'voice'}],employee_runs:[],integrations:{},requirements:[]};
const operations={metrics:{running:0,queued:0,completed_today:0,completed_week:0,average_ms:0},recent:[],triage:{received_today:0,requirements_today:0,filtered_today:0,awaiting_pickup:0},monitor:{employee:{name:'Vera'},checks_today:0,retries_today:0,escalated_today:0,max_attempts:3},employees:[],active:[],feed:[],attention:[]};
const types={'.css':'text/css','.js':'application/javascript','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{const name=req.url.startsWith('/assets/')?req.url:'index.html';res.setHeader('Content-Type',types[path.extname(name)]||'text/html');try{res.end(fs.readFileSync(path.join(root,name)))}catch{res.statusCode=404;res.end()}});
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{const page=await browser.newPage({viewport:{width:1440,height:1000}}),writes=[],errors=[],outside=[];page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errors.push(m.text())});
  page.on('request',r=>{if(!r.url().startsWith(base)&&!/^(data|blob):/.test(r.url())&&!r.url().includes('/api/v1/sales/'))outside.push(r.url())});
  await page.addInitScript(()=>localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test',email:'owner@example.test'})));
  let me=bootstrap;
  await page.route('**/api/v1/sales/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});if(req.method()!=='GET')writes.push(p);
   const data=p.endsWith('/bootstrap')?me:p.endsWith('/operations')?operations:p.endsWith('/changes')?{changed:false}:p.endsWith('/mailboxes')?{providers:[{id:'google',name:'Gmail',configured:true},{id:'outlook',name:'Outlook',configured:true}],accounts:[],can_connect:true}:[];
   return route.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({data})})});
  const go=async p=>{await page.evaluate(x=>{location.hash=x},p);await page.waitForTimeout(150)};
  const shot=async name=>{if(shots){await page.mouse.move(700,5);await page.waitForTimeout(350);await page.screenshot({path:path.join(shots,name+'.png'),fullPage:true})}};
  const main=page.locator('#main-content'),dialog=page.getByRole('dialog');
  const flat=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no sideways scroll at '+page.url());

  // Switching there and back.
  await page.goto(base);const switcher=page.locator('.topbar .app-switcher');await switcher.waitFor();await shot('00-rfq');
  await switcher.getByRole('button',{name:/You are in RFQ CRM/}).click();await switcher.getByRole('button',{name:/Outreach CRM Find/}).click();
  await main.getByRole('heading',{name:'Today',exact:true}).waitFor();assert.match(page.url(),/#\/outreach$/);
  assert.match(await main.innerText(),/Preview with example data/);
  const top=page.getByLabel('Quick navigation');assert.match(await top.innerText(),/Replies/);assert.doesNotMatch(await top.innerText(),/RFQs|Staff/);
  await switcher.getByRole('button',{name:/You are in Outreach CRM/}).click();await shot('01-switcher');await switcher.getByRole('button',{name:/RFQ CRM Enq/}).click();
  await top.getByRole('button',{name:/RFQs/}).waitFor();await go('/outreach');

  // The AI team has its own test (outreach-team-ui). Paused here, so only this test changes the data.
  await main.getByRole('button',{name:'Pause team'}).click();await main.getByRole('button',{name:'Resume team'}).waitFor();
  const pages=['','/outbox','/replies','/calls','/leads','/find','/prospects','/campaigns','/offer','/integrations','/rules'];
  for(const p of pages){await go('/outreach'+p);assert.equal(await main.locator('h1').count(),1,p);await flat();await shot('10'+(p.replace('/','-')||'-today'))}

  // Find: a source without its connection cannot be chosen; a search adds companies.
  await go('/outreach/find');assert.equal(await page.getByRole('radio',{name:/Serper/}).isDisabled(),true);
  await page.getByLabel('Industries').fill('Dental clinics');await page.getByLabel('Cities').fill('Dubai');await page.getByRole('button',{name:'Find companies'}).click();
  await main.getByRole('button',{name:'Lantern Dental clinics'}).waitFor();

  // Campaign: only verified people can be picked, and it fills the Outbox.
  await main.getByRole('button',{name:'New campaign'}).click();assert.equal(await dialog.getByRole('checkbox',{name:/Yusuf Karim/}).isDisabled(),true);
  await dialog.getByRole('button',{name:'Prepare emails'}).click();assert.match(await dialog.getByRole('alert').innerText(),/name and a subject/);
  await dialog.getByLabel('Campaign name').fill('Clinics');await dialog.getByLabel(/^Subject line/).fill('new clinic rooms?');await shot('20-campaign');
  await dialog.getByRole('button',{name:'Prepare emails'}).click();await main.getByRole('heading',{name:'Outbox'}).waitFor();

  // Outbox: a leftover placeholder blocks approval until it is fixed.
  await main.getByRole('button',{name:'Edit'}).click();const message=main.getByLabel('Message');const text=await message.inputValue();
  await message.fill('Hi {{first_name}}');await main.getByRole('button',{name:'Save changes'}).click();
  assert.equal(await main.getByRole('button',{name:'Approve',exact:true}).isDisabled(),true);assert.match(await main.innerText(),/was not filled in/);
  await main.getByRole('button',{name:'Edit'}).click();await message.fill(text);await main.getByRole('button',{name:'Save changes'}).click();
  await main.getByRole('button',{name:'Approve',exact:true}).click();await main.getByRole('button',{name:/^Approved ?1$/}).waitFor();

  // Reply to lead to RFQ CRM.
  await go('/outreach/replies');await main.getByRole('button',{name:'Make a lead'}).click();await main.getByRole('button',{name:'Open lead'}).click();
  const fresh=page.getByRole('region',{name:'New',exact:true});await fresh.getByRole('button',{name:'Add details'}).click();
  assert.equal(await dialog.getByRole('button',{name:'Mark as qualified'}).isDisabled(),true);
  await dialog.getByLabel(/What do they need/).fill('30 desks and two meeting rooms');await dialog.getByRole('button',{name:'Mark as qualified'}).click();
  const qualified=page.getByRole('region',{name:'Qualified'}).locator('article').filter({hasText:'Marlowe'});await qualified.getByRole('button',{name:'Send to RFQ CRM'}).click();
  assert.match(await dialog.innerText(),/does not create a customer/);await shot('21-handover');await dialog.getByRole('button',{name:'Hand over'}).click();
  await page.getByRole('region',{name:'In RFQ CRM'}).getByText('Marlowe Legal').waitFor();
  const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('shivai-outreach-preview:u1:ws')));
  let s=await saved();assert.ok(s.outbox.filter(o=>o.contact_id==='p1').every(o=>o.status==='cancelled'),'handing over stops outreach to that person');
  assert.ok(s.calls.filter(c=>c.contact_id==='p1').every(c=>c.status!=='queued'));

  // Do not contact: a domain stops everything planned for that company.
  assert.ok(s.outbox.some(o=>o.contact_id==='p3'&&o.status==='pending'));
  await go('/outreach/rules');await page.getByLabel('Email address or domain').fill('cedarhealthclinics.test');await main.getByRole('button',{name:'Add',exact:true}).click();
  await main.getByRole('button',{name:'Remove cedarhealthclinics.test'}).waitFor();s=await saved();assert.ok(s.outbox.filter(o=>o.contact_id==='p3').every(o=>o.status==='cancelled'));
  // Autopilot asks first.
  await page.getByRole('radio',{name:/Autopilot/}).click();await dialog.getByRole('button',{name:'Keep approving'}).click();assert.equal((await saved()).rules.mode,'approval');

  // Integrations collect no secrets yet; real mailbox sign-in is offered.
  await go('/outreach/integrations');await page.locator('article').filter({has:page.getByRole('heading',{name:'Serper'})}).getByRole('button',{name:'Connect'}).click();
  assert.equal(await dialog.getByLabel('API key').isDisabled(),true);await shot('22-integration');await dialog.getByRole('button',{name:'Turn on in preview'}).click();
  await go('/outreach/find');assert.equal(await page.getByRole('radio',{name:/Serper/}).isDisabled(),false);

  // The changes survive a reload.
  await page.reload();await main.getByRole('heading',{name:'Find clients'}).waitFor();assert.ok((await saved()).companies.some(c=>c.name==='Lantern Dental clinics'));

  // Phone.
  await page.setViewportSize({width:390,height:844});for(const p of pages){await go('/outreach'+p);await flat();if(['','/outbox','/integrations'].includes(p))await shot('30-phone'+(p.replace('/','-')||'-today'))}
  await page.getByRole('button',{name:'Open navigation'}).click();await page.locator('.mobile-sidebar .app-switcher-button').click();await shot('31-phone-menu');
  await page.locator('.mobile-sidebar').getByRole('button',{name:/RFQ CRM Enq/}).click();await page.waitForURL(/#\/today$/);

  // A sales executive prepares emails but cannot approve them; a restricted designation sees no switcher.
  await page.setViewportSize({width:1100,height:900});me={...bootstrap,user:{...user,role:'sales_executive'}};await page.reload();await go('/outreach/outbox');await flat();await shot('40-narrow');
  await main.getByRole('button',{name:'Edit'}).waitFor();assert.equal(await main.getByRole('button',{name:'Approve',exact:true}).count(),0);
  me={...bootstrap,user:{...user,role:'sales_executive',designation_access:{modules:['rfqs'],quote_submit:false,quote_approve:false}}};await page.reload();await main.getByText(/does not have access/).waitFor();assert.equal(await page.locator('.topbar .app-switcher').count(),0);

  // An account outside the trial has no switcher, and the address alone opens nothing.
  me={...bootstrap,features:{}};await page.reload();await main.getByText(/does not have access/).waitFor();assert.equal(await page.locator('.app-switcher').count(),0);assert.equal(await page.getByText('Outreach CRM').count(),0);

  assert.deepEqual(writes.filter(p=>!p.endsWith('/session')),[],'the preview writes nothing to the live CRM');assert.deepEqual(outside,[],'no outside requests');assert.deepEqual(errors,[]);
  console.log('PASS: CRM switcher, every outreach page on desktop and phone, find, campaign, approval checks, lead handover, do-not-contact, integrations and access.');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
