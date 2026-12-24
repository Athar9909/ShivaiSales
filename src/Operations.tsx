import {cached,remember} from './cache';
import {AgentFace,faceFor} from './AgentFace';
import {needsRfqAttention} from './reviewStatus';
import React,{useEffect,useState} from 'react';
import {AlertTriangle,Bot,CheckCircle2,Pause,Check,CheckCheck,ChevronRight,Clock,FileText,Filter,Headphones,History,Inbox as InboxIcon,Layers,Loader2,Mail,Paperclip,Pencil,RotateCcw,ShieldCheck,Sparkles,Timer,Users,X} from 'lucide-react';
import {api,ago,date} from './api';
import {Badge,Button,canEdit,Loading,Modal,useApp} from './components';
import PauseWorkDialog from './PauseWork';
import AgentSlider from './AgentSlider';

/** "45s", "2m 05s", "1h 4m" */
export const duration=(ms?:number|null)=>{if(ms===null||ms===undefined)return '—';if(ms<1000)return '<1s';const n=Math.max(0,Math.round(ms/1000));if(n<60)return `${n}s`;const m=Math.floor(n/60),s=n%60;if(m<60)return s?`${m}m ${String(s).padStart(2,'0')}s`:`${m}m`;return `${Math.floor(m/60)}h ${m%60}m`};

/** True while ShivAi will still retry a connection problem by itself. */
const autoRetrying=(x:any)=>x?.kind==='system'&&!!x.retry_at;
/** A technical error is always our own problem, never the customer's or the user's, even when an
 * older backend sent it without a plain explanation. */
const TECHNICAL=/no longer has this workflow task|API endpoint .* not found|\/api\/v1\/|service token|unauthori[sz]ed|forbidden|status code \d{3}|CRM request (failed|timed out)|could not be reached|ECONN|ETIMEDOUT|EAI_AGAIN|ENOTFOUND|socket hang up|fetch failed|timed? ?out|bad gateway|service unavailable|rate limit|RESOURCE_EXHAUSTED|UNAVAILABLE|DEADLINE_EXCEEDED|overloaded/i;
/** Backend wording in words a sales person uses: "requirement lines" are simply the items the
 * customer asked for. */
export const friendly=(s:any)=>typeof s!=='string'?s:s
  .replace(/\b(requirement|quotation|RFQ|enquiry) lines\b/gi,'items')
  .replace(/\b(requirement|quotation|RFQ|enquiry) line\b/gi,'item')
  .replace(/listing the items the customer asked for/gi,'reading what the customer asked for')
  .replace(/\bline items?\b/gi,m=>/s$/i.test(m)?'items':'item')
  .replace(/\bno lines\b/gi,'no items').replace(/\blines\b/g,'items').replace(/\bLines\b/g,'Items')
  .replace(/\bline\b/g,'item').replace(/\bLine\b/g,'Item')
  .replace(/\bthe BOQ\b/g,'the bill of quantities (BOQ)')
  .replace(/The documents are scanned or images\./g,'The documents are scanned pages or pictures, so the text could not be read.');
const friendlyExplain=(x:any)=>x&&{...x,title:friendly(x.title),message:friendly(x.message),next:friendly(x.next)};
function plain(x:any,raw?:string){
  const technical=String(x?.technical||raw||'');
  if(x?.kind==='system'||!TECHNICAL.test(technical+' '+String(x?.message||'')))return friendlyExplain(x);
  return {...(x||{}),kind:'system',title:'Small connection problem on our side',message:'ShivAi lost connection while working on this. This is not your mistake. Nothing is lost.',next:'Press “Try again”. ShivAi will start again from this step.',retry_at:null,technical};
}
const withPlain=(v:any)=>v&&{...v,attention:Array.isArray(v.attention)?v.attention.map((a:any)=>({...a,explain:plain(a.explain,a.attention?.issues?.[0]||a.error)})):v.attention};
const clock=(iso:string)=>new Date(iso).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
/** What happened, why, and what to do next, in plain words. */
function AttentionText({x,fallback}:{x:any;fallback?:string}){
  if(!x)return <p className="attention-reason needs_you"><AlertTriangle size={13}/><b>{friendly(fallback)||'The workflow stopped.'}</b></p>;
  const auto=autoRetrying(x);
  return <div className={'attention-text '+x.kind}><p className="attention-reason">{x.kind==='system'?<RotateCcw size={13}/>:<AlertTriangle size={13}/>}<b>{x.title}</b></p><p className="attention-explain">{x.message}</p><p className="attention-next">{auto?`ShivAi will try again by itself at ${clock(x.retry_at)}. You can also press “Try again now”.`:x.next}</p></div>;
}

/** The four steps on the dashboard and the workflow stages each one covers. */
const STAGE_CARDS=[
  {label:'Inbox intake',match:/intake|triage|mail/i,empty:'Waiting for new enquiries',stages:['intake','extraction']},
  {label:'Match & stock',match:/match|catalog|stock|bom/i,empty:'Waiting for items to match',stages:['matching','stock']},
  {label:'Drafting quote',match:/quot|draft|pric/i,empty:'Waiting for a quotation to prepare',stages:['pricing','quotation']},
  {label:'Human checkpoint',match:/^$/,empty:'',stages:['review']},
];
/** Which employee (by their stage) does each workflow step, in workflow order. */
const STEP_OWNER:Record<string,string>={intake:'intake',extraction:'intake',matching:'matching',stock:'stock',pricing:'quotation'};
const PIPELINE=['intake','matching','stock','quotation'],LATER=['followup','clarification','monitor'];
const STEP_NAME:Record<string,string>={intake:'Inbox intake',matching:'Product matching',stock:'Stock check',quotation:'Drafting quote',followup:'Customer follow-up',clarification:'Voice calls',monitor:'Watching the work'};
const cardOf=(stage:string)=>{const i=STAGE_CARDS.findIndex(c=>c.stages.includes(stage));return i<0?0:i};
const STATE_LABEL:Record<string,string>={working:'Working',waiting:'Waiting',problem:'Needs help',paused:'Switched off',available:'Available'};
const stuckKey=(a:any)=>a.job_id+'|'+a.updated_at;
const seenStuck=()=>{try{return new Set<string>(JSON.parse(sessionStorage.getItem('shivai-stuck-seen')||'[]'))}catch{return new Set<string>()}};
const markStuckSeen=(a:any)=>{const s=seenStuck();s.add(stuckKey(a));try{sessionStorage.setItem('shivai-stuck-seen',JSON.stringify([...s].slice(-200)))}catch{}};
/** Hands a request to the ShivAi assistant on the dashboard. */
const askShivAi=(text:string)=>window.dispatchEvent(new CustomEvent('shivai:ask',{detail:{text}}));

