import React,{useEffect,useRef,useState} from 'react';
import {ArrowUp,Bot,Check,FileText,Loader2,Mail,Mic,Paperclip,Power,RotateCcw,Settings2,ShieldCheck,Square,Trash2,UserPlus,Volume2,VolumeX,Workflow,X} from 'lucide-react';
import AssistantSettings from './AssistantSettings';
import {api,fileUrl} from './api';
import {useApp} from './components';

type Step={tool:string;label:string;ok:boolean};
type FileRef={id:string;title:string};
type Message={id:number;role:'user'|'assistant';text:string;steps?:Step[];files?:FileRef[];suggestions?:string[]};
type DocumentContext={name:string;text:string;mode:string;truncated:boolean};
type Action={id:string;name:string;title:string;preview:Record<string,any>};
type Reply={answer:string;steps?:Step[];files?:FileRef[];suggestions?:string[];action?:Action|null;action_status?:string;action_error?:string};

const greeting='Hi, I’m ShivAi. Ask me anything about your RFQs, customers, stock or inbox, or tell me what to get done.';
const suggestions=['What needs my attention today?','Follow up with customers whose quotations are waiting','Create an AI employee to handle new enquiries'];
const icons:Record<string,React.ReactNode>={send_email:<Mail size={17}/>,save_email_draft:<Mail size={17}/>,create_employee:<UserPlus size={17}/>,start_rfq_from_email:<Workflow size={17}/>,restart_rfq_workflow:<RotateCcw size={17}/>,set_employee_active:<Power size={17}/>,delete_employee:<Trash2 size={17}/>};

/** Shows the model's **bold** as bold instead of star marks; everything else stays plain text. */
function Rich({text}:{text:string}){return <>{text.split(/\*\*([^*\n]+)\*\*/g).map((part,i)=>i%2?<strong key={i}>{part}</strong>:part)}</>}
function Details({rows}:{rows:[string,unknown][]}){return <dl className="assistant-proposal-details">{rows.filter(([,v])=>v!==undefined&&v!==null&&v!=='').map(([k,v])=><div key={k}><dt>{k}</dt><dd>{String(v)}</dd></div>)}</dl>}
function Preview({action}:{action:Action}){
 const p=action.preview;
 if(action.name==='send_email'||action.name==='save_email_draft')return <><Details rows={[['From',p.from],['To',p.to],['Subject',p.subject],['Replying to',p.in_reply_to]]}/><pre className="assistant-proposal-text">{p.body}</pre></>;
 if(action.name==='create_employee')return <><Details rows={[['Type',p.kind==='voice'?'Voice employee':'Digital employee'],['Name',p.name],['Role',p.title],['Voice',p.kind==='voice'?`${p.voice} · ${p.language}`:''],['Industry',p.industry]]}/><p>{p.use_case}</p></>;
 if(action.name==='start_rfq_from_email')return <Details rows={[['From',p.from],['Subject',p.subject]]}/>;
 if(action.name==='set_employee_active'||action.name==='delete_employee')return <><Details rows={[['Employee',p.employee],['Role',p.title],['Type',`${p.kind}${p.built_in?' (built-in)':''}`],['Change',action.name==='delete_employee'?'Delete':p.change]]}/><p className={action.name==='delete_employee'?'assistant-proposal-warning':''}>{p.effect}</p></>;
 if(action.name==='restart_rfq_workflow')return <Details rows={[['RFQ',p.rfq],['Subject',p.subject],['Stopped at',p.stage],['Reason',p.reason]]}/>;
 return <Details rows={Object.entries(p)}/>;
}

