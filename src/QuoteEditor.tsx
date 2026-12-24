import React,{forwardRef,useImperativeHandle,useMemo,useRef,useState} from 'react';
import {Loader2,PenLine,RotateCcw} from 'lucide-react';
import {api,currency,currencyCode} from './api';
import {useApp} from './components';

/**
 * The quotation table, editable in place: product, description, quantity, unit
 * price (managers) and discount. Amounts and totals follow every keystroke; a
 * change is saved when the field is left (or Enter is pressed) and the server's
 * recalculated quotation replaces the local figures. Saves run one at a time.
 * Works while AI employees are still preparing the RFQ; they never replace a
 * product a person chose.
 */

type Draft={product_id?:string;product_text?:string;description?:string;quantity?:string;unit_price?:string;reset_price?:boolean;discount?:string};
const toMinor=(major:string)=>Math.round(Number(major)*100);
const toMajor=(minor:number|null|undefined)=>minor===null||minor===undefined?'':String(Math.round(minor)/100);
const productLabel=(p:any)=>p?`${p.sku} — ${p.name}`:'';

export type QuoteEditorHandle={saveAll:()=>Promise<boolean>};
const QuoteEditor=forwardRef<QuoteEditorHandle,{rfqId:string;quote:any;canPrice:boolean;onSaved:(quote:any)=>void;onBusyChange?:(busy:boolean)=>void;manual?:boolean}>(function QuoteEditor({rfqId,quote,canPrice,onSaved,onBusyChange,manual=false},ref){
  const {data,toast}=useApp();
  const [drafts,setDrafts]=useState<Record<string,Draft>>({});
  const [saving,setSaving]=useState<Record<string,boolean>>({});
  const queue=useRef<Promise<unknown>>(Promise.resolve());
  const pending=useRef(0);
  // Escape leaves the field without saving; the blur that follows must not save the old typing.
  const cancelled=useRef<string|null>(null);
  const products=data.products;
  const byId=useMemo(()=>new Map(products.map(p=>[p.id,p])),[products]);
  const byLabel=useMemo(()=>new Map(products.map(p=>[productLabel(p),p])),[products]);
  const listId='quote-products-'+rfqId;
  const lines=quote.lines.filter((l:any)=>!l.omitted);

  const set=(id:string,patch:Draft)=>setDrafts(d=>({...d,[id]:{...d[id],...patch}}));
  /** The line as it would be with the person's unsaved changes. */
  function current(line:any){
    const d=drafts[line.id]||{};
    const product=d.product_id?byId.get(d.product_id):null;
    const price=d.unit_price!==undefined&&d.unit_price!==''?toMinor(d.unit_price):product?product.price:line.price;
    const quantity=d.quantity!==undefined&&d.quantity!==''?Number(d.quantity):line.quantity;
    const discount=d.discount!==undefined&&d.discount!==''?Math.round(Number(d.discount)*100):line.discount||0;
    const gross=Math.round(price*quantity),reduction=Math.round(gross*discount/10000);
    return {price,quantity,discount,gross,reduction,total:gross-reduction};
  }
  const live=lines.map((l:any)=>current(l));
  const subtotal=live.reduce((n:number,l:any)=>n+l.gross,0),discount=live.reduce((n:number,l:any)=>n+l.reduction,0);
  const delivery=quote.totals.delivery||0,installation=quote.totals.installation||0,vatBps=quote.totals.vat_bps??500;
  // The whole-quotation discount follows the new figures: a percentage of what is left after item discounts, or a fixed amount.
  const whole=quote.totals.order_discount_value>0?(quote.totals.order_discount_type==='percent'?Math.round((subtotal-discount)*Math.min(10000,quote.totals.order_discount_value)/10000):Math.min(subtotal-discount,quote.totals.order_discount_value)):0;
  const net=subtotal-discount-whole+delivery+installation,vat=Math.round(net*vatBps/10000);

  function changes(line:any){
    const d=drafts[line.id]||{},out:Record<string,any>={};
    if(d.product_id&&d.product_id!==line.product_id)out.product_id=d.product_id;
    if(d.description!==undefined&&d.description.trim()!==line.description)out.description=d.description.trim();
    if(d.quantity!==undefined&&d.quantity!==''&&Number(d.quantity)!==line.quantity)out.quantity=Number(d.quantity);
    if(d.discount!==undefined&&d.discount!==''&&Math.round(Number(d.discount)*100)!==(line.discount||0))out.discount=Math.round(Number(d.discount)*100);
    if(d.reset_price)out.unit_price=null;
    else if(d.unit_price!==undefined&&d.unit_price!==''&&toMinor(d.unit_price)!==line.price)out.unit_price=toMinor(d.unit_price);
    return out;
  }
  function invalid(body:Record<string,any>){
    if(body.description!==undefined&&body.description.length<2)return 'Write a description of at least two characters.';
    if(body.quantity!==undefined&&!(body.quantity>0))return 'Quantity must be more than zero.';
    if(body.discount!==undefined&&!(body.discount>=0&&body.discount<=10000))return 'Discount must be between 0 and 100%.';
    if(body.unit_price!==undefined&&!(body.unit_price>=0))return 'Enter a valid unit price.';
    return '';
  }
  function save(line:any,extra:Record<string,any>={}){
    if(cancelled.current===line.id){cancelled.current=null;return}
    const body={...changes(line),...extra};
    if(!Object.keys(body).length){setDrafts(d=>{const n={...d};delete n[line.id];return n});return}
    const problem=invalid(body);if(problem){toast(problem,true);return}
    setSaving(s=>({...s,[line.id]:true}));
    pending.current++;onBusyChange?.(true);
    queue.current=queue.current.then(async()=>{
      try{const result=await api<{quote:any;changed:string[]}>(`/rfqs/${rfqId}/quote/lines/${line.id}`,body,'PATCH');setDrafts(d=>{const n={...d};delete n[line.id];return n});onSaved(result.quote)}
      catch(e:any){toast(e.message,true)}
      finally{setSaving(s=>({...s,[line.id]:false}));pending.current--;if(!pending.current)onBusyChange?.(false)}
    });
  }
  useImperativeHandle(ref,()=>({async saveAll(){
    const edits:{line:any;body:Record<string,any>}[]=[];
    for(const line of lines){
      const d=drafts[line.id]||{};
      if(d.product_text!==undefined&&!byLabel.get(d.product_text)){toast('Choose a product from the catalogue.',true);return false}
      if(d.quantity!==undefined&&d.quantity.trim()===''){toast('Quantity must be more than zero.',true);return false}
      if(d.discount!==undefined&&d.discount.trim()===''){toast('Enter a discount between 0 and 100%.',true);return false}
      if(d.unit_price!==undefined&&d.unit_price.trim()===''){toast('Enter a valid unit price.',true);return false}
      const body=changes(line),problem=invalid(body);
      if(problem){toast(problem,true);return false}
      if(Object.keys(body).length)edits.push({line,body});
    }
    if(!edits.length)return true;
    onBusyChange?.(true);
    try{
      for(const {line,body} of edits){
        setSaving(s=>({...s,[line.id]:true}));
        try{
          const result=await api<{quote:any}>(`/rfqs/${rfqId}/quote/lines/${line.id}`,body,'PATCH');
          setDrafts(d=>{const n={...d};delete n[line.id];return n});onSaved(result.quote);
        }finally{setSaving(s=>({...s,[line.id]:false}))}
      }
      return true;
    }catch(e:any){toast(e.message||'Could not save the quotation. Please retry.',true);return false}
    finally{onBusyChange?.(false)}
  }}));
  const onKey=(line:any)=>(e:React.KeyboardEvent<HTMLInputElement|HTMLTextAreaElement>)=>{
    if(e.key==='Enter'&&!(e.target instanceof HTMLTextAreaElement&&e.shiftKey)){e.preventDefault();(e.target as HTMLElement).blur()}
    if(e.key==='Escape'){cancelled.current=line.id;setDrafts(d=>{const n={...d};delete n[line.id];return n});(e.target as HTMLElement).blur()}
  };

  return <>
    <datalist id={listId}>{products.map(p=><option key={p.id} value={productLabel(p)}>{currency(p.price)}</option>)}</datalist>
    <div className="table-scroll"><table className="data-table quote-table quote-editor"><thead><tr><th>DESCRIPTION</th><th>QTY</th><th className="align-right">UNIT PRICE</th><th className="align-right">DISC %</th><th className="align-right">AMOUNT</th></tr></thead>
      <tbody>{lines.map((line:any,i:number)=>{const d=drafts[line.id]||{},now=live[i],product=byId.get(d.product_id||line.product_id);const overridden=line.price_override!==null&&line.price_override!==undefined;const online=!(d.product_id||line.product_id)&&line.online;return <tr key={line.id} className={(saving[line.id]?'saving ':'')+(online?'sourced-online':'')}>
        <td>
          <input className="quote-input quote-product" list={listId} aria-label={`Product for item ${i+1}`} value={d.product_text??(product||!online?productLabel(product):online.title)} placeholder="Choose a product"
            onChange={e=>{const match=byLabel.get(e.target.value);set(line.id,{product_text:e.target.value,...(match?{product_id:match.id}:{})})}}
            onBlur={()=>{if(manual)return;if(d.product_text!==undefined&&!byLabel.get(d.product_text)){set(line.id,{product_text:undefined,product_id:undefined});return}save(line)}} onKeyDown={onKey(line)}/>
          {online&&<span className="online-tag" title="Found in an online shop. The customer does not see this label.">Sourced online</span>}
          <textarea className="quote-input quote-description" rows={Math.min(4,Math.max(1,Math.ceil(((d.description??line.description)||'').length/60)))} aria-label={`Description for item ${i+1}`} value={d.description??line.description} onChange={e=>set(line.id,{description:e.target.value})} onBlur={()=>{if(!manual)save(line)}} onKeyDown={onKey(line)}/>
          {line.edited_by&&<span className="quote-edited" title={'Changed by people: '+(line.edited_fields||[]).join(', ')}><PenLine size={11}/>Edited by {line.edited_by}</span>}
        </td>
        <td><input className="quote-input quote-number" type="number" min="1" step="any" aria-label={`Quantity for item ${i+1}`} value={d.quantity??String(line.quantity)} onChange={e=>set(line.id,{quantity:e.target.value})} onBlur={()=>{if(!manual)save(line)}} onKeyDown={onKey(line)}/></td>
        <td className="align-right">{canPrice?<span className="quote-price"><input className="quote-input quote-number" type="number" min="0" step="0.01" aria-label={`Unit price for item ${i+1} in ${currencyCode()}`} value={d.unit_price??toMajor(now.price)} onChange={e=>set(line.id,{unit_price:e.target.value,reset_price:false})} onBlur={()=>{if(!manual)save(line)}} onKeyDown={onKey(line)}/>
          {overridden&&!d.product_id&&<button type="button" className="quote-reset" title={'Back to the catalogue price'+(line.catalogue_price!==null?` (${currency(line.catalogue_price)})`:'')} aria-label={`Use catalogue price for item ${i+1}`} onClick={()=>manual?set(line.id,{unit_price:toMajor(line.catalogue_price),reset_price:true}):save(line,{unit_price:null})}><RotateCcw size={12}/></button>}</span>
          :<span title="Only managers can change unit prices">{currency(now.price)}</span>}</td>
        <td className="align-right"><input className="quote-input quote-number quote-discount" type="number" min="0" max="100" step="0.5" aria-label={`Discount for item ${i+1} in percent`} value={d.discount??String((line.discount||0)/100)} onChange={e=>set(line.id,{discount:e.target.value})} onBlur={()=>{if(!manual)save(line)}} onKeyDown={onKey(line)}/></td>
        <td className="align-right money">{saving[line.id]&&<Loader2 size={12} className="spin"/>} {currency(now.total)}</td>
      </tr>})}{(quote.unavailable||[]).map((line:any)=><tr key={'na-'+line.id} className="unavailable-row"><td><strong>{line.description}</strong><span className="table-secondary">Not supplied</span></td><td>{line.quantity}</td><td className="align-right"><span className="not-available-tag">Not available</span></td><td className="align-right">–</td><td className="align-right">–</td></tr>)}</tbody></table></div>
    <QuoteTotals rows={[['Subtotal',subtotal] as [string,number],['Discount',-discount] as [string,number],...(whole>0?[[`Quotation discount${quote.totals.order_discount_type==='percent'?` (${quote.totals.order_discount_value/100}%)`:''}`,-whole] as [string,number]]:[]),['Delivery',delivery],['Installation',installation],[`VAT (${vatBps/100}%)`,vat]]} total={net+vat}/>
  </>;
});
export default QuoteEditor;

export function QuoteTotals({rows,total}:{rows:[string,number][];total:number}){
  const {data}=useApp();
  return <div className="quote-summary"><div className="quote-terms"><small>PAYMENT TERMS</small><p>{data.settings.payment_terms}</p><small>WARRANTY</small><p>{data.settings.warranty}</p></div><div className="quote-totals">{rows.map(([label,value])=><div key={label}><span>{label}</span><span>{currency(Number(value))}</span></div>)}<div className="quote-grand-total"><strong>Total</strong><strong>{currency(total)}</strong></div></div></div>;
}