/** One stuck RFQ, explained in easy words, with what the person can do about it. */
function StuckPopup({a,index,total,remaining,employee,busy,canEdit:editor,onRetry,onFix,onAsk,onLater}:{a:any;index:number;total:number;remaining:number;employee?:string;busy:string;canEdit:boolean;onRetry:()=>void;onFix:()=>void;onAsk:()=>void;onLater:()=>void}){
  const x=a.explain,card=cardOf(a.stage),auto=autoRetrying(x);
  return <Modal title={`${a.number} is stuck`} description={`${a.customer||'Customer'} · ${a.subject}${total>1?` · ${index} of ${total}`:''}`} onClose={onLater}><div className="modal-body stuck-popup">
    <div className="stuck-where"><span>Step {card+1} of 4 · {STAGE_CARDS[card].label}</span>{employee&&<span>{employee} was working on it</span>}</div>
    <p className="stuck-headline">{x?.title||'The work stopped.'}</p><h3>What happened?</h3><p>{x?.message||friendly(a.attention?.issues?.[0])||'ShivAi could not finish this step.'}</p>
    {x?.why&&!auto&&<><h3>Why did it stop?</h3><p>{x.why}</p></>}
    <h3>{x?.steps?.length&&!auto?'What to do now':'What can you do?'}</h3>
    {x?.steps?.length&&!auto?<ol className="stuck-steps">{x.steps.map((step:string)=><li key={step}>{step}</li>)}</ol>:<p>{auto?`Nothing right now. ShivAi will try again by itself at ${clock(x.retry_at)}. If you want, press “Try again” now.`:x?.next||'Press “Try again”, or open the RFQ and fix it.'}</p>}
    <ul className="stuck-options"><li><b>Try again</b> – ShivAi starts again from this step.</li><li><b>Fix it myself</b> – opens the RFQ so you can change it.</li><li><b>Ask ShivAi to fix it</b> – the assistant looks at the problem with you.</li></ul>
    {x?.technical&&<details className="stuck-technical"><summary>Details for support</summary><code>{x.technical}</code></details>}
  </div><div className="modal-footer stuck-footer"><Button variant="ghost" onClick={onLater}>{remaining>1?`Next (${remaining-1} more)`:'Close'}</Button><span className="flex"><Button onClick={onAsk}><Sparkles size={15}/>Ask ShivAi to fix it</Button><Button onClick={onFix}><Pencil size={15}/>Fix it myself</Button>{editor&&<Button variant="primary" busy={busy===a.job_id+'retry'} onClick={onRetry}><RotateCcw size={15}/>Try again</Button>}</span></div></Modal>;
}

const STEP_STATUS:Record<string,string>={completed:'Done',running:'Working',retrying:'Retrying',failed:'Needs attention',pending:'Waiting'};
const EVENT_LABEL:Record<string,string>={created:'Workflow created',claimed:'Picked up by a worker',stage_started:'Started',monitor_check:'Monitor check',stage_completed:'Completed',retry:'Retry scheduled',needs_attention:'Sent to your team',auto_retry:'Retried automatically by ShivAi',completed:'Workflow finished',paused:'Paused',resumed:'Sent back to the team of AI employees',requeued:'Requeued after an interrupted run',dismissed:'Dismissed',manual_started:'Manual handling started',manual_completed:'Quotation prepared manually',failed:'Failed'};
export const workflowLabel=(w:any)=>!w?'':w.status==='needs_attention'?'Needs attention':w.status==='completed'?'Prepared':w.status==='running'?'Being prepared':(w.status==='queued'||w.status==='dispatching')?'Queued':w.status==='paused'?'Paused':w.status==='manual'?'Being handled manually':w.status==='manual_completed'?'Prepared manually':w.status==='dismissed'?'Dismissed':w.status;
const badgeFor=(status:string)=>status==='needs_attention'||status==='failed'?'failed':status==='retrying'?'paused':status==='pending'?'neutral':status==='completed'?'completed':status==='dismissed'?'superseded':status;

/**
 * Loads the operations snapshot again whenever the workspace changes (the app's change check bumps `revision`).
 * /operations also advances queued workflow steps, so while work is queued or running it is polled every
 * 10 s to help a backlog finish faster; when nothing is running it is not polled at all.
 */
/** Live operations: the saved copy shows at once; `fresh` turns true when the latest has loaded.
 * While work runs it reloads every 2.5 s, otherwise every 15 s, and at once when the tab is shown again. */
