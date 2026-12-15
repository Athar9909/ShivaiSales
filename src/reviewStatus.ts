import type {RFQ} from './api';

const closed=(rfq:RFQ)=>['sent','won','lost','cancelled'].includes(rfq.status);
export function needsRfqAttention(rfq:RFQ){
  if(closed(rfq))return false;
  if(rfq.quote_status==='approved'&&!rfq.send_queue_status)return true;
  if(['failed','delivery_unknown'].includes(rfq.send_queue_status || ''))return true;
  return rfq.status==='awaiting_approval'||['awaiting_review','needs_attention','failed','paused','manual'].includes(rfq.workflow_status)||
    (rfq.status==='needs_review'&&rfq.pending_lines>0);
}
export function quotationInProcess(rfq:RFQ){
  if(closed(rfq))return false;
  return !rfq.quote_id||['queued','dispatching','running','awaiting_review','needs_attention','failed','paused','manual'].includes(rfq.workflow_status)||
    ['outdated','rejected'].includes(rfq.quote_status)||(rfq.pending_lines>0&&rfq.status==='needs_review');
}
export function attentionDescription(rfq:RFQ){
  if(rfq.quote_status==='approved'&&!rfq.send_queue_status)return 'Approved but not in the send queue';
  if(['failed','delivery_unknown'].includes(rfq.send_queue_status || ''))return rfq.send_queue_error || 'Quotation delivery needs attention';
  if(rfq.status==='awaiting_approval')return 'Quotation awaiting approval';
  if(['needs_attention','failed'].includes(rfq.workflow_status))return rfq.workflow_attention?.issues?.[0]||rfq.workflow_error||'Preparation needs attention';
  if(rfq.workflow_status==='paused')return 'Preparation is paused';
  if(rfq.workflow_status==='manual')return 'Being handled manually';
  return 'Review and confirm RFQ requirements';
}
