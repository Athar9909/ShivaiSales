// Real Excel BOQ (not stored in the repo): set XLSX_SAMPLE. Each item row shows the picture anchored to that row.
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist');
// Real Excel BOQ (not stored in the repo): set XLSX_SAMPLE. Each item row shows the picture anchored to that row.
const sample=process.env.XLSX_SAMPLE||'C:/Users/admin/AppData/Local/Temp/claude/s/388959292090/scratchpad/eml/Loose Furnitures BOQ_Mapei.xlsx';
if(!fs.existsSync(sample)){console.log('SKIP: sample xlsx not found:',sample);process.exit(0)}
const xlsxBytes=fs.readFileSync(sample);
const {execFileSync}=require('node:child_process');
// Sheet rows to check -> the picture file anchored to that row inside the workbook (read by python, independent of the app).
const rowsToCheck={17:'image11.png',43:'image35.png',45:'image53.jpeg',62:'image44.png',11:'image6.png'};
const expected=JSON.parse(execFileSync('python',['-c',`import zipfile,hashlib,json,sys\nz=zipfile.ZipFile(sys.argv[1]);print(json.dumps({r:hashlib.sha256(z.read('xl/media/'+n)).hexdigest() for r,n in json.loads(sys.argv[2]).items()}))`,sample,JSON.stringify(rowsToCheck)]).toString());
const esbuild=require('esbuild'),os=require('node:os');
const bundle=esbuild.buildSync({entryPoints:[path.resolve(__dirname,'../src/officeReferenceImages.ts')],bundle:true,format:'iife',globalName:'Office',write:false}).outputFiles[0].text;
const user={id:'owner',name:'Owner',email:'owner@example.test',role:'administrator'};
const base={review:'pending',omitted:false,specs:{},match:null,differences:[],candidates:[],availability:{available:10},discount:0,price_override:null,unit:'Nos',score:null,product_id:null,price:0,quantity:2};
const types={'.css':'text/css','.js':'application/javascript','.mjs':'application/javascript'};
const server=http.createServer((req,res)=>{const f=path.join(root,req.url.startsWith('/assets/')?req.url:'index.html');res.setHeader('Content-Type',types[path.extname(f)]||'text/html');try{res.end(fs.readFileSync(f))}catch{res.statusCode=404;res.end()}});
// Items on the RFQ page are closed until clicked: open them all before checking their details.
async function openItems(page){await page.locator('.requirement').first().waitFor();const all=page.getByRole('button',{name:'Expand all'});if(await all.count())await all.click();else{const one=page.locator('.requirement-chevron[aria-expanded="false"]').first();if(await one.count())await one.click()}await page.locator('.requirement-body').first().waitFor()}
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 // The item text of each row, as ShivAi saves it: read from the workbook itself.
 const reader=await browser.newPage();await reader.goto('about:blank');await reader.addScriptTag({content:bundle});
 const texts=await reader.evaluate(async({b64,rows})=>{const bin=Uint8Array.from(atob(b64),c=>c.charCodeAt(0)),idx=Office.extractOfficeReference(bin.buffer,'spreadsheet');return Object.fromEntries(rows.map(r=>[r,idx.rows.find(x=>x.row===r)?.text||'']))},{b64:xlsxBytes.toString('base64'),rows:Object.keys(rowsToCheck).map(Number)});await reader.close();
 for(const r of Object.keys(rowsToCheck))assert.ok(texts[r],'row '+r+' has text');
 // ShivAi's saved row number is one less than the sheet row; the page finds the real row by the text.
 const lines=Object.keys(rowsToCheck).map(r=>({...base,id:'l'+r,description:texts[r].split(' | ')[1]||texts[r],source:{attachment_id:'a1',type:'attachment',file:'Loose Furnitures BOQ_Mapei.xlsx',sheet:'Sheet1',row:Number(r)-1,excerpt:texts[r]}}));
 const rfq={id:'r1',number:'RFQ-1',subject:'BOQ',status:'needs_review',customer:'Buyer',contact:'Buyer',customer_email:'buyer@example.test',owner:'Owner',received_at:new Date().toISOString(),lines,quote:null,attachments:[{id:'a1',name:'Loose Furnitures BOQ_Mapei.xlsx',sha256:'x',size:xlsxBytes.length}],comments:[],history:[],jobs:[],job_events:[],body:'Please quote'};
 const bootstrap={user,workspace:{id:'w1',name:'Workspace',onboarded:true},version:1,features:{},settings:{company:'Company',automation:true},products:[],rfqs:[],customers:[],team:[user],jobs:[],employees:[],employee_runs:[],mailboxes:[],integrations:{},requirements:[]};
 const page=await browser.newPage({viewport:{width:1440,height:1200}});
 await page.addInitScript(()=>localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test'})));
 await page.route('**/api/v1/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(p.endsWith('/attachments/a1'))return route.fulfill({headers,contentType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',body:xlsxBytes});
  return route.fulfill({headers,json:{data:p.endsWith('/rfqs/r1')?rfq:p.endsWith('/changes')?{version:1,changed:false}:p.includes('/discussion')?[]:bootstrap}})});
 await page.goto(`http://127.0.0.1:${server.address().port}/#/rfqs/r1`);await openItems(page);
 for(const row of Object.keys(rowsToCheck)){
  const line=page.locator('#line-l'+row),img=line.locator('.customer-reference img[alt="Customer\'s product reference"]');
  try{await img.waitFor({timeout:45000})}catch(e){console.error('row '+row+':',(await line.locator('.customer-reference').innerText()).slice(0,300));throw e}
  const digest=await img.evaluate(async el=>{const r=await fetch(el.src),b=await r.arrayBuffer(),h=await crypto.subtle.digest('SHA-256',b);return [...new Uint8Array(h)].map(x=>x.toString(16).padStart(2,'0')).join('')});
  assert.equal(digest,expected[row],'row '+row+' shows '+rowsToCheck[row]);
 }
 if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'xlsx-rows.png')});
 console.log('PASS: each item row of the real Excel BOQ shows the picture anchored to that row.');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
