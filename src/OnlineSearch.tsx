import React,{useEffect,useRef,useState} from 'react';
import {ExternalLink,Globe,RefreshCw,Search,ShoppingBag,X} from 'lucide-react';
import {api,currency,currencyCode} from './api';
import {lineUpdate} from './lineUpdate';
import {Button,useApp} from './components';

type Result={title:string;url:string;seller:string;image_url:string|null;price:number|null;currency:string|null};
type SearchState={status:'none'|'searching'|'done'|'failed';results:Result[];error?:string;started_at?:string};

const POLL_MS=3000, GIVE_UP_MS=150000;
const toMinor=(value:string)=>{const n=Number(value.replace(/,/g,''));return Number.isFinite(n)&&n>0?Math.round(n*100):null};
const foundPrice=(r:Result)=>r.price===null?'No price on the page':r.currency&&r.currency!==currencyCode()?`${r.currency} ${(r.price/100).toLocaleString('en-US',{maximumFractionDigits:2})}`:currency(r.price);
/** The shop's own page, never a search engine: links open the product page itself. */
const shop=(url:string)=>{try{return new URL(url).hostname.replace(/^www\./,'')}catch{return url}};

/** A product found online and chosen for this item: highlighted, so everyone knows it must be bought in. */
export function OnlineChoice({rfqId,line,editable}:{rfqId:string;line:any;editable:boolean}){
  const {action,busy}=useApp();
  const online=line.online;
  const [price,setPrice]=useState('');
  return <div className="online-choice" data-testid="online-choice">
    <div className="online-choice-head"><span className="online-tag"><Globe size={13}/>Sourced online</span><small>Not in your catalogue. Buy it from the shop once the customer orders. The customer does not see this label.</small></div>
    <div className="online-result chosen">
      <span className="online-photo">{online.image_url?<img src={online.image_url} alt={online.title} loading="lazy" referrerPolicy="no-referrer" onError={e=>{(e.currentTarget as HTMLImageElement).style.display='none'}}/>:<ShoppingBag size={22}/>}</span>
      <span className="online-text"><strong>{online.title}</strong><small>{online.seller||shop(online.url)}</small>
        <span className="online-price">{online.price===null?<em>Price needed before the quotation</em>:<>{currency(online.price)} per unit</>}{online.found_currency&&online.found_currency!==currencyCode()&&online.found_price!==null&&<small> · shop price {online.found_currency} {(online.found_price/100).toLocaleString('en-US')}</small>}</span>
      </span>
      <span className="online-actions"><a className="btn btn-ghost" href={online.url} target="_blank" rel="noopener noreferrer">Shop page <ExternalLink size={13}/></a>{editable&&<Button variant="ghost" disabled={busy} onClick={()=>lineUpdate(line.id,'Removing product…',()=>action('/rfqs/'+rfqId+'/lines/'+line.id+'/online',undefined,'DELETE','Online product removed from this item.'))}><X size={14}/>Remove</Button>}</span>
    </div>
    {editable&&<form className="online-price-form" onSubmit={e=>{e.preventDefault();const minor=toMinor(price);if(minor!==null)lineUpdate(line.id,'Saving price…',()=>action('/rfqs/'+rfqId+'/lines/'+line.id+'/online-choice',{price:minor},'POST','Price saved.')).then(ok=>ok&&setPrice(''))}}>
      <label htmlFor={'online-price-'+line.id}>{online.price===null?'Your selling price per unit':'Change selling price per unit'} ({currencyCode()})</label>
      <input id={'online-price-'+line.id} inputMode="decimal" placeholder={online.price===null?'e.g. 750':(online.price/100).toString()} value={price} onChange={e=>setPrice(e.target.value)}/>
      <Button type="submit" variant={online.price===null?'primary':'secondary'} disabled={busy||toMinor(price)===null}>Save price</Button>
    </form>}
  </div>;
}

