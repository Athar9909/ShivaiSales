import React,{useState} from 'react';
import {ShieldCheck,Users} from 'lucide-react';
import {roleName,User} from './api';
import {Avatar,Badge,Select,useApp} from './components';

/** CRM role and reporting line are saved on the workspace member, not on a browser. */
export default function SalesTeamSetup({onAddStaff}:{onAddStaff:()=>void}){
  const {data,action,busy}=useApp();
  const [changing,setChanging]=useState('');
  const admins=data.user.role==='administrator';
  const managers=data.team.filter(person=>person.active!==false&&['administrator','sales_manager'].includes(person.role));
  async function update(member:User,values:{role?:string;reports_to?:string|null}){
    if(busy)return;
    setChanging(member.id);
    try{await action('/team/'+encodeURIComponent(member.id),values,'PUT','Team access saved.')}finally{setChanging('')}
  }
  return <section className="sales-team-setup" aria-labelledby="sales-team-title">
    <div className="sales-team-heading"><div><div className="eyebrow">SALES CRM SETUP</div><h1 id="sales-team-title">Designations &amp; reporting</h1><p>Choose who reviews quotations and who each person reports to.</p></div>{admins&&data.team.find(person=>person.id===data.user.id)?.platform_role==='tenant'&&<button className="btn btn-secondary" onClick={onAddStaff}><Users size={16}/>Add staff</button>}</div>
    <div className="sales-team-steps"><span><b>1</b> Add staff below</span><span><b>2</b> Choose their access level</span><span><b>3</b> Assign a reporting manager</span></div>
    <div className="notice notice-blue"><ShieldCheck size={18}/><span>{data.features?.team_scope?'Managers see RFQs and approval requests from their reporting team.':'Team-only visibility and automatic approval routing are not enabled on this server; sales managers can see all workspace RFQs.'} Configure module and quotation permissions under Designations below. Reporting determines which records staff can access.</span></div>
    <div className="card list-card"><div className="card-heading"><div><h2>Sales team <span className="count-bubble">{data.team.length}</span></h2><p>Assign each person an access level and reporting manager. Set designation permissions below.</p></div><Badge>Team access</Badge></div><div className="table-scroll"><table className="data-table sales-team-table"><thead><tr><th>TEAM MEMBER</th><th>DESIGNATION &amp; ACCESS LEVEL</th><th>REPORTS TO</th><th>STATUS</th></tr></thead><tbody>{data.team.map((person,i)=><tr key={person.id}><td><div className="table-identity"><Avatar name={person.name} color={i}/><span><strong>{person.name}{person.id===data.user.id?' (you)':''}</strong><small className="table-secondary">{person.email}</small></span></div></td><td><span className="table-secondary">{person.designation||'No designation assigned'}</span>{admins&&person.platform_role==='staff'?<Select aria-label={'Access level for '+person.name} value={person.role} disabled={busy||changing===person.id} onChange={e=>update(person,{role:e.target.value})}>{['sales_executive','sales_manager','management','administrator'].map(role=><option key={role} value={role}>{roleName(role)}</option>)}</Select>:<Badge>{roleName(person.role)}</Badge>}</td><td>{admins&&person.platform_role==='staff'?<Select aria-label={'Reporting manager for '+person.name} value={person.reports_to||''} disabled={busy||changing===person.id} onChange={e=>update(person,{reports_to:e.target.value||null})}><option value="">No manager assigned</option>{managers.filter(manager=>manager.id!==person.id).map(manager=><option key={manager.id} value={manager.id}>{manager.name}</option>)}</Select>:<span>{data.team.find(manager=>manager.id===person.reports_to)?.name||'—'}</span>}</td><td>{person.active===false?'Inactive':'Active'}</td></tr>)}</tbody></table></div></div>
  </section>
}
