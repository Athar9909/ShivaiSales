import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Boxes,ChevronLeft,ChevronRight,Download,FileSpreadsheet,FileText,Plus,RefreshCw,Sheet,Tag,Upload,X} from 'lucide-react';
import {currency,number,Product} from './api';
import {Button,Empty,PageHead,SearchInput,Select,canApprove,useApp} from './components';
import ProductPhoto from './ProductPhoto';
import {ExportFormat,exportCatalogue} from './catalogueExport';

/** The catalogue: a grid of products (5 in a row on a normal screen, fewer on small ones, 6-7 on very wide ones)
 * with search across everything a product says about itself, filters, sorting and pages. */

type View={search:string;category:string;color:string;material:string;stock:string;min:string;max:string;photo:boolean;bom:boolean;sort:string;size:number};
const DEFAULT:View={search:'',category:'All products',color:'',material:'',stock:'all',min:'',max:'',photo:false,bom:false,sort:'relevance',size:60};
const KEY='shivai-catalogue-view';
const SIZES=[30,60,120,0];
const LOW=15;
const SORTS:[string,string][]=[['relevance','Best match'],['name','Name A–Z'],['name-desc','Name Z–A'],['price','Price: low to high'],['price-desc','Price: high to low'],['stock-desc','Stock: most first'],['stock','Stock: least first'],['updated','Recently updated']];

const plain=(text:unknown)=>String(text??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const words=(text:string)=>plain(text).split(/[^a-z0-9]+/).filter(Boolean);
const titled=(text:string)=>text.replace(/\b\w/g,c=>c.toUpperCase());
const available=(p:Product)=>Number(p.availability?.available)||0;

function load():View{
  try{const saved=JSON.parse(sessionStorage.getItem(KEY)||'null');return saved&&typeof saved==='object'?{...DEFAULT,...saved}:DEFAULT}catch{return DEFAULT}
}

/** How well a product answers the search: every word must appear somewhere; the SKU and the name count most. */
function score(p:Product,tokens:string[]):number{
  if(!tokens.length)return 0;
  const sku=plain(p.sku),name=plain(p.name),rest=plain(`${p.category} ${p.color} ${p.material} ${p.finish} ${p.description}`);
  let total=0;
  for(const token of tokens){
    let best=0;
    if(sku===token)best=100;else if(sku.startsWith(token))best=60;else if(sku.includes(token))best=40;
    if(name.split(/[^a-z0-9]+/).includes(token))best=Math.max(best,50);else if(name.startsWith(token))best=Math.max(best,45);else if(name.includes(token))best=Math.max(best,30);
    if(rest.includes(token))best=Math.max(best,10);
    if(!best)return -1;
    total+=best;
  }
  return total;
}

/** Export button: the products that match the current search and filters, as Excel, CSV or PDF. */
function ExportMenu({products,workspace,filtered}:{products:Product[];workspace:string;filtered:boolean}){
  const [open,setOpen]=useState(false),[busy,setBusy]=useState('');
  const box=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!open)return;
    const close=(e:MouseEvent)=>{if(!box.current?.contains(e.target as Node))setOpen(false)};
    const esc=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false)};
    document.addEventListener('mousedown',close);document.addEventListener('keydown',esc);
    return()=>{document.removeEventListener('mousedown',close);document.removeEventListener('keydown',esc)};
  },[open]);
  const run=(format:ExportFormat)=>{
    setBusy(format);
    // Let the menu close and the button show its state before the file is built.
    setTimeout(()=>{try{exportCatalogue(products,format,workspace)}finally{setBusy('');setOpen(false)}},30);
  };
  const items:[ExportFormat,string,string,React.ReactNode][]=[['xlsx','Excel','.xlsx spreadsheet',<FileSpreadsheet size={16}/>],['csv','CSV','.csv, opens anywhere',<Sheet size={16}/>],['pdf','PDF','.pdf, easy to print or share',<FileText size={16}/>]];
  return <div className="export-menu" ref={box}>
    <Button onClick={()=>setOpen(o=>!o)} disabled={!products.length} aria-haspopup="menu" aria-expanded={open}><Download size={16}/>Export</Button>
    {open&&<div className="export-pop" role="menu">
      <p>{products.length} product{products.length===1?'':'s'}{filtered?' matching your filters':' in the catalogue'}</p>
      {items.map(([format,name,note,icon])=><button key={format} type="button" role="menuitem" disabled={!!busy} onClick={()=>run(format)}>{busy===format?<RefreshCw size={16} className="spin"/>:icon}<span><b>{name}</b><small>{note}</small></span></button>)}
    </div>}
  </div>;
}

