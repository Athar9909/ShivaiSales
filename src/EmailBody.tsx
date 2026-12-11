import React,{useMemo,useState} from 'react';
import {ChevronDown,ChevronRight,CornerDownRight,Forward,PenLine} from 'lucide-react';

/**
 * Makes plain-text email readable: splits forwarded and replied chains into
 * separate messages, removes the noise mail clients add (asterisk bold, ━━
 * separators, <http://…> link targets, logo placeholders, > quoting, runs of
 * blank lines) and tucks signatures and disclaimers away.
 */

export interface ThreadMessage{kind:'latest'|'forwarded'|'reply';from:string;email:string;date:string;to:string;cc:string;subject:string;body:string;signature:string}

const HEADER=/^(from|sent|date|to|cc|bcc|subject|reply-to|von|de|envoyé|gesendet|an|objet|betreff)\s*:\s*(.*)$/i;
const FORWARD_MARK=/^-{2,}\s*(forwarded message|original message|weitergeleitete nachricht|message d'origine)\s*-{2,}$|^begin forwarded message:?$|^-{3,}\s*original message\s*-{3,}$/i;
const WROTE=/^on\s.{6,200}\s(wrote|a écrit|schrieb)\s*:\s*$/i;
const SEPARATOR=/^[\s━─═_=\-–—*~•·.]{5,}$/;
const NOISE=/^\s*(\[(image|cid|logo)[^\]]*\]|<(https?:|mailto:)[^>]*>|\[https?:[^\]]*\])\s*$/i;
const SIGN_OFF=/^(best|kind|warm|many)?\s*(regards|wishes)[,.!]?$|^(thanks|thank you|many thanks)( (and|&) (best )?regards)?[,.!]?$|^(cheers|sincerely|yours (truly|sincerely|faithfully)|br|rgds|thanks & regards)[,.!]?$/i;
const DISCLAIMER=/^(this (e-?mail|message|communication)|disclaimer|confidential(ity)? notice|the information (contained|in this)|please consider the environment|if you (have )?received this)/i;

function tidy(raw:string){
  return raw.replace(/\r\n?/g,'\n').replace(/[​-‍﻿]/g,'').replace(/ /g,' ')
    .split('\n').map(line=>line
      .replace(/^\s*\*{1,2}([^*\n]{1,60}:)\*{1,2}/,'$1')                // *From:* → From:
      .replace(/\*{1,2}([^*\n]{1,120}?)\*{1,2}/g,'$1')                   // *bold* → bold
      .replace(/\s*<mailto:[^>\s]+>/gi,'')                               // a@b.com <mailto:a@b.com>
      .replace(/(\S)\s*<(https?:\/\/[^>\s]+)>/gi,'$1')                   // Website <http://…>
      .replace(/^<(https?:\/\/[^>\s]+)>$/i,'$1')
      .replace(/[ \t]+$/,''))
    .filter(line=>!SEPARATOR.test(line)&&!NOISE.test(line)).join('\n');
}

function unquote(lines:string[]){
  // Lines of a reply chain start with one or more '>'; drop one level so nested quotes parse as their own messages.
  return lines.map(l=>l.replace(/^\s?>\s?/,''));
}

function readHeaders(lines:string[],start:number){
  const h:Record<string,string>={};let i=start,last='';
  for(;i<lines.length;i++){
    const line=lines[i];
    const m=line.match(HEADER);
    if(m){last=m[1].toLowerCase();last={von:'from',de:'from',envoyé:'date',gesendet:'date',sent:'date',an:'to',objet:'subject',betreff:'subject'}[last]||last;h[last]=(h[last]?h[last]+' ':'')+m[2].trim();continue}
    if(!line.trim()){if(Object.keys(h).length)break;continue}
    // A wrapped header value continues on the next line until a blank line.
    if(last&&Object.keys(h).length<7&&line.length<160&&!/[.!?]$/.test(line.trim())){h[last]+=' '+line.trim();continue}
    break;
  }
  return {headers:h,next:i};
}

