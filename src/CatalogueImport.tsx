import React,{useMemo,useRef,useState} from 'react';
import {AlertTriangle,Boxes,CheckCircle2,FileSpreadsheet,FileText,ImageIcon,Loader2,PackagePlus,Upload} from 'lucide-react';
import {api} from './api';
import {Badge,Button,Modal,useApp} from './components';

/**
 * Imports supplier stock sheets and price lists (PDF, Excel, CSV).
 * - "Add and update products": new products are created, existing ones get stock
 *   and price from the file, and product photos in a PDF become product images.
 * - "Update stock only": only the stock of products already in the catalogue changes.
 * PDFs are read here in the browser, so files full of photos never hit the API's
 * upload limit: the server receives the positioned text and image boxes, and each
 * product photo is uploaded separately after the import is approved.
 * Nothing is saved until the team reviews the rows and presses Import.
 */

type Mode='catalogue'|'stock';
type Box={x:number;y:number;w:number;h:number;page:number};
type Row={key:string;sku:string;name:string;description:string;stock:number|null;price:number|null;note:string;color:string;material:string;category:string;kind:string;image:Box|null;action:'new'|'update'|'unchanged'|'not_found';include:boolean;existing:null|{id:string;sku:string;name:string;stock:number;price:number};changes:string[];warnings:string[];source:string};
type Picture={blob:Blob;url:string;width:number;height:number};
type Preview={file_name:string;mode:Mode;stock_columns:string[];stock_column:string|null;rows:Row[]};

async function loadPdf(file:File){
  const pdfjs:any=await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc=new URL('pdfjs-dist/build/pdf.worker.min.mjs',import.meta.url).toString();
  const pdf=await pdfjs.getDocument({data:new Uint8Array(await file.arrayBuffer())}).promise;
  if(pdf.numPages>300)throw new Error('Use a PDF with 300 pages or fewer.');
  return {pdfjs,pdf};
}

const multiply=(m:number[],n:ArrayLike<number>)=>[m[0]*n[0]+m[2]*n[1],m[1]*n[0]+m[3]*n[1],m[0]*n[2]+m[2]*n[3],m[1]*n[2]+m[3]*n[3],m[0]*n[4]+m[2]*n[5]+m[4],m[1]*n[4]+m[3]*n[5]+m[5]];

/** Where each picture is drawn on a page, in PDF coordinates, from the page's drawing operations. */
async function imageBoxes(pdfjs:any,page:any){
  const ops=await page.getOperatorList();const O=pdfjs.OPS;
  const paint=new Set([O.paintImageXObject,O.paintInlineImageXObject,O.paintImageXObjectRepeat,O.paintJpegXObject].filter((v:any)=>v!==undefined));
  let ctm=[1,0,0,1,0,0];const stack:number[][]=[];const boxes:{x:number;y:number;w:number;h:number}[]=[];
  for(let i=0;i<ops.fnArray.length;i++){
    const fn=ops.fnArray[i],args=ops.argsArray[i];
    if(fn===O.save)stack.push(ctm.slice());
    else if(fn===O.restore)ctm=stack.pop()||ctm;
    else if(fn===O.transform)ctm=multiply(ctm,args);
    else if(fn===O.paintFormXObjectBegin){stack.push(ctm.slice());if(args?.[0]&&args[0].length===6)ctm=multiply(ctm,args[0])}
    else if(fn===O.paintFormXObjectEnd)ctm=stack.pop()||ctm;
    else if(paint.has(fn)){
      const pts=[[0,0],[1,0],[0,1],[1,1]].map(([px,py])=>[ctm[0]*px+ctm[2]*py+ctm[4],ctm[1]*px+ctm[3]*py+ctm[5]]);
      const xs=pts.map((p:number[])=>p[0]),ys=pts.map((p:number[])=>p[1]);
      const x=Math.min(...xs),y=Math.min(...ys);boxes.push({x:+x.toFixed(1),y:+y.toFixed(1),w:+(Math.max(...xs)-x).toFixed(1),h:+(Math.max(...ys)-y).toFixed(1)});
    }
  }
  return boxes;
}

