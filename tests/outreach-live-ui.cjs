// Browser test of a workspace's own outreach against a small stand-in for the API. Checks that the pages show what the server
// says, that success is only reported once the server confirmed it, that approval sends the text that was read, and that the
// example data never reaches the server.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist'),shots=process.env.SHOTS;
const user={id:'u1',name:'Sales Owner',email:'owner@example.test',role:'administrator',platform_role:'tenant'};
const bootstrap={user,workspace:{id:'ws',name:'Workspace',onboarded:true},features:{outreach:true},settings:{automation:true,currency:'AED'},rfqs:[],products:[],customers:[],team:[user],jobs:[],mailboxes:[{id:'m1',email:'sales@example.test',name:'sales@example.test',connected:true,provider:'Gmail'}],employees:[],employee_runs:[],integrations:{},requirements:[]};
const types={'.css':'text/css','.js':'application/javascript','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{const name=req.url.startsWith('/assets/')?req.url:'index.html';res.setHeader('Content-Type',types[path.extname(name)]||'text/html');try{res.end(fs.readFileSync(path.join(root,name)))}catch{res.statusCode=404;res.end()}});
const at=new Date().toISOString(),SETUP=['Choose the mailbox to send from in Sending rules.','Add the sender name in Your offer.'];
const fresh=()=>({live:true,ai:'claude',providers:[{id:'claude',name:'Claude',configured:true},{id:'openai',name:'ChatGPT',configured:false},{id:'gemini',name:'Gemini',configured:true}],setup:SETUP,
 offer:{product:'',description:'',benefits:'',entry:'',industries:'',cities:'',titles:'',company_size:'',sender_name:'',sender_title:'',tone:'Friendly and direct'},
 rules:{mode:'approval',paused:false,daily_limit:25,start:'09:00',end:'17:00',weekdays_only:true,timezone:'Asia/Dubai',calls_after_reply_only:true,opt_out_line:'Reply stop and I will not write again.',postal_address:'',mailbox_id:''},
 automation:{on:false,daily_target:50,min_score:45,done:{find:0,filter:0,check:0,write:0,follow:0,skipped:0,sent:0}},research:{jobs:[],searches:[],dry:0,problem:'',started:false},
 companies:[],contacts:[],campaigns:[],outbox:[],conversations:[],calls:[],leads:[],signals:['HIRING'],do_not_contact:[],source:'auto',connections:[],integrations:[],activity:[],brain:{messages:[],draft:null,draft_at:'',site:'',pages:0,files:[],busy:''}});
const company=(id,name,extra={})=>({id,name,website:'https://'+name.toLowerCase()+'.test',industry:'Law firms',city:'Dubai',size:'40+ people',source:'ShivAi',score:80,summary:name+' advises companies.',signals:[{code:'HIRING',label:'Hiring for a relevant role',value:'Office Manager',url:'https://'+name.toLowerCase()+'.test/careers'}],found_at:at,pipeline:'done',...extra});
const contact=(id,company_id,name,stage='queued')=>({id,company_id,name,title:'Partner',email:id+'@example.test',email_status:'published',phone:'+971500000000',stage,general:false,source_url:'https://x.test/contact'});
const draft=(id,contact_id,status='pending',extra={})=>({id,contact_id,campaign_id:'g1',conversation_id:null,step:1,subject:'subject '+id,body:'Hi there,\n\nA short note.',status,reason:'',at,...extra});
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{const context=await browser.newContext({viewport:{width:1440,height:1000}}),errors=[],calls=[];let s=fresh(),version=1,mode='ok',refuse='',slow=0,gets=0;
  const push=change=>{Object.assign(s,change);version++};
  await context.addInitScript(()=>localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test',email:'owner@example.test'})));
  const set=(list,id,change)=>{s[list]=s[list].map(x=>x.id===id?{...x,...change}:x)};
  // The few rules of the real API that these pages rely on.
  const HANDLE=[[/^PUT \/offer$/,(_,b)=>{s.offer=b}],[/^PUT \/rules$/,(_,b)=>{s.rules={...s.rules,...b}}],[/^PUT \/ai$/,(_,b)=>{Object.assign(s,b)}],[/^PUT \/source$/,(_,b)=>{Object.assign(s,b)}],[/^PUT \/connections\/(\w+)$/,m=>{s.integrations=[...new Set([...s.integrations,m[1]])];s.connections=[...s.connections.filter(x=>x.id!==m[1]),{id:m[1],shown:'••••9876',left:m[1]==='serper'?2061:.9,at}]}],[/^DELETE \/connections\/(\w+)$/,m=>{s.integrations=s.integrations.filter(x=>x!==m[1]);s.connections=s.connections.filter(x=>x.id!==m[1])}],[/^PUT \/signals$/,(_,b)=>{s.signals=b.signals}],[/^PUT \/automation$/,(_,b)=>{s.automation={...s.automation,...b}}],
   [/^POST \/team\/start$/,()=>{s.automation={...s.automation,on:true};s.research={...s.research,started:true}}],[/^POST \/team\/try-again$/,()=>{s.research={...s.research,problem:''}}],
   [/^POST \/knowledge\/files$/,()=>{s.brain={...s.brain,files:[...s.brain.files,{id:'f'+s.brain.files.length,name:'price list.pdf'}]}}],[/^DELETE \/knowledge\/(\w+)$/,m=>{s.brain={...s.brain,files:s.brain.files.filter(x=>x.id!==m[1])}}],
   [/^POST \/knowledge\/ask$/,(_,b)=>{s.brain={...s.brain,busy:'Reading desks.example',messages:[...s.brain.messages,{id:'m'+s.brain.messages.length,from:'user',text:b.text,at}]}}],
   [/^POST \/searches$/,(_,b)=>{s.research={...s.research,jobs:(b.searches[0].source==='auto'?['Searching OpenStreetMap','Asking Gemini']:['Searching']).map((x,i)=>({id:'j'+i,kind:'find',text:x+' for '+b.searches[0].industry.toLowerCase()+' in '+b.searches[0].city,started:Date.now(),company_id:null}))}}],
   [/^POST \/outbox\/approve$/,(_,b)=>b.items.forEach(x=>set('outbox',x.id,{status:'approved'}))],[/^POST \/outbox\/(\w+)\/resolve$/,(m,b)=>set('outbox',m[1],{status:b.sent?'sent':'pending',reason:'',sent_at:at})],
   [/^POST \/conversations\/(\w+)\/read$/,m=>set('conversations',m[1],{unread:false})],[/^POST \/leads\/(\w+)\/hand-over$/,m=>set('leads',m[1],{stage:'handed_over',rfq_id:'r9',rfq_number:'RFQ-0009'})]];
  await context.route('**/api/v1/sales/**',async route=>{const req=route.request(),url=new URL(req.url()),p=url.pathname.split('/api/v1/sales')[1],headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,DELETE,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   const reply=(data,status=200)=>route.fulfill({status,headers,contentType:'application/json',body:JSON.stringify(status<400?{data}:data)}).catch(()=>{});
   if(p==='/outreach'||p.startsWith('/outreach/')){
    if(mode==='missing')return reply({message:'Not found'},404);if(mode==='down')return reply({message:'ShivAi is restarting.'},500);
    if(req.method()==='GET'){gets++;return reply(url.searchParams.get('since')===String(version)?{changed:false,version}:{changed:true,version,state:s})}
    const name=req.method()+' '+p.slice(9),body=/multipart/.test(req.headers()['content-type']||'')?'file':req.postDataJSON();calls.push([name,body]);
    if(refuse)return reply({message:refuse},409);
    const found=HANDLE.find(([re])=>re.test(name));if(!found)return reply({message:'No stand-in for '+name},501);
    found[1](name.match(found[0]),body);version++;const answer={changed:true,version,state:structuredClone(s)};if(slow)await new Promise(r=>setTimeout(r,slow));return reply(answer)}
   return reply(p==='/bootstrap'?bootstrap:p==='/changes'?{changed:false}:p==='/mailboxes'?{providers:[],accounts:[],can_connect:true}:[])});
  const page=await context.newPage();page.setDefaultTimeout(9000);page.on('pageerror',e=>errors.push(e.message));
  const main=page.locator('#main-content'),dialog=page.getByRole('dialog'),team=page.getByRole('region',{name:'Your AI outreach team'}),card=name=>team.locator('.reference-stage').filter({hasText:name}).first(),names=()=>calls.map(c=>c[0]);
  const go=async p=>{await page.evaluate(x=>{location.hash=x},p);await page.waitForTimeout(80)},see=text=>main.getByText(text).first().waitFor();
  const flat=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no sideways scroll at '+page.url());
  const shot=async name=>{await flat();if(shots)await page.screenshot({path:path.join(shots,name+'.png'),fullPage:true})};

  // A server that cannot answer shows an error, never invented companies. One without outreach only has the example.
  mode='down';await page.goto('http://127.0.0.1:'+server.address().port+'/#/outreach');await see('Outreach CRM could not be opened');assert.doesNotMatch(await main.innerText(),/Marlowe|example data/);
  mode='missing';await main.getByRole('button',{name:'Try again'}).click();await see('Preview with example data');assert.equal(await main.getByRole('button',{name:'Use my workspace'}).count(),0);
  mode='ok';await page.reload();await see('Live research with OpenStreetMap and Gemini');await shot('60-live-ready');

  // Opening pages changes nothing on the server and shows nothing invented.
  for(const p of ['/outbox','/replies','/calls','/leads','/prospects','/campaigns','/offer','/rules','/integrations','/find']){await go('/outreach'+p);assert.equal(await main.locator('h1').count(),1,p);await flat();assert.doesNotMatch(await main.innerText(),/Marlowe/,p)}
  assert.deepEqual(calls,[]);assert.equal(await page.locator('input[name=source]').first().isChecked(),true);assert.equal(await page.getByRole('button',{name:'Find companies'}).isDisabled(),true);await see('Say what you sell first');
  // Quick clicks: the slow answer to the first one must not undo the second.
  slow=300;await page.getByRole('checkbox',{name:/Recently funded/}).click();await page.getByRole('checkbox',{name:/Growing team/}).click();await page.waitForTimeout(150);assert.equal(await page.getByRole('checkbox',{name:/Growing team/}).isChecked(),true);await page.waitForTimeout(900);slow=0;
  assert.deepEqual(s.signals,['HIRING','FUNDING','OPEN_ROLES']);assert.equal(await page.getByRole('checkbox',{name:/Recently funded/}).isChecked(),true);

  // Gemini can write and read, but is not offered for finding companies.
  await go('/outreach/integrations');const finds=main.getByLabel('Finds companies'),writes=main.getByLabel('Writes and reads emails');assert.doesNotMatch(await finds.innerText(),/Gemini/);assert.equal(await writes.inputValue(),'');
  await writes.selectOption('gemini');await page.waitForTimeout(150);assert.equal(await writes.inputValue(),'gemini');assert.deepEqual([s.ai,s.ai_write],['claude','gemini']);await shot('61-ai-choice');await page.setViewportSize({width:390,height:844});await shot('62-ai-choice-phone');await page.setViewportSize({width:1440,height:1000});
  await writes.selectOption('');await page.waitForTimeout(150);assert.equal(s.ai_write,'');await go('/outreach');calls.length=0;

  // Starting the team saves the offer and the plan first. A refusal stays in the dialog.
  await go('/outreach');assert.match(await card('Dana').innerText(),/Choose the mailbox[\s\S]*Needs setup/);await team.getByRole('button',{name:'Start team'}).click();
  // The user gives a website and a file; ShivAi's answer fills the plan, and what they typed goes along.
  const learned=(text,draft)=>push({brain:{...s.brain,busy:'',site:'desks.example',pages:12,draft,draft_at:text,messages:[...s.brain.messages,{id:'a'+text.length,from:'shivai',text,at}]}});
  const box1=dialog.getByLabel('Message to ShivAi');await dialog.getByLabel('Cities').fill('Sharjah');assert.equal(await dialog.getByRole('button',{name:'Send'}).isDisabled(),true);await shot('64-setup-chat');
  await box1.fill('We are Desks, desks.example');await box1.press('Enter');await dialog.getByText('Reading desks.example').waitFor();assert.deepEqual([calls.at(-1)[0],calls.at(-1)[1].text,calls.at(-1)[1].draft.cities],['POST /knowledge/ask','We are Desks, desks.example','Sharjah']);assert.equal(await dialog.getByRole('button',{name:'Start team'}).isDisabled(),true);await shot('65-setup-reading');
  learned('I read your site. Which cities do you deliver to?',{product:'Office furniture',description:'Desks and chairs for offices.',benefits:'Delivery in 5 days',entry:'a free layout',industries:'Law firms, Clinics',cities:'',titles:'Office manager',company_size:''});
  await dialog.getByText('Which cities do you deliver to?').waitFor();await page.waitForFunction(()=>document.querySelector('.or-plan input').value==='Office furniture');assert.equal(await dialog.getByLabel('Cities').inputValue(),'Sharjah','what was typed stays when ShivAi has nothing better');await dialog.getByText('desks.example · 12 pages').waitFor();
  await dialog.getByLabel('Files for ShivAi').setInputFiles([{name:'price list.pdf',mimeType:'application/pdf',buffer:Buffer.from('x')},{name:'huge.pdf',mimeType:'application/pdf',buffer:Buffer.alloc(5e6)}]);await page.getByText('huge.pdf is larger than 4 MB').waitFor();await dialog.getByText('I added price list.pdf.').waitFor();assert.equal(calls.filter(c=>c[0]==='POST /knowledge/files').length,1);
  learned('Added your prices. Check the plan and start the team.',{...s.brain.draft,cities:'Dubai'});await page.waitForFunction(()=>[...document.querySelectorAll('.or-plan input')].some(x=>x.value==='Dubai'));await shot('66-setup-filled');
  await page.setViewportSize({width:390,height:844});await shot('67-setup-phone');assert.ok(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'the dialog fits a phone');await page.setViewportSize({width:1440,height:1000});
  await dialog.getByRole('button',{name:'Remove price list.pdf'}).click();await page.waitForTimeout(150);assert.equal(s.brain.files.length,0);assert.equal(s.offer.product,'','nothing is saved before Start team');
  refuse='Someone else is changing this.';await dialog.getByRole('button',{name:'Start team'}).click();await dialog.getByRole('alert').getByText('Someone else is changing this.').waitFor();refuse='';calls.length=0;
  await dialog.getByRole('button',{name:'Start team'}).click();await dialog.waitFor({state:'detached'});assert.deepEqual(names(),['PUT /offer','PUT /automation','POST /team/start']);assert.equal(s.offer.industries,'Law firms, Clinics');assert.equal(s.offer.tone,'Friendly and direct');await team.getByRole('button',{name:'Pause team'}).waitFor();

  // A search is one request, and the work the server reports is what the board shows.
  await go('/outreach/find');await page.getByLabel('Industries').fill('a,b,c,d,e,f,g');assert.equal(await page.getByRole('button',{name:'Find companies'}).isDisabled(),true);await page.getByLabel('Industries').fill('Law firms');await page.getByLabel('Cities').fill('Dubai');
  calls.length=0;await page.getByRole('button',{name:'Find companies'}).click();await team.waitFor();assert.deepEqual(calls,[['POST /searches',{searches:[{industry:'Law firms',city:'Dubai',count:5,source:'auto'}]}]]);assert.match(await card('Rayan').innerText(),/Live now[\s\S]*Searching OpenStreetMap for law firms in Dubai\nAsking Gemini for law firms in Dubai/);await shot('61-live-search');
  push({research:{...s.research,jobs:[{id:'j2',kind:'write',text:'Writing the first email to Bravo',started:Date.now()},{id:'j3',kind:'read',text:'Reading the reply from Dana Reed',started:Date.now()}]},companies:[company('c1','Alpha'),company('c2','Bravo'),company('c3','Charlie',{pipeline:'skipped',skip_reason:'Fit 20, below your minimum of 45'})],
   contacts:[contact('p1','c1','Ann Lee'),contact('p2','c2','Dana Reed','replied')],outbox:[draft('o1','p1'),draft('o2','p2','failed',{reason:'The mail service did not confirm the delivery.'})],
   conversations:[{id:'v1',contact_id:'p2',subject:'re: subject',intent:'question',status:'open',unread:true,messages:[{from:'them',body:'What would it cost?',at}]}],leads:[{id:'l1',contact_id:'p2',stage:'qualified',origin:'reply',need:'30 desks',quantity:'30',needed_by:'',notes:'',created_at:at}]});
  await team.getByText('Writing the first email to Bravo').waitFor();assert.match(await card('Dana').innerText(),/Reading the reply from Dana Reed/);assert.match(await card('Your sales team').innerText(),/2 emails are waiting/);await shot('62-live-team');

  // Approving sends the text on screen, and nothing is called approved before the server says so.
  await go('/outreach/outbox');await main.getByRole('heading',{name:'subject o1'}).waitFor();calls.length=0;refuse='This email was changed in the meantime. Read it again.';await main.getByRole('button',{name:'Approve',exact:true}).click();await page.getByText(refuse).waitFor();assert.equal(s.outbox[0].status,'pending');await main.getByRole('heading',{name:'subject o1'}).waitFor();refuse='';
  await main.getByRole('button',{name:'Approve',exact:true}).click();await page.getByText('Email approved.').waitFor();assert.deepEqual(calls.at(-1),['POST /outbox/approve',{items:[{id:'o1',subject:'subject o1',body:'Hi there,\n\nA short note.'}]}]);
  // An unconfirmed delivery needs an answer from a person; it cannot be approved again by accident.
  await main.getByText('Was this email sent?').waitFor();assert.equal(await main.getByRole('button',{name:'Approve',exact:true}).count(),0);await shot('63-live-unconfirmed');await main.getByRole('button',{name:'It was sent'}).click();await page.getByText('Marked as sent.').waitFor();assert.deepEqual(calls.at(-1),['POST /outbox/o2/resolve',{sent:true}]);
  await main.getByRole('button',{name:/^Approved/}).click();await see('Cannot go out yet. Choose the mailbox');push({setup:[]});await see('Goes out between 09:00 and 17:00');await main.getByRole('button',{name:'Pause sending'}).click();await see('Sending is paused.');assert.deepEqual(calls.at(-1),['PUT /rules',{paused:true}]);

  // Dana's draft arrives while someone is typing an answer: their words stay.
  await go('/outreach/replies');const box=main.getByLabel(/^Your reply/);await box.fill('My own answer');push({outbox:[...s.outbox,draft('o3','p2','pending',{conversation_id:'v1',campaign_id:null,step:0,body:'A drafted answer'})]});await main.getByText('Your reply (waiting in the Outbox)').waitFor();assert.equal(await box.inputValue(),'My own answer');assert.ok(names().includes('POST /conversations/v1/read'));

  // Handing over opens the RFQ the server made.
  await go('/outreach/leads');await main.getByRole('button',{name:'Send to RFQ CRM'}).click();assert.doesNotMatch(await dialog.innerText(),/Preview/);await shot('64-live-handover');await dialog.getByRole('button',{name:'Hand over'}).click();await main.getByRole('button',{name:'Open RFQ-0009'}).waitFor();
  await go('/outreach/rules');await page.getByLabel(/^Send from/).selectOption('m1');await page.getByLabel(/^Time zone/).selectOption('Europe/London');await shot('65-live-rules');await main.getByRole('button',{name:'Save rules'}).click();await page.getByText('Sending rules saved.').waitFor();assert.equal(s.rules.mailbox_id,'m1');assert.equal(s.rules.timezone,'Europe/London');
  await go('/outreach/prospects');await main.getByRole('button',{name:'Alpha',exact:true}).click();assert.equal(await dialog.getByRole('link',{name:'Source'}).first().getAttribute('href'),'https://alpha.test/careers');await page.keyboard.press('Escape');

  // Search services: a key is entered once, a refusal stays in the form, and the key is not kept in the page.
  await go('/outreach/find');const radio=name=>page.getByRole('radio',{name});assert.equal(await radio(/^OpenStreetMap/).isEnabled(),true);assert.equal(await radio(/^Serper/).isDisabled(),true);assert.equal(await radio(/^All at once/).isChecked(),true);assert.doesNotMatch(await main.innerText(),/Not available yet/);await shot('70-sources');
  await main.locator('label',{hasText:'Serper'}).getByRole('button',{name:'Connect'}).click();const send=dialog.getByRole('button',{name:'Connect',exact:true}),field=dialog.getByLabel('API key');assert.equal(await send.isDisabled(),true);assert.equal(await field.getAttribute('type'),'password');
  await field.fill(' my-serper-key ');refuse='Serper does not accept this key.';await send.click();await dialog.getByRole('alert').getByText(refuse).waitFor();await shot('71-connect-refused');refuse='';calls.length=0;await send.click();await dialog.waitFor({state:'detached'});assert.deepEqual(calls,[['PUT /connections/serper',{key:'my-serper-key'}]]);
  assert.equal(await radio(/^All at once/).isChecked(),true,'which now includes the new account');await see('Uses your accounts too');await radio(/^Serper/).check();await see('2,061 searches left');calls.length=0;await page.getByLabel('Industries').fill('Clinics');await page.getByLabel('Cities').fill('Dubai');await page.getByRole('button',{name:'Find companies'}).click();await team.waitFor();assert.equal(calls.at(-1)[1].searches[0].source,'serper');push({research:{...s.research,jobs:[]}});
  // Without an AI that may search the web, the connected account does the finding and Gemini reads the sites.
  push({providers:s.providers.map(x=>({...x,configured:x.id==='gemini'}))});await see('Live research with OpenStreetMap, Gemini and Serper');assert.doesNotMatch(await card('Rayan').innerText(),/Needs setup/);await go('/outreach/find');await main.locator('label.locked',{hasText:'ShivAi web search'}).waitFor();assert.equal(await radio(/^ShivAi/).isDisabled(),true);await go('/outreach/integrations');const place=main.getByLabel('Looks for companies in');assert.equal(await place.inputValue(),'auto');await place.selectOption('osm');await page.waitForTimeout(150);assert.equal(s.source,'osm');await see('Live research with OpenStreetMap.');await shot('72-integrations');
  const tile=name=>main.locator('article').filter({has:page.getByRole('heading',{name})});await tile('DataForSEO').getByRole('button',{name:'Connect'}).click();await dialog.getByLabel('API login').fill('me@us.test');await dialog.getByLabel('API password').fill('pw');await send.click();await dialog.waitFor({state:'detached'});assert.deepEqual(calls.at(-1),['PUT /connections/dataforseo',{login:'me@us.test',password:'pw'}]);await tile('DataForSEO').getByText('$0.90 left').waitFor();
  await tile('Serper').getByRole('button',{name:'Manage'}).click();await dialog.getByText('••••9876').waitFor();await shot('73-connected');await page.setViewportSize({width:390,height:844});await flat();await shot('74-connected-phone');await page.setViewportSize({width:1440,height:1000});await dialog.getByRole('button',{name:'Disconnect'}).click();await dialog.waitFor({state:'detached'});assert.deepEqual(s.integrations,['dataforseo']);
  assert.doesNotMatch(await page.evaluate(()=>JSON.stringify(localStorage)+document.documentElement.outerHTML),/my-serper-key/);push({source:'auto',integrations:[],connections:[],providers:fresh().providers});

  // A stopped team says why and waits for a person.
  await go('/outreach');push({research:{...s.research,jobs:[],problem:'Your Claude allowance is used up.'}});await team.getByRole('alert').getByText(/allowance is used up/).waitFor();assert.match(await card('Rayan').innerText(),/Stopped/);await shot('66-live-stopped');await team.getByRole('button',{name:'Try again'}).click();await team.getByRole('alert').waitFor({state:'detached'});

  // The example is apart from the workspace: playing with it sends nothing, and switching back finds everything unchanged.
  calls.length=0;await main.getByRole('button',{name:'See example data'}).click();await see('Preview with example data');await go('/outreach/outbox');await main.getByRole('button',{name:'Approve',exact:true}).click();await page.waitForTimeout(2500);assert.deepEqual(calls,[]);await main.getByRole('button',{name:'Use my workspace'}).click();await see('Live research with OpenStreetMap and Gemini');assert.doesNotMatch(await main.innerText(),/Marlowe/);
  // Losing the connection keeps the page and says so.
  mode='down';await main.getByText('Connection lost.').waitFor({timeout:20000});mode='ok';await main.getByText('Live research with OpenStreetMap and Gemini').waitFor();const before=gets;await go('/today');await page.waitForTimeout(4500);assert.ok(gets-before<=1,'no polling outside outreach');
  await page.setViewportSize({width:390,height:844});await go('/outreach');await team.waitFor();await shot('67-live-phone');for(const p of ['/rules','/outbox','/leads']){await go('/outreach'+p);await flat()}
  assert.deepEqual(errors,[]);console.log('PASS: the pages follow the server, confirm only what it confirmed, approve the text that was read, and keep the example data apart.');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
