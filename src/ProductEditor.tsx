import React,{useMemo,useState} from 'react';
import {AlertCircle,ImagePlus,Pencil,Save,Trash2} from 'lucide-react';
import {Product,api,currency,currencyCode} from './api';
import {Badge,Button,Field,Modal,SearchInput,Select,canApprove,useApp} from './components';
import {AvailabilityPanel} from './Pages';
import Furniture from './Furniture';
import ProductPhoto from './ProductPhoto';

const MAX_PHOTO=2*1024*1024;
const KINDS:[string,string][]=[['chair','Chair'],['meeting','Meeting chair'],['lounge','Lounge chair'],['desk','Desk'],['table','Table'],['roundtable','Round table'],['sofa','Sofa'],['cabinet','Cabinet']];
const toUnits=(cents:number)=>cents?String(cents/100):'';
const toCents=(value:string)=>Math.round(Number(value||0)*100);

/** Product details, with editing and photo upload for managers. Always shows the latest saved values. */
export function ProductDialog({product:initial,close}:{product:Product;close:()=>void}){
  const {data,refresh,toast}=useApp();
  const product=data.products.find(p=>p.id===initial.id)||initial;
  const manager=canApprove(data.user.role);
  const [editing,setEditing]=useState(false),[busy,setBusy]=useState(''),[error,setError]=useState('');
  const blank=()=>({name:product.name,sku:product.sku,category:product.category||'',price:toUnits(product.price),stock:String(product.stock??0),material:product.material||'',color:product.color||'',finish:product.finish||'',description:product.description||'',kind:product.kind||'chair',lead_days:String(product.lead_days||0)});
  const [form,setForm]=useState(blank);
  const set=(key:string,value:string)=>setForm(f=>({...f,[key]:value}));

  async function save(e:React.FormEvent){
    e.preventDefault();setError('');setBusy('save');
    try{
      const result=await api<{changed:string[]}>(`/catalogue/products/${product.id}`,{...form,price:toCents(form.price),stock:Number(form.stock||0),lead_days:Math.trunc(Number(form.lead_days||0))},'PUT');
      await refresh();setEditing(false);toast(result.changed.length?'Product saved.':'Nothing changed.');
    }catch(err:any){setError(err.message)}finally{setBusy('')}
  }
  async function upload(file:File){
    setError('');
    if(!/^image\/(jpeg|png|webp)$/.test(file.type))return setError('Choose a JPG, PNG or WebP image.');
    if(file.size>MAX_PHOTO)return setError('The photo must be 2 MB or smaller.');
    setBusy('photo');
    try{const body=new FormData();body.append('file',file);body.append('file_name',file.name);await api(`/catalogue/products/${product.id}/images`,body);await refresh();toast('Photo saved.')}
    catch(err:any){setError(err.message)}finally{setBusy('')}
  }
  async function removePhoto(){
    if(!product.image_id)return;setError('');setBusy('remove');
    try{await api(`/catalogue/products/${product.id}/images/${product.image_id}`,undefined,'DELETE');await refresh();toast('Photo removed.')}
    catch(err:any){setError(err.message)}finally{setBusy('')}
  }

  const photo=<div className="product-photo-tools">
    <div className="product-detail-image"><ProductPhoto image={product.image_url} name={product.name} pending={product.image_stale} large/></div>
    {manager&&<div className="product-photo-actions">
      <label className={'btn btn-secondary'+(busy?' disabled':'')}><ImagePlus size={15}/>{busy==='photo'?'Uploading…':product.image_url?'Replace photo':'Add photo'}<input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={!!busy} onChange={e=>{const f=e.target.files?.[0];if(f)upload(f);e.target.value=''}}/></label>
      {product.image_id&&<Button onClick={removePhoto} busy={busy==='remove'} disabled={!!busy}><Trash2 size={15}/>Remove</Button>}
    </div>}
  </div>;

  if(editing)return <Modal title={`Edit ${product.name}`} description="Changes apply to new quotations. Sent quotations keep their prices." onClose={close} large>
    <form onSubmit={save}><div className="modal-body">
      <div className="product-edit">{photo}<div className="form-grid">
        <Field label="Product name"><input required minLength={2} maxLength={200} value={form.name} onChange={e=>set('name',e.target.value)}/></Field>
        <Field label="SKU" help="Letters, digits, dots, dashes, underscores."><input required minLength={2} maxLength={64} pattern="[A-Za-z0-9._\-]+" value={form.sku} onChange={e=>set('sku',e.target.value)}/></Field>
        <Field label={`Unit price (${currencyCode()})`} help="Before VAT."><input type="number" required min="0" step="0.01" value={form.price} onChange={e=>set('price',e.target.value)} placeholder="0.00" autoFocus={!product.price}/></Field>
        <Field label="Stock on hand"><input type="number" required min="0" step="1" value={form.stock} onChange={e=>set('stock',e.target.value)}/></Field>
        <Field label="Category"><input maxLength={100} value={form.category} onChange={e=>set('category',e.target.value)}/></Field>
        <Field label="Illustration" help="Shown when there is no photo."><Select value={form.kind} onChange={e=>set('kind',e.target.value)}>{KINDS.map(([k,l])=><option key={k} value={k}>{l}</option>)}</Select></Field>
        <Field label="Material"><input maxLength={100} value={form.material} onChange={e=>set('material',e.target.value)}/></Field>
        <Field label="Colour"><input maxLength={100} value={form.color} onChange={e=>set('color',e.target.value)}/></Field>
        <Field label="Finish"><input maxLength={100} value={form.finish} onChange={e=>set('finish',e.target.value)}/></Field>
        <Field label="Lead time (days)"><input type="number" min="0" max="365" step="1" value={form.lead_days} onChange={e=>set('lead_days',e.target.value)}/></Field>
      </div></div>
      <Field label="Description"><textarea rows={3} maxLength={5000} value={form.description} onChange={e=>set('description',e.target.value)}/></Field>
      {error&&<div className="notice notice-red" role="alert"><AlertCircle size={17}/>{error}</div>}
    </div><div className="modal-footer"><Button type="button" onClick={()=>{setForm(blank());setEditing(false);setError('')}} disabled={busy==='save'}>Cancel</Button><Button variant="primary" type="submit" busy={busy==='save'} disabled={!!busy&&busy!=='save'}><Save size={15}/>Save changes</Button></div></form>
  </Modal>;

  return <Modal title={product.name} description={product.sku+(product.category?' · '+product.category:'')} onClose={close} large><div className="modal-body">
    <div className="product-detail-heading">{photo}<div>
      {product.category&&<Badge>{product.category}</Badge>}
      <h3>{product.price?<>{currency(product.price)} <small>per unit</small></>:<span className="price-missing">No price yet</span>}</h3>
      {product.description&&<p>{product.description}</p>}
      <div className="spec-chips">{product.material&&<span><small>Material</small>{product.material}</span>}{product.color&&<span><small>Colour</small>{product.color}</span>}{product.finish&&<span><small>Finish</small>{product.finish}</span>}</div>
      {manager&&<Button variant={product.price?'secondary':'primary'} onClick={()=>{setForm(blank());setEditing(true)}}><Pencil size={15}/>{product.price?'Edit product':'Set price and edit'}</Button>}
    </div></div>
    {error&&<div className="notice notice-red" role="alert"><AlertCircle size={17}/>{error}</div>}
    <h3 className="modal-section-heading">Availability you can explain</h3><AvailabilityPanel stock={product.availability}/>
  </div></Modal>;
}

