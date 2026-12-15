import React,{useEffect,useState} from 'react';
import {api,currencyCode} from './api';
import {Button,useApp} from './components';

/** Save a manager's per-quotation price without changing the catalogue. */
export default function RequirementPriceEditor({rfqId,line,quote,onSaved}:{rfqId:string;line:any;quote:any;onSaved:(quote?:any)=>void}){
  const {toast}=useApp();
  const [value,setValue]=useState(String((line.price??0)/100));
  const [saving,setSaving]=useState(false);
  useEffect(()=>setValue(String((line.price??0)/100)),[line.id,line.price]);
  async function save(event:React.FormEvent){
    event.preventDefault();
    const amount=Number(value);
    if(value.trim()===''||!Number.isFinite(amount)||amount<0||amount>1000000){toast('Enter a valid unit price.',true);return}
    const price=Math.round(amount*100);
    if(price===line.price){toast('The unit price is already set.');return}
    setSaving(true);
    try{
      if(quote){
        const result=await api<{quote:any}>(`/rfqs/${rfqId}/quote/lines/${line.id}`,{unit_price:price},'PATCH');
        onSaved(result.quote);
      }else{
        await api(`/rfqs/${rfqId}/lines/${line.id}`,{description:line.description,quantity:line.quantity,unit:line.unit,product_id:line.product_id,specs:line.specs||{},discount:line.discount||0,price_override:price,review:'pending',omitted:!!line.omitted,omit_reason:line.omit_reason||''},'PUT');
        onSaved();
      }
      toast('Unit price saved for this quotation.');
    }catch(error:any){toast(error.message||'Could not save the unit price.',true)}
    finally{setSaving(false)}
  }
  return <form className="requirement-price-editor" onSubmit={save}>
    <label>Unit price ({currencyCode()})<input aria-label={`Unit price for ${line.description}`} type="number" min="0" max="1000000" step="0.01" value={value} onChange={e=>setValue(e.target.value)}/></label>
    <Button type="submit" disabled={saving} busy={saving}>Save price</Button>
    <span>Applies to this quotation</span>
  </form>;
}
