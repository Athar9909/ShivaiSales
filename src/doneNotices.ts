import type {RFQ} from './api';

/** Work the AI team finished: an RFQ read, matched and given a quotation draft, ready for a person. */
export type DoneNotice={id:string;rfq_id:string;number:string;customer:string;at:string;title:string;text:string};

const DONE=['completed','awaiting_review'];
const WEEK=7*24*3600e3;

/** Finished workflows of the last week, newest first, in plain words. */
export function doneNotices(jobs:any[]|undefined,rfqs:RFQ[]):DoneNotice[]{
  const byId=new Map(rfqs.map(r=>[r.id,r]));
  return (jobs||[]).filter(j=>DONE.includes(j.status)&&j.rfq_id&&byId.has(j.rfq_id))
    .map(j=>{const rfq:any=byId.get(j.rfq_id),at=j.completed_at||j.updated_at||j.created_at;
      const quote=['awaiting_approval','ready_to_send','scheduled','sent'].includes(rfq.status);
      return {id:String(j.id||j._id),rfq_id:rfq.id,number:rfq.number,customer:rfq.customer||'Customer',at,
        title:quote?'Quotation ready':'RFQ ready for review',
        text:quote?`Your AI team prepared the quotation for ${rfq.number}. Please check and approve it.`:`Your AI team finished ${rfq.number}. Please check the items and the quotation draft.`}})
    .filter(n=>n.at&&Date.now()-Date.parse(n.at)<WEEK)
    .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).slice(0,15);
}

const key=(workspace:string)=>'shivai-done-seen-'+workspace;
export function seenDone(workspace:string):Set<string>{try{return new Set(JSON.parse(localStorage.getItem(key(workspace))||'[]'))}catch{return new Set()}}
export function markDoneSeen(workspace:string,ids:string[]){const seen=seenDone(workspace);ids.forEach(id=>seen.add(id));try{localStorage.setItem(key(workspace),JSON.stringify([...seen].slice(-300)))}catch{}}