export default function DashboardAssistant(){
 const {data,refresh}=useApp();
 const [messages,setMessages]=useState<Message[]>([{id:0,role:'assistant',text:greeting}]);
 const [input,setInput]=useState(''),[busy,setBusy]=useState(false),[uploading,setUploading]=useState(false),[document,setDocument]=useState<DocumentContext|null>(null),[action,setAction]=useState<Action|null>(null),[error,setError]=useState(''),[uploadError,setUploadError]=useState('');
 const chatRef=useRef<HTMLDivElement>(null),fileRef=useRef<HTMLInputElement>(null),seq=useRef(0),inFlight=useRef(false),scope=useRef('');
 const push=(m:Omit<Message,'id'>)=>setMessages(list=>[...list,{...m,id:++seq.current}]);
 // Voice: the speaker starts switched on each time the dashboard opens; muting lasts for this visit only.
 const [muted,setMuted]=useState(false),[speaking,setSpeaking]=useState(false),[listening,setListening]=useState(false),[hearing,setHearing]=useState(false);
 const [settingsOpen,setSettingsOpen]=useState(false);
 const mutedRef=useRef(false),audioRef=useRef<HTMLAudioElement|null>(null),voiceSeq=useRef(0),recorderRef=useRef<MediaRecorder|null>(null),stopTimer=useRef<number>(0);
 function stopSpeaking(){voiceSeq.current++;const audio=audioRef.current;audioRef.current=null;if(audio){audio.pause();audio.src=''}setSpeaking(false)}
 async function speak(text:string){
  if(mutedRef.current||!text.trim())return;stopSpeaking();const mine=voiceSeq.current;
  try{const out=await api<{audio:string;mime:string}>('/assistant/voice/speak',{text});if(mine!==voiceSeq.current||mutedRef.current)return;
   const audio=new Audio(`data:${out.mime||'audio/mpeg'};base64,${out.audio}`);audioRef.current=audio;audio.onended=()=>{if(audioRef.current===audio){audioRef.current=null;setSpeaking(false)}};setSpeaking(true);await audio.play();
  }catch{if(mine===voiceSeq.current)setSpeaking(false)}
 }
 function toggleMute(){const next=!mutedRef.current;mutedRef.current=next;setMuted(next);if(next)stopSpeaking()}
 const blobToBase64=(blob:Blob)=>new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]||'');reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob)});
 async function toggleMic(){
  if(listening){window.clearTimeout(stopTimer.current);recorderRef.current?.stop();return}
  if(busy||uploading||hearing)return;setError('');stopSpeaking();
  if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){setError('Voice input does not work in this browser. Please type your message.');return}
  let stream:MediaStream;try{stream=await navigator.mediaDevices.getUserMedia({audio:true})}catch{setError('Allow microphone access in your browser to talk to ShivAi.');return}
  const type=['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg;codecs=opus'].find(t=>MediaRecorder.isTypeSupported(t))||'';
  const recorder=new MediaRecorder(stream,type?{mimeType:type}:undefined),chunks:Blob[]=[],requestScope=scope.current;recorderRef.current=recorder;
  recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  recorder.onstop=async()=>{stream.getTracks().forEach(t=>t.stop());recorderRef.current=null;setListening(false);
   const blob=new Blob(chunks,{type:recorder.mimeType||type||'audio/webm'});if(blob.size<1200){setError('I did not hear anything. Press the mic and speak, then press it again.');return}
   setHearing(true);try{const out=await api<{text:string}>('/assistant/voice/transcribe',{audio:await blobToBase64(blob),mime:blob.type});if(scope.current!==requestScope)return;
    if(!out.text?.trim()){setError('I could not hear you clearly. Please try again.');return}askRef.current(out.text)}
   catch(e:any){if(scope.current===requestScope)setError(e.message||'I could not hear you clearly. Please try again.')}finally{setHearing(false)}};
  recorder.start();setListening(true);stopTimer.current=window.setTimeout(()=>{if(recorder.state==='recording')recorder.stop()},60000);
 }
 useEffect(()=>{let active=true;api<{settings:{auto_speak:boolean}}>('/assistant/settings').then(v=>{if(active&&v?.settings?.auto_speak===false){mutedRef.current=true;setMuted(true)}}).catch(()=>{});return()=>{active=false}},[data.user.id,data.workspace.id]);
 useEffect(()=>()=>{window.clearTimeout(stopTimer.current);if(recorderRef.current?.state==='recording'){recorderRef.current.onstop=null;recorderRef.current.stop();recorderRef.current.stream.getTracks().forEach(t=>t.stop())}stopSpeaking()},[]);
 useEffect(()=>{let active=true;scope.current=data.workspace.id+':'+data.user.id;inFlight.current=false;setBusy(false);setDocument(null);setAction(null);setError('');setMessages([{id:0,role:'assistant',text:greeting}]);
  api<{question:string;answer:string}[]>('/assistant/history').then(rows=>{if(!active||!rows.length)return;setMessages(m=>m.length>1?m:rows.flatMap(r=>[{id:++seq.current,role:'user' as const,text:r.question},{id:++seq.current,role:'assistant' as const,text:r.answer}]))}).catch(()=>{});
  return()=>{active=false}},[data.user.id,data.workspace.id]);
 useEffect(()=>{if(chatRef.current)chatRef.current.scrollTop=chatRef.current.scrollHeight},[messages,busy,action,error]);

 /** Sends one request; the reply may carry steps taken, files and an action to allow. */
 async function run(work:()=>Promise<Reply>,userText?:string){
  if(inFlight.current)return;inFlight.current=true;const requestScope=scope.current;setBusy(true);setError('');if(userText)push({role:'user',text:userText});
  try{const reply=await work();if(scope.current!==requestScope)return;
   push({role:'assistant',text:reply.answer||'Done.',steps:reply.steps,files:reply.files,suggestions:reply.suggestions?.filter(x=>typeof x==='string'&&x.trim()).slice(0,3)});setAction(reply.action||null);void speak(reply.answer||'');
   if(reply.action_status)void refresh().catch(()=>{});
  }catch(e:any){if(scope.current===requestScope)setError(e.message||'I could not answer right now. Please try again.')}
  finally{if(scope.current===requestScope){setBusy(false);inFlight.current=false}}
 }
 // Other parts of the dashboard (for example a stuck RFQ popup) can hand the assistant a request.
 const askRef=useRef<(text:string)=>void>(()=>{});
 useEffect(()=>{const onAsk=(e:Event)=>{const text=(e as CustomEvent).detail?.text;if(typeof text!=='string')return;window.document.querySelector('.assistant-panel,.dashboard-assistant')?.scrollIntoView({behavior:'smooth',block:'center'});askRef.current(text)};window.addEventListener('shivai:ask',onAsk);return()=>window.removeEventListener('shivai:ask',onAsk)},[]);
 function ask(raw:string){const message=raw.trim();if(!message||busy||uploading)return;setInput('');setAction(null);void run(()=>api<Reply>('/assistant/chat',{message,...(document?{document:{name:document.name,text:document.text}}:{})}),message)}
 askRef.current=ask;
 function decide(allow:boolean){if(!action||busy)return;const chosen=action;setAction(null);void run(()=>api<Reply>(`/assistant/actions/${chosen.id}/${allow?'allow':'reject'}`,{}),allow?`Allowed: ${chosen.title}`:`Rejected: ${chosen.title}`)}
 async function openFile(file:FileRef){try{const url=await fileUrl('/assistant/files/'+file.id);globalThis.window.open(url,'_blank');globalThis.window.setTimeout(()=>URL.revokeObjectURL(url),120000)}catch(e:any){setError(e.message||'Could not open the PDF.')}}
 async function upload(file:File){if(uploading)return;const requestScope=scope.current;setUploading(true);setUploadError('');try{const form=new FormData();form.append('file',file);const result=await api<DocumentContext>('/assistant/document',form);if(scope.current===requestScope)setDocument(result)}catch(e:any){if(scope.current===requestScope)setUploadError(e.message||'Could not read this document.')}finally{if(scope.current===requestScope)setUploading(false);if(fileRef.current)fileRef.current.value=''}}

 return <aside className="dashboard-assistant card" aria-label="ShivAi assistant"><div className="dashboard-assistant-head"><span className="dashboard-assistant-icon"><Bot size={21}/></span><div><h2>ShivAi assistant</h2><p><span className="status-dot"/>Your sales operations colleague</p></div><button type="button" className={'assistant-speaker'+(muted?' muted':speaking?' speaking':'')} onClick={toggleMute} aria-pressed={muted} aria-label={muted?'Turn ShivAi voice on':'Mute ShivAi voice'} title={muted?'Voice is off. Click to hear ShivAi again.':'ShivAi reads replies aloud. Click to mute.'}>{muted?<VolumeX size={17}/>:<Volume2 size={17}/>}</button><button type="button" className="assistant-speaker assistant-settings-button" onClick={()=>setSettingsOpen(true)} aria-label="Assistant settings" title="Voice, mood and how ShivAi replies"><Settings2 size={17}/></button></div>
 <div className="dashboard-assistant-messages" ref={chatRef} role="log" aria-live="polite" aria-label="Assistant conversation">
  {messages.map(m=><div className={'assistant-message '+m.role} key={m.id}>{m.role==='assistant'&&<span className="assistant-message-avatar"><Bot size={14}/></span>}<div className="assistant-message-content">
   {!!m.steps?.length&&<ul className="assistant-steps">{m.steps.map((s,i)=><li key={i} className={s.ok?'':'failed'}>{s.ok?<Check size={11}/>:<X size={11}/>}{s.label}</li>)}</ul>}
   <p>{m.role==='assistant'?<Rich text={m.text}/>:m.text}</p>
   {!!m.files?.length&&<div className="assistant-files">{m.files.map(f=><button type="button" key={f.id} onClick={()=>openFile(f)}><FileText size={13}/>{f.title}</button>)}</div>}
   {m.role==='assistant'&&!!m.suggestions?.length&&m.id===messages[messages.length-1]?.id&&!busy&&<div className="assistant-followups" aria-label="Suggested next steps">{m.suggestions.map(x=><button type="button" key={x} onClick={()=>ask(x)} disabled={uploading||listening||hearing}>{x}</button>)}</div>}
  </div></div>)}
  {busy&&<div className="assistant-typing" role="status">Working on it…</div>}
  {action&&!busy&&<div className="assistant-proposal"><div className="assistant-proposal-heading"><span>{icons[action.name]||<ShieldCheck size={17}/>}</span><div><strong>{action.title}</strong><small>Ready. Nothing happens until you allow it.</small></div></div>
   <Preview action={action}/>
   <div className="assistant-proposal-actions"><button type="button" className="assistant-reject" onClick={()=>decide(false)}>Reject</button><button type="button" className="assistant-allow" onClick={()=>decide(true)}>Allow</button></div><small>To change anything, just tell me in chat.</small></div>}
  {error&&<p className="assistant-upload-error" role="alert">{error}</p>}
 </div>
 {messages.length===1&&<div className="assistant-suggestions">{suggestions.map(item=><button key={item} onClick={()=>ask(item)} disabled={busy||uploading}>{item}</button>)}</div>}
 {document&&<div className="assistant-document-chip"><FileText size={14}/><span>{document.name}{document.truncated?' (partial)':''}</span><button aria-label="Remove document" onClick={()=>setDocument(null)}><X size={14}/></button></div>}{uploadError&&<p className="assistant-upload-error" role="alert">{uploadError}</p>}
 <form className="assistant-input" onSubmit={e=>{e.preventDefault();ask(input)}}><button type="button" aria-label="Attach document" title="Attach a PDF, Word, Excel, CSV or text document" disabled={uploading||busy} onClick={()=>fileRef.current?.click()}><Paperclip size={16}/></button><input ref={fileRef} type="file" accept=".pdf,.docx,.xlsx,.xls,.csv,.txt" hidden onChange={e=>{const file=e.target.files?.[0];if(file)void upload(file)}}/><input aria-label="Ask ShivAi assistant" value={input} onChange={e=>setInput(e.target.value)} placeholder={listening?'Listening… press the mic again when you finish':hearing?'Turning your voice into text…':uploading?'Reading document...':'Tell me what you need...'} maxLength={4000} disabled={listening||hearing}/><button type="button" className={'assistant-mic'+(listening?' listening':'')} aria-label={listening?'Stop and send voice message':'Talk to ShivAi'} title={listening?'Press to stop and send':'Press and speak. Press again to send.'} aria-pressed={listening} disabled={(busy||uploading||hearing)&&!listening} onClick={()=>void toggleMic()}>{hearing?<Loader2 size={16} className="spin"/>:listening?<Square size={14}/>:<Mic size={16}/>}</button><button aria-label="Send message" type="submit" disabled={busy||uploading||!input.trim()}><ArrowUp size={17}/></button></form>
 <p className="assistant-footnote"><ShieldCheck size={12}/>I look things up on my own. You decide before I send or create anything.</p>
 {settingsOpen&&<AssistantSettings close={()=>setSettingsOpen(false)} onSaved={s=>{const quiet=!s.auto_speak;mutedRef.current=quiet;setMuted(quiet);if(quiet)stopSpeaking()}}/>}
 </aside>;
}
