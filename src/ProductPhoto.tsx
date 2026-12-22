import {useEffect,useRef,useState} from 'react';
import {ImageOff,Loader2} from 'lucide-react';

/** The catalogue picture of a product: a loader while the photo comes in, the photo when it is ready,
 * and a plain "No image available" tile when the product has no photo or the photo cannot be loaded. */
const PENDING_MS=20000;
export default function ProductPhoto({image,name,large=false,pending=false}:{image?:string|null;name?:string;large?:boolean;pending?:boolean}){
  // `pending`: the page opened from a saved copy, so whether this product has a photo is not known until the fresh data arrives.
  const waiting=!image&&pending;
  const [gaveUp,setGaveUp]=useState(false);
  useEffect(()=>{
    setGaveUp(false);
    if(!waiting)return;
    const timer=setTimeout(()=>setGaveUp(true),PENDING_MS);
    return()=>clearTimeout(timer);
  },[waiting]);
  const [state,setState]=useState<'loading'|'ready'|'missing'>(image||waiting?'loading':'missing');
  const img=useRef<HTMLImageElement>(null);
  useEffect(()=>{
    setState(image||waiting?'loading':'missing');
    // A photo already in the browser's cache can finish before the page listens for it.
    const el=img.current;if(image&&el&&el.complete&&el.naturalWidth>0)setState('ready');
  },[image,waiting]);
  if(waiting&&!gaveUp)return <div className={'photo-frame loading'+(large?' large':'')}><span className="photo-loading" role="status" aria-label="Loading image"><Loader2 className="spin" size={22}/></span></div>;
  if(!image||state==='missing')return <div className={'photo-missing'+(large?' large':'')} role="img" aria-label="No image available"><ImageOff size={large?34:24} strokeWidth={1.5}/><span>No image available</span></div>;
  return <div className={'photo-frame '+state+(large?' large':'')}>
    {state==='loading'&&<span className="photo-loading" role="status" aria-label="Loading image"><Loader2 className="spin" size={22}/></span>}
    <img ref={img} src={image} alt={name||'Product photo'} loading="lazy" decoding="async" onLoad={()=>setState('ready')} onError={()=>setState('missing')}/>
  </div>;
}
