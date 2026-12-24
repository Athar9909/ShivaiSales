import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';

export type SlideCard={key:string;node:React.ReactNode;/** This employee is doing RFQ work right now. */hot:boolean};

/** How many cards fit side by side, and how many a page holds. Narrow screens stack the cards
 * (2 or 1 per row) so a page still shows four. */
function layoutFor(width:number){
  if(width>=1500)return {cols:5,perPage:5};
  if(width>=1040)return {cols:4,perPage:4};
  if(width>=760)return {cols:3,perPage:3};
  if(width>=520)return {cols:2,perPage:4};
  return {cols:1,perPage:4};
}

/** Wait this long after the last working card on another page finishes before going back to page 1. */
export const RESET_MS=5000;
/** With working cards on several pages, show each page this long. */
export const ROTATE_MS=7000;
/** After the person moves the slider, leave it alone this long. */
const MANUAL_MS=20000;

/** The AI employee cards in pages. When someone on another page starts working, the slider moves
 * there by itself so the person sees the work happen; when it is done it goes back to page 1. */
export default function AgentSlider({cards}:{cards:SlideCard[]}){
  const box=useRef<HTMLDivElement>(null);
  const [layout,setLayout]=useState({cols:4,perPage:4});
  const [page,setPage]=useState(0);
  const [tick,setTick]=useState(0);
  const track=useRef<HTMLDivElement>(null),[height,setHeight]=useState<number|null>(null);
  const quietUntil=useRef(0),hovering=useRef(false),touchX=useRef<number|null>(null);
  useLayoutEffect(()=>{const el=box.current;if(!el)return;const apply=()=>setLayout(old=>{const next=layoutFor(el.clientWidth);return old.cols===next.cols&&old.perPage===next.perPage?old:next});apply();
    if(typeof ResizeObserver==='undefined')return;const ro=new ResizeObserver(apply);ro.observe(el);return()=>ro.disconnect()},[]);
  const pages:SlideCard[][]=[];for(let i=0;i<cards.length;i+=layout.perPage)pages.push(cards.slice(i,i+layout.perPage));
  const last=Math.max(0,pages.length-1),current=Math.min(page,last);
  const hot=pages.map((p,i)=>p.some(c=>c.hot)?i:-1).filter(i=>i>=0),hotKey=hot.join(',');

  useEffect(()=>{if(page>last)setPage(last)},[last]);
  // The slider is as tall as the page on show, so a short last page leaves no empty space.
  useLayoutEffect(()=>{const el=track.current?.children[current] as HTMLElement|undefined;if(!el)return;const apply=()=>setHeight(el.offsetHeight);apply();
    if(typeof ResizeObserver==='undefined')return;const ro=new ResizeObserver(apply);ro.observe(el);return()=>ro.disconnect()},[current,layout.perPage,cards.length]);
  // Follow the work: go to a page where someone is working, take turns when several pages are
  // busy, and come back to page 1 once nobody on another page is working.
  useEffect(()=>{
    const elsewhere=hot.filter(i=>i>0);let target:number|null=null,delay=0;
    if(elsewhere.length){if(!hot.includes(current)){target=elsewhere[0];delay=600}else if(hot.length>1){target=hot[(hot.indexOf(current)+1)%hot.length];delay=ROTATE_MS}}
    else if(current!==0){target=0;delay=RESET_MS}
    if(target===null)return;
    const t=setTimeout(()=>{if(hovering.current){quietUntil.current=Date.now()+3000;setTick(n=>n+1);return}setPage(target!)},Math.max(delay,quietUntil.current-Date.now()));
    return()=>clearTimeout(t);
  },[hotKey,current,tick]);

  const go=(to:number)=>{quietUntil.current=Date.now()+MANUAL_MS;setTick(n=>n+1);setPage(Math.max(0,Math.min(last,to)))};
  const from=current*layout.perPage+1,to=Math.min(cards.length,from+layout.perPage-1);
  return <div className="agent-slider" ref={box} role="region" aria-roledescription="carousel" aria-label="AI employees"
    onMouseEnter={()=>{hovering.current=true}} onMouseLeave={()=>{hovering.current=false}}
    onTouchStart={e=>{touchX.current=e.touches[0].clientX}} onTouchEnd={e=>{const start=touchX.current;touchX.current=null;if(start===null)return;const dx=e.changedTouches[0].clientX-start;if(Math.abs(dx)>50)go(current+(dx<0?1:-1))}}>
    <div className="agent-slider-viewport"><div className="agent-slider-track" ref={track} style={{height:height??undefined,transform:`translateX(calc(${-current} * (100% + 20px)))`}}>
      {pages.map((p,i)=><div key={i} className="agent-slider-page" style={{gridTemplateColumns:`repeat(${layout.cols},minmax(0,1fr))`}} aria-hidden={i!==current} {...(i!==current?{inert:''}:{})}>{p.map(c=><React.Fragment key={c.key}>{c.node}</React.Fragment>)}</div>)}
    </div></div>
    {pages.length>1&&<div className="agent-slider-nav">
      <span className="agent-slider-count" aria-live="polite">{from}–{to} of {cards.length}</span>
      <div className="agent-slider-dots">{pages.map((_,i)=><button key={i} type="button" className={(i===current?'active ':'')+(hot.includes(i)?'hot':'')} aria-label={`Show page ${i+1}${hot.includes(i)?', someone is working here':''}`} aria-current={i===current} onClick={()=>go(i)}/>)}</div>
      <div className="agent-slider-arrows"><button type="button" className="icon-btn" aria-label="Previous employees" disabled={current===0} onClick={()=>go(current-1)}><ChevronLeft size={16}/></button><button type="button" className="icon-btn" aria-label="Next employees" disabled={current===last} onClick={()=>go(current+1)}><ChevronRight size={16}/></button></div>
    </div>}
  </div>;
}
