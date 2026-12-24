// Stock assistant: plain-words answers with totals, product rows with pictures, and follow-up questions.
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist');
const user={id:'owner',name:'Owner',email:'owner@example.test',role:'administrator'};
const products=[{id:'c1',sku:'ARCO-BK',name:'ARCO task chair',category:'Chairs',color:'black',kind:'chair',price:500,stock:30},{id:'c2',sku:'LILO-BK',name:'LILO mesh chair',category:'Chairs',color:'black',kind:'chair',price:700,stock:0},{id:'d1',sku:'DESK-W',name:'White desk',category:'Desks',color:'white',kind:'desk',price:900,stock:4}];
const product=products[0];
const bootstrap={user,workspace:{id:'w1',name:'Workspace',onboarded:true},version:1,features:{rfq_review_checkpoint:true},settings:{company:'Company',automation:true},products,rfqs:[],customers:[],team:[user],jobs:[],employees:[],employee_runs:[],mailboxes:[],integrations:{},requirements:[]};
const server=http.createServer((req,res)=>{const f=path.join(root,req.url.startsWith('/assets/')?req.url:'index.html');res.setHeader('Content-Type',f.endsWith('.css')?'text/css':f.endsWith('.js')?'application/javascript':'text/html');try{res.end(fs.readFileSync(f))}catch{res.statusCode=404;res.end()}});
const asked=[];
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 await page.addInitScript(()=>{localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test'}));sessionStorage.removeItem('shivai-stock-chat')});
 await page.route('**/api/v1/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,PATCH,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  if(p.endsWith('/stock-chat')){const q=JSON.parse(req.postData()).body;asked.push(q);await new Promise(r=>setTimeout(r,400));
   if(/black chairs/i.test(q))return route.fulfill({headers,json:{data:{mode:'group',answer:'You have 2 black chair models. 20 units are free to sell now (not on hold), 10 are on hold for quotations.',totals:{models:2,free:20,held:10,buildable:0,on_hand:30},items:[{id:'c1',name:'ARCO task chair',sku:'ARCO-BK',category:'Chairs',color:'black',kind:'chair',free:20,held:10,on_hand:30,buildable:0,lead_days:0},{id:'c2',name:'LILO mesh chair',sku:'LILO-BK',category:'Chairs',color:'black',kind:'chair',free:0,held:0,on_hand:0,buildable:0,lead_days:0}],follow_ups:['Which black chairs are on hold?'],clarification:true,suggestions:[]}}});
   // An older server answer shape still shows something useful.
   return route.fulfill({headers,json:{data:{answer:'Which product do you mean?',clarification:true,suggestions:[{id:'d1',name:'White desk',sku:'DESK-W'}]}}})}
  return route.fulfill({headers,json:{data:p.endsWith('/changes')?{version:1,changed:false}:bootstrap}})});
 await page.goto(`http://127.0.0.1:${server.address().port}/#/stock-assistant`);
 const box=page.locator('.stock-assistant');await box.waitFor();
 assert.match(await box.innerText(),/What do you want to know about your stock\?/);
 assert.ok(await box.locator('.sa-starters button').count()>=2,'starter questions from the catalogue');
 await box.getByLabel('Ask about stock').fill('How many black chairs are there in the stock not on hold');await box.getByRole('button',{name:'Ask'}).click();
 await box.locator('.sa-typing').waitFor();
 const answer=box.locator('.sa-answer-body').last();await answer.locator('.sa-totals').waitFor();
 assert.match(await answer.innerText(),/20 units are free to sell/);
 assert.match(await answer.locator('.sa-totals').innerText(),/20\s*free to sell/);assert.match(await answer.locator('.sa-totals').innerText(),/10\s*on hold/);
 assert.equal(await answer.locator('.sa-items li').count(),2,'one row per product, not just SKU chips');
 assert.match(await answer.locator('.sa-items li').first().innerText(),/ARCO task chair[\s\S]*20 free[\s\S]*10 on hold/);
 assert.equal(await answer.locator('.sa-items .sa-free.none').count(),1,'no free stock is marked');
 if(process.env.SHOTS)await box.screenshot({path:path.join(process.env.SHOTS,'stock-assistant.png')});
 await answer.locator('.sa-chips button',{hasText:'on hold?'}).waitFor();
 await answer.locator('.sa-items li').nth(1).locator('button').click();
 await page.waitForFunction(()=>document.querySelectorAll('.sa-answer-body').length===2);
 assert.equal(asked[1],'Availability of LILO-BK','clicking a product asks about it');
 await box.locator('.sa-answer-body').last().getByRole('button',{name:'White desk'}).waitFor();
 // The chat survives moving to another page and back.
 await page.goto(`http://127.0.0.1:${server.address().port}/#/today`);await page.goto(`http://127.0.0.1:${server.address().port}/#/stock-assistant`);
 await page.locator('.stock-assistant .sa-question').first().waitFor();assert.equal(await page.locator('.stock-assistant .sa-question').count(),2);
 await page.getByRole('button',{name:'New chat'}).click();assert.equal(await page.locator('.stock-assistant .sa-question').count(),0);
 console.log('PASS: stock assistant answers with totals and product rows, follow-ups, older answers and chat history.');
 }finally{await browser.close();server.close()}})().catch(e=>{console.error(e);process.exit(1)});
