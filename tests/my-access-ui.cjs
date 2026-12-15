const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist');
const user={id:'u1',tenant_id:'t1',name:'Team member',email:'test@example.test',role:'sales_manager'};
const bootstrap={user,workspace:{id:'t1',name:'Workspace',onboarded:true},version:1,settings:{automation:true},rfqs:[],products:[],customers:[],team:[{...user,platform_role:'staff'}],jobs:[],employees:[],employee_runs:[],mailboxes:[],integrations:{},requirements:[]};
const server=http.createServer((req,res)=>{const file=path.join(root,req.url.startsWith('/assets/')?req.url:'index.html');res.setHeader('Content-Type',file.endsWith('.css')?'text/css':file.endsWith('.js')?'application/javascript':'text/html');try{res.end(fs.readFileSync(file))}catch{res.statusCode=404;res.end()}});
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 await page.addInitScript(()=>localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test'})));
 await page.route('**/api/v1/**',async route=>{const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,OPTIONS'};if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});const p=new URL(route.request().url()).pathname;return route.fulfill({headers,json:{data:p.endsWith('/changes')?{changed:false}:bootstrap}})});
 await page.goto(`http://127.0.0.1:${server.address().port}/#/today`);
 await page.getByRole('button',{name:'My access: Sales manager'}).click();
 const dialog=page.getByRole('dialog',{name:'My access'});await dialog.getByText('Sales manager',{exact:true}).waitFor();
 await dialog.getByText('Workspace RFQs').waitFor();await dialog.getByText(/Reporting-team restrictions are not configured/).waitFor();
 await dialog.getByText('Account owner only').waitFor();assert.equal(await dialog.getByRole('button',{name:'Manage team roles'}).count(),0);
 await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
 await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'My access: Sales manager'}).click();await dialog.getByText('Sales manager',{exact:true}).waitFor();
 console.log('PASS: role and current access are visible on desktop and mobile without claiming team restrictions.');
 }finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}})().catch(error=>{console.error(error);process.exitCode=1;server.close()});
