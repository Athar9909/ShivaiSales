import React,{useState} from 'react';
import {AlertTriangle,Bot,Check,Loader2,RotateCcw,Sparkles,User} from 'lucide-react';
import {ago} from './api';
import {actionName,useApp} from './components';

/**
 * What is happening on this RFQ, newest first: each AI employee's work as the
 * workflow runs (started, finished with its result, sent back by the monitor)
 * and what people did (edits, approvals, comments). The page reloads as soon as
 * anything changes, so this reads like the team working in real time.
 */

type Entry={key:string;at:string;who:string;ai:boolean;text:string;detail?:string;tone:'work'|'done'|'retry'|'alert'|'person';working?:boolean};

const STATUS_TEXT:Record<string,[string,Entry['tone']]>={completed:['Workflow finished. The RFQ is ready for your review.','done'],needs_attention:['Stopped and handed to your team','alert'],failed:['Stopped and handed to your team','alert'],paused:['Paused','alert'],cancelled:['Workflow cancelled','alert'],superseded:['Replaced by a newer run','work']};
const seconds=(ms?:number)=>ms?ms<1000?'under a second':`${Math.round(ms/1000)} s`:'';

export function feedEntries(rfq:any,employeeNames:Set<string>):Entry[]{
  const entries:Entry[]=[];
  const events:any[]=rfq.job_events||[];
  const running=new Set((rfq.jobs||[]).filter((j:any)=>['queued','running'].includes(j.status)).map((j:any)=>j.id));
  events.forEach((e,i)=>{
    const d=e.detail||{},key=`${e.job_id}:${i}`;
    if(e.type==='created')entries.push({key,at:e.at,who:'Orchestrator',ai:true,text:'Queued the RFQ for preparation',tone:'work'});
    else if(e.type==='stage_started'){
      const finished=events.slice(i+1).some(x=>x.job_id===e.job_id&&x.node===e.node&&['stage_completed','retry'].includes(x.type));
      const working=!finished&&running.has(e.job_id);
      entries.push({key,at:e.at,who:d.employee||'AI employee',ai:true,text:(working?'Working on: ':'Started: ')+(d.label||e.node).toLowerCase(),tone:'work',working,detail:d.attempt>1?`Attempt ${d.attempt}`:''});
    }
    else if(e.type==='stage_completed')entries.push({key,at:e.at,who:d.employee||'AI employee',ai:true,text:d.summary||'Finished '+e.node,detail:[seconds(d.duration_ms),d.attempts>1?`${d.attempts} attempts`:''].filter(Boolean).join(' · '),tone:'done'});
    else if(e.type==='retry')entries.push({key,at:e.at,who:d.monitor||'Monitor',ai:true,text:'Sent the work back for another attempt',detail:d.reason,tone:'retry'});
    else if(e.type==='resumed')entries.push({key,at:e.at,who:d.by||'A teammate',ai:false,text:'Resumed the workflow',tone:'person'});
    else if(STATUS_TEXT[e.type])entries.push({key,at:e.at,who:'Orchestrator',ai:true,text:STATUS_TEXT[e.type][0],detail:d.error,tone:STATUS_TEXT[e.type][1]});
  });
  for(const a of rfq.history||[]){
    // Workflow steps are already in the feed from the events above.
    if(String(a.action).startsWith('automation.')&&a.action!=='automation.needs_attention')continue;
    const ai=employeeNames.has(a.actor)||/·|digital employee|orchestrator/i.test(a.actor||'');
    const d=a.detail||{};
    const text=a.action==='quote.line_edited'?`Changed ${(d.fields||[]).join(', ')||'an item'} on “${String(d.description||'an item').slice(0,60)}”`:a.action==='comment.added'?'Commented':actionName(a.action);
    const detail=a.action==='comment.added'?String(d.body||'').slice(0,140):a.action==='quotation.drafted'&&d.version?`Version ${d.version}`:'';
    entries.push({key:'a:'+a.id,at:a.at,who:a.actor||'Someone',ai,text,detail,tone:ai?'done':'person'});
  }
  return entries.sort((x,y)=>(y.at||'').localeCompare(x.at||''));
}

export default function LiveFeed({rfq}:{rfq:any}){
  const {data}=useApp();
  const [all,setAll]=useState(false);
  const names=new Set<string>((data.employees||[]).map((e:any)=>e.name));
  const entries=feedEntries(rfq,names);
  const running=(rfq.jobs||[]).some((j:any)=>['queued','running'].includes(j.status));
  const shown=all?entries:entries.slice(0,8);
  const icon=(e:Entry)=>e.working?<Loader2 size={14} className="spin"/>:e.tone==='retry'?<RotateCcw size={14}/>:e.tone==='alert'?<AlertTriangle size={14}/>:e.tone==='done'?<Check size={14}/>:e.ai?<Sparkles size={14}/>:<User size={14}/>;
  return <div className="card live-feed">
    <div className="card-heading"><div className="title-with-icon"><Bot size={18}/><h2>Live activity</h2></div>{running?<span className="live-pill"><i/>Live</span>:<small className="muted">Up to date</small>}</div>
    {running&&<p className="live-note">AI employees are working on this RFQ. You can edit items and the quotation at the same time; they never replace a product you chose.</p>}
    {!entries.length?<p className="live-empty">Nothing has happened on this RFQ yet.</p>:<ol className="live-list">{shown.map(e=><li key={e.key} className={'live-item '+e.tone+(e.working?' working':'')}>
      <span className={'live-icon '+(e.ai?'ai':'person')}>{icon(e)}</span>
      <div><p><strong>{e.who}</strong> {e.text}</p>{e.detail&&<small className="live-detail">{e.detail}</small>}<small className="live-time" title={new Date(e.at).toLocaleString()}>{ago(e.at)}{e.ai?' · AI':''}</small></div>
    </li>)}</ol>}
    {entries.length>8&&<button type="button" className="live-more" onClick={()=>setAll(!all)}>{all?'Show less':`Show all ${entries.length}`}</button>}
  </div>;
}
