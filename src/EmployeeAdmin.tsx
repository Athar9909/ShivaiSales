import React,{useState} from 'react';
import {Activity,ArrowLeft,BarChart3,Bot,CheckCheck,Clock,Download,FileText,Headphones,Layers,MessageSquare,Pause,Pencil,Phone,Play,Plus,Trash2} from 'lucide-react';
import {api,ago,date} from './api';
import {actionName,Badge,Button,canApprove,canEdit,Empty,Field,Loading,Modal,PageHead,Select,useApp} from './components';
import {Metric,useRemote} from './Pages';

export const EMPLOYEE_COLORS=['blue','violet','green','amber'];
export const EMPLOYEE_STAGES:[string,string,string][]=[
  ['general','General assistant','Prepares a read-only briefing for an RFQ. It never changes records.'],
  ['intake','RFQ intake','Shares the intake step of automatic preparation with Maya.'],
  ['matching','Product matching','Shares catalogue matching with Arjun.'],
  ['quotation','Quotation preparation','Shares pricing and quotation drafting with Nora.'],
  ['stock','Stock & BOM checks','Checks availability, components and buildable quantities.'],
  ['followup','Customer follow-up','Drafts status replies for human approval. It never sends.'],
];
const TOOL_SUGGESTIONS:Record<string,string[]>={general:['rfq.read','catalogue.search','briefing.write'],intake:['mail.read','document.extract','rfq.create'],matching:['catalogue.search','specification.check'],quotation:['pricing.calculate','quotation.draft'],stock:['get_availability','bom.read','holds.read'],followup:['rfq.status','email.draft','approval.request'],clarification:['call.place','transcript.read','clarification.propose']};
const stageName=(stage:string)=>stage==='clarification'?'Voice clarification':EMPLOYEE_STAGES.find(s=>s[0]===stage)?.[1]||stage;

const EVENT_LABELS:Record<string,string>={'employee.task_completed':'Completed an assigned task','employee.task_queued':'Queued an assigned task','automation.needs_human':'Asked a person to review','email.reply_prepared':'Prepared a reply draft','email.schedule_invalidated':'Cancelled an outdated scheduled reply','email.scheduled_reply_sent':'Sent a scheduled reply','email.reply_sent':'Sent an approved reply','line.instruction_applied':'Applied an item instruction','line.employee_replied':'Answered an item discussion'};
const eventName=(action:string)=>EVENT_LABELS[action]||actionName(action);

export function EmployeeAvatar({employee,size=28}:{employee:any;size?:number}){return <span className={'employee-avatar '+employee.color}>{employee.kind==='voice'?<Headphones size={size}/>:<Bot size={size}/>}<i className={employee.active?'':'paused'}/></span>}