function person(value=''){
  const angle=value.match(/^(.*?)\s*[<[]\s*([^>\]\s]+@[^>\]\s]+)\s*[>\]]/);
  if(angle)return {name:angle[1].replace(/^["']|["']$/g,'').trim()||angle[2],email:angle[2]};
  const bare=value.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/);
  return {name:value.replace(bare?.[0]||'','').replace(/[<>"]/g,'').trim()||bare?.[0]||value,email:bare?.[0]||''};
}

function splitSignature(body:string){
  const lines=body.split('\n');
  let cut=-1;
  for(let i=0;i<lines.length;i++){
    const t=lines[i].trim();
    if(t==='--'||t==='-- '){cut=i;break}
    if(DISCLAIMER.test(t)){cut=i;break}
    if(SIGN_OFF.test(t)&&lines.length-i<=40){cut=Math.min(lines.length,i+2);break}   // keep the sign-off and the name
  }
  if(cut<0)return {body,signature:''};
  return {body:lines.slice(0,cut).join('\n'),signature:lines.slice(cut).join('\n').trim()};
}

const squeeze=(text:string)=>text.replace(/\n{3,}/g,'\n\n').trim();

export function parseThread(raw:string,top:{from?:string;email?:string;date?:string;subject?:string}={}):ThreadMessage[]{
  let lines=tidy(raw||'').split('\n');
  const messages:ThreadMessage[]=[];
  let current:ThreadMessage={kind:'latest',from:top.from||'',email:top.email||'',date:top.date||'',to:'',cc:'',subject:top.subject||'',body:'',signature:''};
  let buffer:string[]=[];
  const flush=()=>{const {body,signature}=splitSignature(squeeze(buffer.join('\n')));messages.push({...current,body:squeeze(body),signature});buffer=[]};
  for(let i=0;i<lines.length;i++){
    const line=lines[i],t=line.trim();
    let boundary:ThreadMessage['kind']|null=null,headerStart=i;
    if(FORWARD_MARK.test(t)){boundary='forwarded';headerStart=i+1}
    else if(WROTE.test(t)||(i+1<lines.length&&/^on\s/i.test(t)&&WROTE.test(t+' '+lines[i+1].trim()))){
      const joined=WROTE.test(t)?t:t+' '+lines[i+1].trim();
      flush();
      const who=joined.replace(/^on\s/i,'').replace(/\s(wrote|a écrit|schrieb)\s*:\s*$/i,'');
      const at=who.lastIndexOf(',');
      const p=person(at>0?who.slice(at+1):who);
      current={kind:'reply',from:p.name,email:p.email,date:at>0?who.slice(0,at):'',to:'',cc:'',subject:'',body:'',signature:''};
      if(!WROTE.test(t))i++;
      // The rest of a quoted reply starts with '>'.
      const rest=lines.slice(i+1);
      if(rest.filter(l=>l.trim()).every(l=>/^\s?>/.test(l)||!l.trim())||rest.some(l=>/^\s?>/.test(l)))lines=[...lines.slice(0,i+1),...unquote(rest)];
      continue;
    }
    else if(HEADER.test(t)&&/^(from|von|de)\s*:/i.test(t)){
      // An Outlook-style header block without a marker: From: then Sent/Date and To/Subject within a few lines.
      const ahead=lines.slice(i,i+8).join('\n');
      if(/^(sent|date|gesendet|envoyé)\s*:/im.test(ahead)&&/^(to|subject|an|objet|betreff)\s*:/im.test(ahead))boundary=i===0&&!buffer.some(l=>l.trim())&&messages.length===0?'latest':'forwarded';
    }
    if(!boundary){buffer.push(line);continue}
    const {headers,next}=readHeaders(lines,headerStart);
    if(!headers.from&&boundary!=='forwarded'){buffer.push(line);continue}
    if(buffer.some(l=>l.trim())||messages.length||boundary!=='latest')flush();else buffer=[];
    const p=person(headers.from);
    current={kind:boundary==='latest'?'latest':/^(re|aw|antw)\s*:/i.test(headers.subject||'')?'reply':'forwarded',from:p.name,email:p.email,date:headers.date||'',to:headers.to||'',cc:headers.cc||'',subject:headers.subject||'',body:'',signature:''};
    i=next-1;
  }
  flush();
  // The top message of a forward is often empty ("FYI"); drop truly empty ones, keep at least one.
  const kept=messages.filter((m,idx)=>m.body||m.signature||idx===0);
  return kept.length?kept:[{...current,body:squeeze(tidy(raw||''))}];
}

/** One-line preview for message lists: the first message with real text. */
export function emailSnippet(raw:string,length=120){
  const thread=parseThread(raw);
  const first=thread.find(m=>m.body.replace(/\s/g,'').length>12)||thread[0];
  const text=(first?.body||'').replace(/\s+/g,' ').trim();
  const prefix=first&&first.kind!=='latest'&&thread[0]!==first?(first.kind==='forwarded'?'Fwd · ':'Reply · '):'';
  return prefix+(text.length>length?text.slice(0,length-1)+'…':text);
}

const LINK=/(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"]|www\.[^\s<>()]+[^\s<>().,;:!?'"]|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g;
function Linkified({text}:{text:string}){
  const parts=text.split(LINK);
  return <>{parts.map((part,i)=>i%2===1?<a key={i} href={part.includes('@')&&!part.startsWith('http')?'mailto:'+part:(part.startsWith('www.')?'https://'+part:part)} target="_blank" rel="noreferrer noopener">{part.length>60?part.slice(0,57)+'…':part}</a>:<React.Fragment key={i}>{part}</React.Fragment>)}</>;
}

function Paragraphs({text}:{text:string}){
  return <>{text.split(/\n{2,}/).map((para,i)=><p key={i}><Linkified text={para}/></p>)}</>;
}

function MessageCard({message,open,onToggle,first}:{message:ThreadMessage;open:boolean;onToggle:()=>void;first:boolean}){
  const [showSig,setShowSig]=useState(false);
  const preview=message.body.replace(/\s+/g,' ').slice(0,140);
  const body=<div className="thread-text">{message.body?<Paragraphs text={message.body}/>:<p className="thread-empty">No message text.</p>}{message.signature&&<div className="thread-signature"><button onClick={()=>setShowSig(!showSig)}><PenLine size={12}/>{showSig?'Hide signature':'Signature and disclaimer'}</button>{showSig&&<pre>{message.signature}</pre>}</div>}</div>;
  if(first)return <div className="thread-message latest">{body}</div>;
  return <div className={'thread-message '+message.kind+(open?' open':'')}>
    <button className="thread-head" onClick={onToggle}>{open?<ChevronDown size={14}/>:<ChevronRight size={14}/>}<span className="thread-kind">{message.kind==='forwarded'?<Forward size={13}/>:<CornerDownRight size={13}/>}</span><span className="thread-from"><strong>{message.from||'Earlier message'}</strong>{message.email&&message.email!==message.from&&<small>{message.email}</small>}</span><small className="thread-date">{message.date}</small></button>
    {open?<>{(message.to||message.cc||message.subject)&&<dl className="thread-meta">{message.to&&<><dt>To</dt><dd>{message.to}</dd></>}{message.cc&&<><dt>Cc</dt><dd>{message.cc}</dd></>}{message.subject&&<><dt>Subject</dt><dd>{message.subject}</dd></>}</dl>}{body}</>:<p className="thread-preview" onClick={onToggle}>{preview||'No message text.'}</p>}
  </div>;
}

export default function EmailBody({body,from,email,date,subject}:{body:string;from?:string;email?:string;date?:string;subject?:string}){
  const thread=useMemo(()=>parseThread(body,{from,email,date,subject}),[body,from,email,date,subject]);
  // Open the newest message and the original one (in a forward the original holds the enquiry); others start folded.
  const [open,setOpen]=useState<Record<number,boolean>>(()=>Object.fromEntries(thread.map((m,i)=>[i,i===0||i===thread.length-1||thread.length<=3])));
  const [raw,setRaw]=useState(false);
  const toggle=(i:number)=>setOpen(o=>({...o,[i]:!o[i]}));
  return <div className="email-thread" dir="auto">
    {thread.length>1&&<div className="thread-summary"><span>{thread.length} messages in this email</span><button onClick={()=>setOpen(Object.fromEntries(thread.map((_,i)=>[i,true])))}>Expand all</button><button onClick={()=>setRaw(!raw)}>{raw?'Readable view':'Original text'}</button></div>}
    {raw?<pre className="thread-raw">{body}</pre>:thread.map((m,i)=><MessageCard key={i} message={m} first={i===0&&m.kind==='latest'} open={!!open[i]} onToggle={()=>toggle(i)}/>)}
    {thread.length===1&&<button className="thread-raw-toggle" onClick={()=>setRaw(!raw)}>{raw?'Readable view':'Original text'}</button>}
  </div>;
}
