import React,{useState} from 'react';
import {Download,Eye,File,FileImage,FileSpreadsheet,FileText,Loader2,Mail,Paperclip} from 'lucide-react';
import {api} from './api';
import {Modal,useApp} from './components';

/**
 * The files of an email, shown like a mail client: one chip per file. Images
 * and PDFs open in a preview; other files download. Images placed inside the
 * message (signature logos, banners) are tucked behind a toggle.
 *
 * The API returns a short-lived signed link per file; the file is copied from
 * the mailbox the first time anyone opens it, so the first open can take a few
 * seconds.
 */

export type EmailFile={index:number;name:string;size:number;mime:string;inline?:boolean;previewable?:boolean};
type Link={url:string;name:string;mime:string;previewable:boolean};

export const fileSize=(bytes:number)=>!bytes?'':bytes<1024?bytes+' B':bytes<1048576?Math.round(bytes/1024)+' KB':(bytes/1048576).toFixed(bytes<10485760?1:0)+' MB';

function FileIcon({file}:{file:EmailFile}){
  const name=file.name.toLowerCase(),mime=file.mime||'';
  if(mime.startsWith('image/'))return <FileImage size={18}/>;
  if(mime==='application/pdf'||name.endsWith('.pdf'))return <FileText size={18}/>;
  if(/\.(xlsx?|csv)$/.test(name)||/spreadsheet|excel|csv/.test(mime))return <FileSpreadsheet size={18}/>;
  if(name.endsWith('.eml')||mime==='message/rfc822')return <Mail size={18}/>;
  return <File size={18}/>;
}

const tone=(file:EmailFile)=>{const name=file.name.toLowerCase(),mime=file.mime||'';return mime.startsWith('image/')?'image':mime==='application/pdf'||name.endsWith('.pdf')?'pdf':/\.(xlsx?|csv)$/.test(name)||/spreadsheet|excel/.test(mime)?'sheet':name.endsWith('.eml')?'mail':'other'};

/** Starts a download from a signed link without leaving the page. */
function saveFrom(url:string,name:string){const a=document.createElement('a');a.href=url;a.download=name;a.rel='noopener';document.body.appendChild(a);a.click();a.remove()}

export default function EmailAttachments({emailId,files}:{emailId:string;files:EmailFile[]}){
  const {toast}=useApp();
  const [busy,setBusy]=useState<number|null>(null);
  const [preview,setPreview]=useState<{file:EmailFile;link:Link}|null>(null);
  const [showInline,setShowInline]=useState(false);
  const attached=files.filter(f=>!f.inline),inline=files.filter(f=>f.inline);
  if(!files.length)return null;

  async function link(file:EmailFile,download:boolean){return api<Link>(`/inbox/emails/${emailId}/attachments/${file.index}${download?'?download=1':''}`)}
  async function open(file:EmailFile){
    if(busy!==null)return;setBusy(file.index);
    try{const l=await link(file,!file.previewable);if(file.previewable&&l.previewable)setPreview({file,link:l});else saveFrom(l.url,file.name)}
    catch(e:any){toast(e.message||'The file could not be opened.',true)}finally{setBusy(null)}
  }
  async function download(file:EmailFile){
    if(busy!==null)return;setBusy(file.index);
    try{saveFrom((await link(file,true)).url,file.name)}catch(e:any){toast(e.message||'The file could not be downloaded.',true)}finally{setBusy(null)}
  }

  const chip=(file:EmailFile)=><div className={'email-file '+tone(file)} key={file.index}>
    <button type="button" className="email-file-main" onClick={()=>open(file)} disabled={busy!==null} aria-label={(file.previewable?'Preview ':'Download ')+file.name} title={(file.previewable?'Preview ':'Download ')+file.name}>
      <span className="email-file-icon">{busy===file.index?<Loader2 className="spin" size={18}/>:<FileIcon file={file}/>}</span>
      <span className="email-file-text"><strong>{file.name}</strong><small>{busy===file.index?'Fetching from the mailbox…':[fileSize(file.size),file.previewable?'Preview':'Download'].filter(Boolean).join(' · ')}</small></span>
    </button>
    {file.previewable&&<button type="button" className="email-file-download" onClick={()=>download(file)} disabled={busy!==null} aria-label={'Download '+file.name} title="Download"><Download size={15}/></button>}
  </div>;

  return <div className="email-files">
    {attached.length>0&&<><div className="email-files-head"><Paperclip size={14}/><span>{attached.length} attachment{attached.length===1?'':'s'}</span></div>
      <div className="email-file-grid">{attached.map(chip)}</div></>}
    {inline.length>0&&<><button type="button" className="email-files-toggle" onClick={()=>setShowInline(!showInline)}><Eye size={13}/>{showInline?'Hide':'Show'} {inline.length} image{inline.length===1?'':'s'} from the message body</button>
      {showInline&&<div className="email-file-grid">{inline.map(chip)}</div>}</>}
    {preview&&<Modal title={preview.file.name} description={fileSize(preview.file.size)} onClose={()=>setPreview(null)} large>
      <div className="email-file-preview">{preview.link.mime.startsWith('image/')?<img src={preview.link.url} alt={preview.file.name}/>:<iframe src={preview.link.url} title={preview.file.name}/>}</div>
      <div className="modal-footer email-file-preview-actions"><span>Link valid for 15 minutes</span><div><button type="button" className="btn btn-secondary" onClick={()=>download(preview.file)}><Download size={15}/>Download</button><a className="btn btn-ghost" href={preview.link.url} target="_blank" rel="noreferrer noopener">Open in new tab</a></div></div>
    </Modal>}
  </div>;
}
