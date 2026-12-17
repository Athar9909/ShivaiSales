// Browser test of an employee report: the quotation employee lists the quotations it prepared.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist'),user={id:'u1',name:'Sales Owner',email:'owner@example.test',role:'administrator',platform_role:'tenant'};
const nora={id:'e3',key:'sales-quotation',name:'Nora',title:'Quotation Specialist',kind:'digital',stage:'quotation',active:true,tools:[],run_count:2,custom:false};
const bootstrap={user,workspace:{id:'ws',name:'Workspace',onboarded:true},settings:{automation:true,currency:'AED'},rfqs:[],products:[],customers:[],team:[user],jobs:[],mailboxes:[],employees:[nora],employee_runs:[],integrations:{},requirements:[]};
const report={employee:{...nora,stage_label:'Quotation'},days:14,totals:{tasks:2,completed:2,in_progress:0,failed:0,actions:2,replies:0,replies_answered:0,rfqs:2,tasks_in_window:2,actions_in_window:2},completion_rate:100,first_active:'2026-12-15T10:00:00Z',last_active:'2026-12-17T10:00:00Z',
 daily:[{date:'2026-12-17',tasks:2,actions:2}],tasks_by_type:[],actions_by_type:[],replies_by_kind:[],timeline:[],customers:{},
 rfqs:[{rfq_id:'r1',number:'RFQ-2612-1060',tasks:1,actions:1,replies:0,last_at:'2026-12-17T10:00:00Z'}],
 quotations:[{quote_id:'q2',number:'QT-2612-1060',version:2,status:'awaiting_approval',totals:{total:189000},created_at:'2026-12-17T10:00:00Z',rfq_id:'r1',rfq_number:'RFQ-2612-1060',customer:'Athar Ahmad'},{quote_id:'q1',number:'QT-2612-1058',version:1,status:'sent',totals:{total:420000},created_at:'2026-12-16T10:00:00Z',rfq_id:'r2',rfq_number:'RFQ-2612-1058',customer:'Acme'}]};
const types={'.css':'text/css','.js':'application/javascript','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{const name=req.url.startsWith('/assets/')?req.url:'index.html',file=path.join(root,name);res.setHeader('Content-Type',types[path.extname(file)]||'text/html');try{res.end(fs.readFileSync(file))}catch{res.statusCode=404;res.end()}});
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{const page=await browser.newPage({viewport:{width:1440,height:1000}});
  await page.addInitScript(()=>{localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test',email:'owner@example.test'}))});
  await page.route('**/api/v1/sales/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});let data=bootstrap;
   if(p.endsWith('/employees/e3/report'))data=report;else if(p.endsWith('/activity'))data=[];else if(p.endsWith('/changes'))data={changed:false};else if(p.endsWith('/assistant/history'))data=[];
   return route.fulfill({headers,json:{data}})});
  await page.goto(`http://127.0.0.1:${server.address().port}/#/agents/e3`);
  const card=page.locator('.list-card',{hasText:'Quotations prepared'});await card.waitFor();
  const rows=card.locator('tbody tr');assert.equal(await rows.count(),2);
  const first=await rows.first().innerText();assert.match(first,/QT-2612-1060/);assert.match(first,/v2/);assert.match(first,/RFQ-2612-1060/);assert.match(first,/Athar Ahmad/);assert.match(first,/1,890/);
  assert.equal(await page.getByRole('heading',{name:'RFQs supported'}).count(),0,'the quotation employee shows quotations, not RFQs');
  if(process.env.SHOTS)await card.screenshot({path:path.join(process.env.SHOTS,'nora-quotations.png')});
  console.log('PASS: the quotation employee report lists its quotations with RFQ, customer, amount and status.');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)});
