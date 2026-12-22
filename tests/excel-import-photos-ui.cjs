// Catalogue import from Excel: pictures in the sheet become product photos.
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist');
// Excel price list with pictures in the rows: the pictures are read in the browser and uploaded as product photos.
const {execFileSync}=require('node:child_process'),os=require('node:os');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'xlsx-import-')),xlsxPath=path.join(dir,'PRICE_LIST.xlsx');
try{execFileSync('python',['-c',`
import sys
from openpyxl import Workbook
from openpyxl.drawing.image import Image as XImage
from PIL import Image
import io
wb=Workbook();ws=wb.active;ws.title='Prices'
ws.append(['SL NO','ITEM','Model','Price AED','Picture'])
ws.append([])
rows=[('ANNETTE D1','Armchair upon D1 base',1680,'#e8e8e8'),('ANNETTE L17','Armchair upon L17 base',1640,'#a0522d'),('NO PICTURE','Table without a picture',900,None),('LIBERO X','Stool with a very long name',500,'#2255aa')]
for n,(name,model,price,color) in enumerate(rows,1):
    ws.append([n,name,model,price,''])
    r=ws.max_row
    ws.row_dimensions[r].height=80
    if color:
        img=Image.new('RGB',(900,700),color);b=io.BytesIO();img.save(b,'PNG');b.seek(0)
        x=XImage(b);x.width=90;x.height=70;ws.add_image(x,'E'+str(r))
wb.save(sys.argv[1])
`,xlsxPath])}catch(e){console.log('SKIP: openpyxl or Pillow is missing');process.exit(0)}
const xlsxBytes=fs.readFileSync(xlsxPath);
const user={id:'owner',name:'Owner',email:'owner@example.test',role:'administrator'};
// Rows as the server returns them: the picture rows are sheet rows 3, 4 and 6 (row 5 has none).
const row=(n,sku,name,price)=>({key:':'+n,sku,name,description:name,stock:null,price,note:'',color:'',material:'',category:'Seating',kind:'chair',image:null,action:'new',include:true,existing:null,changes:[],warnings:[],source:'Excel row '+n});
const preview={file_name:'PRICE_LIST.xlsx',mode:'catalogue',stock_columns:[],stock_column:null,rows:[row(3,'ANNETTE-D1','ANNETTE D1',168000),row(4,'ANNETTE-L17','ANNETTE L17',164000),row(5,'NO-PICTURE','NO PICTURE',90000),row(6,'LIBERO-X','LIBERO X',50000)]};
const bootstrap={user,workspace:{id:'w1',name:'Workspace',onboarded:true},version:1,features:{},settings:{company:'Company',automation:true},products:[],rfqs:[],customers:[],team:[user],jobs:[],employees:[],employee_runs:[],mailboxes:[],integrations:{},requirements:[]};
const server=http.createServer((req,res)=>{const f=path.join(root,req.url.startsWith('/assets/')?req.url:'index.html');res.setHeader('Content-Type',f.endsWith('.css')?'text/css':f.endsWith('.js')?'application/javascript':f.endsWith('.mjs')?'application/javascript':'text/html');try{res.end(fs.readFileSync(f))}catch{res.statusCode=404;res.end()}});
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const page=await browser.newPage({viewport:{width:1440,height:1100}}),uploads=[];let applied=null;
 await page.addInitScript(()=>localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test'})));
 await page.route('**/api/v1/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(p.endsWith('/catalogue/import/preview'))return route.fulfill({headers,json:{data:preview}});
  if(p.endsWith('/catalogue/import/apply')){applied=JSON.parse(req.postData());const products=Object.fromEntries(applied.rows.map((r,i)=>[r.sku,'prod'+i]));return route.fulfill({headers,json:{data:{created:applied.rows.length,updated:0,stock_changes:0,products}}})}
  const m=p.match(/\/catalogue\/products\/(prod\d)\/images$/);if(m&&req.method()==='POST'){const buffer=req.postDataBuffer(),text=buffer?buffer.toString('latin1'):'';uploads.push({id:m[1],jpeg:text.includes('image/jpeg'),bytes:buffer?buffer.length:0,file:(text.match(/filename="([^"]+)"/)||[])[1]});return route.fulfill({headers,json:{data:{id:'img'+uploads.length}}})}
  return route.fulfill({headers,json:{data:p.endsWith('/changes')?{version:1,changed:false}:p.includes('/assistant')?[]:bootstrap}})});
 await page.goto(`http://127.0.0.1:${server.address().port}/#/catalogue`);
 await page.getByRole('button',{name:'Import catalogue'}).click();
 await page.locator('input[type=file]').setInputFiles(xlsxPath);
 const table=page.locator('.import-table');await table.waitFor();
 await page.waitForFunction(()=>document.querySelectorAll('.import-table .import-photo img').length>=3,null,{timeout:30000});
 const photos=await page.locator('.import-table tbody tr').evaluateAll(trs=>trs.map(tr=>({name:tr.querySelector('input[aria-label="Product name"]').value,img:Boolean(tr.querySelector('.import-photo img')),size:(()=>{const i=tr.querySelector('.import-photo img');return i?[i.naturalWidth,i.naturalHeight]:null})()})));
 assert.deepEqual(photos.map(p=>[p.name,p.img]),[['ANNETTE D1',true],['ANNETTE L17',true],['NO PICTURE',false],['LIBERO X',true]],'each product row shows the picture of its own row; the row with none shows none');
 assert.ok(photos.filter(p=>p.size).every(p=>Math.max(...p.size)<=640),'pictures are shrunk to 640 px');
 if(process.env.SHOTS)await page.locator('.modal').screenshot({path:path.join(process.env.SHOTS,'excel-import-photos.png')});
 await page.getByRole('button',{name:/Import 4 products/}).click();
 await page.waitForFunction(()=>!document.querySelector('.import-table'),null,{timeout:30000});
 assert.equal(uploads.length,3,'three photos uploaded, one per product that has a picture');
 assert.deepEqual(uploads.map(u=>u.file).sort(),['ANNETTE-D1.jpg','ANNETTE-L17.jpg','LIBERO-X.jpg']);
 assert.ok(uploads.every(u=>u.jpeg&&u.bytes>500),'uploaded as JPEG');
 console.log('PASS: pictures inside an Excel price list are read, shown beside their products and uploaded as product photos.');
}finally{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));fs.rmSync(dir,{recursive:true,force:true})}})().catch(e=>{console.error(e);process.exitCode=1;server.close()});
