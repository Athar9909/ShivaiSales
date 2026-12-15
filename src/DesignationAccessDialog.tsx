import React,{useEffect,useState} from 'react';
import {api} from './api';
import {Button,Modal} from './components';

type Policy={configured:boolean;modules:string[];quote_submit:boolean;quote_approve:boolean};
const MODULES:[string,string][]=[['inbox','Inbox'],['rfqs','RFQs'],['quotations','Quotations'],['approvals','Approvals'],['send_queue','Send queue'],['catalogue','Catalogue'],['stock','Stock & holds'],['customers','Customers'],['agents','AI employees'],['integrations','Integrations'],['analytics','Analytics'],['activity','Activity'],['settings','Workspace settings']];

export default function DesignationAccessDialog({id,name,onClose}:{id:string;name:string;onClose:()=>void}){
 const [policy,setPolicy]=useState<Policy|null>(null),[saving,setSaving]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let active=true;api<Policy>('/designation-access/'+encodeURIComponent(id)).then(p=>{if(active)setPolicy(p)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[id]);
 async function save(){if(!policy)return;setSaving(true);setError('');try{await api('/designation-access/'+encodeURIComponent(id),{modules:policy.modules,quote_submit:policy.quote_submit,quote_approve:policy.quote_approve},'PUT');onClose()}catch(e:any){setError(e.message)}finally{setSaving(false)}}
 return <Modal title={name+' · CRM access'} description="Set the access available to staff with this designation in this workspace." onClose={onClose}>
  {!policy&&!error&&<p>Loading access settings...</p>}{error&&<p className="notice notice-red" role="alert">{error}</p>}
  {policy&&<div className="designation-access"><p>Choose which CRM modules this designation can use.</p><div className="designation-access-grid">{MODULES.map(([key,label])=><label key={key}><input type="checkbox" checked={policy.modules.includes(key)} onChange={e=>setPolicy({...policy,modules:e.target.checked?[...policy.modules,key]:policy.modules.filter(m=>m!==key)})}/><span>{label}</span></label>)}</div><h3>Quotation approval</h3><label><input type="checkbox" checked={policy.quote_submit} onChange={e=>setPolicy({...policy,quote_submit:e.target.checked})}/> Send quotations for approval</label><label><input type="checkbox" checked={policy.quote_approve} onChange={e=>setPolicy({...policy,quote_approve:e.target.checked})}/> Approve or reject quotations and queue them for sending</label><p className="muted">Module access is limited by the CRM access level. Quotation submission and approval are granted by these settings; reporting hierarchy still limits which records a person can act on. Quotations are the only document type currently supported for approval.</p><div className="designation-access-actions"><Button onClick={onClose}>Cancel</Button><Button variant="primary" busy={saving} onClick={save}>Save access</Button></div></div>}
 </Modal>;
}