async function pdfLayout(pdfjs:any,pdf:any,progress:(text:string)=>void){
  const pages=[];
  for(let n=1;n<=pdf.numPages;n++){
    progress(`Reading page ${n} of ${pdf.numPages}…`);
    const page=await pdf.getPage(n);const view=page.getViewport({scale:1});const content=await page.getTextContent();
    let images:any[]=[];try{images=await imageBoxes(pdfjs,page)}catch{images=[]}
    pages.push({page:n,width:view.width,height:view.height,images,items:content.items.filter((i:any)=>i.str&&i.str.trim()).map((i:any)=>({s:i.str,x:+i.transform[4].toFixed(1),y:+i.transform[5].toFixed(1),w:+(i.width||0).toFixed(1),h:+(i.height||Math.abs(i.transform[3])||10).toFixed(1)}))});
  }
  if(!pages.some(p=>p.items.length))throw new Error('This PDF has no readable text (it may be a scan). Export it from Excel or the ERP instead.');
  return pages;
}

/** Cuts each row's picture out of its rendered page as a JPEG. */
async function cutPictures(pdf:any,rows:Row[],progress:(text:string)=>void){
  const out=new Map<string,Picture>();const byPage=new Map<number,Row[]>();
  for(const r of rows)if(r.image)byPage.set(r.image.page,[...(byPage.get(r.image.page)||[]),r]);
  for(const [n,list] of byPage){
    progress(`Preparing product photos (page ${n})…`);
    const page=await pdf.getPage(n);const view=page.getViewport({scale:2.5});
    const canvas=document.createElement('canvas');canvas.width=Math.ceil(view.width);canvas.height=Math.ceil(view.height);
    const ctx=canvas.getContext('2d')!;ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
    await page.render({canvasContext:ctx,viewport:view,canvas}).promise;
    for(const r of list){
      const b=r.image!;const [x1,y1]=view.convertToViewportPoint(b.x,b.y+b.h),[x2,y2]=view.convertToViewportPoint(b.x+b.w,b.y);
      const sx=Math.max(0,Math.floor(Math.min(x1,x2))),sy=Math.max(0,Math.floor(Math.min(y1,y2))),sw=Math.min(canvas.width-sx,Math.ceil(Math.abs(x2-x1))),sh=Math.min(canvas.height-sy,Math.ceil(Math.abs(y2-y1)));
      if(sw<20||sh<20)continue;
      const scale=Math.min(1,900/Math.max(sw,sh));const crop=document.createElement('canvas');crop.width=Math.round(sw*scale);crop.height=Math.round(sh*scale);
      const c=crop.getContext('2d')!;c.fillStyle='#fff';c.fillRect(0,0,crop.width,crop.height);c.drawImage(canvas,sx,sy,sw,sh,0,0,crop.width,crop.height);
      const blob:Blob|null=await new Promise(res=>crop.toBlob(res,'image/jpeg',0.86));
      if(blob)out.set(r.key,{blob,url:URL.createObjectURL(blob),width:crop.width,height:crop.height});
    }
  }
  return out;
}

/** The pictures embedded in an Excel sheet, one per product row: the picture that starts on the product's row (or the only one
 * touching it), shrunk to a JPEG like the PDF photos. Rows without a clear picture get none. */
