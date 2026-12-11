import React,{useEffect,useState} from 'react';
import {ArrowLeft,ArrowRight,Building2,Check,FileUp,Mail,Package,Phone,Plus,Users} from 'lucide-react';
import {Avatar,Badge,Button,Field,Select,useApp} from './components';
import MailConnections from './MailConnections';

const STEPS=[
  {key:'company',title:'Your company',icon:Building2},
  {key:'mail',title:'Connect your inbox',icon:Mail},
  {key:'catalogue',title:'Add your catalogue',icon:Package},
  {key:'team',title:'Meet your AI team',icon:Users},
] as const;
export const CURRENCIES=['AED','SAR','QAR','KWD','BHD','OMR','USD','EUR','GBP','INR'];
const ZONES=['Asia/Dubai','Asia/Riyadh','Asia/Qatar','Asia/Kuwait','Asia/Bahrain','Asia/Muscat','Asia/Kolkata','Europe/London','Europe/Berlin','America/New_York'];

/**
 * First-run setup for a new workspace (administrators only). Shown on the home
 * page until it is finished or skipped; the step survives a mailbox sign-in.
 */
export default function Onboarding(){
  const {data,action,busy,setModal,navigate}=useApp();
  const stepKey='shivai-onboarding-step:'+data.workspace.id;
  const [step,setStepState]=useState(()=>Math.min(STEPS.length-1,Number(localStorage.getItem(stepKey))||0));
  const setStep=(n:number)=>{localStorage.setItem(stepKey,String(n));setStepState(n)};
  // A fresh workspace is named "<person>'s workspace"; ask for the real company name instead of prefilling that.
  const placeholderName=/'s workspace$/.test(data.workspace.name);
  const [form,setForm]=useState({company:placeholderName?'':data.workspace.name,currency:data.settings.currency||'AED',timezone:data.settings.timezone||'Asia/Dubai',address:data.settings.address||''});
  useEffect(()=>{if(!ZONES.includes(form.timezone))ZONES.push(form.timezone)},[form.timezone]);
  const set=(key:string,value:string)=>setForm(f=>({...f,[key]:value}));
  const mailboxes=data.mailboxes.length,products=data.products.length;

  async function saveCompany(e:React.FormEvent){
    e.preventDefault();
    const company=form.company.trim();
    const updates:any={...form,company};
    if(!data.settings.signature||data.settings.signature===`${data.workspace.name} Sales Team`)updates.signature=`${company} Sales Team`;
    if(await action('/settings',updates,'POST',''))setStep(1);
  }
  async function finish(){
    if(await action('/onboarding',{done:true},'POST','Your workspace is ready.')){localStorage.removeItem(stepKey);navigate('/today')}
  }

  return <div className="onboarding">
    <div className="onboarding-head">
      <div><div className="eyebrow">WELCOME TO SALES AUTOMATION CRM</div><h1>Let’s set up your workspace.</h1><p>Four short steps. You can change everything later in Settings.</p></div>
      <button type="button" className="onboarding-skip" disabled={busy} onClick={finish}>Skip setup for now</button>
    </div>
    <ol className="onboarding-steps" aria-label="Setup steps">{STEPS.map((s,i)=>{const Icon=s.icon;const state=i<step?'done':i===step?'current':'next';return <li key={s.key} className={'onboarding-step onboarding-'+state}><button type="button" onClick={()=>i<=step&&setStep(i)} disabled={i>step} aria-current={i===step?'step':undefined}><span className="onboarding-icon">{state==='done'?<Check size={16}/>:<Icon size={16}/>}</span><span><small>STEP {i+1}</small>{s.title}</span></button></li>})}</ol>

    <section className="onboarding-card">
      {step===0&&<form onSubmit={saveCompany}>
        <h2>Your company</h2><p>This name and address appear on every quotation and in replies to customers.</p>
        <div className="form-grid">
          <Field label="Company name"><input required minLength={2} maxLength={150} value={form.company} onChange={e=>set('company',e.target.value)} placeholder="e.g. Libero Furniture Trading LLC" autoFocus/></Field>
          <Field label="Currency"><Select value={form.currency} onChange={e=>set('currency',e.target.value)}>{CURRENCIES.map(c=><option key={c}>{c}</option>)}</Select></Field>
          <Field label="Time zone"><Select value={form.timezone} onChange={e=>set('timezone',e.target.value)}>{ZONES.map(z=><option key={z}>{z}</option>)}</Select></Field>
          <Field label="Address" help="Optional. Printed on quotations."><input maxLength={500} value={form.address} onChange={e=>set('address',e.target.value)} placeholder="Office, street, city"/></Field>
        </div>
        <div className="onboarding-actions"><span/><Button variant="primary" type="submit" busy={busy}>Save and continue<ArrowRight size={16}/></Button></div>
      </form>}

      {step===1&&<>
        <h2>Connect your inbox</h2><p>Maya reads new emails, separates real requirements from everything else and starts a workflow for each enquiry. Nothing is ever sent without your approval.</p>
        <MailConnections/>
        <div className="onboarding-actions"><Button onClick={()=>setStep(0)}><ArrowLeft size={16}/>Back</Button><Button variant="primary" onClick={()=>setStep(2)}>{mailboxes?'Continue':'Skip for now'}<ArrowRight size={16}/></Button></div>
      </>}

      {step===2&&<>
        <h2>Add your catalogue</h2><p>Nora prices quotations from your catalogue and stock. Import a PDF, Excel or CSV price list, or add products one by one.</p>
        <div className="onboarding-options">
          <button type="button" className="onboarding-option" onClick={()=>setModal({kind:'catalogue-import'})}><FileUp size={22}/><strong>Import a file</strong><span>PDF, Excel (.xlsx) or CSV. You review every row before it is saved.</span></button>
          <button type="button" className="onboarding-option" onClick={()=>setModal({kind:'new-product'})}><Plus size={22}/><strong>Add a product</strong><span>Enter name, SKU, price and stock by hand.</span></button>
        </div>
        <div className={'notice '+(products?'notice-green':'notice-blue')} role="status">{products?`${products} product${products===1?'':'s'} in your catalogue.`:'No products yet. Quotations can’t be priced until you add some.'}</div>
        <div className="onboarding-actions"><Button onClick={()=>setStep(1)}><ArrowLeft size={16}/>Back</Button><Button variant="primary" onClick={()=>setStep(3)}>{products?'Continue':'Skip for now'}<ArrowRight size={16}/></Button></div>
      </>}

      {step===3&&<>
        <h2>Meet your AI team</h2><p>They work every enquiry together, and Vera checks their work and retries anything incomplete. You approve before anything goes out.</p>
        <ul className="onboarding-team">{data.employees.map((e:any,i:number)=><li key={e.id}><Avatar name={e.name} color={i}/><div><strong>{e.name}</strong><span>{e.title||e.role||''}</span></div><span className="onboarding-badges">{e.kind==='voice'&&<Badge><Phone size={12}/>Voice</Badge>}<Badge status={e.active?'active':'paused'}>{e.active?'Ready':'Paused'}</Badge></span></li>)}</ul>
        <div className="onboarding-actions"><Button onClick={()=>setStep(2)}><ArrowLeft size={16}/>Back</Button><Button variant="primary" busy={busy} onClick={finish}>Finish setup<Check size={16}/></Button></div>
      </>}
    </section>
  </div>;
}
