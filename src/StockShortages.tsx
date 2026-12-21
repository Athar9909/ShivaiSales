import React,{useState} from 'react';
import {AlertCircle,Loader2,PackagePlus} from 'lucide-react';
import {api,number} from './api';
import {Button,Modal,useApp} from './components';

/** The products a quotation needs more of than are available, each with a way to update just that product's stock. */
export default function StockShortages({lines,note,title}:{lines:any[];note?:string;title?:string}){
 const {data,refresh,toast,navigate}=useApp();
 const manager=['administrator','sales_manager'].includes(data.user.role);
 // One row per product: several lines for the same product add up.
 const rows=[...lines.reduce((map:Map<string,any>,l:any)=>{const key=l.product_id||l.id,row=map.get(key)||{key,product_id:l.product_id,name:l.product_name||l.description,available:Number(l.availability?.available)||0,required:0};row.required+=Number(l.quantity)||0;map.set(key,row);return map},new Map()).values()]
  .map((r:any)=>({...r,product:data.products.find(p=>p.id===r.product_id)})).filter((r:any)=>r.required>r.available);
 const [values,setValues]=useState<Record<string,string>>({}),[saving,setSaving]=useState('');
 if(!rows.length)return null;
 async function save(row:any,total:number){
  setSaving(row.key);
  try{await api('/catalogue/products/'+row.product_id,{stock:total},'PUT');await refresh();toast(`${row.name}: stock is now ${number(total)}.`)}
  catch(e:any){toast(e.message,true)}finally{setSaving('')}
 }
 return <div className="notice notice-amber stock-shortages" role="alert"><AlertCircle size={18}/><div>
  <strong>{title||'Not enough stock to send this quotation.'}</strong>
  <p>{note||'Update the stock of these products, or revise the quotation.'}</p>
  <ul>{rows.map((r:any)=>{
   const short=Math.ceil(r.required-r.available),suggested=Math.ceil((r.product?.stock??0)+short),bundle=Array.isArray(r.product?.bom)&&r.product.bom.length>0;
   const entered=values[r.key]??String(suggested),total=Number(entered),valid=Number.isFinite(total)&&total>=0;
   return <li key={r.key}>
    <span className="stock-shortage-text"><b>{r.name}</b><small>{number(r.available)} available · {number(r.required)} needed · <em>short by {number(short)}</em></small></span>
    {bundle?<button type="button" className="text-button" onClick={()=>navigate('/catalogue')}>Built from parts: update the parts in Catalogue</button>
     :!r.product?<small>This product is no longer in the catalogue.</small>
     :manager?<span className="stock-shortage-form"><label>New total stock<input type="number" min="0" step="1" inputMode="numeric" value={entered} onChange={e=>setValues(v=>({...v,[r.key]:e.target.value}))} aria-label={`New total stock for ${r.name}`}/></label>
      <button type="button" className="btn btn-primary" disabled={!valid||saving===r.key||total===r.product.stock} onClick={()=>void save(r,total)}>{saving===r.key?<Loader2 size={14} className="spin"/>:<PackagePlus size={14}/>}Update stock</button></span>
     :<small>Ask a manager to update this stock.</small>}
   </li>})}</ul>
  <small className="stock-shortage-hint">“New total stock” is all the units you have, including units held for other quotations.</small>
 </div></div>;
}

/** Shown when "Confirm all lines" finds products that are out of stock: restock them here, or go on without stock. */
export function StockCheckDialog({lines,onClose,onContinue}:{lines:any[];onClose:()=>void;onContinue:()=>void}){
 const short=new Set(lines.filter((l:any)=>!l.omitted&&l.availability&&Number(l.quantity)>Number(l.availability.available)).map((l:any)=>l.product_id||l.id));
 const open=short.size>0;
 return <Modal title={open?'Some products are out of stock':'Stock is fine now'} description={open?'The quotation can be prepared, but it cannot be sent until there is enough stock.':'Every product has enough stock.'} onClose={onClose} large>
  <div className="modal-body">
   {open?<StockShortages lines={lines} title="Not enough stock" note="Update the stock of these products here, or continue and deal with it later on the quotation page."/>:<p className="stock-check-ok">All the products in this request are in stock. You can confirm the items now.</p>}
  </div>
  <div className="modal-footer"><Button variant="ghost" onClick={onClose}>Cancel</Button><span className="flex">
   {open&&<Button onClick={onContinue} title="Confirm the items now. Sending stays blocked until the stock is updated.">Continue without stock</Button>}
   <Button variant="primary" disabled={open} onClick={onContinue}>Continue</Button></span></div>
 </Modal>;
}
