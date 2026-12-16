import React,{useEffect,useRef,useState} from 'react';
import {ArrowUp,Bot,Check,FileText,Mail,Paperclip,RotateCcw,ShieldCheck,UserPlus,Workflow,X} from 'lucide-react';
import {api,fileUrl} from './api';
import {useApp} from './components';

type Step={tool:string;label:string;ok:boolean};
type FileRef={id:string;title:string};
type Message={id:number;role:'user'|'assistant';text:string;steps?:Step[];files?:FileRef[]};
type DocumentContext={name:string;text:string;mode:string;truncated:boolean};
type Action={id:string;name:string;title:string;preview:Record<string,any>};
type Reply={answer:string;steps?:Step[];files?:FileRef[];action?:Action|null;action_status?:string;action_error?:string};

const greeting='Hi, I’m ShivAi. Ask me anything about your RFQs, customers, stock or inbox, or tell me what to get done.';
const suggestions=['What needs my attention today?','Follow up with customers whose quotations are waiting','Create an AI employee to handle new enquiries'];
const icons:Record<string,React.ReactNode>={send_email:<Mail size={17}/>,save_email_draft:<Mail size={17}/>,create_employee:<UserPlus size={17}/>,start_rfq_from_email:<Workflow size={17}/>,restart_rfq_workflow:<RotateCcw size={17}/>};

function Details({rows}:{rows:[string,unknown][]}){return <dl className="assistant-proposal-details">{rows.filter(([,v])=>v!==undefined&&v!==null&&v!=='').map(([k,v])=><div key={k}><dt>{k}</dt><dd>{String(v)}</dd></div>)}</dl>}
function Preview({action}:{action:Action}){
 const p=action.preview;
 if(action.name==='send_email'||action.name==='save_email_draft')return <><Details rows={[['From',p.from],['To',p.to],['Subject',p.subject],['Replying to',p.in_reply_to]]}/><pre className="assistant-proposal-text">{p.body}</pre></>;
 if(action.name==='create_employee')return <><Details rows={[['Type',p.kind==='voice'?'Voice employee':'Digital employee'],['Name',p.name],['Role',p.title],['Voice',p.kind==='voice'?`${p.voice} · ${p.language}`:''],['Industry',p.industry]]}/><p>{p.use_case}</p></>;
 if(action.name==='start_rfq_from_email')return <Details rows={[['From',p.from],['Subject',p.subject]]}/>;
 if(action.name==='restart_rfq_workflow')return <Details rows={[['RFQ',p.rfq],['Subject',p.subject],['Stopped at',p.stage],['Reason',p.reason]]}/>;
 return <Details rows={Object.entries(p)}/>;
}

