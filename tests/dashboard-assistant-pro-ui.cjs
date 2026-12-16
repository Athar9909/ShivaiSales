// Browser test of the home assistant with a mocked API: the agent's steps, an
// action held by the server that runs only on Allow, Reject, and prepared PDFs.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist'),user={id:'u1',name:'Sales Owner',email:'owner@example.test',role:'administrator',platform_role:'tenant'};
const bootstrap={user,workspace:{id:'ws',name:'Workspace',onboarded:true},settings:{automation:true,currency:'AED'},rfqs:[],products:[],customers:[],team:[user],jobs:[],mailboxes:[{id:'m1',email:'owner@example.test',owner_id:'u1'}],employees:[],employee_runs:[],integrations:{},requirements:[]};
const operations={metrics:{running:0,queued:0,completed_today:0,completed_week:0,average_ms:0},active:[],attention:[],recent:[],triage:{received_today:0,requirements_today:0,filtered_today:0,awaiting_pickup:0},monitor:{employee:{name:'Monitor'},checks_today:0,retries_today:0,escalated_today:0,max_attempts:3},employees:[]};
const types={'.css':'text/css','.js':'application/javascript','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{const name=req.url.startsWith('/assets/')?req.url:'index.html',file=path.join(root,name);res.setHeader('Content-Type',types[path.extname(file)]||'text/html');try{res.end(fs.readFileSync(file))}catch{res.statusCode=404;res.end()}});
const emailAction={id:'a1',name:'send_email',title:'Send this email',preview:{from:'owner@example.test',to:'buyer@example.test',subject:'Your quotation',body:'Hello buyer,\nHere is the quotation.'}};
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{const page=await browser.newPage({viewport:{width:1440,height:1000}}),calls=[];let opened=0;
  await page.addInitScript(()=>{localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test',email:'owner@example.test'}));window.open=()=>{window.__opened=(window.__opened||0)+1;return null}});
  await page.route('**/api/v1/sales/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});let data=bootstrap;
   if(p.endsWith('/operations'))data=operations;else if(p.endsWith('/activity'))data=[];else if(p.endsWith('/changes'))data={changed:false};else if(p.endsWith('/assistant/history'))data=[];
   else if(p.endsWith('/assistant/document'))data={name:'sample.txt',text:'Reference BLUE-482',mode:'text',truncated:false};
   else if(p.endsWith('/assistant/chat')){const body=req.postDataJSON();calls.push({path:p,body});
    if(body.message.includes('email'))data={answer:'I wrote the follow-up to the buyer.',steps:[{tool:'search_rfqs',label:'Searched RFQs',ok:true},{tool:'get_rfq',label:'Opened an RFQ',ok:true}],files:[],action:emailAction};
    else if(body.message.includes('invoice'))data={answer:'Your draft invoice is ready.',steps:[{tool:'create_pdf',label:'Prepared a PDF',ok:true}],files:[{id:'f1',title:'Draft invoice'}],action:null};
    else data={answer:'The reference is BLUE-482.',steps:[],files:[],action:null}}
   else if(p.endsWith('/assistant/actions/a1/allow')){calls.push({path:p});data={answer:'Sent to buyer@example.test.',steps:[],files:[],action:null,action_status:'completed'}}
   else if(p.endsWith('/assistant/actions/a1/reject')){calls.push({path:p});data={answer:'Okay, I have not sent it.',steps:[],files:[],action:null}}
   else if(p.endsWith('/assistant/files/f1')){calls.push({path:p});return route.fulfill({headers:{...headers,'content-type':'application/pdf'},body:'%PDF-1.4 test'})}
   return route.fulfill({headers,json:{data}})});
  await Promise.all([page.waitForResponse(r=>r.url().includes('/assistant/history')),page.goto(`http://127.0.0.1:${server.address().port}/#/today`)]);
  const assistant=page.getByRole('complementary',{name:'ShivAi assistant'}),input=assistant.getByLabel('Ask ShivAi assistant');await assistant.waitFor();
  async function ask(text){await input.fill(text);await assistant.getByRole('button',{name:'Send message'}).click()}
  const count=suffix=>calls.filter(c=>c.path.endsWith(suffix)).length;

  await assistant.locator('input[type=file]').setInputFiles({name:'sample.txt',mimeType:'text/plain',buffer:Buffer.from('Reference BLUE-482')});await assistant.getByText('sample.txt').waitFor();
  await ask('What is the reference?');await assistant.getByText('The reference is BLUE-482.').waitFor();assert.equal(calls[0].body.document.text,'Reference BLUE-482');

  await ask('email the buyer about their quotation');await assistant.getByText('Send this email').waitFor();
  await assistant.getByText('Searched RFQs').waitFor();await assistant.getByText('Opened an RFQ').waitFor();await assistant.getByText('buyer@example.test').first().waitFor();
  assert.equal(count('/allow'),0,'nothing runs before Allow');
  await assistant.getByRole('button',{name:'Reject'}).click();await assistant.getByText('Okay, I have not sent it.').waitFor();assert.equal(count('/reject'),1);assert.equal(count('/allow'),0);
  assert.equal(await assistant.getByRole('button',{name:'Allow'}).count(),0,'the card closes after a decision');

  await ask('email the buyer again');await assistant.getByRole('button',{name:'Allow'}).click();await assistant.getByText('Sent to buyer@example.test.').waitFor();assert.equal(count('/allow'),1);

  await ask('make an invoice');await assistant.getByText('Your draft invoice is ready.').waitFor();await assistant.getByRole('button',{name:'Draft invoice'}).click();
  await page.waitForFunction(()=>window.__opened===1);assert.equal(count('/assistant/files/f1'),1);
  console.log('PASS: agent steps, server-held action with Allow and Reject, document context and prepared PDF.');
 }finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exitCode=1});