async function sheetPictures(file:File,rows:Row[],progress:(text:string)=>void):Promise<Map<string,Picture>>{
  const out=new Map<string,Picture>();
  const {extractOfficeReference}=await import('./officeReferenceImages');
  let index:ReturnType<typeof extractOfficeReference>;
  try{index=extractOfficeReference(await file.arrayBuffer(),'spreadsheet')}catch{return out}
  try{
    const sheet=index.sheets[0],images=index.images.filter(i=>i.sheet===sheet&&i.fromRow&&i.toRow);
    if(!images.length)return out;
    const pick=(row:number)=>{const related=images.filter(i=>i.fromRow!<=row&&i.toRow!>=row),starting=related.filter(i=>i.fromRow===row);return starting.length===1?starting[0]:related.length===1?related[0]:null};
    const wanted=rows.map(r=>({row:r,at:Number((r.source.match(/row (\d+)\s*$/i)||[])[1])})).filter(x=>x.at>0).map(x=>({...x,image:pick(x.at)})).filter(x=>x.image);
    const shrunk=new Map<string,Promise<Picture|null>>();
    const shrink=(url:string)=>{let job=shrunk.get(url);if(!job){job=(async()=>{try{
      const bitmap=await createImageBitmap(await (await fetch(url)).blob());
      const scale=Math.min(1,640/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const c=canvas.getContext('2d')!;c.fillStyle='#fff';c.fillRect(0,0,canvas.width,canvas.height);c.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close?.();
      const blob:Blob|null=await new Promise(res=>canvas.toBlob(res,'image/jpeg',0.86));
      return blob?{blob,url:URL.createObjectURL(blob),width:canvas.width,height:canvas.height}:null}catch{return null}})();shrunk.set(url,job)}return job};
    let done=0;
    for(let i=0;i<wanted.length;i+=6){
      progress(`Preparing product photos ${Math.min(i+6,wanted.length)} of ${wanted.length}…`);
      await Promise.all(wanted.slice(i,i+6).map(async x=>{const picture=await shrink(x.image!.url);if(picture){out.set(x.row.key,picture);done++}}));
    }
  }finally{for(const image of index.images)URL.revokeObjectURL(image.url)}
  return out;
}

const money=(cents:number|null)=>cents===null?'':(cents/100).toFixed(2);

export default function CatalogueImport({close}:{close:()=>void}){
  const {refresh,toast,data}=useApp();
  const [mode,setMode]=useState<Mode>('catalogue');
  const [file,setFile]=useState<File|null>(null);
  const [preview,setPreview]=useState<Preview|null>(null);
  const [pictures,setPictures]=useState<Map<string,Picture>>(new Map());
  const [status,setStatus]=useState('');const [error,setError]=useState('');const [saving,setSaving]=useState('');
  const [filter,setFilter]=useState<'all'|'new'|'update'|'warnings'>('all');
  const source=useRef<{pdf?:any;pages?:any[]}>({});
  const rows=preview?.rows||null;

  async function read(chosen:File,currentMode:Mode,stockColumn?:string|null){
    setFile(chosen);setError('');if(stockColumn===undefined){setPreview(null);setPictures(new Map());source.current={}}
    try{
      let result:Preview;
      if(/\.pdf$/i.test(chosen.name)){
        if(!source.current.pages){const {pdfjs,pdf}=await loadPdf(chosen);source.current={pdf,pages:await pdfLayout(pdfjs,pdf,setStatus)}}
        setStatus('Finding the product table…');
        result=await api('/catalogue/import/preview-layout',{file_name:chosen.name,mode:currentMode,stock_column:stockColumn||null,pages:source.current.pages});
        if(currentMode==='catalogue'&&result.rows.some(r=>r.image)&&!pictures.size)setPictures(await cutPictures(source.current.pdf,result.rows,setStatus));
      }else{
        if(chosen.size>4*1024*1024)throw new Error('Use an Excel or CSV file under 4 MB.');
        setStatus('Reading the sheet…');const form=new FormData();form.append('mode',currentMode);if(stockColumn)form.append('stock_column',stockColumn);form.append('file',chosen);
        result=await api('/catalogue/import/preview',form);
        // Pictures inside an Excel sheet become product photos too (as with PDFs). A product that is already in the
        // catalogue without a photo is offered the photo as an update.
        if(currentMode==='catalogue'&&/\.(xlsx|xlsm)$/i.test(chosen.name)&&!pictures.size){
          const found=await sheetPictures(chosen,result.rows,setStatus);
          if(found.size){setPictures(found);result={...result,rows:result.rows.map(r=>{const hasPhoto=r.existing&&data.products.find(p=>p.sku===r.existing!.sku)?.image_url;return found.has(r.key)&&r.action==='unchanged'&&!hasPhoto?{...r,action:'update' as const,include:true}:r})}}
        }
      }
      setPreview(result);
    }catch(e:any){setError(e.message||'The file could not be read.')}finally{setStatus('')}
  }
  const update=(key:string,patch:Partial<Row>)=>setPreview(p=>p&&{...p,rows:p.rows.map(row=>row.key===key?{...row,...patch}:row)});
  const counts=useMemo(()=>({new:rows?.filter(r=>r.action==='new').length||0,update:rows?.filter(r=>r.action==='update').length||0,unchanged:rows?.filter(r=>r.action==='unchanged').length||0,missing:rows?.filter(r=>r.action==='not_found').length||0,selected:rows?.filter(r=>r.include).length||0,noPrice:rows?.filter(r=>r.include&&r.action==='new'&&r.price===null).length||0,photos:rows?.filter(r=>r.include&&pictures.has(r.key)).length||0}),[rows,pictures]);
  const shown=(rows||[]).filter(r=>filter==='all'||(filter==='warnings'?r.warnings.length>0:filter==='update'?r.action==='update'||r.action==='unchanged':r.action===filter));
  const duplicate=useMemo(()=>{const seen=new Map<string,number>();for(const r of rows||[])if(r.include)seen.set(r.sku.toUpperCase(),(seen.get(r.sku.toUpperCase())||0)+1);return new Set([...seen].filter(([,n])=>n>1).map(([s])=>s))},[rows]);

  async function save(){
    if(!rows||!preview)return;setSaving('Saving products…');setError('');
    try{
      const chosen=rows.filter(r=>r.include);
      // Sent in batches of 150, so a very large file never runs into the server's time limit in one request.
      const body=chosen.map(r=>({sku:r.sku.trim(),name:r.name.trim(),description:r.description,stock:r.stock,price:r.price,color:r.color,material:r.material,category:r.category,kind:r.kind,note:r.note}));
      const result:{created:number;updated:number;skipped:number;stock_changes:number;products:Record<string,string>}={created:0,updated:0,skipped:0,stock_changes:0,products:{}};
      for(let n=0;n<body.length;n+=150){
        if(body.length>150)setSaving(`Saving products ${Math.min(n+150,body.length)} of ${body.length}…`);
        const part:any=await api('/catalogue/import/apply',{file_name:file?.name||'',mode:preview.mode,rows:body.slice(n,n+150)});
        result.created+=part.created||0;result.updated+=part.updated||0;result.skipped+=part.skipped||0;result.stock_changes+=part.stock_changes||0;Object.assign(result.products,part.products||{});
      }
      let photos=0,photoErrors=0;
      const queue=chosen.filter(r=>pictures.has(r.key)&&result.products[r.sku.trim()]);
      for(let i=0;i<queue.length;i+=4){
        setSaving(`Uploading product photos ${Math.min(i+4,queue.length)} of ${queue.length}…`);
        await Promise.all(queue.slice(i,i+4).map(async r=>{const p=pictures.get(r.key)!;const form=new FormData();form.append('source','import');form.append('file_name',file?.name||'');form.append('page',String(r.image?.page||''));form.append('width',String(p.width));form.append('height',String(p.height));form.append('file',p.blob,`${r.sku.trim()}.jpg`);try{await api(`/catalogue/products/${result.products[r.sku.trim()]}/images`,form);photos++}catch{photoErrors++}}));
      }
      await refresh();close();
      const parts=preview.mode==='stock'?[`Stock updated for ${result.stock_changes} product${result.stock_changes===1?'':'s'}`]:[`${result.created} added`,`${result.updated} updated`];
      if(photos)parts.push(`${photos} photo${photos===1?'':'s'} saved`);
      toast(parts.join(', ')+'.'+(photoErrors?` ${photoErrors} photo${photoErrors===1?'':'s'} could not be uploaded.`:'')+(counts.noPrice?` ${counts.noPrice} need a price before quoting.`:''),photoErrors>0);
    }catch(e:any){setError(e.message)}finally{setSaving('')}
  }

  return <Modal title={mode==='stock'?'Update stock from a file':'Import your catalogue'} description="PDF stock sheets, price lists, Excel or CSV. Review every change before it is saved." onClose={close} large>
    <div className="modal-body catalogue-import">
      {!rows&&<>
        <div className="import-modes" role="radiogroup" aria-label="What to import">
          <button role="radio" aria-checked={mode==='catalogue'} className={mode==='catalogue'?'active':''} onClick={()=>setMode('catalogue')} disabled={!!status}><PackagePlus size={18}/><span><strong>Add and update products</strong><small>New products are added. Existing ones get stock and price from the file. Photos in a PDF become product images.</small></span></button>
          <button role="radio" aria-checked={mode==='stock'} className={mode==='stock'?'active':''} onClick={()=>setMode('stock')} disabled={!!status}><Boxes size={18}/><span><strong>Update stock only</strong><small>Only the stock of products already in your catalogue changes. Nothing is added.</small></span></button>
        </div>
        <label className={'import-drop'+(status?' busy':'')}>
          <input type="file" accept=".pdf,.xlsx,.xls,.csv" disabled={!!status} onChange={e=>{const f=e.target.files?.[0];if(f)read(f,mode);e.target.value=''}}/>
          {status?<><Loader2 size={26} className="spin"/><strong>{status}</strong><small>{file?.name}</small></>:<><Upload size={26}/><strong>Choose a PDF, Excel or CSV file</strong><small>It needs a header row with an item code or product name, and a stock{mode==='catalogue'?', price or description':''} column. Products are matched by code, SKU or name.</small></>}
        </label>
      </>}
      {rows&&preview&&<>
        <div className="import-summary">
          <span className="import-file">{/\.pdf$/i.test(file?.name||'')?<FileText size={16}/>:<FileSpreadsheet size={16}/>}{file?.name}<Badge>{preview.mode==='stock'?'Stock only':'Products'}</Badge><button onClick={()=>{setPreview(null);setFile(null);setPictures(new Map());source.current={}}}>Choose another file</button></span>
          <div className="pills">{([['all',`All ${rows.length}`],...(preview.mode==='catalogue'?[['new',`New ${counts.new}`]]:[]),['update',`In catalogue ${counts.update+counts.unchanged}`],['warnings',`Check ${rows.filter(r=>r.warnings.length).length}`]] as [typeof filter,string][]).map(([k,l])=><button key={k} className={filter===k?'active':''} onClick={()=>setFilter(k)}>{l}</button>)}</div>
        </div>
        {preview.stock_columns.length>1&&<label className="import-stock-column">Stock comes from<select value={preview.stock_column||''} disabled={!!status} onChange={e=>file&&read(file,preview.mode,e.target.value)}>{preview.stock_columns.map(c=><option key={c} value={c}>{c}</option>)}</select>{status&&<Loader2 size={14} className="spin"/>}<small>The file has {preview.stock_columns.length} stock columns.</small></label>}
        {(counts.unchanged>0||counts.missing>0)&&<p className="import-note">{[counts.unchanged&&`${counts.unchanged} already up to date`,counts.missing&&`${counts.missing} not in your catalogue`].filter(Boolean).join(' · ')}. These are not selected.</p>}
        <div className="import-table-wrap"><table className="data-table import-table"><thead><tr><th><input type="checkbox" aria-label="Select all" checked={shown.length>0&&shown.filter(r=>r.action!=='not_found').every(r=>r.include)} onChange={e=>{const keys=new Set(shown.filter(r=>r.action!=='not_found').map(r=>r.key));setPreview(p=>p&&{...p,rows:p.rows.map(r=>keys.has(r.key)?{...r,include:e.target.checked}:r)})}}/></th>{pictures.size>0&&<th>Photo</th>}<th>Product</th><th>SKU</th><th className="num">Stock</th>{preview.mode==='catalogue'&&<th className="num">Price</th>}<th></th></tr></thead>
          <tbody>{shown.map(r=>{const pic=pictures.get(r.key);return <tr key={r.key} className={r.include?'':'muted-row'}>
            <td><input type="checkbox" aria-label={'Import '+r.name} checked={r.include} disabled={r.action==='not_found'} onChange={e=>update(r.key,{include:e.target.checked})}/></td>
            {pictures.size>0&&<td className="import-photo">{pic?<img src={pic.url} alt={r.name}/>:<span><ImageIcon size={16}/></span>}</td>}
            <td className="import-product"><input value={r.name} disabled={!!r.existing} onChange={e=>update(r.key,{name:e.target.value})} aria-label="Product name"/>{r.description&&<small title={r.description}>{r.description}</small>}<small className="import-meta">{[preview.mode==='catalogue'&&r.category,preview.mode==='catalogue'&&r.color,preview.mode==='catalogue'&&r.material,r.source].filter(Boolean).join(' · ')}</small>{r.note&&<small className="import-meta">Note: {r.note}</small>}{r.warnings.map(w=><small key={w} className="import-warning"><AlertTriangle size={12}/>{w}</small>)}</td>
            <td><input className={duplicate.has(r.sku.toUpperCase())?'invalid':''} value={r.sku} disabled={!!r.existing||preview.mode==='stock'} onChange={e=>update(r.key,{sku:e.target.value.replace(/[^A-Za-z0-9._-]/g,'-')})} aria-label="SKU"/>{duplicate.has(r.sku.toUpperCase())&&<small className="import-warning">Same SKU twice</small>}</td>
            <td className="num"><input type="number" min={0} value={r.stock??''} placeholder={r.existing?String(r.existing.stock):'0'} onChange={e=>update(r.key,{stock:e.target.value===''?null:Math.max(0,Number(e.target.value))})} aria-label="Stock"/>{r.existing&&r.stock!==null&&r.stock!==r.existing.stock&&<small className="import-was">was {r.existing.stock}</small>}</td>
            {preview.mode==='catalogue'&&<td className="num"><input type="number" min={0} step="0.01" value={money(r.price)} placeholder={r.existing?money(r.existing.price):'Add price'} onChange={e=>update(r.key,{price:e.target.value===''?null:Math.round(Number(e.target.value)*100)})} aria-label="Price"/></td>}
            <td>{r.action==='new'?<Badge status="new">New</Badge>:r.action==='update'?<Badge status="awaiting_approval">{r.changes.length?'Changes':'Photo'}</Badge>:r.action==='not_found'?<Badge status="failed">Not in catalogue</Badge>:<Badge status="completed">Up to date</Badge>}</td>
          </tr>})}</tbody></table></div>
        {counts.noPrice>0&&<div className="notice notice-amber"><AlertTriangle size={17}/><span>{counts.noPrice} new product{counts.noPrice===1?' has':'s have'} no price in this file. They are imported with stock, but Nora cannot price them in quotations until you add a price here or on the catalogue page.</span></div>}
      </>}
      {error&&<div className="notice notice-red" role="alert"><AlertTriangle size={17}/>{error}</div>}
    </div>
    <div className="modal-footer">{saving&&<span className="import-saving"><Loader2 size={14} className="spin"/>{saving}</span>}<Button onClick={close} disabled={!!saving}>Cancel</Button>{rows&&<Button variant="primary" busy={!!saving} disabled={!counts.selected||duplicate.size>0||!!status} onClick={save}><CheckCircle2 size={16}/>{preview?.mode==='stock'?`Update stock for ${counts.selected}`:`Import ${counts.selected} product${counts.selected===1?'':'s'}${counts.photos?` with ${counts.photos} photo${counts.photos===1?'':'s'}`:''}`}</Button>}</div>
  </Modal>;
}