export default function DashboardAssistant(){
 const {data,refresh}=useApp();
 const [messages,setMessages]=useState<Message[]>([{id:0,role:'assistant',text:greeting}]);
 const [input,setInput]=useState(''),[busy,setBusy]=useState(false),[uploading,setUploading]=useState(false),[document,setDocument]=useState<DocumentContext|null>(null),[action,setAction]=useState<Action|null>(null),[error,setError]=useState(''),[uploadError,setUploadError]=useState('');
 const chatRef=useRef<HTMLDivElement>(null),fileRef=useRef<HTMLInputElement>(null),seq=useRef(0),inFlight=useRef(false),scope=useRef('');
 const push=(m:Omit<Message,'id'>)=>setMessages(list=>[...list,{...m,id:++seq.current}]);
 useEffect(()=>{let active=true;scope.current=data.workspace.id+':'+data.user.id;inFlight.current=false;setBusy(false);setDocument(null);setAction(null);setError('');setMessages([{id:0,role:'assistant',text:greeting}]);
  api<{question:string;answer:string}[]>('/assistant/history').then(rows=>{if(!active||!rows.length)return;setMessages(m=>m.length>1?m:rows.flatMap(r=>[{id:++seq.current,role:'user' as const,text:r.question},{id:++seq.current,role:'assistant' as const,text:r.answer}]))}).catch(()=>{});
  return()=>{active=false}},[data.user.id,data.workspace.id]);
 useEffect(()=>{if(chatRef.current)chatRef.current.scrollTop=chatRef.current.scrollHeight},[messages,busy,action,error]);

 /** Sends one request; the reply may carry steps taken, files and an action to allow. */
 async function run(work:()=>Promise<Reply>,userText?:string){
  if(inFlight.current)return;inFlight.current=true;const requestScope=scope.current;setBusy(true);setError('');if(userText)push({role:'user',text:userText});
  try{const reply=await work();if(scope.current!==requestScope)return;
   push({role:'assistant',text:reply.answer||'Done.',steps:reply.steps,files:reply.files});setAction(reply.action||null);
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

 return <aside className="dashboard-assistant card" aria-label="ShivAi assistant"><div className="dashboard-assistant-head"><span className="dashboard-assistant-icon"><Bot size={21}/></span><div><h2>ShivAi assistant</h2><p><span className="status-dot"/>Your sales operations colleague</p></div></div>
 <div className="dashboard-assistant-messages" ref={chatRef} role="log" aria-live="polite" aria-label="Assistant conversation">
  {messages.map(m=><div className={'assistant-message '+m.role} key={m.id}>{m.role==='assistant'&&<span className="assistant-message-avatar"><Bot size={14}/></span>}<div className="assistant-message-content">
   {!!m.steps?.length&&<ul className="assistant-steps">{m.steps.map((s,i)=><li key={i} className={s.ok?'':'failed'}>{s.ok?<Check size={11}/>:<X size={11}/>}{s.label}</li>)}</ul>}
   <p>{m.text}</p>
   {!!m.files?.length&&<div className="assistant-files">{m.files.map(f=><button type="button" key={f.id} onClick={()=>openFile(f)}><FileText size={13}/>{f.title}</button>)}</div>}
  </div></div>)}
  {busy&&<div className="assistant-typing" role="status">Working on it…</div>}
  {action&&!busy&&<div className="assistant-proposal"><div className="assistant-proposal-heading"><span>{icons[action.name]||<ShieldCheck size={17}/>}</span><div><strong>{action.title}</strong><small>Ready. Nothing happens until you allow it.</small></div></div>
   <Preview action={action}/>
   <div className="assistant-proposal-actions"><button type="button" className="assistant-reject" onClick={()=>decide(false)}>Reject</button><button type="button" className="assistant-allow" onClick={()=>decide(true)}>Allow</button></div><small>To change anything, just tell me in chat.</small></div>}
  {error&&<p className="assistant-upload-error" role="alert">{error}</p>}
 </div>
 {messages.length===1&&<div className="assistant-suggestions">{suggestions.map(item=><button key={item} onClick={()=>ask(item)} disabled={busy||uploading}>{item}</button>)}</div>}
 {document&&<div className="assistant-document-chip"><FileText size={14}/><span>{document.name}{document.truncated?' (partial)':''}</span><button aria-label="Remove document" onClick={()=>setDocument(null)}><X size={14}/></button></div>}{uploadError&&<p className="assistant-upload-error" role="alert">{uploadError}</p>}
 <form className="assistant-input" onSubmit={e=>{e.preventDefault();ask(input)}}><button type="button" aria-label="Attach document" title="Attach a PDF, Word, Excel, CSV or text document" disabled={uploading||busy} onClick={()=>fileRef.current?.click()}><Paperclip size={16}/></button><input ref={fileRef} type="file" accept=".pdf,.docx,.xlsx,.xls,.csv,.txt" hidden onChange={e=>{const file=e.target.files?.[0];if(file)void upload(file)}}/><input aria-label="Ask ShivAi assistant" value={input} onChange={e=>setInput(e.target.value)} placeholder={uploading?'Reading document...':'Tell me what you need...'} maxLength={4000}/><button aria-label="Send message" type="submit" disabled={busy||uploading||!input.trim()}><ArrowUp size={17}/></button></form>
 <p className="assistant-footnote"><ShieldCheck size={12}/>I look things up on my own. You decide before I send or create anything.</p>
 </aside>;
}
