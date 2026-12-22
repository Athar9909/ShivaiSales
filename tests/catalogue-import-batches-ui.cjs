// Large catalogue imports are saved in batches.
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist');
// A 400-product import is saved in batches of 150 (the server stops a single request after 30 seconds).
const os=require('node:os');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'import-')),csv=path.join(dir,'list.csv');fs.writeFileSync(csv,'sku,name,price,stock\nA,B,1,1\n');
const user={id:'owner',name:'Owner',email:'owner@example.test',role:'administrator'};
const rows=Array.from({length:400},(_,i)=>({key:':'+(i+2),sku:'SKU-'+i,name:'Product '+i,description:'',stock:null,price:100,note:'',color:'',material:'',category:'Seating',kind:'chair',image:null,action:'new',include:true,existing:null,changes:[],warnings:[],source:'CSV row '+(i+2)}));
const bootstrap={user,workspace:{id:'w1',name:'Workspace',onboarded:true},version:1,features:{},settings:{company:'Company',automation:true},products:[],rfqs:[],customers:[],team:[user],jobs:[],employees:[],employee_runs:[],mailboxes:[],integrations:{},requirements:[]};
const server=http.createServer((req,res)=>{const f=path.join(root,req.url.startsWith('/assets/')?req.url:'index.html');res.setHeader('Content-Type',f.endsWith('.css')?'text/css':f.endsWith('.js')?'application/javascript':'text/html');try{res.end(fs.readFileSync(f))}catch{res.statusCode=404;res.end()}});
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const page=await browser.newPage({viewport:{width:1440,height:1100}}),batches=[];
 await page.addInitScript(()=>localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test'})));
 await page.route('**/api/v1/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(p.endsWith('/catalogue/import/preview'))return route.fulfill({headers,json:{data:{file_name:'list.csv',mode:'catalogue',stock_columns:[],stock_column:null,rows}}});
  if(p.endsWith('/catalogue/import/apply')){const body=JSON.parse(req.postData());batches.push(body.rows.length);await new Promise(r=>setTimeout(r,150));return route.fulfill({headers,json:{data:{created:body.rows.length,updated:0,skipped:0,stock_changes:0,products:Object.fromEntries(body.rows.map(r=>[r.sku,'id-'+r.sku]))}}})}
  return route.fulfill({headers,json:{data:p.endsWith('/changes')?{version:1,changed:false}:p.includes('/assistant')?[]:bootstrap}})});
 await page.goto(`http://127.0.0.1:${server.address().port}/#/catalogue`);
 await page.getByRole('button',{name:'Import catalogue'}).click();await page.locator('input[type=file]').setInputFiles(csv);await page.locator('.import-table').waitFor();
 await page.getByRole('button',{name:/Import 400 products/}).click();
 await page.getByText(/Saving products 150 of 400|Saving products 300 of 400|Saving products 400 of 400/).first().waitFor({timeout:10000});
 await page.waitForFunction(()=>!document.querySelector('.import-table'),null,{timeout:30000});
 assert.deepEqual(batches,[150,150,100],'three requests, not one');
 await page.getByText(/400 added/).waitFor();
 console.log('PASS: a 400-product import is saved in batches of 150 and the results are added up.');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