export function Catalogue(){
  const {data,setModal}=useApp();
  const [view,setView]=useState<View>(load),[page,setPage]=useState(1);
  const top=useRef<HTMLDivElement>(null);
  const set=<K extends keyof View>(key:K,value:View[K])=>setView(v=>({...v,[key]:value}));
  useEffect(()=>{try{sessionStorage.setItem(KEY,JSON.stringify(view))}catch{/* private window */}},[view]);
  useEffect(()=>setPage(1),[view.search,view.category,view.color,view.material,view.stock,view.min,view.max,view.photo,view.bom,view.sort,view.size]);

  const products=data.products;
  const missingPrices=products.filter(p=>!p.price).length;
  const categories=useMemo(()=>{const counts=new Map<string,number>();for(const p of products)counts.set(p.category||'Other',(counts.get(p.category||'Other')||0)+1);return [...counts]},[products]);
  const facet=(pick:(p:Product)=>string)=>{const counts=new Map<string,number>();for(const p of products){const v=pick(p).trim();if(v)counts.set(titled(v.toLowerCase()),(counts.get(titled(v.toLowerCase()))||0)+1)}return [...counts].sort((a,b)=>a[0].localeCompare(b[0]))};
  const colors=useMemo(()=>facet(p=>p.color||''),[products]),materials=useMemo(()=>facet(p=>p.material||''),[products]);

  const tokens=useMemo(()=>words(view.search),[view.search]);
  const min=view.min===''?null:Number(view.min),max=view.max===''?null:Number(view.max);
  const filtered=useMemo(()=>{
    const rows:{p:Product;rank:number}[]=[];
    for(const p of products){
      if(view.category!=='All products'&&(p.category||'Other')!==view.category)continue;
      if(view.color&&titled(String(p.color||'').trim().toLowerCase())!==view.color)continue;
      if(view.material&&titled(String(p.material||'').trim().toLowerCase())!==view.material)continue;
      const free=available(p);
      if(view.stock==='in'&&free<=0)continue;if(view.stock==='low'&&!(free>0&&free<LOW))continue;if(view.stock==='out'&&free>0)continue;
      if(view.stock==='noprice'&&p.price)continue;
      if(min!==null&&Number.isFinite(min)&&p.price/100<min)continue;
      if(max!==null&&Number.isFinite(max)&&p.price/100>max)continue;
      if(view.photo&&!p.image_url)continue;
      if(view.bom&&!p.bom)continue;
      const rank=score(p,tokens);if(tokens.length&&rank<0)continue;
      rows.push({p,rank});
    }
    const by=view.sort==='relevance'&&!tokens.length?'name':view.sort;
    const cmp:Record<string,(a:{p:Product;rank:number},b:{p:Product;rank:number})=>number>={
      relevance:(a,b)=>b.rank-a.rank||a.p.name.localeCompare(b.p.name,undefined,{numeric:true}),
      name:(a,b)=>a.p.name.localeCompare(b.p.name,undefined,{numeric:true,sensitivity:'base'}),
      'name-desc':(a,b)=>b.p.name.localeCompare(a.p.name,undefined,{numeric:true,sensitivity:'base'}),
      price:(a,b)=>(a.p.price||Infinity)-(b.p.price||Infinity)||a.p.name.localeCompare(b.p.name),
      'price-desc':(a,b)=>b.p.price-a.p.price||a.p.name.localeCompare(b.p.name),
      'stock-desc':(a,b)=>available(b.p)-available(a.p)||a.p.name.localeCompare(b.p.name),
      stock:(a,b)=>available(a.p)-available(b.p)||a.p.name.localeCompare(b.p.name),
      updated:(a,b)=>String(b.p.synced_at||'').localeCompare(String(a.p.synced_at||''))||a.p.name.localeCompare(b.p.name),
    };
    return rows.sort(cmp[by]||cmp.name).map(r=>r.p);
  },[products,view,tokens,min,max]);

  const size=view.size||Math.max(1,filtered.length),pages=Math.max(1,Math.ceil(filtered.length/size)),current=Math.min(page,pages);
  const shown=filtered.slice((current-1)*size,current*size);
  const active=Boolean(view.search||view.category!=='All products'||view.color||view.material||view.stock!=='all'||view.min||view.max||view.photo||view.bom);
  const clear=()=>setView(v=>({...DEFAULT,sort:v.sort==='relevance'?'relevance':v.sort,size:v.size}));
  const go=(n:number)=>{setPage(Math.min(pages,Math.max(1,n)));top.current?.scrollIntoView({behavior:'smooth',block:'start'})};
  // 1 … 4 5 [6] 7 8 … 20
  const numbers=useMemo(()=>{const list:(number|'…')[]=[];for(let n=1;n<=pages;n++)if(n===1||n===pages||Math.abs(n-current)<=2)list.push(n);else if(list[list.length-1]!=='…')list.push('…');return list},[pages,current]);

  return <div className="catalogue-page">
    <PageHead eyebrow="THE RIGHT PRODUCT STARTS HERE" title="Your catalogue, connected." description="Specifications, pricing, and stock. One trusted source for every quotation." actions={<>{products.length>0&&<ExportMenu products={filtered} workspace={data.workspace?.name||''} filtered={filtered.length!==products.length}/>}{canApprove(data.user.role)&&<>{products.length>0&&<Button onClick={()=>setModal({kind:'set-prices'})}><Tag size={16}/>{missingPrices?'Set prices ('+missingPrices+' missing)':'Edit prices'}</Button>}<Button onClick={()=>setModal({kind:'catalogue-import'})}><Upload size={16}/>Import catalogue</Button><Button variant="primary" onClick={()=>setModal({kind:'new-product'})}><Plus size={16}/>Add product</Button></>}</>}/>
    {products.length>0&&<>
    <div className="catalogue-toolbar" ref={top}>
      <div className="pills" role="tablist" aria-label="Categories">
        <button role="tab" aria-selected={view.category==='All products'} className={view.category==='All products'?'active':''} onClick={()=>set('category','All products')}>All products<span>{products.length}</span></button>
        {categories.map(([name,count])=><button role="tab" aria-selected={view.category===name} key={name} className={view.category===name?'active':''} onClick={()=>set('category',name)}>{name}<span>{count}</span></button>)}
      </div>
      <SearchInput value={view.search} onChange={v=>set('search',v)} placeholder="Search name, SKU, colour, material…"/>
    </div>
    <div className="catalogue-filters" role="group" aria-label="Filters and sorting">
      <label>Colour<Select aria-label="Colour filter" value={view.color} onChange={e=>set('color',e.target.value)}><option value="">Any colour</option>{colors.map(([name,count])=><option key={name} value={name}>{name} ({count})</option>)}</Select></label>
      <label>Material<Select aria-label="Material filter" value={view.material} onChange={e=>set('material',e.target.value)}><option value="">Any material</option>{materials.map(([name,count])=><option key={name} value={name}>{name} ({count})</option>)}</Select></label>
      <label>Stock<Select aria-label="Stock filter" value={view.stock} onChange={e=>set('stock',e.target.value)}><option value="all">All stock levels</option><option value="in">In stock</option><option value="low">Low stock (under {LOW})</option><option value="out">Out of stock</option><option value="noprice">No price yet</option></Select></label>
      <div className="catalogue-price"><span>Price ({currency(0).replace(/[\d.,\s]/g,'')||'AED'})</span><input type="number" min="0" inputMode="numeric" placeholder="From" aria-label="Lowest price" value={view.min} onChange={e=>set('min',e.target.value)}/><i>–</i><input type="number" min="0" inputMode="numeric" placeholder="To" aria-label="Highest price" value={view.max} onChange={e=>set('max',e.target.value)}/></div>
      <label className="catalogue-check"><input type="checkbox" checked={view.photo} onChange={e=>set('photo',e.target.checked)}/>With photo</label>
      <label className="catalogue-check"><input type="checkbox" checked={view.bom} onChange={e=>set('bom',e.target.checked)}/>Built from parts</label>
      <label className="catalogue-sort">Sort by<Select aria-label="Sort order" value={view.sort} onChange={e=>set('sort',e.target.value)}>{SORTS.filter(([key])=>key!=='relevance'||tokens.length>0||view.sort==='relevance').map(([key,label])=><option key={key} value={key}>{key==='relevance'&&!tokens.length?'Name A–Z':label}</option>)}</Select></label>
    </div>
    <div className="catalogue-summary" aria-live="polite"><span>{filtered.length===products.length?`${number(products.length)} products`:`${number(filtered.length)} of ${number(products.length)} products`}{shown.length&&filtered.length>shown.length?` · showing ${(current-1)*size+1}–${(current-1)*size+shown.length}`:''}</span>{active&&<button type="button" className="text-button" onClick={clear}><X size={13}/>Clear filters</button>}</div>
    </>}
    {shown.length?<div className="product-grid-wrap"><div className="product-grid">{shown.map(p=><button className="product-card" key={p.id} onClick={()=>setModal({kind:'product',data:p})}><div className="product-image"><ProductPhoto image={p.image_url} name={p.name} pending={p.image_stale} large/>{p.bom&&<span className="bom-label"><Boxes size={12}/>BOM available</span>}</div><div className="product-content"><span className="small-label">{p.sku}</span><h3>{p.name}</h3><p>{[p.color,p.material].filter(Boolean).join(' · ')||'\u00a0'}</p><div className="product-bottom"><strong>{p.price?currency(p.price):'No price'}</strong><span className={'stock-caption '+(available(p)<LOW?'low':'')}><span className="status-dot"/>{number(available(p))} available</span></div></div></button>)}</div></div>
      :products.length?<Empty title="No products match" description="Try fewer words, or clear the filters." action={active?<Button onClick={clear}>Clear filters</Button>:undefined}/>
      :<Empty title="Your catalogue starts here" description="Add products or import the client’s approved catalogue CSV to begin matching requirements."/>}
    {filtered.length>0&&<nav className="catalogue-pages" aria-label="Catalogue pages">
      <label>Per page<Select value={String(view.size)} onChange={e=>set('size',Number(e.target.value))}>{SIZES.map(n=><option key={n} value={n}>{n?n:'All'}</option>)}</Select></label>
      {pages>1&&<div className="catalogue-page-buttons"><button type="button" aria-label="Previous page" disabled={current===1} onClick={()=>go(current-1)}><ChevronLeft size={16}/></button>{numbers.map((n,i)=>n==='…'?<span key={'gap'+i} aria-hidden>…</span>:<button type="button" key={n} aria-label={'Page '+n} aria-current={n===current?'page':undefined} className={n===current?'active':''} onClick={()=>go(n)}>{n}</button>)}<button type="button" aria-label="Next page" disabled={current===pages} onClick={()=>go(current+1)}><ChevronRight size={16}/></button></div>}
    </nav>}
    <div className="info-inline"><RefreshCw size={14}/>Catalogue is managed here, manually or from CSV. Focus ERP is not connected yet.</div>
  </div>;
}
