// Catalogue page: responsive columns, search, filters, sorting and pagination.
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist');
// The catalogue page: columns by screen width, search, filters, sorting and pages.
const user={id:'owner',name:'Owner',email:'owner@example.test',role:'administrator'};
const colours=['Black','Grey','White','Blue'],materials=['Mesh','Leather','Fabric','Wood'],categories=['Seating','Tables','Storage'];
const products=Array.from({length:130},(_,i)=>({id:'p'+i,sku:(i<60?'CHAIR-':i<100?'TABLE-':'CAB-')+String(i).padStart(3,'0'),name:(i<60?'Chair ':i<100?'Table ':'Cabinet ')+'Model '+(i+1),category:i<60?'Seating':i<100?'Tables':'Storage',description:i%10===0?'Ergonomic with headrest':'',material:materials[i%4],color:colours[i%4],finish:'',price:i===5||i===6?0:(i+1)*1000,stock:i%7===0?0:i+3,kind:'chair',lead_days:0,availability:{available:i%7===0?0:i%11===0?9:i+3},bom:i%25===0?[{sku:'X',per:1}]:null,image_url:i%2?'https://example.test/p.jpg':null,image_id:null,synced_at:'2026-12-'+String(1+i%20).padStart(2,'0')}));
const bootstrap={user,workspace:{id:'w1',name:'Workspace',onboarded:true},version:1,features:{},settings:{company:'Company',automation:true},products,rfqs:[],customers:[],team:[user],jobs:[],employees:[],employee_runs:[],mailboxes:[],integrations:{},requirements:[]};
const server=http.createServer((req,res)=>{const f=path.join(root,req.url.startsWith('/assets/')?req.url:'index.html');res.setHeader('Content-Type',f.endsWith('.css')?'text/css':f.endsWith('.js')?'application/javascript':'text/html');try{res.end(fs.readFileSync(f))}catch{res.statusCode=404;res.end()}});
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const page=await browser.newPage({viewport:{width:1830,height:1100}});
 await page.route('**/*.jpg',r=>r.fulfill({status:200,contentType:'image/gif',body:Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64')}));
 await page.addInitScript(()=>{localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test'}));sessionStorage.removeItem('shivai-catalogue-view')});
 await page.route('**/api/v1/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});return route.fulfill({headers,json:{data:p.endsWith('/changes')?{version:1,changed:false}:p.includes('/assistant')?[]:bootstrap}})});
 await page.goto(`http://127.0.0.1:${server.address().port}/#/catalogue`);
 const cards=page.locator('.catalogue-page .product-card');await cards.first().waitFor();
 const exportBtn=page.getByRole('button',{name:'Export'});
 const take=async name=>{await exportBtn.click();const [d]=await Promise.all([page.waitForEvent('download'),page.getByRole('menuitem',{name:new RegExp(name)}).click()]);const file=path.join(require('node:os').tmpdir(),'cat-'+d.suggestedFilename());await d.saveAs(file);return {name:d.suggestedFilename(),buf:fs.readFileSync(file)}};
 // The menu offers the three formats and says how many products go in.
 await exportBtn.click();assert.match(await page.getByRole('menu').innerText(),/130 products in the catalogue/);for(const f of ['Excel','CSV','PDF'])assert.equal(await page.getByRole('menuitem',{name:new RegExp(f)}).count(),1);await page.keyboard.press('Escape');assert.equal(await page.getByRole('menu').count(),0,'Escape closes the menu');
 // CSV: all products, header row, price in major units, BOM for Excel.
 const csv=await take('CSV');assert.match(csv.name,/^catalogue-\d{4}-\d{2}-\d{2}\.csv$/);const text=csv.buf.toString('utf8');assert.equal(text.charCodeAt(0),0xfeff);const lines=text.slice(1).split('\r\n');assert.equal(lines.length,131);assert.match(lines[0],/^SKU,Name,Category,Colour,Material,Finish,Description,Unit price,In stock,Available,Lead time \(days\)$/);assert.ok(lines.some(l=>l.startsWith("CHAIR-000,")),"every product is listed");
 // Excel: a real zip with the sheet, 130 data rows plus the header, numbers as numbers.
 const x=await take('Excel');assert.match(x.name,/\.xlsx$/);assert.equal(x.buf.slice(0,2).toString(),'PK');
 const {unzipSync,strFromU8}=await import(path.resolve(__dirname,'../node_modules/fflate/esm/browser.js').replace(/\\/g,'/').replace(/^([A-Za-z]):/,'file:///$1:'));
 const files=unzipSync(new Uint8Array(x.buf));assert.ok(files['xl/worksheets/sheet1.xml']&&files['xl/workbook.xml']&&files['xl/styles.xml']);const sheet=strFromU8(files['xl/worksheets/sheet1.xml']);assert.equal((sheet.match(/<row /g)||[]).length,131);assert.match(sheet,/<c r="H2" s="2"><v>/,'price is a number');assert.match(sheet,/CHAIR-000/);
 // PDF: a valid file, landscape, several pages, with the products listed.
 const pdf=await take('PDF');assert.match(pdf.name,/\.pdf$/);const ptxt=pdf.buf.toString('latin1');assert.equal(ptxt.slice(0,8),'%PDF-1.4');assert.ok(ptxt.trimEnd().endsWith('%%EOF'));assert.match(ptxt,/\/MediaBox \[0 0 842 595\]/);const pageCount=Number(/\/Count (\d+)/.exec(ptxt)[1]);assert.ok(pageCount>=3,'130 products take several pages: '+pageCount);assert.match(ptxt,/\(CHAIR-000\)/);assert.match(ptxt,/Page 1 of /);
 // xref offsets point at the right objects.
 const xrefAt=Number(/startxref\s+(\d+)/.exec(ptxt)[1]);assert.equal(ptxt.slice(xrefAt,xrefAt+4),'xref');const offs=[...ptxt.slice(xrefAt).matchAll(/(\d{10}) 00000 n/g)].map(m=>Number(m[1]));offs.forEach((o,i)=>assert.match(ptxt.slice(o,o+12),new RegExp('^'+(i+1)+' 0 obj')));
 // With a search active, only the matching products are exported.
 await page.getByPlaceholder(/Search name, SKU/).fill('chair-007');await page.waitForTimeout(150);await exportBtn.click();assert.match(await page.getByRole('menu').innerText(),/1 product matching your filters/);await page.keyboard.press('Escape');
 const one=await take('CSV');assert.equal(one.buf.toString('utf8').slice(1).split('\r\n').length,2,'header + the one match');
 console.log('PASS: catalogue export to CSV, Excel and PDF.');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r))}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
