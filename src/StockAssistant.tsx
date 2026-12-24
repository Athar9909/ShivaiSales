import React,{useEffect,useMemo,useRef,useState} from 'react';
import {ArrowUp,Boxes,ChevronRight,PackageCheck,RotateCcw,ShieldCheck,Sparkles,Wrench} from 'lucide-react';
import {api,number} from './api';
import {Avatar,PageHead,useApp} from './components';
import Furniture from './Furniture';
import {AvailabilityPanel} from './Pages';

type Item={id:string;name:string;sku:string;category:string;color:string;kind:string;free:number;held:number;on_hand:number;buildable:number;lead_days:number};
type Answer={mode?:'product'|'group'|'none';answer:string;items?:Item[];totals?:{models:number;free:number;held:number;buildable:number;on_hand:number};product?:any;availability?:any;follow_ups?:string[];categories?:{name:string;count:number}[];suggestions?:{id:string;name:string;sku:string}[];clarification?:boolean};
type Turn={id:number;question?:string;answer?:Answer;error?:string};

const KEY='shivai-stock-chat';
const SHOWN=8;

/** Questions that fit this catalogue: its biggest categories and a colour it has. */
function starters(products:any[]){
  const counts=new Map<string,number>();for(const p of products){const c=String(p.category||'').trim();if(c)counts.set(c,(counts.get(c)||0)+1)}
  const top=[...counts].sort((a,b)=>b[1]-a[1]).map(([c])=>c.toLowerCase());
  const color=products.find(p=>p.color)?.color?.toLowerCase();const first=top[0],second=top[1];
  const list=[first&&`How many ${color?color+' ':''}${first} are free to sell?`,second&&`Which ${second} are on hold?`,products[0]&&`Availability of ${products[0].sku}`,first&&`Only ${first} in stock`].filter(Boolean) as string[];
  return list.length?list:['How many chairs are free to sell?','Check stock for a product SKU'];
}

/** Ask about stock in plain words. Answers come from the stock and holds, never from memory. */
export default function StockAssistant(){
  const {data,toast}=useApp();
  const [turns,setTurns]=useState<Turn[]>(()=>{try{return JSON.parse(sessionStorage.getItem(KEY)||'[]')}catch{return []}});
  const [question,setQuestion]=useState(''),[working,setWorking]=useState(false);
  const end=useRef<HTMLDivElement>(null),input=useRef<HTMLInputElement>(null);
  const byId=useMemo(()=>new Map(data.products.map(p=>[p.id,p])),[data.products]);
  useEffect(()=>{try{sessionStorage.setItem(KEY,JSON.stringify(turns.slice(-30)))}catch{};end.current?.scrollIntoView({behavior:'smooth',block:'end'})},[turns,working]);
  async function ask(text:string){
    const q=text.trim();if(!q||working)return;setQuestion('');const id=Date.now();
    setTurns(t=>[...t,{id,question:q}]);setWorking(true);
    try{const answer=await api<Answer>('/stock-chat',{body:q});setTurns(t=>[...t,{id:id+1,answer}])}
    catch(e:any){setTurns(t=>[...t,{id:id+1,error:e.message||'Could not check the stock.'}]);toast(e.message,true)}
    finally{setWorking(false);input.current?.focus()}
  }
  const ideas=starters(data.products);
  return <><PageHead eyebrow="ANSWERED FROM YOUR STOCK, NOT FROM MEMORY" title="Stock assistant" description="Ask in your own words: a product, a kind (black chairs, desks) or a SKU. You see free, held and buildable units with every product."/>
  <section className="stock-assistant card">
    <div className="stock-assistant-head"><span className="sa-orb"><Sparkles size={18}/></span><div><strong>ShivAi stock assistant</strong><small>Reads live stock and holds · changes nothing</small></div>{turns.length>0&&<button type="button" className="text-button" onClick={()=>setTurns([])}><RotateCcw size={13}/>New chat</button>}</div>
    <div className="stock-assistant-body" aria-live="polite">
      {!turns.length&&<div className="sa-welcome"><span className="sa-orb large"><Sparkles size={26}/></span><h2>What do you want to know about your stock?</h2><p>I add up every matching product and show what is free to sell, what is on hold for quotations and what can be built.</p>
        <div className="sa-starters">{ideas.map(q=><button type="button" key={q} onClick={()=>ask(q)}><Boxes size={16}/><span>{q}</span><ChevronRight size={15}/></button>)}</div></div>}
      {turns.map(t=>t.question?<div className="sa-question" key={t.id}><span>{t.question}</span><Avatar name={data.user.name} size="small"/></div>
        :<div className="sa-answer" key={t.id}><span className="sa-orb"><Sparkles size={15}/></span><div className="sa-answer-body">
          {t.error?<p className="sa-error">{t.error}</p>:<AnswerView a={t.answer!} byId={byId} ask={ask}/>}
        </div></div>)}
      {working&&<div className="sa-answer"><span className="sa-orb"><Sparkles size={15}/></span><div className="sa-typing" role="status" aria-label="Checking the stock"><i/><i/><i/><span>Checking stock and holds…</span></div></div>}
      <div ref={end}/>
    </div>
    <form className="sa-input" onSubmit={e=>{e.preventDefault();ask(question)}}>
      <input ref={input} dir="auto" aria-label="Ask about stock" value={question} onChange={e=>setQuestion(e.target.value)} placeholder="Ask about stock, e.g. “How many black chairs are free?”"/>
      <button type="submit" className="sa-send" disabled={!question.trim()||working} aria-label="Ask"><ArrowUp size={18}/></button>
    </form>
  </section></>;
}

