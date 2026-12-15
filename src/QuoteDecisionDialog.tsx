import React,{useEffect,useState} from 'react';
import {api,currency,fileUrl} from './api';
import {Button,Modal,useApp} from './components';

/** The approver explicitly reviews the PDF and chooses when the queue may send. */
export default function QuoteDecisionDialog({rfq,quote,close}:{rfq:any;quote:any;close:()=>void}){
  const {data,refresh,toast}=useApp();
  const policy=data.user.designation_access;const manager=policy?(policy.modules.includes('approvals')&&policy.modules.includes('quotations')&&policy.quote_approve):['administrator','sales_manager'].includes(data.user.role);
  const [pdf,setPdf]=useState(''),[mode,setMode]=useState<'now'|'later'>('now'),[when,setWhen]=useState(''),[checked,setChecked]=useState(false),[working,setWorking]=useState(false),[error,setError]=useState('');
  useEffect(()=>{let active=true,url='';if(manager)fileUrl(`/rfqs/${rfq.id}/pdf`).then(value=>{url=value;if(active)setPdf(value);else URL.revokeObjectURL(value)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false;if(url)URL.revokeObjectURL(url)}},[rfq.id,manager]);
  async function confirm(event:React.FormEvent){
    event.preventDefault();if(working)return;setError('');
    if(manager&&(!pdf||!checked)){setError('Review the PDF and confirm this quotation first.');return}
    let scheduled_for:string|undefined;
    if(manager&&mode==='later'){
      const date=new Date(when);if(!when||!Number.isFinite(date.getTime())||date.getTime()<=Date.now()){setError('Choose a future date and time.');return}
      scheduled_for=date.toISOString();
    }
    setWorking(true);
    try{
      if(quote.status==='draft')await api(`/rfqs/${rfq.id}/submit`,{});
      if(manager){
        const endpoint=quote.status==='approved'?'queue':'approve-and-queue';
        const result=await api<{message:string}>(`/rfqs/${rfq.id}/${endpoint}`,{quote_id:quote.id,decision:'approved',...(scheduled_for?{scheduled_for}:{})});
        await refresh();close();toast(result.message||'Approved and added to the send queue.');
      }else{await refresh();close();toast('Quotation sent for manager approval.');}
    }catch(e:any){setError(e.message||'Could not complete the action.');try{await refresh()}catch{/* keep the visible error */}}
    finally{setWorking(false)}
  }
  return <Modal title={manager?'Review and approve quotation':'Send quotation for approval'} description={`${quote.number} · ${currency(quote.totals.total)} · ${rfq.customer_email}`} onClose={close} large>
    <form onSubmit={confirm}><div className="modal-body">
      {manager?<>
        <p className="muted">Approval places this exact quotation in the send queue. It will be emailed automatically when due.</p>
        {pdf?<iframe className="pdf-frame" title="Review quotation PDF" src={pdf}/>:<p className="muted">Preparing quotation PDF…</p>}
        <label className="checkbox-line"><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/>I reviewed the quotation and its recipient.</label>
        <div className="queue-timing"><label><input type="radio" name="quote-timing" checked={mode==='now'} onChange={()=>setMode('now')}/> Send automatically after approval</label><label><input type="radio" name="quote-timing" checked={mode==='later'} onChange={()=>setMode('later')}/> Schedule for later</label>
        {mode==='later'&&<label>Send date and time<input type="datetime-local" required value={when} onChange={e=>setWhen(e.target.value)}/><small>Time zone: {Intl.DateTimeFormat().resolvedOptions().timeZone}</small></label>}</div>
      </>:<p>Send this quotation to a manager or administrator for review. They decide when it enters the send queue.</p>}
      {error&&<div role="alert" className="notice notice-red">{error}</div>}
    </div><div className="modal-footer"><Button type="button" onClick={close}>Cancel</Button><Button variant="primary" type="submit" busy={working} disabled={working||(manager&&!pdf)}>{manager?(mode==='later'?'Approve & schedule':'Approve & queue'):'Send for approval'}</Button></div></form>
  </Modal>;
}
