import React,{useId,useRef,useState} from 'react';
import {AgentFace,faceFor} from './AgentFace';
import {Bot,CheckCheck,ChevronDown,ChevronUp,ExternalLink,MessageSquare,Search,Send,Sparkles} from 'lucide-react';
import {api,ago} from './api';
import {Avatar,Badge,Button,canEdit,Select,useApp} from './components';

const labels:Record<string,string>={queued:'Waiting for employee',answered:'Answered',applied:'Item updated',needs_input:'Needs clarification',needs_review:'Needs review',resolved:'Addressed'};

export default function LineDiscussion({rfqId,line}:{rfqId:string;line:any}){
  const {data,refresh,toast,setModal}=useApp();
  const [body,setBody]=useState(''),[kind,setKind]=useState('auto'),[working,setWorking]=useState(false),[expanded,setExpanded]=useState(false),[error,setError]=useState('');
  // Closed until clicked, so a long list of items stays short; open when a message still waits on someone.
  const [open,setOpen]=useState(()=>(line.discussion||[]).some((m:any)=>['queued','needs_review','needs_input'].includes(m.status)));
  const retry=useRef<{body:string;kind:string;online:boolean;id:string}|null>(null),inputId=useId();
  const messages:any[]=line.discussion||[],visible=expanded?messages:messages.slice(-2),editable=canEdit(data.user.role);
  const searchTerms=[line.description,...Object.entries(line.specs||{}).filter(([k,v])=>v&&!/quantity/i.test(k)).map(([,v])=>String(v))].join(' ').slice(0,400);
  async function sendMessage(text:string,messageKind:string,online=false){
    if(working||!text.trim())return;
    setWorking(true);setError('');
    if(!retry.current||retry.current.body!==text.trim()||retry.current.kind!==messageKind||retry.current.online!==online)retry.current={body:text.trim(),kind:messageKind,online,id:crypto.randomUUID()};
    try{
      const result=await api('/rfqs/'+rfqId+'/lines/'+line.id+'/discussion',{body:text.trim(),kind:messageKind,search_web:online,request_id:retry.current.id});
      if(!online)setBody('');retry.current=null;await refresh();
      toast(result.status==='applied'?'Your instruction was applied. Review this item before regenerating the quotation.':result.status==='queued'?'Saved for the assigned employee. Work resumes when automation and the employee are active.':'Response saved to this item.');
    }catch(error:any){setError(error.message)}finally{setWorking(false)}
  }
  function send(event:React.FormEvent){event.preventDefault();void sendMessage(body,kind)}
  async function resolve(message:any){setWorking(true);setError('');try{
    await api('/rfqs/'+rfqId+'/lines/'+line.id+'/discussion/'+message.id+'/resolve',{});await refresh();toast('Marked as addressed. The discussion stays with this item.');
  }catch(error:any){setError(error.message)}finally{setWorking(false)}}
  return <section className={'line-discussion '+(open?'open':'closed')} aria-label={'Team and AI discussion for '+line.description}>
    <button type="button" className="line-discussion-heading" aria-expanded={open} onClick={()=>setOpen(!open)}><span className="line-discussion-icon"><MessageSquare size={17}/></span><div><h4>Questions, instructions & concerns</h4><p>{open?'Your team and AI employees, on this item.':messages.length?`${messages.length} message${messages.length===1?'':'s'} · click to read or ask your AI team`:'Click to ask your AI team about this item, or search online'}</p></div>{messages.length>0&&<span className="count-bubble">{messages.length}</span>}{open?<ChevronUp size={16}/>:<ChevronDown size={16}/>}</button>
    {open&&<>
    {messages.length>2&&<button className="text-button line-discussion-expand" onClick={()=>setExpanded(!expanded)}>{expanded?<ChevronUp size={14}/>:<ChevronDown size={14}/>} {expanded?'Show recent messages':`View all ${messages.length} messages`}</button>}
    {visible.length>0&&<div className="line-discussion-messages">{visible.map(message=><article key={message.id} className="line-discussion-message">
      <div className="line-human-message"><Avatar name={message.author} size="small"/><div><div className="line-message-meta"><strong>{message.author}</strong><span>{message.kind}</span><time>{ago(message.created_at)}</time></div><p dir="auto">{message.body}</p></div></div>
      <div className="line-employee-message"><span className="line-employee-avatar">{faceFor(message.employee_name)?<AgentFace name={message.employee_name} size={54}/>:<Bot size={17}/>}</span><div><div className="line-message-meta"><strong>{message.employee_name}</strong><Badge status={message.status==='applied'||message.status==='resolved'?'approved':message.status==='queued'?'queued':message.status==='needs_review'||message.status==='needs_input'?'needs_review':'neutral'}>{labels[message.status]||message.status}</Badge></div><p dir="auto">{message.response||'Saved in the employee’s queue. Resume automation or the employee to continue.'}</p>
        {message.result?.suggestions?.length>0&&<div className="line-candidate-suggestions"><small>Other catalogue options · text-match estimates</small>{message.result.suggestions.map((product:any)=>{
          const score=typeof product.score==='number'&&Number.isFinite(product.score)&&product.score>=0&&product.score<=100?product.score:null;
          return <div key={product.id} className="line-candidate-option"><div><div className="line-candidate-heading"><strong>{product.name}</strong><span className={'line-candidate-score '+(score===null?'unknown':score<50?'low':score<75?'medium':'high')}>{score===null?'Estimate unavailable':`${score}% text estimate`}</span></div><small>{product.sku}{product.color?` · ${product.color}`:''}{typeof product.availability==='number'?` · ${product.availability} available`:''}</small>{product.differences?.slice(0,2).map((difference:string,i:number)=><small key={i}>{difference}</small>)}</div>{editable&&<Button type="button" variant="ghost" onClick={()=>setModal({kind:'line',data:{rfq_id:rfqId,line:{...line,product_id:product.id,price_override:null,review:'pending'}}})}>Review option</Button>}</div>})}</div>}
        {editable&&['needs_review','needs_input'].includes(message.status)&&<Button variant="ghost" busy={working} onClick={()=>resolve(message)}><CheckCheck size={13}/>Mark addressed</Button>}
      </div></div>
    </article>)}</div>}
    {searchTerms.trim()&&<div className="line-online-search"><span className="line-online-search-icon"><Search size={17}/></span><div><strong>Need a better match?</strong><small>Search Google using this item's description and specifications. Check supplier details before using a result.</small></div><a className="btn btn-secondary" href={'https://www.google.com/search?q='+encodeURIComponent(searchTerms)} target="_blank" rel="noopener noreferrer">Search online <ExternalLink size={14}/></a></div>}
    {editable?<form onSubmit={send} className="line-discussion-composer">
      <label htmlFor={inputId}>Message your AI team about this item</label>
      <textarea id={inputId} dir="auto" rows={3} maxLength={4000} placeholder="Ask a question, give instructions, or raise a concern…" value={body} onChange={event=>setBody(event.target.value)} disabled={working}/>
      <div className="line-discussion-composer-footer"><Select aria-label="Message type" value={kind} disabled={working} onChange={event=>setKind(event.target.value)}><option value="auto">Auto route</option><option value="question">Question</option><option value="instruction">Instruction</option><option value="concern">Concern</option></Select><Button type="submit" variant="primary" busy={working} disabled={!body.trim()}><Send size={14}/>Send to AI</Button></div>
      <small className="line-discussion-help"><Sparkles size={12}/>{kind==='instruction'||kind==='auto'?'Ask a question or say “Set quantity to 24” or “Change colour to White”. Updated items return to review.':kind==='concern'?'Flag a mismatch or issue. Your concern is saved against this item for review.':'Ask about this item’s match, price, availability or specifications.'}</small>
    </form>:<p className="line-discussion-help">Your access level allows you to view the discussion. A sales team member can add an instruction.</p>}
    {error&&<div className="notice notice-red" role="alert">{error}</div>}
    </>}
  </section>;
}
