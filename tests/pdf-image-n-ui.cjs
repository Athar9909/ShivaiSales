// Real PDF: lines that say "Image N" show picture N of the page.
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist');
// Real customer PDF (not stored in the repo): set PDF_SAMPLE to its path. "Image N" lines must show picture N.
const sample=process.env.PDF_SAMPLE||'C:/Users/admin/.claude/uploads/795d7495-65ca-46b3-94e3-e0b46310754d/ac560d7e-RFQ_Reference_Images_05.pdf';
if(!fs.existsSync(sample)){console.log('SKIP: sample PDF not found:',sample);process.exit(0)}
const pdfBytes=fs.readFileSync(sample);
const user={id:'owner',name:'Owner',email:'owner@example.test',role:'administrator'};
const base={review:'pending',omitted:false,specs:{},match:null,differences:[],candidates:[],availability:{available:10},discount:0,price_override:null,unit:'pcs',score:null,product_id:null,price:0,quantity:5};
const src=(n,text)=>({attachment_id:'a1',file:'RFQ_Reference_Images_05.pdf',page:1,image:true,excerpt:text});
const lines=[
 {...base,id:'l1',description:'Ergonomic high-back office chair with headrest, light grey/white mesh',source:src(1,'Image 1: Ergonomic high-back office chair with headrest, light grey/white mesh seat and back')},
 {...base,id:'l2',description:'Blue shell chair with chrome sled base',source:src(2,'Image 2: Blue shell chair with chrome sled base')},
 {...base,id:'l4',description:'Counter-height bar stool with arms',source:src(4,'Image 4: Counter-height bar stool with arms and sled base')},
 {...base,id:'l5',description:'Tan leather executive chair',source:src(5,'Image 5: Tan leather executive chair')},
];
const rfq={id:'r1',number:'RFQ-1',subject:'Reference images',status:'needs_review',customer:'Buyer',contact:'Buyer',customer_email:'buyer@example.test',owner:'Owner',received_at:new Date().toISOString(),lines,quote:null,attachments:[{id:'a1',name:'RFQ_Reference_Images_05.pdf',sha256:'x',size:pdfBytes.length}],comments:[],history:[],jobs:[],job_events:[],body:'Please quote'};
const bootstrap={user,workspace:{id:'w1',name:'Workspace',onboarded:true},version:1,features:{},settings:{company:'Company',automation:true},products:[],rfqs:[],customers:[],team:[user],jobs:[],employees:[],employee_runs:[],mailboxes:[],integrations:{},requirements:[]};
const server=http.createServer((req,res)=>{const f=path.join(root,req.url.startsWith('/assets/')?req.url:'index.html');res.setHeader('Content-Type',f.endsWith('.css')?'text/css':f.endsWith('.js')?'application/javascript':f.endsWith('.mjs')?'application/javascript':'text/html');try{res.end(fs.readFileSync(f))}catch{res.statusCode=404;res.end()}});
// Items on the RFQ page are closed until clicked: open them all before checking their details.
async function openItems(page){await page.locator('.requirement').first().waitFor();const all=page.getByRole('button',{name:'Expand all'});if(await all.count())await all.click();else{const one=page.locator('.requirement-chevron[aria-expanded="false"]').first();if(await one.count())await one.click()}await page.locator('.requirement-body').first().waitFor()}
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const page=await browser.newPage({viewport:{width:1440,height:1200}});
 await page.addInitScript(()=>localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test'})));
 await page.route('**/api/v1/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(p.endsWith('/attachments/a1'))return route.fulfill({headers,contentType:'application/pdf',body:pdfBytes});
  return route.fulfill({headers,json:{data:p.endsWith('/rfqs/r1')?rfq:p.endsWith('/changes')?{version:1,changed:false}:p.includes('/discussion')?[]:bootstrap}})});
 await page.goto(`http://127.0.0.1:${server.address().port}/#/rfqs/r1`);await openItems(page);
 const shown={};
 for(const id of ['l1','l2','l4','l5']){
  const line=page.locator('#line-'+id);const img=line.locator('.customer-reference img[alt="Customer\'s product reference"]');
  await img.waitFor({timeout:30000});assert.equal(await line.getByText('No image was identified').count(),0,id+': a picture is shown');
  shown[id]=await img.getAttribute('src');
 }
 // Every line shows a different picture, and it is the one its "Image N" names: compare with the chooser's N-th picture.
 assert.equal(new Set(Object.values(shown)).size,4,'four lines, four different pictures');
 const choices=await page.locator('#line-l1').getByRole('button',{name:/Choose a (PDF image|different picture)/});await choices.click();
 const thumbs=await page.locator('#line-l1 .reference-choices img').evaluateAll(list=>list.map(i=>i.src));assert.equal(thumbs.length,5,'five pictures on the page');
 assert.deepEqual([shown.l1,shown.l2,shown.l4,shown.l5],[thumbs[0],thumbs[1],thumbs[3],thumbs[4]],'Image 1, 2, 4 and 5 show pictures 1, 2, 4 and 5 of the page');
 if(process.env.SHOTS)await page.screenshot({path:path.join(process.env.SHOTS,'pdf-image-n.png'),fullPage:false});
 console.log('PASS: "Image N" lines show the Nth picture of the real customer PDF.');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
