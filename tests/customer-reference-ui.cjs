const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {zipSync,strToU8}=require('fflate'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const xml=s=>strToU8(s),png=Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR8sAAAAASUVORK5CYII=','base64'));
const rels=body=>xml(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${body}</Relationships>`);
const img=(row,id)=>`<xdr:oneCellAnchor><xdr:from><xdr:col>2</xdr:col><xdr:row>${row-1}</xdr:row></xdr:from><xdr:pic><a:blip r:embed="${id}"/></xdr:pic></xdr:oneCellAnchor>`;
const workbook=Buffer.from(zipSync({
 'xl/workbook.xml':xml('<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Sheet1" r:id="r1"/></sheets></workbook>'),
 'xl/_rels/workbook.xml.rels':rels('<Relationship Id="r1" Target="worksheets/sheet1.xml"/>'),
 'xl/worksheets/sheet1.xml':xml('<worksheet xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetData><row r="5"><c r="B5" t="inlineStr"><is><t>Executive chair</t></is></c></row><row r="6"><c r="B6" t="inlineStr"><is><t>Writing desk</t></is></c></row><row r="7"><c r="B7" t="inlineStr"><is><t>Two chairs</t></is></c></row></sheetData><drawing r:id="d1"/></worksheet>'),
 'xl/worksheets/_rels/sheet1.xml.rels':rels('<Relationship Id="d1" Target="../drawings/drawing1.xml"/>'),
 'xl/drawings/drawing1.xml':xml(`<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${img(5,'i1')}${img(7,'i2')}${img(7,'i3')}</xdr:wsDr>`),
 'xl/drawings/_rels/drawing1.xml.rels':rels('<Relationship Id="i1" Target="../media/image1.png"/><Relationship Id="i2" Target="../media/image2.png"/><Relationship Id="i3" Target="../media/image3.png"/>'),
 'xl/media/image1.png':png,'xl/media/image2.png':png,'xl/media/image3.png':png,
}));
const docx=Buffer.from(zipSync({'word/document.xml':xml('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body><w:p><w:r><w:t>Visitor chair in brown</w:t><w:drawing><a:blip r:embed="img1"/></w:drawing></w:r></w:p></w:body></w:document>'),'word/_rels/document.xml.rels':rels('<Relationship Id="img1" Target="media/image1.png"/>'),'word/media/image1.png':png}));
const user={id:'u1',name:'Owner',email:'owner@example.test',role:'administrator'},product={id:'p1',name:'Product',sku:'P1',price:10000,stock:5,kind:'chair',color:'Black',availability:{available:5}};
const line=(id,description,source)=>({id,description,quantity:1,unit:'pcs',product_id:'p1',product_name:'Product',sku:'P1',price:10000,price_override:null,score:55,discount:0,review:'pending',omitted:false,specs:{},source,differences:[],candidates:[],availability:{available:5}});
const lines=[line('l1','Executive chair',{attachment_id:'a1',file:'request.xlsx',sheet:'Sheet1',row:4,excerpt:'Executive chair | 1'}),line('l2','Writing desk',{attachment_id:'a1',file:'request.xlsx',sheet:'Sheet1',row:6,excerpt:'Writing desk | 1'}),line('l3','Two chairs',{attachment_id:'a1',file:'request.xlsx',sheet:'Sheet1',row:7,excerpt:'Two chairs | 1'}),line('l4','Visitor chair in brown',{attachment_id:'a2',file:'request.docx',excerpt:'Visitor chair in brown'}),line('l5','White table',{type:'email',excerpt:'Please quote 3 white tables'}),line('l6','Legacy product',{attachment_id:'a3',file:'old.xls',excerpt:'Legacy product, quantity 1'})];
const rfq={id:'r1',number:'RFQ-1',subject:'Test',status:'needs_review',customer:'Buyer',contact:'Buyer',customer_email:'test@example.test',owner:'Owner',received_at:new Date().toISOString(),body:'Hello',lines,quote:null,attachments:[{id:'a1',name:'request.xlsx',sha256:crypto.createHash('sha256').update(workbook).digest('hex')},{id:'a2',name:'request.docx'},{id:'a3',name:'old.xls'}],comments:[],history:[],jobs:[],job_events:[]};
const bootstrap={user,workspace:{id:'w1',name:'Workspace',onboarded:true},version:1,settings:{automation:true},products:[product],rfqs:[],customers:[],team:[user],jobs:[],employees:[],employee_runs:[],mailboxes:[],integrations:{},requirements:[]};
const root=path.resolve(__dirname,'../dist'),server=http.createServer((req,res)=>{const file=path.join(root,req.url.startsWith('/assets/')?req.url:'index.html');res.setHeader('Content-Type',file.endsWith('.css')?'text/css':file.endsWith('.js')?'application/javascript':'text/html');try{res.end(fs.readFileSync(file))}catch{res.statusCode=404;res.end()}});
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const page=await browser.newPage(),requests=[];let failWorkbook=false,holdWorkbook=false,releaseWorkbook;await page.addInitScript(()=>localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test'})));
 await page.route('**/api/v1/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});requests.push(p);if(p.endsWith('/attachments/a1')){if(holdWorkbook){await new Promise(resolve=>{releaseWorkbook=resolve});return route.fulfill({status:503,headers,json:{message:'Attachment temporarily unavailable'}})}return failWorkbook?route.fulfill({status:503,headers,json:{message:'Attachment temporarily unavailable'}}):route.fulfill({headers,contentType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',body:workbook})}if(p.endsWith('/attachments/a2'))return route.fulfill({headers,contentType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',body:docx});if(p.endsWith('/attachments/a3'))return route.fulfill({headers,contentType:'application/vnd.ms-excel',body:'legacy xls bytes'});return route.fulfill({headers,json:{data:p.endsWith('/rfqs/r1')?rfq:p.endsWith('/changes')?{version:1,changed:false}:bootstrap}})});
 await page.goto(`http://127.0.0.1:${server.address().port}/#/rfqs/r1`);
 const ref=label=>page.locator('.requirement').filter({has:page.getByRole('heading',{name:label,exact:true})}).locator('.customer-reference');
 const chair=ref('Executive chair');await chair.getByAltText("Customer's product reference").waitFor();await chair.getByText(/row 5/).waitFor();assert.ok(await chair.getByAltText("Customer's product reference").evaluate(img=>img.naturalWidth>0));
 await page.locator('.requirement').filter({has:page.getByRole('heading',{name:'Executive chair',exact:true})}).getByRole('button',{name:/request.xlsx, row 5/}).waitFor();
 const desk=ref('Writing desk');await desk.getByText('No image was confidently linked to this item.').waitFor();await desk.getByText('Writing desk | 1').waitFor();assert.equal(await desk.locator(':scope > img').count(),0);
 const multiple=ref('Two chairs');await multiple.getByRole('button',{name:'Select document image 1'}).waitFor();assert.equal(await multiple.locator(':scope > img').count(),0);await multiple.getByRole('button',{name:'Select document image 1'}).click();await multiple.getByAltText("Customer's product reference").waitFor();
 await ref('Visitor chair in brown').getByAltText("Customer's product reference").waitFor();
 await ref('White table').getByText('Please quote 3 white tables').waitFor();
 await ref('Legacy product').getByText('Image preview is not available for this file type.').waitFor();await ref('Legacy product').getByText('Legacy product, quantity 1').waitFor();
 if(process.env.SCREENSHOT){await ref('Executive chair').scrollIntoViewIfNeeded();await page.screenshot({path:process.env.SCREENSHOT});}
 assert.equal(requests.filter(p=>p.endsWith('/attachments/a1')).length,1,'the workbook is fetched once for all lines');
 failWorkbook=true;await page.reload();
 const retryChair=ref('Executive chair');await retryChair.getByRole('button',{name:'Retry preview'}).waitFor();
 const picker=retryChair.locator('input[type="file"]');
 await picker.setInputFiles({name:'wrong.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:Buffer.from('wrong')});
 await retryChair.getByText(/does not match the customer attachment/).waitFor();
 await picker.setInputFiles({name:'request.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:workbook});
 await retryChair.getByAltText("Customer's product reference").waitFor();
 await retryChair.getByText('Original file verified on this device.').waitFor();
 await ref('Writing desk').getByText('No image was confidently linked to this item.').waitFor();
 await ref('Two chairs').getByRole('button',{name:'Select document image 1'}).waitFor();
 holdWorkbook=true;failWorkbook=false;await page.reload();
 for(let i=0;i<100&&!releaseWorkbook;i++)await new Promise(r=>setTimeout(r,50));assert.ok(releaseWorkbook,'workbook request should be pending');
 const waitingChair=ref('Executive chair');await waitingChair.locator('input[type=file]').setInputFiles({name:'request.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',buffer:workbook});
 await waitingChair.getByAltText("Customer's product reference").waitFor();await waitingChair.getByText('Original file verified on this device.').waitFor();
 if(releaseWorkbook)releaseWorkbook();await page.waitForTimeout(500);await waitingChair.getByText('Original file verified on this device.').waitFor();
 console.log('PASS: XLSX row pictures, ambiguous choice, DOCX pictures, email text, legacy fallback, and shared attachment cache.');
 }finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}})().catch(error=>{console.error(error);process.exitCode=1;server.close()});
