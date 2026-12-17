import React,{useState} from 'react';
import {Check,Info} from 'lucide-react';
import {currency,number} from './api';
import {Button,Modal,useApp} from './components';
import Furniture from './Furniture';

function CandidatePicture({kind,color,image}:{kind?:string;color?:string;image?:string|null}){
  const [failed,setFailed]=useState(false);
  const photo=image&&!failed;
  return <div className="similar-product-image">{photo?<img className="furniture furniture-photo" src={image} alt={`${color||''} ${kind||'product'}`} onError={()=>setFailed(true)}/>:<><Furniture kind={kind} color={color}/><small>No catalogue photo</small></>}</div>;
}

export default function SimilarProductsDialog({rfqId,line,canSelect,close}:{rfqId:string;line:any;canSelect:boolean;close:()=>void}){
  const {data,setModal}=useApp();
  const [selected,setSelected]=useState<string|null>(null);
  const candidates=(Array.isArray(line.candidates)?line.candidates:[]).filter((p:any)=>p.id&&p.id!==line.product_id);
  return <Modal title="Other similar products" description="Compare catalogue suggestions with the customer's request before choosing." onClose={close} large>
    <div className="modal-body similar-products-body">
      <div className="similar-request"><span>Customer requested</span><strong>{line.description}</strong></div>
      <p className="similar-score-note"><Info size={15}/>These are catalogue text-match estimates, not ShivAi Vision scores. Product fit and stock need review.</p>
      {candidates.length?<div className="similar-products-list">{candidates.map((candidate:any)=>{
        const product=data.products.find(p=>p.id===candidate.id),availability=candidate.availability?.available;
        const differences=Array.isArray(candidate.differences)?candidate.differences.filter((x:unknown)=>typeof x==='string'&&x.trim()):[];
        return <div key={candidate.id} className={'similar-product '+(selected===candidate.id?'selected':'')}>
          <CandidatePicture kind={candidate.kind||product?.kind} color={candidate.color||product?.color} image={product?.image_url}/>
          <div className="similar-product-details"><div className="similar-product-heading"><div><strong>{candidate.name}</strong><span>{candidate.sku}</span></div>{typeof candidate.score==='number'&&<span className="similar-score">{candidate.score}% text estimate</span>}</div>
            <p>{[candidate.color,candidate.material,candidate.finish].filter(Boolean).join(' · ')||'Catalogue specifications not recorded'}</p>
            {differences.length>0?<ul>{differences.map((difference:string,i:number)=><li key={i}>{difference}</li>)}</ul>:<small>No differences recorded by this text matcher. Verify specifications and images.</small>}
            <div className="similar-product-meta"><span>{typeof candidate.price==='number'?`${currency(candidate.price)} per unit`:'Price not recorded'}</span><span>{typeof availability==='number'?`${number(availability)} available`:'Availability not recorded'}</span></div>
          </div>{canSelect&&<Button type="button" variant={selected===candidate.id?'primary':'secondary'} aria-pressed={selected===candidate.id} onClick={()=>setSelected(candidate.id)}>{selected===candidate.id?<><Check size={14}/>Selected</>:'Select'}</Button>}
        </div>})}</div>:<div className="notice">No other catalogue suggestions were returned for this item. Use Match manually or Change product to browse the full catalogue.</div>}
      {!canSelect&&<p className="similar-score-note">This quotation cannot be changed here. Request changes or create a revision first.</p>}
    </div><div className="modal-footer"><Button onClick={close}>Close</Button>{canSelect&&<Button variant="primary" disabled={!selected} onClick={()=>setModal({kind:'line',data:{rfq_id:rfqId,line:{...line,product_id:selected,price_override:null,review:'pending'}}})}>Review selected product</Button>}</div>
  </Modal>;
}