function useOperations(){const {revision,data}=useApp();const [value,setValue]=useState<any>(()=>cached('/operations')),[fresh,setFresh]=useState(false),[error,setError]=useState('');const [tick,setTick]=useState(0),[loadedAt,setLoadedAt]=useState(0),[loadingNow,setLoadingNow]=useState(false);
  const working=Boolean(data?.jobs.some(j=>['queued','dispatching','running'].includes(j.status))||value?.active?.length);
  useEffect(()=>{let active=true,loading=false;const load=()=>{if(loading||document.visibilityState!=='visible')return;loading=true;setLoadingNow(true);api('/operations').then(v=>{const next=withPlain(v);remember('/operations',next);if(active){setValue(next);setFresh(true);setLoadedAt(Date.now());setError('')}}).catch(e=>{if(active)setError(e.message)}).finally(()=>{loading=false;if(active)setLoadingNow(false)})};
    load();const timer=setInterval(load,working?2500:15000);const shown=()=>{if(document.visibilityState==='visible')load()};document.addEventListener('visibilitychange',shown);
    return()=>{active=false;clearInterval(timer);document.removeEventListener('visibilitychange',shown)}},[revision,tick,working]);
  return {value,fresh,loadedAt,loadingNow,error:value?'':error,reload:()=>setTick(t=>t+1)}}
