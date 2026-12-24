import React,{useSyncExternalStore} from 'react';
import {Loader2} from 'lucide-react';

/** Which RFQ items are being updated right now, with the words shown on them ("Adding product…"). */
let current:Record<string,string>={};
const listeners=new Set<()=>void>();
function emit(){listeners.forEach(f=>f())}

export function startLineUpdate(lineId:string,label:string){current={...current,[lineId]:label};emit()}
export function endLineUpdate(lineId:string){if(!(lineId in current))return;const next={...current};delete next[lineId];current=next;emit()}

/** Runs a change to one item and shows `label` with a spinner on that item until the change and the page refresh finish. */
export async function lineUpdate<T>(lineId:string,label:string,run:()=>Promise<T>):Promise<T>{
  startLineUpdate(lineId,label);
  try{return await run()}finally{endLineUpdate(lineId)}
}

export function useLineUpdate(lineId:string){
  return useSyncExternalStore(f=>{listeners.add(f);return()=>{listeners.delete(f)}},()=>current[lineId]||'');
}

/** The spinner layer drawn over an item card while it is being updated. */
export function LineUpdating({id}:{id:string}){
  const label=useLineUpdate(id);
  if(!label)return null;
  return React.createElement('div',{className:'line-updating',role:'status','aria-live':'polite'},
    React.createElement('span',{className:'line-updating-pill'},React.createElement(Loader2,{size:18,className:'spin'}),label));
}
