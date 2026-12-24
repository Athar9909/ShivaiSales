import React,{useEffect,useState} from 'react';
import {Loader2} from 'lucide-react';
import {fileUrl} from './api';
import {extractPdfReference,suggestedCrop,type ReferenceCrop} from './pdfReferenceImages';
import {extractOfficeReference,selectOfficeReference,type OfficeReferenceIndex} from './officeReferenceImages';

type ReferenceFile={url:string;blob:Blob;local?:boolean};
type PageImages={crops:ReferenceCrop[];width:number;height:number};
export type ReferenceCache={files:Map<string,Promise<ReferenceFile>>;pages:Map<string,Promise<PageImages>>;office:Map<string,Promise<OfficeReferenceIndex>>};

/** The picture ShivAi cut from the customer's document for this item (saved when the RFQ was matched). */
export type CutPicture={url:string;page?:number;n?:number};

/** Always show the customer text; only link a document image when its source is known. */
export default function CustomerReference({attachmentId,fileName,fileHash,page,row,sheet,excerpt,description,emailBody,cache,onResolvedRow,picture}:{attachmentId?:string;fileName?:string;fileHash?:string;page?:number;row?:number;sheet?:string;excerpt?:string;description?:string;emailBody?:string;cache:ReferenceCache;onResolvedRow?:(row:number)=>void;picture?:CutPicture}){
  const [file,setFile]=useState<ReferenceFile|null>(null),[failed,setFailed]=useState(false),[failureDetail,setFailureDetail]=useState(''),[attempt,setAttempt]=useState(0);
  const [pdf,setPdf]=useState<PageImages|null>(null),[office,setOffice]=useState<OfficeReferenceIndex|null>(null),[selected,setSelected]=useState<string|null>(null),[choose,setChoose]=useState(false),[loading,setLoading]=useState(false),[verified,setVerified]=useState(false),[actualRow,setActualRow]=useState<number|undefined>();
  const [imageFailed,setImageFailed]=useState(false),[picked,setPicked]=useState(false),[imageReady,setImageReady]=useState(false),[cutBroken,setCutBroken]=useState(false);
  useEffect(()=>{setPicked(false);setCutBroken(false)},[attachmentId,picture?.url]);
  const pageNumber=Number.isInteger(page)&&Number(page)>0?Number(page):1;
  const fromEmail=!attachmentId&&description&&description.trim().length>2?(emailBody||'').split(/\r?\n/).find(text=>text.toLowerCase().includes(description.trim().toLowerCase())):undefined;
  const customerText=(excerpt||fromEmail||description||'').trim();
  const originalText=Boolean(excerpt||fromEmail);
  useEffect(()=>{
    let active=true;setFile(null);setFailed(false);setFailureDetail('');setPdf(null);setOffice(null);setSelected(null);setChoose(false);setVerified(false);setActualRow(undefined);
    if(!attachmentId)return;
    let request=cache.files.get(attachmentId);
    if(!request){request=(async()=>{const url=await fileUrl(`/attachments/${encodeURIComponent(attachmentId)}`,180000);try{const response=await fetch(url);if(!response.ok)throw new Error('Could not read document');return {url,blob:await response.blob()}}catch(error){URL.revokeObjectURL(url);throw error}})();cache.files.set(attachmentId,request);const pending=request;request.catch(()=>{if(cache.files.get(attachmentId)===pending)cache.files.delete(attachmentId)});}
    request.then(value=>{if(active){setFile(value);setFailed(false)}}).catch(error=>{if(active){setFailed(true);setFailureDetail(error?.message||'Could not open the attachment.')}});
    return()=>{active=false};
  },[attachmentId,cache,attempt]);
  useEffect(()=>{if(!attachmentId)return;const retry=(event:Event)=>{if((event as CustomEvent).detail===attachmentId)setAttempt(value=>value+1)};window.addEventListener('shivai:retry-customer-reference',retry);return()=>window.removeEventListener('shivai:retry-customer-reference',retry)},[attachmentId]);
  useEffect(()=>{
    if(!file||!attachmentId)return;
    let active=true;const mime=file.blob.type.toLowerCase(),name=(fileName||'').toLowerCase();
    const isPdf=mime==='application/pdf'||name.endsWith('.pdf');
    const kind=/\.(xlsx|xlsm)$/i.test(name)||mime.includes('spreadsheetml')?'spreadsheet':/\.docx$/i.test(name)||mime.includes('wordprocessingml')?'document':null;
    if(isPdf){
      setLoading(true);const key=`${attachmentId}:${pageNumber}`;let request=cache.pages.get(key);
      if(!request){request=file.blob.arrayBuffer().then(bytes=>extractPdfReference(bytes,pageNumber));cache.pages.set(key,request);request.catch(()=>cache.pages.delete(key))}
      request.then(value=>{if(!active)return;setPdf(value);const index=suggestedCrop(value.crops.map(c=>c.box),excerpt||'',value.width,value.height);setSelected(index===null?null:value.crops[index].url);setChoose(!picture&&index===null&&value.crops.length>1)}).catch(()=>{if(active)setFailed(true)}).finally(()=>{if(active)setLoading(false)});
    }else if(kind){
      setLoading(true);const key=`${attachmentId}:${kind}`;let request=cache.office.get(key);
      if(!request){request=file.blob.arrayBuffer().then(bytes=>extractOfficeReference(bytes,kind));cache.office.set(key,request);request.catch(()=>cache.office.delete(key))}
      request.then(value=>{if(!active)return;setOffice(value);const choice=selectOfficeReference(value,{sheet,row,excerpt,description});setSelected(choice.selected?.url||null);setVerified(choice.verified);setActualRow(choice.row);if(choice.verified&&choice.sheet&&choice.row)onResolvedRow?.(choice.row);setChoose(choice.related.length>1||(!choice.selected&&choice.related.length>0))}).catch(()=>{if(active)setFailed(true)}).finally(()=>{if(active)setLoading(false)});
    }
    return()=>{active=false};
  },[file,attachmentId,fileName,pageNumber,row,sheet,excerpt,description,cache]);
  const mime=file?.blob.type.toLowerCase()||'',name=(fileName||'').toLowerCase();
  const directImage=mime.startsWith('image/')||/\.(png|jpe?g|gif|webp)$/i.test(name);
  const possibleOffice=office?selectOfficeReference(office,{sheet,row,excerpt,description}).related:[];
  const officeChoices=possibleOffice.length?possibleOffice:office?.images||[];
  // ShivAi's own cut of the item's picture comes first; a picture the person chose replaces it.
  // If ShivAi's cut does not load (an expired link, say), the picture read from the PDF is used instead.
  const fromShivai=Boolean(picture?.url&&!directImage&&!picked&&!cutBroken);
  const photo=directImage?file?.url:fromShivai?picture!.url:selected;
  const cutCaption=[picture?.n?`Picture ${picture.n}`:'Picture',picture?.page?`on page ${picture.page}`:'',`of ${fileName||'the document'}, matched to this item by ShivAi. Please verify.`].filter(Boolean).join(' ');
  useEffect(()=>{setImageFailed(false);setImageReady(false)},[photo]);
  const displayPhoto=photo&&!imageFailed;
  // Still looking: opening the document or reading its pictures. Say "no picture" only once that is done.
  const searching=!displayPhoto&&Boolean(attachmentId)&&!failed&&(loading||!file||(Boolean(picture?.url)&&!cutBroken&&!directImage&&!pdf&&!office));
  async function useLocalFile(candidate:File|undefined){
    if(!candidate||!attachmentId||!fileHash)return;
    try{
      if(candidate.size>40_000_000)throw new Error('The file is too large to preview on this device.');
      if(!globalThis.crypto?.subtle)throw new Error('This browser cannot verify the selected file.');
      const digest=await crypto.subtle.digest('SHA-256',await candidate.arrayBuffer());
      const actual=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
      if(actual.toLowerCase()!==fileHash.toLowerCase())throw new Error('This file does not match the customer attachment. Choose the original file.');
      const url=URL.createObjectURL(candidate),previous=cache.files.get(attachmentId);
      cache.files.set(attachmentId,Promise.resolve({url,blob:candidate,local:true}));
      previous?.then(value=>{if(value.url!==url)URL.revokeObjectURL(value.url)}).catch(()=>{});
      window.dispatchEvent(new CustomEvent('shivai:retry-customer-reference',{detail:attachmentId}));
    }catch(error:any){setFailed(true);setFailureDetail(error?.message||'Could not verify this file.');}
  }
  return <div className="customer-reference">
    <div className="customer-reference-title"><strong>Customer sent</strong>{file&&<a href={file.url+(mime==='application/pdf'?`#page=${pageNumber}`:'')} target="_blank" rel="noreferrer">Open original</a>}</div>
    {displayPhoto&&<><div className={'reference-photo'+(imageReady?' ready':'')}>{!imageReady&&<span className="reference-spinner" role="status"><Loader2 size={20} className="spin"/>Loading the picture…</span>}<img src={photo} alt="Customer's product reference" loading="lazy" decoding="async" onLoad={()=>setImageReady(true)} onError={()=>fromShivai?setCutBroken(true):setImageFailed(true)}/></div>{imageReady&&<small>{directImage?'Customer image':fromShivai?cutCaption:pdf?`Image from PDF page ${pageNumber}. Please verify.`:`Image from ${sheet||'the document'}${actualRow?`, row ${actualRow}`:''}. ${verified?'Please verify.':'Selected for review.'}`}</small>}</>}
    {searching&&<div className="reference-photo searching"><span className="reference-spinner" role="status"><Loader2 size={20} className="spin"/>Looking for the customer's picture…</span></div>}
    {!displayPhoto&&!searching&&attachmentId&&<small>{imageFailed?'The picture could not be loaded. Choose one from the document below, or open the original.':failed?(failureDetail||'The document image could not be checked.'):office?'No image was confidently linked to this item.':pdf?'No image was identified on this PDF page.':file&&!directImage?'Image preview is not available for this file type.':'Opening source document... Large files can take a minute.'}</small>}
    {failed&&<button type="button" className="reference-select-button" onClick={()=>window.dispatchEvent(new CustomEvent('shivai:retry-customer-reference',{detail:attachmentId}))}>Retry preview</button>}
    {attachmentId&&fileHash&&(!file||failed)&&!displayPhoto&&<label className="reference-local-file">Use original file from device<input type="file" onChange={event=>{const candidate=event.currentTarget.files?.[0];event.currentTarget.value='';void useLocalFile(candidate)}}/><small>Preview only; the file stays on this device and is checked against the attachment.</small></label>}
    {file?.local&&<small>Original file verified on this device.</small>}
    {pdf&&pdf.crops.length>1&&<><button type="button" className="reference-select-button" onClick={()=>setChoose(!choose)}>{choose?'Hide choices':displayPhoto?'Choose a different picture':'Choose a PDF image'}</button>{choose&&<div className="reference-choices">{pdf.crops.map((crop,i)=><button type="button" key={i} aria-label={`Select customer image ${i+1}`} aria-pressed={!fromShivai&&selected===crop.url} onClick={()=>{setSelected(crop.url);setPicked(true);setChoose(false)}}><img src={crop.url} alt="" loading="lazy"/></button>)}</div>}</>}
    {office&&office.images.length>0&&<><button type="button" className="reference-select-button" onClick={()=>setChoose(!choose)}>{choose?'Hide pictures':possibleOffice.length?'Choose a picture from this row':'Browse pictures in document'}</button>{choose&&<div className="reference-choices">{officeChoices.slice(0,60).map((image,i)=><button type="button" key={image.url} aria-label={`Select document image ${i+1}`} aria-pressed={selected===image.url} onClick={()=>{setSelected(image.url);setVerified(false);setChoose(false)}}><img src={image.url} alt="" loading="lazy"/></button>)}</div>}</>}
    {customerText&&<div className="customer-reference-text"><strong>{originalText?'Customer message':'Extracted requirement'}</strong><p dir="auto">{customerText}</p>{!originalText&&<small>Original item text was not recorded.</small>}</div>}
    {!customerText&&!displayPhoto&&!loading&&<div className="customer-reference-placeholder">Original item text is unavailable. Open the enquiry to review it.</div>}
  </div>;
}
