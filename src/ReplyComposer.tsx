import React,{useEffect,useState} from 'react';
import {CalendarClock,CheckCheck,Clock,Save,Send,ShieldCheck,Sparkles,X} from 'lucide-react';
import {api} from './api';
import {Badge,Button,canEdit,Field,Modal,useApp} from './components';

const localInput=(date:Date)=>new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);

export default function ReplyComposer({email,onSent}:{email:any;onSent:()=>void}){
  const {data,refresh,toast}=useApp();
  const [body,setBody]=useState(email.body),[working,setWorking]=useState(false),[schedule,setSchedule]=useState(false),[when,setWhen]=useState(localInput(new Date(Date.now()+30*60000))),[checked,setChecked]=useState(false),[error,setError]=useState('');
  useEffect(()=>setBody(email.body),[email.id,email.body]);
  const dirty=body!==email.body,editable=canEdit(data.user.role),scheduled=email.status==='scheduled';
  async function run(operation:()=>Promise<void>){setWorking(true);setError('');try{await operation();await refresh()}catch(error:any){setError(error.message);toast(error.message,true)}finally{setWorking(false)}}
  async function save(){await api('/demo/drafts/'+email.id,{body},'PUT')}
  async function approve(){if(dirty||scheduled)await save();await api('/demo/drafts/'+email.id+'/approve',{})}
  return <><div className="draft-editor"><div className="draft-editor-label"><Sparkles size={16}/><span>Prepared by Zara · review and personalise</span><Badge status={email.status}/></div>
    <textarea aria-label="Reply draft" dir="auto" rows={13} value={body} onChange={event=>setBody(event.target.value)} readOnly={!editable}/>
    {scheduled&&<div className="notice notice-blue"><CalendarClock size={18}/><span>Scheduled for <strong>{new Date(email.scheduled_for).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})}</strong>. Delivery is simulated. Saving edits cancels this schedule and clears approval.</span></div>}
    <div className="notice"><ShieldCheck size={17}/>Review the exact reply before sending or scheduling. Changes require fresh approval.</div>
    {error&&<div className="notice notice-red" role="alert">{error}</div>}
    <div className="reply-composer-actions"><Button busy={working} disabled={!editable||!body.trim()||!dirty} onClick={()=>run(async()=>{await save();toast('Draft saved. Any earlier approval or schedule has been cleared.');})}><Save size={15}/>Save changes</Button>
      {scheduled?<Button busy={working} disabled={!editable} onClick={()=>run(async()=>{await api('/demo/drafts/'+email.id+'/cancel-schedule',{});toast('Schedule cancelled. Your draft has been kept.');})}><X size={15}/>Cancel schedule</Button>:<>
      {(email.status!=='approved'||dirty)&&<Button busy={working} disabled={!editable||!body.trim()} onClick={()=>run(async()=>{await approve();toast('Reply approved for this exact text.');})}><ShieldCheck size={15}/>Approve reply</Button>}
      <Button variant="primary" busy={working} disabled={!editable||email.status!=='approved'||dirty} onClick={()=>run(async()=>{await api('/demo/drafts/'+email.id+'/send',{});toast('Reply delivery simulated. It is now in Sent.');onSent();})}><Send size={15}/>Simulate reply delivery</Button></>}
      <Button busy={working} disabled={!editable||!body.trim()} onClick={()=>{setError('');setChecked(false);setWhen(localInput(new Date(Date.now()+30*60000)));setSchedule(true)}}><CalendarClock size={15}/>{scheduled?'Reschedule':'Schedule reply'}</Button>
    </div></div>
    {schedule&&<Modal title="Schedule Zara’s reply" description="Choose when this reviewed reply should appear in the demo Sent folder." onClose={()=>setSchedule(false)}><form onSubmit={event=>{event.preventDefault();run(async()=>{
      const date=new Date(when);if(!Number.isFinite(date.getTime())||date.getTime()<=Date.now())throw new Error('Choose a future time.');
      if(dirty||scheduled)await save();
      if(email.status!=='approved'||dirty||scheduled)await api('/demo/drafts/'+email.id+'/approve',{});
      await api('/demo/drafts/'+email.id+'/schedule',{scheduled_for:date.toISOString()});setSchedule(false);toast('Reply scheduled. Zara will simulate delivery at the selected time.');
    })}}><div className="modal-body"><Field label="Delivery date and time" help={'Your device timezone: '+Intl.DateTimeFormat().resolvedOptions().timeZone}><input type="datetime-local" required min={localInput(new Date())} value={when} onChange={event=>setWhen(event.target.value)}/></Field><div className="scheduled-reply-preview"><strong>Reply to {data.rfqs.find(r=>r.id===email.rfq_id)?.contact||'customer'}</strong><p>{body}</p></div><label className="checkbox-card"><input type="checkbox" checked={checked} onChange={event=>setChecked(event.target.checked)}/><span>I reviewed this exact reply and approve it for simulated delivery at the selected time.</span></label><div className="notice"><Clock size={17}/>The local app and automation must be running. Pausing Zara or this mailbox defers delivery until resumed.</div>{error&&<div className="notice notice-red" role="alert">{error}</div>}</div><div className="modal-footer"><Button type="button" disabled={working} onClick={()=>setSchedule(false)}>Cancel</Button><Button type="submit" variant="primary" busy={working} disabled={!checked||!when}><CheckCheck size={15}/>Confirm schedule</Button></div></form></Modal>}
  </>;
}
