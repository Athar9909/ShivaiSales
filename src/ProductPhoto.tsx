import {useEffect,useRef,useState} from 'react';
import {ImageOff,Loader2} from 'lucide-react';

/** The catalogue picture of a product: a loader while the photo comes in, the photo when it is ready,
 * and a plain "No image available" tile when the product has no photo or the photo cannot be loaded. */
export default function ProductPhoto({image,name,large=false}:{image?:string|null;name?:string;large?:boolean}){
  const [state,setState]=useState<'loading'|'ready'|'missing'>(image?'loading':'missing');
  const img=useRef<HTMLImageElement>(null);
  useEffect(()=>{
    setState(image?'loading':'missing');
    // A photo already in the browser's cache can finish before the page listens for it.
    const el=img.current;if(image&&el&&el.complete&&el.naturalWidth>0)setState('ready');
  },[image]);
  if(!image||state==='missing')return <div className={'photo-missing'+(large?' large':'')} role="img" aria-label="No image available"><ImageOff size={large?34:24} strokeWidth={1.5}/><span>No image available</span></div>;
  return <div className={'photo-frame '+state+(large?' large':'')}>
    {state==='loading'&&<span className="photo-loading" role="status" aria-label="Loading image"><Loader2 className="spin" size={22}/></span>}
    <img ref={img} src={image} alt={name||'Product photo'} loading="lazy" onLoad={()=>setState('ready')} onError={()=>setState('missing')}/>
  </div>;
}
