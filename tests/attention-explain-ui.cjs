// Browser test with a mocked API: stopped workflows read in plain words, and a
// connection problem shows that ShivAi will retry by itself.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist'),user={id:'u1',name:'Sales Owner',email:'owner@example.test',role:'administrator',platform_role:'tenant'};
const bootstrap={user,workspace:{id:'ws',name:'Workspace',onboarded:true},settings:{automation:true,currency:'AED'},rfqs:[],products:[],customers:[],team:[user],jobs:[],mailboxes:[],employees:[],employee_runs:[],integrations:{},requirements:[]};
const soon=new Date(Date.now()+8*60000).toISOString(),earlier=new Date(Date.now()-4*3600000).toISOString();
const row=(id,number,subject,explain)=>({job_id:id,rfq_id:'r'+id,number,customer:'Athar Ahmad',subject,job_status:'needs_attention',stage:'intake',attention:{issues:[explain.technical]},explain,retries:0,updated_at:earlier,steps:[]});
const operations={metrics:{running:0,queued:0,completed_today:0,completed_week:0,average_ms:0},active:[],recent:[],triage:{received_today:0,requirements_today:0,filtered_today:0,awaiting_pickup:0},monitor:{employee:{name:'Monitor'},checks_today:0,retries_today:0,escalated_today:0,max_attempts:3},employees:[],attention:[
  row('j1','RFQ-2612-1058','Enquiry',{kind:'system',title:'A connection problem on our side paused this',message:'ShivAi lost its connection while reading the enquiry and its attachments. This is not caused by the enquiry or your data, and nothing was lost.',next:'',retry_at:soon,auto_retries:0,technical:'CRM request failed'}),
  row('j2','RFQ-2612-1061','Office chairs',{kind:'needs_you',title:'ShivAi needs your help matching the items to your catalogue',message:'2 of 4 items have no matching product in your catalogue.',next:'Fix what is described above on the RFQ (for example add the missing product to the catalogue), then press “Retry”. Or press “Do manually” to prepare it yourself.',retry_at:null,auto_retries:0,technical:'2 of 4 items have no matching product in your catalogue.'}),
]};
const types={'.css':'text/css','.js':'application/javascript','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{const name=req.url.startsWith('/assets/')?req.url:'index.html',file=path.join(root,name);res.setHeader('Content-Type',types[path.extname(file)]||'text/html');try{res.end(fs.readFileSync(file))}catch{res.statusCode=404;res.end()}});
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{const page=await browser.newPage({viewport:{width:1440,height:1000}});
  await page.addInitScript(()=>{localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test',email:'owner@example.test'}))});
  await page.route('**/api/v1/sales/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});let data=bootstrap;
   if(p.endsWith('/operations'))data=operations;else if(p.endsWith('/activity'))data=[];else if(p.endsWith('/changes'))data={changed:false};else if(p.endsWith('/assistant/history'))data=[];
   return route.fulfill({headers,json:{data}})});
  await page.goto(`http://127.0.0.1:${server.address().port}/#/today`);
  const card=page.locator('.attention-workflows');await card.waitFor();
  const text=await card.innerText();
  assert.match(text,/A connection problem on our side paused this/);
  assert.match(text,/ShivAi will try again by itself at \d\d:\d\d/);
  assert.match(text,/Try again now/);
  assert.match(text,/2 of 4 items have no matching product/);
  assert.doesNotMatch(text,/Orchestrator|agent runtime|CRM request|attempts/i);
  assert.equal((await card.locator('.badge').innerText()).trim(),'1','only the item that needs a person is counted');
  if(process.env.SHOT)await card.screenshot({path:process.env.SHOT});
  console.log('PASS: stopped workflows read in plain words, and connection problems show the automatic retry.');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
