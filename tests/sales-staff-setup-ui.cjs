const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist'),owner='111111111111111111111111',staff='222222222222222222222222',dept='333333333333333333333333',designation='444444444444444444444444',branch='555555555555555555555555';
const user={id:owner,tenant_id:owner,name:'Owner',email:'owner@example.test',role:'administrator'};
const bootstrap={user,workspace:{id:owner,name:'Workspace',onboarded:true},version:1,settings:{automation:true},rfqs:[],products:[],customers:[],team:[{...user,platform_role:'tenant'}],jobs:[],employees:[],employee_runs:[],mailboxes:[],integrations:{},requirements:[]};
const server=http.createServer((req,res)=>{const f=path.join(root,req.url.startsWith('/assets/')?req.url:'index.html');res.setHeader('Content-Type',f.endsWith('.css')?'text/css':f.endsWith('.js')?'application/javascript':'text/html');try{res.end(fs.readFileSync(f))}catch{res.statusCode=404;res.end()}});
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),writes=[];
 await page.addInitScript(()=>localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test'})));
 await page.route('**/api/v1/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});let data=bootstrap;
 if(p.endsWith('/staff')&&req.method()==='POST'){writes.push({path:p,body:req.postDataJSON()});data={user:{id:staff,fullName:'Sales User',email:'sales@example.test'},permission:{role_name:'Sales Manager'}}}
 else if(p.endsWith('/staff'))data={staff:[]};
 else if(p.endsWith('/departments'))data={departments:[{id:dept,name:'Sales',description:'Sales'}]};
 else if(p.endsWith('/designations'))data={designations:[{id:designation,name:'Sales Manager',description:'Manager',department:{id:dept,name:'Sales'}}]};
 else if(p.endsWith('/tenants'))data={subTenants:[{user:{id:branch,fullName:'Main branch',email:'branch@example.test',isActive:true},tenantDetail:{businessName:'Main branch'}}]};
 else if(p.endsWith('/sales/team/'+staff)){writes.push({path:p,body:req.postDataJSON()});data={ok:true}}
 else if(p.endsWith('/changes'))data={version:1,changed:false};
 return route.fulfill({headers,json:{data}})});
 await page.goto(`http://127.0.0.1:${server.address().port}/#/team`);await page.getByRole('heading',{name:'Departments & Staff'}).waitFor();await page.getByRole('button',{name:'Staff',exact:true}).click();await page.getByRole('button',{name:'Add Staff',exact:true}).first().click();
 await page.getByRole('heading',{name:'Add staff member'}).waitFor();
 await page.getByPlaceholder('e.g. Priya Sharma').fill('Sales User');await page.getByPlaceholder('name@company.com').fill('sales@example.test');await page.getByPlaceholder('At least 8 characters').fill('StrongPass1!');
 const department=page.locator('select').filter({has:page.locator('option[value="'+dept+'"]')});await department.selectOption(dept);
 const designationSelect=page.locator('select').filter({has:page.locator('option[value="'+designation+'"]')});await designationSelect.selectOption(designation);
 await page.locator('#sales-crm-role').selectOption('sales_manager');await page.getByText(/Managers can see all workspace RFQs on this server/).waitFor();
 await page.getByRole('button',{name:'Add & invite'}).click();await page.waitForFunction(()=>!document.querySelector('unused-selector'));
 await page.waitForTimeout(1500);assert.equal(writes.length,2,JSON.stringify(writes));assert.deepEqual(writes[0].body.permissions,[]);assert.deepEqual(writes[1].body,{role:'sales_manager'});
 console.log('PASS: staff creation saves the Sales CRM role without requiring voice grants.');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
