import React,{useEffect,useState} from 'react';
import {api} from './api';
import {Button,Modal,useApp} from './components';

type Policy={configured:boolean;modules:string[];quote_submit:boolean;quote_approve:boolean};
const ALL_MODULES:[string,string][]=[['outreach','Outreach CRM'],['inbox','Inbox'],['rfqs','RFQs'],['quotations','Quotations'],['approvals','Approvals'],['send_queue','Send queue'],['catalogue','Catalogue'],['stock','Stock & holds'],['customers','Customers'],['agents','AI employees'],['integrations','Integrations'],['analytics','Analytics'],['activity','Activity'],['settings','Settings']];

export default function DesignationAccessDialog({id,name,onClose}:{id:string;name:string;onClose:()=>void}){
 const {data}=useApp(),MODULES=ALL_MODULES.filter(([key])=>key!=='outreach'||data.features?.outreach);
 const [policy,setPolicy]=useState<Policy|null>(null),[saving,setSaving]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let active=true;api<Policy>('/designation-access/'+encodeURIComponent(id)).then(p=>{if(active)setPolicy(p)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[id]);
 async function save(){if(!policy)return;setSaving(true);setError('');try{await api('/designation-access/'+encodeURIComponent(id),{modules:policy.modules,quote_submit:policy.quote_submit,quote_approve:policy.quote_approve},'PUT');onClose()}catch(e:any){setError(e.message)}finally{setSaving(false)}}
 const chosen=policy?MODULES.filter(([key])=>policy.modules.includes(key)).length:0,all=chosen===MODULES.length;
 const toggleAll=()=>policy&&setPolicy({...policy,modules:all?policy.modules.filter(m=>!MODULES.some(([key])=>key===m)):[...new Set([...policy.modules,...MODULES.map(([key])=>key)])]});
 return <Modal title={name+' · CRM access'} description="Choose what staff with this designation can open and do in this workspace." onClose={onClose}>
  <div className="modal-body designation-access">
   {!policy&&!error&&<p className="muted">Loading access settings...</p>}
   {error&&<p className="notice notice-red" role="alert">{error}</p>}
   {policy&&<>
    <section className="designation-access-section">
     <div className="designation-access-head"><div><h3>Pages they can open</h3><p>{chosen} of {MODULES.length} selected</p></div><button type="button" className="text-btn" onClick={toggleAll}>{all?'Clear all':'Select all'}</button></div>
     <div className="designation-access-grid">{MODULES.map(([key,label])=><label key={key} className={'access-tile'+(policy.modules.includes(key)?' on':'')}><input type="checkbox" checked={policy.modules.includes(key)} onChange={e=>setPolicy({...policy,modules:e.target.checked?[...policy.modules,key]:policy.modules.filter(m=>m!==key)})}/><span>{label}</span></label>)}</div>
    </section>
    <section className="designation-access-section">
     <div className="designation-access-head"><div><h3>Quotation approval</h3><p>What they can do with a quotation before it is sent.</p></div></div>
     <label className={'access-option'+(policy.quote_submit?' on':'')}><input type="checkbox" checked={policy.quote_submit} onChange={e=>setPolicy({...policy,quote_submit:e.target.checked})}/><span><strong>Send quotations for approval</strong><small>They can ask a manager to approve a quotation they prepared.</small></span></label>
     <label className={'access-option'+(policy.quote_approve?' on':'')}><input type="checkbox" checked={policy.quote_approve} onChange={e=>setPolicy({...policy,quote_approve:e.target.checked})}/><span><strong>Approve or reject quotations</strong><small>Approved quotations go to the send queue.</small></span></label>
    </section>
    <p className="designation-access-note">Their CRM access level still applies, and they only act on records their reporting line allows.</p>
   </>}
  </div>
  <div className="modal-footer designation-access-actions"><Button onClick={onClose}>Cancel</Button><Button variant="primary" busy={saving} disabled={!policy} onClick={save}>Save access</Button></div>
 </Modal>;
}
