// Browser test of the assistant's voice and follow-ups with a mocked API, a fake microphone
// and fake speakers: talk, hear the reply, mute, and click a suggested next step.
const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'../dist'),user={id:'u1',name:'Sales Owner',email:'owner@example.test',role:'administrator',platform_role:'tenant'};
const bootstrap={user,workspace:{id:'ws',name:'Workspace',onboarded:true},settings:{automation:true,currency:'AED'},rfqs:[],products:[],customers:[],team:[user],jobs:[],mailboxes:[{id:'m1',email:'owner@example.test',owner_id:'u1'}],employees:[],employee_runs:[],integrations:{},requirements:[]};
const operations={metrics:{running:0,queued:0,completed_today:0,completed_week:0,average_ms:0},active:[],attention:[],recent:[],triage:{received_today:0,requirements_today:0,filtered_today:0,awaiting_pickup:0},monitor:{employee:{name:'Monitor'},checks_today:0,retries_today:0,escalated_today:0,max_attempts:3},employees:[]};
const types={'.css':'text/css','.js':'application/javascript','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{const name=req.url.startsWith('/assets/')?req.url:'index.html',file=path.join(root,name);res.setHeader('Content-Type',types[path.extname(file)]||'text/html');try{res.end(fs.readFileSync(file))}catch{res.statusCode=404;res.end()}});
const emailAction={id:'a1',name:'send_email',title:'Send this email',preview:{from:'owner@example.test',to:'buyer@example.test',subject:'Your quotation',body:'Hello buyer,\nHere is the quotation.'}};
(async()=>{server.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{const calls=[];
  async function open(){const page=await browser.newPage({viewport:{width:1440,height:1000}});
   await page.addInitScript(()=>{localStorage.setItem('shivai-sales-platform-session',JSON.stringify({accessToken:'test',refreshToken:'test',email:'owner@example.test'}));
    // Fake microphone and recorder: each recording is 2 KB of "audio".
    navigator.mediaDevices.getUserMedia=async()=>({getTracks:()=>[{stop(){window.__micStopped=(window.__micStopped||0)+1}}]});
    window.MediaRecorder=class{static isTypeSupported(t){return t.startsWith('audio/webm')}constructor(stream,o){this.stream=stream;this.mimeType=o?.mimeType||'audio/webm';this.state='inactive'}start(){this.state='recording'}stop(){this.state='inactive';this.ondataavailable?.({data:new Blob([new Uint8Array(2048)],{type:this.mimeType})});setTimeout(()=>this.onstop?.(),0)}};
    // Fake speakers: record what would be played.
    window.__played=[];HTMLMediaElement.prototype.play=function(){window.__played.push(this.src.slice(0,40));setTimeout(()=>this.onended?.(),50);return Promise.resolve()};HTMLMediaElement.prototype.pause=function(){}});
   await page.route('**/api/v1/sales/**',async route=>{const req=route.request(),p=new URL(req.url()).pathname,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization,content-type','Access-Control-Allow-Methods':'GET,POST,PUT,OPTIONS'};if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});let data=bootstrap;
    if(p.endsWith('/operations'))data=operations;else if(p.endsWith('/activity'))data=[];else if(p.endsWith('/changes'))data={changed:false};else if(p.endsWith('/assistant/history'))data=[];
    else if(p.endsWith('/assistant/voice/transcribe')){const body=req.postDataJSON();calls.push({path:p,body});data={text:'What needs my attention today?',language:'en'}}
    else if(p.endsWith('/assistant/voice/speak')){calls.push({path:p,body:req.postDataJSON()});data={audio:'SUQzAAAA',mime:'audio/mpeg'}}
    else if(p.endsWith('/assistant/chat')){const body=req.postDataJSON();calls.push({path:p,body});
     data=body.message.includes('Email')?{answer:'I wrote the email to Acme.',steps:[],files:[],suggestions:['Make it shorter'],action:null}:{answer:'**RFQ-2612-1060** is stuck at intake.',steps:[],files:[],suggestions:['Try RFQ-2612-1060 again','Email Acme about RFQ-2612-1060'],action:null}}
    return route.fulfill({headers,json:{data}})});
   await Promise.all([page.waitForResponse(r=>r.url().includes('/assistant/history')),page.goto(`http://127.0.0.1:${server.address().port}/#/today`)]);
   const assistant=page.getByRole('complementary',{name:'ShivAi assistant'});await assistant.waitFor();return {page,assistant}}
  const count=suffix=>calls.filter(c=>c.path.endsWith(suffix)).length;
  let {page,assistant}=await open();
  // The speaker is on by default.
  const speaker=assistant.locator('.assistant-speaker');assert.equal(await speaker.getAttribute('aria-pressed'),'false');assert.equal(await speaker.getAttribute('aria-label'),'Mute ShivAi voice');
  // Talk: press the mic, speak, press again. The words are sent as a message and the reply is read aloud.
  await assistant.getByRole('button',{name:'Talk to ShivAi'}).click();
  const stop=assistant.getByRole('button',{name:'Stop and send voice message'});await stop.waitFor();assert.match(await assistant.getByLabel('Ask ShivAi assistant').getAttribute('placeholder'),/Listening/);
  await stop.click();await assistant.getByText('is stuck at intake.').waitFor();
  const heard=calls.find(c=>c.path.endsWith('/voice/transcribe'));assert.equal(heard.body.mime,'audio/webm;codecs=opus');assert.ok(heard.body.audio.length>2000);
  assert.equal(calls.find(c=>c.path.endsWith('/assistant/chat')).body.message,'What needs my attention today?');
  await page.waitForFunction(()=>window.__played.length===1);assert.match(await page.evaluate(()=>window.__played[0]),/^data:audio\/mpeg;base64,/);
  assert.equal(calls.find(c=>c.path.endsWith('/voice/speak')).body.text,'**RFQ-2612-1060** is stuck at intake.');
  assert.ok(await page.evaluate(()=>window.__micStopped>=1),'the microphone is released after recording');
  // Smart follow-ups appear under the latest reply; clicking one sends it.
  const followups=assistant.getByLabel('Suggested next steps');assert.deepEqual(await followups.getByRole('button').allInnerTexts(),['Try RFQ-2612-1060 again','Email Acme about RFQ-2612-1060']);
  if(process.env.SHOTS)await assistant.screenshot({path:path.join(process.env.SHOTS,'assistant-voice.png')});
  // Mute: the next reply is not read aloud.
  await speaker.click();assert.equal(await speaker.getAttribute('aria-pressed'),'true');assert.equal(await speaker.getAttribute('aria-label'),'Turn ShivAi voice on');
  await followups.getByRole('button',{name:'Email Acme about RFQ-2612-1060'}).click();await assistant.getByText('I wrote the email to Acme.').waitFor();await page.waitForTimeout(300);
  assert.equal(count('/voice/speak'),1,'muted: no voice for the second reply');assert.equal(await assistant.getByLabel('Suggested next steps').count(),1,'only the latest reply has follow-ups');
  assert.deepEqual(await assistant.getByLabel('Suggested next steps').getByRole('button').allInnerTexts(),['Make it shorter']);
  // Opening the dashboard again turns the voice back on.
  await page.close();({page,assistant}=await open());assert.equal(await assistant.locator('.assistant-speaker').getAttribute('aria-pressed'),'false','voice is on again after reopening');
  console.log('PASS: talk to ShivAi with the mic, hear replies, mute for this visit only, and click smart follow-ups.');
 }finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)});