function AnswerView({a,byId,ask}:{a:Answer;byId:Map<string,any>;ask:(q:string)=>void}){
  const [all,setAll]=useState(false);
  const items=a.items||[],shown=all?items:items.slice(0,SHOWN);
  const t=a.totals;
  return <>
    <p className="sa-text">{a.answer}</p>
    {a.mode==='product'&&a.product&&<>
      <div className="sa-product-card"><span className="product-thumb large"><Furniture kind={a.product.kind} color={a.product.color} image={byId.get(a.product.id)?.image_url}/></span><div><strong>{a.product.name}</strong><small>{[a.product.sku,a.product.category,a.product.color].filter(Boolean).join(' · ')}</small>{items[0]&&<StockNumbers i={items[0]}/>}</div></div>
      {a.availability&&<AvailabilityPanel stock={a.availability}/>}</>}
    {a.mode==='group'&&t&&<>
      <div className="sa-totals"><span className="free"><PackageCheck size={15}/><b>{number(t.free)}</b>free to sell</span><span className="held"><ShieldCheck size={15}/><b>{number(t.held)}</b>on hold</span>{t.buildable>0&&<span><Wrench size={15}/><b>{number(t.buildable)}</b>can be built</span>}<span><Boxes size={15}/><b>{number(t.models)}</b>model{t.models===1?'':'s'}</span></div>
      <ul className="sa-items">{shown.map(i=><li key={i.id}><button type="button" onClick={()=>ask(`Availability of ${i.sku}`)} title="See this product's full stock"><span className="product-thumb"><Furniture kind={i.kind} color={i.color} image={byId.get(i.id)?.image_url}/></span><span className="sa-item-name"><strong>{i.name}</strong><small>{[i.sku!==i.name?i.sku:'',i.category,i.color].filter(Boolean).join(' · ')}</small></span><StockNumbers i={i}/><ChevronRight size={15} className="sa-item-go"/></button></li>)}</ul>
      {items.length>SHOWN&&<button type="button" className="text-button sa-more" onClick={()=>setAll(!all)}>{all?'Show fewer':`Show all ${items.length} products`}</button>}</>}
    {a.mode===undefined&&a.clarification&&a.suggestions&&<div className="sa-chips">{a.suggestions.map(s=><button type="button" key={s.id} onClick={()=>ask('Availability of '+s.sku)}>{s.name}</button>)}</div>}
    {!!a.follow_ups?.length&&<div className="sa-chips">{a.follow_ups.map(q=><button type="button" key={q} onClick={()=>ask(q)}><Sparkles size={12}/>{q}</button>)}</div>}
  </>;
}

function StockNumbers({i}:{i:Item}){
  return <span className="sa-numbers"><span className={'sa-free'+(i.free?'':' none')}>{number(i.free)} free</span>{i.held>0&&<span className="sa-held">{number(i.held)} on hold</span>}{i.buildable>0&&<span>{number(i.buildable)} to build</span>}</span>;
}