/** Set many prices at once, e.g. after importing a stock sheet without prices. */
export function PriceEditor({close}:{close:()=>void}){
  const {data,refresh,toast}=useApp();
  const [show,setShow]=useState<'missing'|'all'>(()=>data.products.some(p=>!p.price)?'missing':'all');
  const [search,setSearch]=useState('');
  const [values,setValues]=useState<Record<string,string>>(()=>Object.fromEntries(data.products.map(p=>[p.id,toUnits(p.price)])));
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  // The list is fixed when the dialog opens, so rows don't disappear while you type a price.
  const missingAtOpen=useMemo(()=>new Set(data.products.filter(p=>!p.price).map(p=>p.id)),[]);
  const rows=data.products.filter(p=>(show==='all'||missingAtOpen.has(p.id))&&`${p.name} ${p.sku} ${p.color}`.toLowerCase().includes(search.toLowerCase()));
  const changes=data.products.filter(p=>values[p.id]!==undefined&&toCents(values[p.id])!==p.price&&values[p.id]!=='');
  const invalid=changes.some(p=>!(Number(values[p.id])>=0));
  async function save(){
    if(invalid)return setError('Prices must be zero or more.');
    setBusy(true);setError('');
    try{const result=await api<{updated:number}>('/catalogue/prices',{prices:changes.map(p=>({id:p.id,price:toCents(values[p.id])}))});await refresh();toast(`${result.updated} price${result.updated===1?'':'s'} saved.`);close()}
    catch(err:any){setError(err.message)}finally{setBusy(false)}
  }
  return <Modal title="Set prices" description={`Unit prices in ${currencyCode()}, before VAT. Only changed prices are saved.`} onClose={close} large><div className="modal-body price-editor">
    <div className="price-editor-toolbar">
      <div className="pills" role="tablist"><button role="tab" aria-selected={show==='missing'} className={show==='missing'?'active':''} onClick={()=>setShow('missing')}>Missing a price <span>{missingAtOpen.size}</span></button><button role="tab" aria-selected={show==='all'} className={show==='all'?'active':''} onClick={()=>setShow('all')}>All products <span>{data.products.length}</span></button></div>
      <SearchInput value={search} onChange={setSearch} placeholder="Search products or SKU…"/>
    </div>
    {rows.length?<div className="table-wrap"><table className="table"><thead><tr><th>Product</th><th>SKU</th><th className="align-right">Stock</th><th className="align-right">Unit price ({currencyCode()})</th></tr></thead><tbody>
      {rows.map(p=>{const v=values[p.id]??'';const dirty=v!==''&&toCents(v)!==p.price;return <tr key={p.id} className={dirty?'row-changed':''}>
        <td><div className="price-editor-product"><span className="price-editor-thumb"><Furniture kind={p.kind} color={p.color} image={p.image_url}/></span><span><strong>{p.name}</strong><small>{[p.color,p.material].filter(Boolean).join(' · ')}</small></span></div></td>
        <td>{p.sku}</td><td className="align-right">{p.stock}</td>
        <td className="align-right"><input className="price-input" type="number" min="0" step="0.01" inputMode="decimal" value={v} placeholder="0.00" aria-label={`Price for ${p.name}`} onChange={e=>setValues(s=>({...s,[p.id]:e.target.value}))}/></td>
      </tr>})}
    </tbody></table></div>:<div className="notice notice-green" role="status">{show==='missing'?'Every product has a price.':'No products match your search.'}</div>}
    {error&&<div className="notice notice-red" role="alert"><AlertCircle size={17}/>{error}</div>}
  </div><div className="modal-footer"><Button onClick={close} disabled={busy}>Cancel</Button><Button variant="primary" onClick={save} busy={busy} disabled={!changes.length}><Save size={15}/>{changes.length?`Save ${changes.length} price${changes.length===1?'':'s'}`:'Save prices'}</Button></div></Modal>;
}