/** Finds the item in online shops without leaving ShivAi: up to three real product pages, checked by the server. */
export default function OnlineSearch({rfqId,line,editable}:{rfqId:string;line:any;editable:boolean}){
  const {action,busy}=useApp();
  const [search,setSearch]=useState<SearchState>(()=>line.online_search||{status:'none',results:[]});
  const [prices,setPrices]=useState<Record<number,string>>({});
  const [starting,setStarting]=useState(false);
  const [error,setError]=useState('');
  const [adding,setAdding]=useState<number|null>(null);
  const timer=useRef<number|null>(null), since=useRef(0);
  const base='/rfqs/'+rfqId+'/lines/'+line.id;

  useEffect(()=>()=>{if(timer.current)window.clearTimeout(timer.current)},[]);
  useEffect(()=>{if(search.status==='searching')poll()},[]);// eslint-disable-line react-hooks/exhaustive-deps

  function poll(){
    if(!since.current)since.current=Date.now();
    timer.current=window.setTimeout(async()=>{
      try{
        const next=await api<SearchState>(base+'/online-search');
        if(next.status==='searching'&&Date.now()-since.current<GIVE_UP_MS){setSearch(next);poll();return}
        since.current=0;
        setSearch(next.status==='searching'?{...next,status:'failed',error:'The online search is taking too long. Try again.'}:next);
      }catch(e:any){since.current=0;setSearch(s=>({...s,status:'failed',error:e.message}))}
    },POLL_MS);
  }
  async function start(){
    setStarting(true);setError('');
    try{const next=await api<SearchState>(base+'/online-search',{}, 'POST');setSearch(next);since.current=Date.now();poll()}
    catch(e:any){setError(e.message)}
    finally{setStarting(false)}
  }
  async function choose(index:number,r:Result){
    const needsPrice=r.price===null||(!!r.currency&&r.currency!==currencyCode());
    const typed=toMinor(prices[index]||'');
    setAdding(index);
    try{await lineUpdate(line.id,'Adding product…',()=>action(base+'/online-choice',typed!==null?{index,price:typed}:{index},'POST',needsPrice&&typed===null?'Product added. Enter your selling price before the quotation.':'Product added to this item as sourced online.'))}
    finally{setAdding(null)}
  }

  const searching=search.status==='searching'||starting;
  return <div className="online-search" data-testid="online-search">
    <div className="online-search-head">
      <span className="online-search-icon"><Globe size={17}/></span>
      <div><strong>Not in your catalogue? Find it online</strong><small>ShivAi searches online shops and shows up to 3 product pages it has opened and checked.</small></div>
      {editable&&<Button variant={search.status==='done'?'ghost':'secondary'} busy={searching} disabled={searching} onClick={start}>{search.status==='done'||search.status==='failed'?<><RefreshCw size={14}/>Search again</>:<><Search size={14}/>Search online</>}</Button>}
    </div>
    {searching&&<div className="online-searching" role="status"><span className="online-spinner"/>Searching online shops and checking each page… this takes about 20 seconds.</div>}
    {error&&<div className="online-error" role="alert">{error}</div>}
    {search.status==='failed'&&!searching&&<div className="online-error" role="alert">{search.error||'The online search did not finish. Try again.'}</div>}
    {adding!==null&&<div className="online-searching adding-product" role="status"><span className="online-spinner"/>Adding product… ShivAi is putting it on this item and updating the price. This takes a few seconds.</div>}
    {search.status==='done'&&!searching&&(search.results.length?<div className="online-results" aria-busy={adding!==null}>
      {search.results.map((r,i)=>{const needsPrice=r.price===null||(!!r.currency&&r.currency!==currencyCode());return <div className="online-result" key={r.url}>
        <span className="online-photo">{r.image_url?<img src={r.image_url} alt={r.title} loading="lazy" referrerPolicy="no-referrer" onError={e=>{(e.currentTarget as HTMLImageElement).style.display='none'}}/>:<ShoppingBag size={22}/>}</span>
        <span className="online-text"><strong>{r.title}</strong><small>{r.seller||shop(r.url)}</small><span className="online-price">{foundPrice(r)}</span></span>
        <span className="online-actions">
          <a className="btn btn-ghost" href={r.url} target="_blank" rel="noopener noreferrer">Shop page <ExternalLink size={13}/></a>
          {editable&&needsPrice&&<input aria-label={'Your selling price per unit for '+r.title+' ('+currencyCode()+')'} className="online-price-input" inputMode="decimal" placeholder={'Price '+currencyCode()} value={prices[i]||''} onChange={e=>setPrices(p=>({...p,[i]:e.target.value}))}/>}
          {editable&&<Button variant="primary" busy={adding===i} disabled={busy||adding!==null} onClick={()=>choose(i,r)}>{adding===i?'Adding product…':'Use this product'}</Button>}
        </span>
      </div>})}
    </div>:<div className="online-empty">No product pages were found for this item. Change its description and search again, or mark it as not available.</div>)}
  </div>;
}