/** A clock that ticks every second while `on`, for live timers. */
function useNow(on:boolean){const [now,setNow]=useState(Date.now());useEffect(()=>{if(!on)return;const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t)},[on]);return now}
const elapsed=(ms:number)=>{const s=Math.max(0,Math.floor(ms/1000));return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`};
const sinceText=(ms:number)=>ms<5000?'just now':ms<60000?`${Math.floor(ms/1000)}s ago`:ms<3600000?`${Math.floor(ms/60000)}m ago`:`${Math.floor(ms/3600000)}h ago`;

function StagePath({steps}:{steps:any[]}){return <div className="operation-stage-path">{steps.map((s,i)=><span key={s.key} className={s.status==='completed'?'done':['running','retrying'].includes(s.status)?'current':s.status==='failed'?'failed':''} title={s.label+' · '+(STEP_STATUS[s.status]||s.status)}>{s.status==='completed'?<Check size={11}/>:s.status==='failed'?<X size={11}/>:<i/>}{s.employee}{i<steps.length-1&&<ChevronRight size={10}/>}</span>)}</div>}

export default function LiveOperations({children}:{children?:React.ReactNode}){const {data,navigate,setModal,toast,refresh}=useApp();const {value:ops,fresh,loadedAt,loadingNow,error,reload}=useOperations();const [busy,setBusy]=useState('');
  const [popups,setPopups]=useState<any[]>([]),[popupTotal,setPopupTotal]=useState(0),[pausing,setPausing]=useState(false);
  const stuck:any[]=(ops?.attention||[]).filter((a:any)=>a.job_status==='needs_attention');
  // Stuck RFQs pop up one by one when the dashboard opens; each shows once per visit.
  useEffect(()=>{if(popups.length||!fresh)return;const unseen=stuck.filter((a:any)=>!autoRetrying(a.explain)&&!seenStuck().has(stuckKey(a)));if(unseen.length){setPopups(unseen);setPopupTotal(unseen.length)}},[ops,fresh]);
  const showPopups=(list:any[])=>{setPopups(list);setPopupTotal(list.length)};
  const now=useNow(Boolean(ops?.active?.length)||!fresh||Boolean(ops?.feed?.length));
  const closePopup=(a:any,all=false)=>{markStuckSeen(a);setPopups(list=>all?[]:list.filter(x=>x.job_id!==a.job_id))};
  if(error)return <><div className="notice notice-red">{error}</div>{children}</>;
  if(!ops)return <><div className="card live-operations"><Loading text="Loading live operations..."/></div>{children}</>;
  const m=ops.metrics,active:any[]=ops.active,running=active.find(a=>a.status==='running'),paused=data.settings.automation===false;
  const open=(jobId:string)=>setModal({kind:'workflow',data:{jobId,onChange:reload}});
  async function act(jobId:string,verb:'retry'|'dismiss'){setBusy(jobId+verb);try{const r=await api('/workflows/'+jobId+'/'+verb,{});toast(verb==='retry'?r.message:'Workflow dismissed.');reload();await refresh()}catch(e:any){toast(e.message,true)}finally{setBusy('')}}
  const canManual=canEdit(data.user.role)&&(!data.user.designation_access||data.user.designation_access.modules.includes('rfqs'));
  const emps:any[]=ops.employees;
  /** The employee who does a workflow step. A step without its own employee is shown on the one before it. */
  const byStage=(stage:string)=>emps.filter((e:any)=>e.stage===stage).sort((a:any,b:any)=>(b.status==='working'?1:0)-(a.status==='working'?1:0))[0];
  const ownerOf=(key:string)=>{let stage=key==='review'?'review':STEP_OWNER[key]||'intake';if(stage==='review')return stage;for(let i=PIPELINE.indexOf(stage);i>0&&!byStage(stage);i--)stage=PIPELINE[i-1];return stage};
  const runningFor=(e:any)=>active.filter(a=>a.status==='running'&&(a.steps?.length?a.steps.some((s:any)=>s.status==='running'&&s.employee===e.name):ownerOf(a.stage)===e.stage));
  /** Live: this employee is working on an RFQ right now. */
  const live=(e:any)=>!!e&&e.status!=='paused'&&(e.status==='working'||runningFor(e).length>0);
  /** Who takes over next in each running workflow, and from whom. Only that one card waits (yellow pulse). */
  const next=new Map<string,{job:any;from:string}>();
  for(const a of active.filter(a=>a.status==='running')){const steps=a.steps||[],i=steps.findIndex((s:any)=>s.status==='running');
    if(i>=0){const here=ownerOf(steps[i].key),after=steps.slice(i+1).find((s:any)=>ownerOf(s.key)!==here);if(after)next.set(ownerOf(after.key),{job:a,from:steps[i].employee})}
    else{const here=ownerOf(a.stage),pos=PIPELINE.indexOf(here),after=pos<0?null:PIPELINE.slice(pos+1).find(st=>byStage(st))||'review';if(after)next.set(after,{job:a,from:byStage(here)?.name||a.employee})}}
  for(const e of emps)if(e.status==='working'&&PIPELINE.includes(e.stage)&&!runningFor(e).length){const pos=PIPELINE.indexOf(e.stage),after=PIPELINE.slice(pos+1).find(st=>byStage(st))||'review';if(!next.has(after))next.set(after,{job:null,from:e.name})}
  const stuckAt=(stage:string)=>stuck.filter((a:any)=>ownerOf(a.stage)===stage);
  const employeeAt=(key:string)=>byStage(ownerOf(key)==='review'?'quotation':ownerOf(key));
  /** working: busy now (black). waiting: only the very next employee while the one before is live (yellow pulse).
   * problem: an RFQ is stuck at this step. Nothing is yellow when no workflow is running. */
  const cardState=(e:any)=>{if(e.status==='paused')return 'paused';if(live(e))return 'working';const primary=byStage(e.stage)===e;
    if(primary&&next.has(e.stage))return 'waiting';if(primary&&stuckAt(e.stage).length)return 'problem';return 'available'};
  const rank=(e:any)=>{const p=PIPELINE.indexOf(e.stage);if(p>=0)return p;const l=LATER.indexOf(e.stage);return l>=0?10+l:20};
  const ordered=emps.map((e:any,i:number)=>({e,i})).sort((x:any,y:any)=>rank(x.e)-rank(y.e)||x.i-y.i).map((x:any)=>x.e);
  async function manual(job:any){if(job.job_status==='manual'){navigate('/rfqs/'+job.rfq_id+'?manual=1');return}setBusy(job.job_id+'manual');try{const result=await api('/workflows/'+job.job_id+'/manual',{});await refresh();navigate('/rfqs/'+result.rfq_id+'?manual=1')}catch(e:any){toast(e.message,true)}finally{setBusy('')}}
  const num=(n:number)=>String(n).padStart(2,'0');
  const employeeCard=(e:any,n:number)=>{const state=cardState(e),label=STATE_LABEL[state],problems=byStage(e.stage)===e?stuckAt(e.stage):[],handover=next.get(e.stage);
    const text=state==='working'?e.task:state==='problem'?`${problems.length} RFQ${problems.length===1?' is':'s are'} stuck here. Press the red sign to see why.`:state==='waiting'?`Next in line${handover?.job?`: ${handover.job.number}`:''}. ${handover?.from||'The previous employee'} is passing it on.`:e.status==='queued'||!e.task?'Ready for the next RFQ.':e.task;
    const run=state==='working'?runningFor(e)[0]:null,step=STEP_NAME[e.stage]||e.title||'AI employee';
    return {key:e.id,hot:state==='working'&&e.stage!=='monitor',node:<div className="reference-stage-wrap"><button className={'reference-stage '+state} onClick={()=>e.rfq_id?navigate('/rfqs/'+e.rfq_id):navigate('/agents/'+e.id)}><div className="reference-stage-label"><span>{num(n)} - {step}<em className="mobile-stage-name"> - {e.name}</em></span><b className="mobile-stage-status">{label}</b>{state==='working'?<span className="stage-live-dot" aria-hidden/>:state==='waiting'?<Clock size={15}/>:<CheckCheck size={15}/>}</div><div className="reference-stage-person"><span>{faceFor(e.name)?<AgentFace name={e.name} size={84}/>:e.name?.slice(0,1)||'?'}</span><div><strong>{e.name}{state==='working'?' - Live now':''}</strong><small>{e.title||'AI employee'}</small></div></div><p>{text}</p>{run&&<div className="stage-progress" aria-label={`${run.number} ${run.progress||0}% done`}><div className="stage-progress-bar"><i style={{width:Math.max(4,run.progress||0)+'%'}}/></div><span>{run.stage_started_at?`Working for ${elapsed(now-Date.parse(run.stage_started_at))}`:'Starting…'}{run.remaining_ms?` · about ${Math.max(1,Math.round(run.remaining_ms/60000))} min left`:''}</span></div>}<div className="reference-stage-footer"><span>{e.completed_today||0} completed today</span><b>{label}</b></div></button>
      {problems.length>0&&<button className="stage-alert" aria-label={`${problems.length} stuck with ${e.name}. See why`} title="See why it is stuck" onClick={()=>showPopups(problems)}><AlertTriangle size={14}/>{problems.length>1&&<span>{problems.length}</span>}</button>}</div>}};
  const checkpointCard=(n:number)=>{const review=data.rfqs.filter(r=>needsRfqAttention(r)||r.status==='awaiting_approval').length;const problems=stuckAt('review');const state=problems.length?'problem':next.has('review')||live(byStage('quotation'))?'waiting':'available';const badge=state==='waiting'?'Next in line':review?`${review} to check`:'All clear';
    return {key:'checkpoint',hot:false,node:<div className="reference-stage-wrap"><button className={'reference-stage checkpoint '+state} onClick={()=>navigate('/rfqs?view=attention')}><div className="reference-stage-label"><span>{num(n)} - Human checkpoint</span><b className="mobile-stage-status">{badge}</b><ShieldCheck size={15}/></div><div className="reference-stage-person"><span><Users size={16}/></span><div><strong>Your sales team</strong><small>Review & approval</small></div></div><p>{review?`${review} RFQ${review===1?' is':'s are'} ready for you to check.`:'Nothing to check right now.'}</p><div className="reference-stage-footer"><span>{review} need your attention</span><b>{badge}</b></div></button>{problems.length>0&&<button className="stage-alert" aria-label={`${problems.length} stuck at the human checkpoint. See why`} title="See why it is stuck" onClick={()=>showPopups(problems)}><AlertTriangle size={14}/>{problems.length>1&&<span>{problems.length}</span>}</button>}</div>}};
  const workflow=ordered.filter((e:any)=>PIPELINE.includes(e.stage)),others=ordered.filter((e:any)=>!PIPELINE.includes(e.stage));
  const slides=[...workflow.map((e:any,i:number)=>employeeCard(e,i+1)),checkpointCard(workflow.length+1),...others.map((e:any,i:number)=>employeeCard(e,workflow.length+2+i))];
  return <>
  <section className="reference-operations card"><div className="reference-operations-heading"><div className="reference-operations-title"><span className="reference-operations-icon"><WorkflowGlyph/></span><div><div><h2>Live AI Operations</h2><span className={'reference-live '+(paused?'paused':active.length?'busy':'')}><i/>{paused?'Paused':active.length?`Working on ${active.length} RFQ${active.length===1?'':'s'}`:'Active'}</span><span className={'reference-updated'+(loadingNow?' is-updating':'')} aria-live="polite">{!fresh?'Updating…':loadedAt?`Updated ${sinceText(now-loadedAt)}`:''}</span></div><p>See what your AI employees are processing across the RFQ workflow.</p></div></div><div className="reference-employee-chips">{ops.employees.map((e:any)=><button key={e.id} className={(e.status==='working'?'working':'')+(e.status==='paused'?' is-paused':'')} onClick={()=>navigate('/agents/'+e.id)}>{faceFor(e.name)?<AgentFace name={e.name} size={40}/>:<i className={'status-dot '+(e.status==='paused'?'paused':'')}/>}{e.name}</button>)}{canEdit(data.user.role)&&<button className="pause-work-button" onClick={()=>setPausing(true)} aria-haspopup="dialog"><Pause size={13}/>Pause{active.filter(a=>a.status!=='paused').length>0&&<span>{active.filter(a=>a.status!=='paused').length}</span>}</button>}</div></div>
    <AgentSlider cards={slides}/>
    {!!ops.feed?.length&&<div className="live-feed" aria-live="polite" aria-label="What the AI team just did"><h3><span className="live-feed-dot"/>Happening now</h3><ul>{ops.feed.slice(0,6).map((e:any)=><li key={e.id} className={'live-feed-item '+e.type+(now-Date.parse(e.at)<15000?' new':'')}>{['completed','stage_completed','resumed'].includes(e.type)&&<CheckCircle2 size={15} className="live-feed-icon" aria-hidden/>}<span className="live-feed-text">{e.text}</span>{e.rfq_number&&<button className="text-button" onClick={()=>navigate('/rfqs/'+e.rfq_id)}>{e.rfq_number}</button>}<time dateTime={e.at}>{sinceText(now-Date.parse(e.at))}</time></li>)}</ul></div>}
    {active.length>0&&<details className="reference-active-detail"><summary>{active.length} active workflow{active.length===1?'':'s'} - View details</summary><div className="operations-request-list">{active.map(r=><div className="operations-request" key={r.job_id}><div className="operations-request-identity"><span className="operations-rfq-icon"><FileText size={19}/></span><div><button onClick={()=>navigate('/rfqs/'+r.rfq_id)}>{r.number} <ChevronRight size={12}/></button><strong>{r.customer||'Customer'}</strong><span>{r.subject}</span></div></div><div className="operations-current-task"><div><strong>{r.employee}: {r.stage_label}</strong><StagePath steps={r.steps}/></div></div><button className="icon-btn" aria-label={'Workflow history of '+r.number} onClick={()=>open(r.job_id)}><History size={18}/></button></div>)}</div></details>}
  </section>

  {ops.attention.length>0&&<div className="card attention-workflows"><div className="card-heading"><div className="title-with-icon"><span className="soft-icon amber"><AlertTriangle size={18}/></span><div><h2>Needs your attention</h2><p>Only work that needs a person is listed. Connection problems on our side are retried by ShivAi automatically.</p></div></div>{ops.attention.filter((a:any)=>!autoRetrying(a.explain)).length>0&&<Badge status="failed">{ops.attention.filter((a:any)=>!autoRetrying(a.explain)).length}</Badge>}</div>{ops.attention.map((a:any)=>{const x=a.explain;return <div className={'attention-row '+(x?.kind||'')} key={a.job_id}><div className="attention-main"><button className="attention-rfq" onClick={()=>navigate('/rfqs/'+a.rfq_id)}>{a.number}<ChevronRight size={12}/></button><strong>{a.customer||'Customer'} · {a.subject}</strong><AttentionText x={x} fallback={a.attention?.issues?.[0]}/><small>{ago(a.updated_at)}</small><StagePath steps={a.steps.map((s:any)=>({...s}))}/></div><div className="attention-actions"><Button onClick={()=>open(a.job_id)}><History size={14}/>What happened</Button>{canManual&&<Button variant={autoRetrying(x)?undefined:'primary'} busy={busy===a.job_id+'manual'} onClick={()=>manual(a)}><Pencil size={14}/>{a.job_status==='manual'?'Continue manually':'Do manually'}</Button>}{canEdit(data.user.role)&&<Button busy={busy===a.job_id+'retry'} onClick={()=>act(a.job_id,'retry')}><RotateCcw size={14}/>{a.job_status==='manual'?'Resume automation':autoRetrying(x)?'Try again now':'Try again'}</Button>}{canEdit(data.user.role)&&a.job_status!=='manual'&&a.job_status!=='awaiting_review'&&<Button variant="ghost" busy={busy===a.job_id+'dismiss'} onClick={()=>act(a.job_id,'dismiss')}>Dismiss</Button>}</div></div>})}</div>}

  {pausing&&<PauseWorkDialog jobs={active} close={()=>setPausing(false)} onChange={reload} toast={toast}/>}
  {popups[0]&&<StuckPopup a={popups[0]} index={popupTotal-popups.length+1} total={popupTotal} remaining={popups.length} employee={employeeAt(popups[0].stage)?.name} busy={busy} canEdit={canEdit(data.user.role)}
    onRetry={async()=>{const a=popups[0];await act(a.job_id,'retry');closePopup(a)}}
    onFix={()=>{const a=popups[0];closePopup(a,true);navigate('/rfqs/'+a.rfq_id)}}
    onAsk={()=>{const a=popups[0];closePopup(a,true);askShivAi(`Please help me fix ${a.number} (${a.customer||'customer'}, ${a.subject}). It is stuck. ${a.explain?.message||''} Technical reason: ${a.explain?.technical||a.attention?.issues?.[0]||'unknown'}. Tell me what is wrong and fix it if you can.`)}}
    onLater={()=>closePopup(popups[0])}/>}
  {children}
  <div className="employee-work-section"><div className="section-title"><div><h2>Every employee. A clear next step.</h2><p>Live status, today’s completed work and how reliably each step finishes.</p></div><button className="text-button" onClick={()=>navigate('/agents')}>Manage AI employees <ChevronRight size={14}/></button></div><div className="employee-work-grid">{ops.employees.map((e:any)=><button className={'employee-work-card '+e.status} key={e.id} onClick={()=>e.rfq_id?navigate('/rfqs/'+e.rfq_id):navigate('/agents/'+e.id)}><div className="employee-work-top"><span className={'employee-work-avatar '+e.color}>{faceFor(e.name)?<AgentFace name={e.name} size={84}/>:e.kind==='voice'?<Headphones size={22}/>:e.stage==='monitor'?<ShieldCheck size={22}/>:<Bot size={22}/>}</span><div><h3>{e.name}</h3><span>{e.title}</span></div><span className={'employee-work-status '+e.status}>{e.status==='working'?'Working':e.status==='queued'?'Queued':e.status==='paused'?'Paused':'Available'}</span></div><p>{e.task}</p>{e.rfq_number&&<span className="employee-work-rfq">{e.rfq_number}</span>}<div className="employee-work-time"><span><CheckCheck size={13}/>{e.stage==='monitor'?`${ops.monitor.checks_today} checks · ${ops.monitor.escalated_today} escalated today`:`${e.completed_today} done today${e.success_rate!==null?` · ${e.success_rate}% first-time`:''}`}</span>{e.queued_count>0?<strong>{e.queued_count} queued</strong>:e.typical_ms?<span><Clock size={13}/>~{duration(e.typical_ms)}</span>:<ChevronRight size={13}/>}</div></button>)}</div></div>

  {ops.recent.length>0&&<div className="card list-card"><div className="card-heading"><div><h2>Recently prepared</h2><p>Every workflow keeps its full history: who did each step, how long it took and what the monitor found.</p></div></div><div className="table-scroll"><table className="data-table"><thead><tr><th>RFQ</th><th>CUSTOMER</th><th>HANDLED BY</th><th>TIME</th><th>RETRIES</th><th>FINISHED</th><th></th></tr></thead><tbody>{ops.recent.map((r:any)=><tr key={r.job_id}><td><button className="table-primary" onClick={()=>navigate('/rfqs/'+r.rfq_id)}>{r.number}</button></td><td>{r.customer}</td><td>{r.employees.join(' → ')}</td><td>{duration(r.duration_ms)}</td><td>{r.retries||'—'}</td><td>{ago(r.completed_at)}</td><td><button className="text-button" onClick={()=>open(r.job_id)}>History <ChevronRight size={12}/></button></td></tr>)}</tbody></table></div></div>}
  </>}

/** One workflow's full story: each step, who did it, the monitor's verdicts and every event. */
export function WorkflowDialog({jobId,onChange,close}:{jobId:string;onChange?:()=>void;close:()=>void}){const {data,navigate,toast,refresh}=useApp();const [wf,setWf]=useState<any>(null),[error,setError]=useState(''),[busy,setBusy]=useState(''),[log,setLog]=useState(false);
  const load=()=>api('/workflows/'+jobId).then((w:any)=>setWf(w&&{...w,explain:plain(w.explain,w.attention?.issues?.[0]||w.error)})).catch(e=>setError(e.message));useEffect(()=>{load()},[jobId]);
  async function act(verb:'retry'|'dismiss'){setBusy(verb);try{const r=await api('/workflows/'+jobId+'/'+verb,{});toast(verb==='retry'?r.message:'Workflow dismissed.');await load();onChange?.();await refresh()}catch(e:any){toast(e.message,true)}finally{setBusy('')}}
  const stopped=wf&&['needs_attention','paused','failed','awaiting_review','manual'].includes(wf.status);const canManual=canEdit(data.user.role)&&(!data.user.designation_access||data.user.designation_access.modules.includes('rfqs'));
  async function manual(){if(!wf?.rfq)return;if(wf.status==='manual'){close();navigate('/rfqs/'+wf.rfq.id+'?manual=1');return}setBusy('manual');try{const result=await api('/workflows/'+jobId+'/manual',{});await refresh();close();navigate('/rfqs/'+result.rfq_id+'?manual=1')}catch(e:any){toast(e.message,true)}finally{setBusy('')}}
  return <Modal large title={wf?.rfq?`${wf.rfq.number} · workflow history`:'Workflow history'} description={wf?.rfq?`${wf.rfq.customer} · ${wf.rfq.subject}`:undefined} onClose={close}>{error?<div className="notice notice-red">{error}</div>:!wf?<Loading text="Loading workflow..."/>:<><div className="modal-body workflow-history">
    <div className="workflow-summary"><div><span className="small-label">STATUS</span><Badge status={badgeFor(wf.status)}>{workflowLabel(wf)}</Badge></div><div><span className="small-label">STARTED</span><strong>{date(wf.created_at)} · {new Date(wf.created_at).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})}</strong></div><div><span className="small-label">TOTAL TIME</span><strong>{duration(wf.duration_ms)}</strong></div><div><span className="small-label">RETRIES</span><strong>{wf.retries||0}</strong></div></div>
    {wf.email&&<div className="workflow-source"><Mail size={15}/><span>From the email “{wf.email.subject}”{wf.email.original_sender_email?<> forwarded by {wf.email.sender_email}; customer {wf.email.original_sender} ({wf.email.original_sender_email})</>:<> from {wf.email.sender_email}</>}. {wf.email.triage_by==='Maya'?`Maya scored it ${wf.email.triage_score}/100 as a requirement.`:`Confirmed as a requirement by ${wf.email.triage_by}.`}</span></div>}
    {wf.attention&&stopped&&<div className={'notice workflow-attention '+(wf.explain?.kind==='system'?'notice-blue':'notice-amber')}>{wf.explain?.kind==='system'?<RotateCcw size={18}/>:<AlertTriangle size={18}/>}<div><AttentionText x={wf.explain} fallback={wf.attention.issues?.[0]}/><small>Stopped {ago(wf.attention.at)}. Retrying continues from this step; finished steps are kept.{wf.explain?.technical?<> Technical details for support: {wf.explain.technical}</>:null}</small></div></div>}
    <ol className="workflow-steps">{wf.stages.map((stage:any,n:number)=>{const s=wf.steps.find((x:any)=>x.key===stage.key);const status=s?.status||'pending';const checks=wf.events.filter((e:any)=>e.type==='monitor_check'&&e.node===stage.key).map((e:any)=>({...e,run:1+wf.events.filter((r:any)=>r.type==='resumed'&&r.seq<e.seq).length}));return <li key={stage.key} className={'workflow-step '+status}><span className="workflow-step-marker">{status==='completed'?<Check size={14}/>:status==='failed'?<X size={14}/>:['running','retrying'].includes(status)?<Loader2 size={14} className="spin"/>:n+1}</span><div className="workflow-step-body"><div className="workflow-step-head"><strong>{stage.label}</strong><Badge status={badgeFor(status)}>{STEP_STATUS[status]||status}</Badge></div><div className="workflow-step-meta">{s?<><span><Bot size={12}/>{s.employee}</span>{s.duration_ms!==undefined&&<span><Clock size={12}/>{duration(s.duration_ms)}</span>}{(s.attempts||s.attempt)>1&&<span><RotateCcw size={12}/>{s.attempts||s.attempt} attempts</span>}{s.finished_at&&<span>{new Date(s.finished_at).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}</span>}</>:<span>Not started</span>}</div>{s?.summary&&<p>{s.summary}</p>}{checks.map((c:any)=><div key={c.id} className={'workflow-check '+(c.detail.ok?'ok':'issue')}><ShieldCheck size={13}/><span><strong>{c.detail.monitor}</strong> · {c.run>1?`retry round ${c.run}, `:''}attempt {c.detail.attempt}: {c.detail.ok?(c.detail.warnings?.length?'passed with notes':'passed'):'found a problem'}{(c.detail.issues||[]).map((i:string)=><em key={i}>{friendly(i)}</em>)}{(c.detail.warnings||[]).map((w:string)=><em key={w} className="warning">{w}</em>)}</span></div>)}</div></li>})}</ol>
    <button className="text-button" onClick={()=>setLog(!log)}>{log?'Hide':'Show'} the full event log ({wf.events.length}) <ChevronRight size={12}/></button>
    {log&&<div className="table-scroll"><table className="data-table workflow-log"><thead><tr><th>TIME</th><th>EVENT</th><th>STEP</th><th>DETAIL</th></tr></thead><tbody>{wf.events.map((e:any)=><tr key={e.id}><td>{new Date(e.at).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',second:'2-digit'})}</td><td>{EVENT_LABEL[e.type]||e.type}</td><td>{wf.stages.find((s:any)=>s.key===e.node)?.label||e.node}</td><td>{e.detail.employee||e.detail.monitor||e.detail.by||''}{e.detail.attempt?` · attempt ${e.detail.attempt}`:''}{e.detail.summary?` · ${e.detail.summary}`:''}{e.detail.reason?` · ${e.detail.reason}`:''}{e.detail.error?` · ${e.detail.error}`:''}</td></tr>)}</tbody></table></div>}
    </div><div className="modal-footer"><Button variant="ghost" onClick={close}>Close</Button><span className="flex">{wf.rfq&&<Button onClick={()=>{close();navigate('/rfqs/'+wf.rfq.id)}}><FileText size={15}/>Open RFQ</Button>}{stopped&&canManual&&<Button variant="primary" busy={busy==='manual'} onClick={manual}><Pencil size={15}/>{wf.status==='manual'?'Continue manually':'Do manually'}</Button>}{stopped&&wf.status!=='manual'&&wf.status!=='awaiting_review'&&canEdit(data.user.role)&&<Button busy={busy==='dismiss'} onClick={()=>act('dismiss')}>Dismiss</Button>}{stopped&&canEdit(data.user.role)&&<Button busy={busy==='retry'} onClick={()=>act('retry')}><RotateCcw size={15}/>{wf.status==='manual'?'Resume automation':'Try again from this step'}</Button>}</span></div></>}</Modal>}

/** Maya's triage of a received email, with the reasons, and the person's override. */
const TRIAGE_VIEW:Record<string,{title:string;tone:string;maya:string}>={
  requirement:{title:'New requirement',tone:'requirement',maya:'Maya picked this up for your AI employees.'},
  follow_up:{title:'Client follow-up',tone:'follow-up',maya:'Maya linked this to an existing RFQ instead of creating a new one.'},
  purchase_order:{title:'Purchase order',tone:'follow-up',maya:'Maya recognised a purchase order. It is not a new requirement.'},
  not_requirement:{title:'Not a requirement',tone:'other',maya:'Maya kept this out of the RFQ workflow.'},
};

export function TriagePanel({email,onChanged}:{email:any;onChanged:()=>Promise<void>}){const {data,navigate,toast,setModal}=useApp();const [busy,setBusy]=useState('');const [linking,setLinking]=useState(false);const [target,setTarget]=useState('');
  if(email.direction!=='received'||!email.triage)return null;
  const view=TRIAGE_VIEW[email.triage]||TRIAGE_VIEW.not_requirement,person=email.triage_by&&email.triage_by!=='Maya',editor=canEdit(data.user.role);
  const ownRfq=email.rfq_id&&email.triage==='requirement',linked=email.rfq_id&&!ownRfq;
  const open=(data.rfqs||[]).filter((r:any)=>!['won','lost','cancelled'].includes(r.status)&&r.id!==email.rfq_id);
  async function set(verdict:string,rfq_id?:string){setBusy(verdict);try{const r=await api('/inbox/emails/'+email.id+'/triage',{verdict,...(rfq_id?{rfq_id}:{})});await onChanged();setLinking(false);toast(verdict==='requirement'?(r.rfq_id?'Marked as a new requirement. Maya’s team started the workflow.':'Marked as a requirement.'):verdict==='follow_up'?'Linked as a follow-up. Its documents were added to the RFQ.':'Moved out of requirements.')}catch(e:any){toast(e.message,true)}finally{setBusy('')}}
  const icon=email.triage==='requirement'?<Filter size={17}/>:email.triage==='follow_up'?<RotateCcw size={17}/>:email.triage==='purchase_order'?<FileText size={17}/>:<InboxIcon size={17}/>;
  return <div className={'triage-panel '+view.tone}><div className="triage-head"><span className={'soft-icon '+(email.triage==='requirement'?'green':email.triage==='not_requirement'?'':'violet')}>{icon}</span><div><strong>{view.title}{linked&&email.rfq_number?' · '+email.rfq_number:''}{!person&&email.triage==='requirement'&&<span className="triage-score">Maya · {email.triage_score}/100</span>}</strong><small>{person?`Set by ${email.triage_by}`:view.maya}</small></div>{email.workflow&&<Badge status={badgeFor(email.workflow.status)}>{workflowLabel(email.workflow)}</Badge>}</div>
    {(email.triage_reasons||[]).length>0&&<ul className="triage-reasons">{(email.triage_reasons||[]).slice(0,4).map((r:string)=><li key={r}>{r}</li>)}</ul>}
    {email.original_sender_email&&<p className="triage-note"><Users size={13}/>Forwarded by {email.sender_email}. Customer: {email.original_sender} ({email.original_sender_email})</p>}
    {email.attachments?.some((a:any)=>!a.inline)&&<p className="triage-note"><Paperclip size={13}/>{email.attachments.filter((a:any)=>!a.inline).map((a:any)=>a.name).join(', ')}{linked&&email.absorbed_at&&' · added to '+(email.rfq_number||'the RFQ')}</p>}
    {email.workflow?.issue&&<p className="triage-note warning"><AlertTriangle size={13}/>{email.workflow.issue}</p>}
    {linking&&<div className="triage-link"><select value={target} onChange={e=>setTarget(e.target.value)}><option value="">Choose the RFQ this message is about…</option>{open.map((r:any)=><option key={r.id} value={r.id}>{r.number} · {r.customer_name||r.customer||''} · {r.subject}</option>)}</select><Button variant="primary" disabled={!target} busy={busy==='follow_up'} onClick={()=>set('follow_up',target)}>Link</Button><Button variant="ghost" onClick={()=>setLinking(false)}>Cancel</Button></div>}
    <div className="triage-actions">
      {email.workflow&&<Button onClick={()=>setModal({kind:'workflow',data:{jobId:email.workflow.id}})}><History size={14}/>Workflow history</Button>}
      {linked&&<Button onClick={()=>navigate('/rfqs/'+email.rfq_id)}><FileText size={14}/>Open {email.rfq_number||'RFQ'}</Button>}
      {editor&&!ownRfq&&<>
        {email.triage!=='requirement'&&<Button busy={busy==='requirement'} onClick={()=>set('requirement')}><Sparkles size={14}/>New requirement</Button>}
        {!linking&&open.length>0&&<Button variant="ghost" onClick={()=>setLinking(true)}><RotateCcw size={14}/>{linked?'Link to another RFQ':'Follow-up on an RFQ'}</Button>}
        {email.triage!=='not_requirement'&&<Button variant="ghost" busy={busy==='not_requirement'} onClick={()=>set('not_requirement')}>Not a requirement</Button>}
      </>}
    </div></div>}

function WorkflowGlyph(){return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="3" width="6" height="6" rx="1.5"/><rect x="15" y="15" width="6" height="6" rx="1.5"/><path d="M6 9v6a3 3 0 0 0 3 3h6M15 6h6m-3-3v6"/></svg>}
