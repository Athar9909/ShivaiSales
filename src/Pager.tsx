import React,{useEffect,useState} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';

/** Lists show this many rows a page. */
export const PAGE_SIZE=12;

/** One page of a list. Goes back to page 1 when anything in `reset` changes (a filter, a search). */
export function usePaged<T>(items:T[],reset:unknown[]=[],size=PAGE_SIZE){
  const [page,setPage]=useState(1);
  useEffect(()=>setPage(1),reset);// eslint-disable-line react-hooks/exhaustive-deps
  const pages=Math.max(1,Math.ceil(items.length/size)),current=Math.min(page,pages);
  return {page:current,pages,setPage,rows:items.slice((current-1)*size,current*size),from:items.length?(current-1)*size+1:0,to:Math.min(items.length,current*size),total:items.length};
}
export type Paged<T>=ReturnType<typeof usePaged<T>>;

/** 1 … 4 5 6 … 12 */
function numbers(page:number,pages:number):(number|'gap')[]{
  const wanted=new Set([1,pages,page-1,page,page+1].filter(n=>n>=1&&n<=pages));const list=[...wanted].sort((a,b)=>a-b),out:(number|'gap')[]=[];
  list.forEach((n,i)=>{if(i&&n-list[i-1]>1)out.push('gap');out.push(n)});return out;
}

/** "Showing 13–24 of 57" and the page buttons. `noun` names the rows: "enquiries", "emails". */
export function Pager({paged,noun,onPage,extra}:{paged:{page:number;pages:number;setPage:(n:number)=>void;from:number;to:number;total:number};noun:string;onPage?:()=>void;extra?:React.ReactNode}){
  const go=(n:number)=>{paged.setPage(n);onPage?.()};
  return <div className="table-footer pager"><span>{paged.total?`Showing ${paged.from}–${paged.to} of ${paged.total} ${noun}`:`No ${noun}`}</span>{extra}
    {paged.pages>1&&<nav className="pager-buttons" aria-label={`Pages of ${noun}`}>
      <button type="button" className="pager-step" disabled={paged.page===1} onClick={()=>go(paged.page-1)} aria-label="Previous page"><ChevronLeft size={15}/>Previous</button>
      {numbers(paged.page,paged.pages).map((n,i)=>n==='gap'?<span key={'g'+i} className="pager-gap">…</span>:<button type="button" key={n} className={n===paged.page?'active':''} aria-current={n===paged.page?'page':undefined} aria-label={`Page ${n}`} onClick={()=>go(n)}>{n}</button>)}
      <button type="button" className="pager-step" disabled={paged.page===paged.pages} onClick={()=>go(paged.page+1)} aria-label="Next page">Next<ChevronRight size={15}/></button>
    </nav>}</div>;
}
