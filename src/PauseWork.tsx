import React,{useMemo,useState} from 'react';
import {Pause,Play} from 'lucide-react';
import {api} from './api';
import {Button,Modal} from './components';

/** "Pause work": what is running now and what is coming up next, so a person can pause only the RFQs they choose.
 * Paused work keeps its place and its progress; "Resume" gives it back to the AI team. */
type Job={job_id:string;number?:string;customer?:string;subject?:string;status:string;stage_label?:string;employee?:string;progress?:number;queue_position?:number|null;paused_reason?:string|null};

function Row({job,checked,onToggle,onResume,resuming}:{job:Job;checked?:boolean;onToggle?:()=>void;onResume?:()=>void;resuming?:boolean}){
  const now=job.status==='running',paused=job.status==='paused';
  const detail=paused?(job.paused_reason||'Paused'):now?`${job.stage_label||'Working'}${job.employee?` · ${job.employee}`:''}`:`Waiting${job.queue_position?` · number ${job.queue_position} in line`:''}`;
  const body=<><span className="pause-row-main"><b>{job.number||'RFQ'}</b><span>{[job.customer,job.subject].filter(Boolean).join(' · ')}</span><small>{detail}</small></span>{now&&<span className="pause-row-progress" aria-hidden><i style={{width:`${Math.max(4,job.progress||0)}%`}}/></span>}</>;
  if(paused)return <li className="pause-row paused">{body}<Button onClick={onResume} busy={resuming} aria-label={`Resume ${job.number||'RFQ'}`}><Play size={14}/>Resume</Button></li>;
  return <li className={'pause-row'+(checked?' selected':'')}><label><input type="checkbox" checked={!!checked} onChange={onToggle} aria-label={`Pause ${job.number||'RFQ'}`}/>{body}</label></li>;
}

export default function PauseWorkDialog({jobs,close,onChange,toast}:{jobs:Job[];close:()=>void;onChange:()=>void;toast:(message:string,error?:boolean)=>void}){
  const running=useMemo(()=>jobs.filter(j=>j.status==='running'),[jobs]);
  const upcoming=useMemo(()=>jobs.filter(j=>['queued','dispatching'].includes(j.status)),[jobs]);
  const paused=useMemo(()=>jobs.filter(j=>j.status==='paused'),[jobs]);
  const pausable=[...running,...upcoming];
  const [picked,setPicked]=useState<Set<string>>(new Set());
  const [busy,setBusy]=useState(''),[resuming,setResuming]=useState('');
  const toggle=(id:string)=>setPicked(p=>{const n=new Set(p);n.has(id)?n.delete(id):n.add(id);return n});
  const all=pausable.length>0&&pausable.every(j=>picked.has(j.job_id));
  async function pause(){
    setBusy('pause');
    try{const r=await api('/workflows/pause',{job_ids:[...picked]});toast(r.paused?`Paused ${r.paused} RFQ${r.paused===1?'':'s'}. Resume them any time from this window.`:'Nothing was paused. They may have just finished.',!r.paused);onChange();close()}
    catch(e:any){toast(e.message,true)}finally{setBusy('')}
  }
  async function resume(job:Job){
    setResuming(job.job_id);
    try{const r=await api('/workflows/'+job.job_id+'/retry',{});toast(r.message||'Work resumed.');onChange()}
    catch(e:any){toast(e.message,true)}finally{setResuming('')}
  }
  const section=(title:string,hint:string,list:Job[],pick=true)=>list.length>0&&<section className="pause-section"><h3>{title} <span>{list.length}</span></h3><p>{hint}</p><ul>{list.map(j=><Row key={j.job_id} job={j} checked={picked.has(j.job_id)} onToggle={()=>toggle(j.job_id)} onResume={()=>resume(j)} resuming={resuming===j.job_id}/>)}</ul></section>;
  return <Modal title="Pause work" description="Choose what to pause. Paused work keeps its place and its progress." onClose={close}><div className="modal-body pause-dialog">
    {!jobs.length&&<p className="pause-empty">Nothing is running or waiting right now.</p>}
    {pausable.length>1&&<div className="pause-all"><label><input type="checkbox" checked={all} onChange={()=>setPicked(all?new Set():new Set(pausable.map(j=>j.job_id)))}/>Select everything that can be paused ({pausable.length})</label></div>}
    {section('Working now','The AI team is on these right now. The step in progress finishes, then it stops.',running)}
    {section('Coming up next','These are waiting for their turn.',upcoming)}
    {section('Already paused','Press Resume to give one back to the AI team.',paused)}
  </div><div className="modal-footer"><Button variant="ghost" onClick={close}>Close</Button>{pausable.length>0&&<Button variant="primary" disabled={!picked.size} busy={busy==='pause'} onClick={pause}><Pause size={15}/>{picked.size?`Pause selected (${picked.size})`:'Pause selected'}</Button>}</div></Modal>;
}