export function EmployeeFormDialog({employee,onClose}:{employee?:any;onClose:()=>void}){
  const {refresh,toast,navigate,route}=useApp();
  const editing=!!employee,builtIn=editing&&!employee.custom;
  const [form,setForm]=useState({name:employee?.name||'',title:employee?.title||'',description:employee?.description||'',kind:employee?.kind||'digital',stage:employee?.stage||'general',color:employee?.color||'blue',tools:((employee?.tools as string[]|undefined)||TOOL_SUGGESTIONS.general).join(', ') as string});
  const [working,setWorking]=useState(false),[error,setError]=useState(''),[confirming,setConfirming]=useState(false);
  const set=(key:string,value:string)=>setForm(f=>({...f,[key]:value}));
  const stage=form.kind==='voice'?'clarification':form.stage;
  function chooseStage(next:string){const untouched=form.tools===(TOOL_SUGGESTIONS[stage]||[]).join(', ');setForm(f=>({...f,stage:next,tools:untouched||!f.tools.trim()?(TOOL_SUGGESTIONS[next]||[]).join(', '):f.tools}))}
  function chooseKind(next:string){const target=next==='voice'?'clarification':form.stage;const untouched=form.tools===(TOOL_SUGGESTIONS[stage]||[]).join(', ');setForm(f=>({...f,kind:next,tools:untouched||!f.tools.trim()?(TOOL_SUGGESTIONS[target]||[]).join(', '):f.tools}))}
  async function submit(e:React.FormEvent){e.preventDefault();if(working)return;setError('');setWorking(true);try{
    const payload={...form,stage,tools:form.tools.split(',').map(t=>t.trim()).filter(Boolean)};
    if(editing){await api('/employees/'+employee.id,payload,'PUT');await refresh();onClose();toast(form.name+' updated.')}
    else{const result=await api('/employees',payload);await refresh();onClose();toast(form.name+' joined your team.');navigate('/agents/'+result.id)}
  }catch(e:any){setError(e.message)}finally{setWorking(false)}}
  async function remove(){setWorking(true);setError('');try{await api('/employees/'+employee.id,undefined,'DELETE');await refresh();onClose();if(route.startsWith('/agents/'))navigate('/agents');toast(employee.name+' was removed. Their audit history is kept.')}catch(e:any){setError(e.message);setConfirming(false)}finally{setWorking(false)}}
  const stageInfo=EMPLOYEE_STAGES.find(s=>s[0]===stage);
  return <Modal title={editing?`Edit ${employee.name}`:'Add an AI employee.'} description={editing?(builtIn?'Built-in employee. Name, type and responsibility stay fixed so the pipeline and history stay connected.':'Changes apply to future work. Past tasks keep their history.'):'Give them a clear responsibility, the tools they may use, and a name your team will recognise.'} onClose={onClose}>
    <form onSubmit={submit}><div className="modal-body">
      <div className="employee-form-preview"><EmployeeAvatar employee={{...form,active:true}}/><div><strong>{form.name||'New employee'}</strong><span>{form.title||'Job title'}</span></div><Badge>{form.kind==='voice'?'Voice employee':'Digital employee'}</Badge></div>
      <div className="form-row employee-form-row"><Field label="Name"><input required minLength={2} maxLength={40} value={form.name} disabled={builtIn} onChange={e=>set('name',e.target.value)} placeholder="e.g. Leila"/></Field><Field label="Job title"><input required minLength={2} maxLength={80} value={form.title} onChange={e=>set('title',e.target.value)} placeholder="e.g. Tender Briefing Specialist"/></Field></div>
      <div className="form-row employee-form-row"><Field label="Type"><Select value={form.kind} disabled={editing} onChange={e=>chooseKind(e.target.value)}><option value="digital">Digital employee</option><option value="voice">Voice employee</option></Select></Field><Field label="Responsibility">{form.kind==='voice'?<Select value="clarification" disabled><option value="clarification">Voice clarification</option></Select>:<Select value={form.stage} disabled={builtIn} onChange={e=>chooseStage(e.target.value)}>{(builtIn?[[form.stage,stageName(form.stage),'']]:EMPLOYEE_STAGES).map(([key,label])=><option key={key} value={key}>{label}</option>)}</Select>}</Field></div>
      {stage==='clarification'?<p className="field-note">Calls customers through your linked ShivAi voice agent. Your team reviews the transcript before anything changes.</p>:stageInfo&&<p className="field-note">{stageInfo[2]}</p>}
      <Field label="What they do" help="Shown on their card. 10–400 characters."><textarea required minLength={10} maxLength={400} rows={3} value={form.description} onChange={e=>set('description',e.target.value)} placeholder="Reads tender documents and prepares a short briefing for the sales owner."/></Field>
      <Field label="Tools" help="Comma-separated. Up to 12. Tools describe access; approvals and sending always stay with people."><input value={form.tools} onChange={e=>set('tools',e.target.value)} placeholder="catalogue.search, rfq.read"/></Field>
      <div className="field"><span>Colour</span><div className="color-swatches" role="radiogroup" aria-label="Colour">{EMPLOYEE_COLORS.map(c=><button type="button" key={c} role="radio" aria-checked={form.color===c} aria-label={c} className={'color-swatch '+c+(form.color===c?' selected':'')} onClick={()=>set('color',c)}/>)}</div></div>
      {confirming&&<div className="notice notice-red" role="alert"><Trash2 size={18}/><span>Remove {employee.name}? Their assigned-task history is deleted from this list. Audit events stay in the activity log.</span></div>}
      {error&&<div className="notice notice-red" role="alert">{error}</div>}
    </div><div className="modal-footer employee-form-footer">{editing&&!builtIn&&(confirming?<><Button type="button" onClick={()=>setConfirming(false)}>Keep employee</Button><Button type="button" variant="danger" busy={working} onClick={remove}><Trash2 size={15}/>Remove {employee.name}</Button></>:<Button type="button" variant="ghost" className="employee-remove" onClick={()=>setConfirming(true)}><Trash2 size={15}/>Remove</Button>)}{!confirming&&<><Button type="button" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" busy={working}>{editing?'Save changes':<><Plus size={15}/>Add employee</>}</Button></>}</div></form>
  </Modal>
}

function csv(rows:(string|number|null|undefined)[][]){return rows.map(r=>r.map(v=>{const s=String(v??'');return /[",\n]/.test(s)?'"'+s.replaceAll('"','""')+'"':s}).join(',')).join('\n')}

export function EmployeeReport({id}:{id:string}){
  const {data,navigate,setModal,action,busy,revision}=useApp();
  const [days,setDays]=useState(14),[filter,setFilter]=useState('all');
  const {value:report,error}=useRemote<any>('/employees/'+id+'/report?days='+days,revision);
  const live=data.employees.find(e=>e.id===id);
  if(error)return <><button className="text-button back-link" onClick={()=>navigate('/agents')}><ArrowLeft size={15}/>All AI employees</button><div className="notice notice-red" role="alert">{error}</div></>;
  if(!report||report.employee.id!==id)return <Loading text="Preparing the report..."/>;
  const employee={...report.employee,...(live||{})},t=report.totals;
  const max=Math.max(1,...report.daily.map((d:any)=>Math.max(d.tasks,d.actions)));
  const mixMax=Math.max(1,...report.tasks_by_type.map((x:any)=>x.count),...report.actions_by_type.map((x:any)=>x.count));
  const timeline=report.timeline.filter((e:any)=>filter==='all'||e.type===filter);
  function exportCsv(){const body=csv([['Report',`${employee.name} · ${employee.title}`],['Generated',new Date().toISOString()],[],['Metric','Value'],['Tasks handled',t.tasks],['Completed tasks',t.completed],['In progress',t.in_progress],['Automated actions',t.actions],['Item discussions',t.replies],['RFQs supported',t.rfqs],[],['Date','Tasks','Automated actions'],...report.daily.map((d:any)=>[d.date,d.tasks,d.actions]),[],['When','Type','Activity','Status','RFQ'],...report.timeline.map((e:any)=>[e.at,e.type,e.type==='action'?eventName(e.label):e.label,e.status,e.rfq_number||''])]);const url=URL.createObjectURL(new Blob([body],{type:'text/csv'}));const a=document.createElement('a');a.href=url;a.download=`${employee.name.toLowerCase().replace(/[^a-z0-9]+/g,'-')}-report.csv`;a.click();URL.revokeObjectURL(url)}
  return <>
    <button className="text-button back-link" onClick={()=>navigate('/agents')}><ArrowLeft size={15}/>All AI employees</button>
    <PageHead eyebrow="EMPLOYEE REPORT" title={employee.name} description={`${employee.title} · ${stageName(employee.stage)}`} actions={<><Button onClick={exportCsv}><Download size={16}/>Export CSV</Button>{canApprove(data.user.role)&&live&&<Button onClick={()=>setModal({kind:'employee-form',data:{employee:live}})}><Pencil size={15}/>Edit</Button>}{live&&<Button variant="primary" disabled={live.kind==='voice'||!live.active||!canEdit(data.user.role)||(live.runtime_managed&&!live.workflow_ready)} title={live.runtime_managed&&!live.workflow_ready?'A supported agent workflow must be assigned first.':undefined} onClick={()=>setModal({kind:'employee',data:{employee:live}})}>{live.kind==='voice'?<Phone size={15}/>:<Plus size={15}/>}{live.kind==='voice'?'Calls coming soon':live.runtime_managed&&!live.workflow_ready?'Workflow needed':'Assign a task'}</Button>}</>}/>
    <div className="card employee-report-profile"><EmployeeAvatar employee={employee}/><div className="employee-report-about"><div className="flex"><Badge>{employee.kind==='voice'?'Voice employee':'Digital employee'}</Badge><Badge status={employee.active?'active':'paused'}>{employee.active?'Available for work':'Paused'}</Badge>{!employee.custom&&<Badge>Built-in</Badge>}</div><p>{employee.description}</p><div className="employee-capabilities">{employee.tools.map((tool:string)=><span key={tool}>{tool.replaceAll('.',' · ')}</span>)}</div></div><div className="employee-report-dates"><span><small>First activity</small>{report.first_active?date(report.first_active,true):'None yet'}</span><span><small>Last activity</small>{report.last_active?ago(report.last_active):'None yet'}</span>{canApprove(data.user.role)&&live&&<Button variant="ghost" busy={busy} onClick={()=>action('/employees/'+live.id+'/toggle',{},'POST',live.active?live.name+' paused.':live.name+' resumed.')}>{live.active?<><Pause size={14}/>Pause</>:<><Play size={14}/>Resume</>}</Button>}</div></div>
    <div className="metric-grid">
      <Metric icon={<CheckCheck size={18}/>} label="Tasks handled" value={String(t.tasks)} detail={`${t.completed} completed${t.in_progress?` · ${t.in_progress} in progress`:''}${t.failed?` · ${t.failed} need attention`:''}`}/>
      <Metric icon={<Activity size={18}/>} label="Automated actions" value={String(t.actions)} detail={`${t.actions_in_window} in the last ${days} days`}/>
      <Metric icon={<Layers size={18}/>} label="RFQs supported" value={String(t.rfqs)} detail="Distinct RFQs with tasks, actions or item replies"/>
      <Metric icon={<MessageSquare size={18}/>} label="Task completion" value={report.completion_rate===null?'–':report.completion_rate+'%'} detail={t.replies?`${t.replies_answered} of ${t.replies} item discussions answered`:'No item discussions assigned yet'}/>
    </div>
    <div className="analytics-columns">
      <div className="card chart-card"><div className="section-title"><div><h2>Workload over time</h2><p>Tasks handled and audit-logged actions per day.</p></div><div className="pills">{[7,14,30].map(n=><button key={n} className={days===n?'active':''} onClick={()=>setDays(n)}>{n} days</button>)}</div></div>
        <div className={'bar-chart'+(days>14?' dense':'')}>{report.daily.map((d:any)=><div key={d.date} className="chart-column" title={`${date(d.date)}: ${d.tasks} tasks, ${d.actions} automated actions`}><div className="grouped-bars"><i className="bar-tasks" style={{height:Math.max(2,d.tasks/max*160)}}/><i className="bar-actions" style={{height:Math.max(2,d.actions/max*160)}}/></div><span>{new Date(d.date).getDate()}</span></div>)}</div>
        <div className="chart-legend"><i/>Tasks <i className="legend-actions"/>Automated actions <span>Hover a day for exact counts · UTC</span></div></div>
      <div className="card chart-card"><div className="section-title"><div><h2>Work mix</h2><p>What {employee.name} spends time on, all time.</p></div></div>
        {report.tasks_by_type.length||report.actions_by_type.length?<div className="work-mix">{report.tasks_by_type.length>0&&<><small>TASKS</small>{report.tasks_by_type.map((x:any)=><div key={'t'+x.name} className="work-mix-row"><span>{x.name}</span><div><i style={{width:(x.count/mixMax*100)+'%'}}/></div><strong>{x.count}</strong></div>)}</>}{report.actions_by_type.length>0&&<><small>AUTOMATED ACTIONS</small>{report.actions_by_type.map((x:any)=><div key={'a'+x.name} className="work-mix-row actions"><span>{eventName(x.name)}</span><div><i style={{width:(x.count/mixMax*100)+'%'}}/></div><strong>{x.count}</strong></div>)}</>}</div>:<Empty title="No work yet" description="Assign a task to see the mix here."/>}</div>
    </div>
    <div className="card list-card"><div className="card-heading"><div><h2>RFQs supported</h2><p>Most recent first. Open an RFQ to see the work in context.</p></div><Badge>{t.rfqs} RFQs</Badge></div>{report.rfqs.length?<div className="table-scroll"><table className="data-table"><thead><tr><th>RFQ</th><th className="align-right">TASKS</th><th className="align-right">ACTIONS</th><th className="align-right">ITEM REPLIES</th><th className="align-right">LAST ACTIVE</th></tr></thead><tbody>{report.rfqs.map((r:any)=><tr key={r.rfq_id} className="clickable" onClick={()=>navigate('/rfqs/'+r.rfq_id)}><td><strong>{r.number}</strong></td><td className="align-right">{r.tasks}</td><td className="align-right">{r.actions}</td><td className="align-right">{r.replies}</td><td className="align-right">{ago(r.last_at)}</td></tr>)}</tbody></table></div>:<Empty title="No RFQs yet" description="RFQs this employee works on will appear here."/>}</div>
    <div className="card list-card"><div className="card-heading"><div><h2>Activity log</h2><p>Every entry is recorded in the append-only audit history.</p></div><div className="pills">{[['all','All'],['task','Tasks'],['action','Actions']].map(([key,label])=><button key={key} className={filter===key?'active':''} onClick={()=>setFilter(key)}>{label}</button>)}</div></div>{timeline.length?<div className="table-scroll"><table className="data-table"><thead><tr><th>ACTIVITY</th><th>TYPE</th><th>RFQ</th><th>STATUS</th><th className="align-right">WHEN</th></tr></thead><tbody>{timeline.map((e:any,i:number)=><tr key={i}><td>{e.type==='action'?eventName(e.label):e.label}</td><td><span className="table-secondary">{e.type==='task'?<><FileText size={12}/> Task</>:<><Clock size={12}/> Action</>}</span></td><td>{e.rfq_number?<button className="text-button" onClick={()=>navigate('/rfqs/'+e.rfq_id)}>{e.rfq_number}</button>:<span className="muted">–</span>}</td><td><Badge status={e.status}/></td><td className="align-right">{ago(e.at)}</td></tr>)}</tbody></table></div>:<Empty title="Nothing recorded yet" description="Tasks and automated actions will appear here as they happen."/>}</div>
    <div className="info-inline"><BarChart3 size={16}/>Tasks come from the employee task log (assigned and automatic). Automated actions come from the audit history under “{employee.name} · {employee.kind==='voice'?'Voice':'Digital'} Employee”. Showing the latest 60 entries.</div>
  </>
}
