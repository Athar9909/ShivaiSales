// Browser test of instant pages: saved data shows at once (also after a reload), the latest loads in the
// background and appears by itself, and the saved data is wiped when the session ends.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist'),user={id:'u1',name:'Sales Owner',email:'owner@example.test',role:'administrator',platform_role:'tenant'};
let version=1;
const bootstrap=()=>({user,version,workspace:{id:'ws',name:'Workspace',onboarded:true},settings:{automation:true,currency:'AED'},rfqs:[],products:[],customers:[],team:[user],jobs:[],mailboxes:[],employees:[],employee_runs:[],integrations:{},requirements:[]});
const event=(id,digest)=>({id,actor:'Maya',action:'rfq.created',entity:null,at:new Date().toISOString(),details:{},digest});
let events=[event('a1','firstsaved000')],slow=900;
const types={'.css':'text/css','.js':'application/javascript','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{const name=req.url.startsWith('/assets/')?req.url:'index.html',file=path.join(root,name);res.setHeader('Content-Type',types[path.extname(file)]||'text/html');try{res.end(fs.readFileSync(file))}catch{res.statusCode=404;res.end()}});
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{const context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage();
  await context.addInitScript(()=>{if(!localStorage.getItem('shivai-sales-platform-session'))localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test',email:'owner@example.test'}))});
  await page.route('**/api/v1/sales/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   let data=bootstrap();
   if(p.endsWith('/changes'))data={changed:Number(new URL(req.url()).searchParams.get('since'))<version};
   else if(p.endsWith('/activity')){await new Promise(r=>setTimeout(r,slow));data=events}
   else if(p.endsWith('/operations'))data={metrics:{running:0,queued:0,completed_today:0,completed_week:0,average_ms:0},active:[],attention:[],recent:[],triage:{received_today:0,requirements_today:0,filtered_today:0,awaiting_pickup:0},monitor:{employee:{name:'Vera'},checks_today:0,retries_today:0,escalated_today:0,max_attempts:3},employees:[]};
   else if(p.endsWith('/assistant/history'))data=[];else if(p.endsWith('/assistant/settings'))data={settings:{auto_speak:true}};
   else if(p.endsWith('/bootstrap'))await new Promise(r=>setTimeout(r,slow));
   return route.fulfill({headers,json:{data}})});
  const base=`http://127.0.0.1:${server.address().port}/`;
  // First visit: the activity page loads.
  await page.goto(base+'#/activity');await page.getByText('firstsaved').waitFor({timeout:10000});
  // Leave and come back: the saved copy shows at once, before the slow API answers.
  await page.evaluate(()=>{location.hash='/today'});await page.waitForTimeout(300);
  let t=Date.now();await page.evaluate(()=>{location.hash='/activity'});await page.getByText('firstsaved').waitFor({timeout:400});assert.ok(Date.now()-t<400,'opens instantly on return');
  // A new page opens at the top; a change inside the same page keeps the place.
  await page.evaluate(()=>{document.body.style.minHeight='6000px';window.scrollTo(0,1500)});await page.waitForTimeout(100);
  await page.evaluate(()=>{location.hash='/rfqs'});await page.waitForTimeout(300);assert.equal(await page.evaluate(()=>window.scrollY),0,'a new page opens at the top');
  await page.evaluate(()=>window.scrollTo(0,1500));await page.evaluate(()=>{location.hash='/rfqs?view=attention'});await page.waitForTimeout(300);
  assert.equal(await page.evaluate(()=>window.scrollY),1500,'changing a filter on the same page keeps the place');
  await page.evaluate(()=>{document.body.style.minHeight='';location.hash='/activity'});await page.getByText('firstsaved').waitFor();
  // Something changes on the server: the page updates by itself.
  events=[event('a2','newfromsrv000'),...events];version=2;
  await page.getByText('newfromsrv').waitFor({timeout:20000});
  // Reload the browser tab with a very slow API: the app and the page still open at once from the saved copy.
  slow=4000;await page.reload();t=Date.now();
  await page.getByText('newfromsrv').waitFor({timeout:1500});const opened=Date.now()-t;assert.ok(opened<1500,'opens from the saved copy after a reload: '+opened+'ms');
  assert.equal(await page.getByText('Connecting to your workspace').count(),0,'no start-up wait screen');
  if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'instant-reload.png')});
  // When the session ends, the saved data on this device is wiped.
  slow=0;await page.evaluate(()=>window.dispatchEvent(new Event('session-expired')));await page.waitForTimeout(500);
  const left=await page.evaluate(()=>new Promise(resolve=>{const r=indexedDB.open('shivai-sales-cache');r.onsuccess=()=>{const tx=r.result.transaction('entries','readonly'),c=tx.objectStore('entries').count();c.onsuccess=()=>resolve(c.result)}}));
  assert.equal(left,0,'saved data is wiped when the session ends');
  console.log('PASS: pages open instantly from saved data (also after a reload), update by themselves in the background, and the saved data is wiped when the session ends.');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)});
