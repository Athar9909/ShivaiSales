import {strFromU8,unzipSync} from 'fflate';

type OfficeImage={url:string;sheet?:string;fromRow?:number;toRow?:number;paragraph?:string};
export type OfficeReferenceIndex={images:OfficeImage[];rows:{sheet:string;row:number;text:string}[];sheets:string[]};
type Hint={sheet?:string;row?:number;description?:string;excerpt?:string};
const all=(root:Document|Element,name:string)=>Array.from(root.getElementsByTagName('*')).filter(e=>e.localName===name);
const attr=(element:Element,name:string)=>element.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships',name)||element.getAttribute(`r:${name}`)||'';
const xml=(bytes?:Uint8Array)=>{if(!bytes)return null;const doc=new DOMParser().parseFromString(strFromU8(bytes),'application/xml');return doc.getElementsByTagName('parsererror').length?null:doc};
const norm=(value:string)=>value.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
const cleanPath=(base:string,target:string)=>{try{const u=new URL(target,`https://archive.invalid/${base}`);return u.origin==='https://archive.invalid'?decodeURIComponent(u.pathname).replace(/^\//,''):''}catch{return ''}};
const relsPath=(part:string)=>{const at=part.lastIndexOf('/');return `${part.slice(0,at+1)}_rels/${part.slice(at+1)}.rels`};
function relationships(parts:Record<string,Uint8Array>,part:string){
  const document=xml(parts[relsPath(part)]),map=new Map<string,string>();
  if(!document)return map;
  for(const item of all(document,'Relationship')){
    if(item.getAttribute('TargetMode')?.toLowerCase()==='external')continue;
    const id=item.getAttribute('Id'),target=item.getAttribute('Target');
    if(id&&target){const path=cleanPath(part,target);if(path)map.set(id,path)}
  }
  return map;
}
function imageUrl(parts:Record<string,Uint8Array>,path:string){
  const extension=path.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  const mime=extension==='png'?'image/png':extension==='jpg'||extension==='jpeg'?'image/jpeg':extension==='webp'?'image/webp':extension==='gif'?'image/gif':null;
  if(!mime||!parts[path])return null;
  return URL.createObjectURL(new Blob([parts[path].slice().buffer as ArrayBuffer],{type:mime}));
}
function readParts(bytes:ArrayBuffer){
  if(bytes.byteLength>40_000_000)throw new Error('File is too large to preview.');
  let total=0,count=0;
  return unzipSync(new Uint8Array(bytes),{filter:file=>{
    if(++count>2500)throw new Error('Document has too many files.');
    if(!/^(xl|word)\//i.test(file.name)||!(/\.(xml|rels)$/i.test(file.name)||/\.(png|jpe?g|gif|webp)$/i.test(file.name)))return false;
    total+=file.originalSize;
    if(file.originalSize>12_000_000||total>80_000_000)throw new Error('Document is too large to preview safely.');
    return true;
  }});
}
function indexSpreadsheet(parts:Record<string,Uint8Array>):OfficeReferenceIndex{
  const result:OfficeReferenceIndex={images:[],rows:[],sheets:[]},book=xml(parts['xl/workbook.xml']);
  if(!book)return result;
  const workbookRels=relationships(parts,'xl/workbook.xml'),strings=xml(parts['xl/sharedStrings.xml']);
  const shared=strings?all(strings,'si').map(si=>all(si,'t').map(t=>t.textContent||'').join('')):[];
  for(const sheet of all(book,'sheet')){
    const name=sheet.getAttribute('name')||'',path=workbookRels.get(attr(sheet,'id'));if(!name||!path)continue;
    result.sheets.push(name);const document=xml(parts[path]);if(!document)continue;
    for(const row of all(document,'row')){
      const rowNumber=Number(row.getAttribute('r'));if(!rowNumber)continue;
      const values=all(row,'c').map(cell=>{const type=cell.getAttribute('t'),raw=all(cell,'v')[0]?.textContent||'';return type==='s'?shared[Number(raw)]||'':type==='inlineStr'?all(cell,'t').map(t=>t.textContent||'').join(''):raw});
      result.rows.push({sheet:name,row:rowNumber,text:values.filter(Boolean).join(' | ')});
    }
    const sheetRels=relationships(parts,path);
    for(const drawing of all(document,'drawing')){
      const drawingPath=sheetRels.get(attr(drawing,'id'));if(!drawingPath)continue;
      const drawingDoc=xml(parts[drawingPath]),drawingRels=relationships(parts,drawingPath);if(!drawingDoc)continue;
      const anchors=Array.from(drawingDoc.getElementsByTagName('*')).filter(e=>['twoCellAnchor','oneCellAnchor'].includes(e.localName));
      for(const anchor of anchors){
        const from=all(anchor,'from')[0],to=all(anchor,'to')[0];const start=Number(from&&all(from,'row')[0]?.textContent),end=Number(to&&all(to,'row')[0]?.textContent);
        if(!from||!Number.isFinite(start))continue;
        const last=to&&Number.isFinite(end)?Math.max(start,end):start;
        for(const blip of all(anchor,'blip')){const imagePath=drawingRels.get(attr(blip,'embed'));const url=imagePath?imageUrl(parts,imagePath):null;if(url)result.images.push({url,sheet:name,fromRow:start+1,toRow:last+1})}
      }
    }
  }
  return result;
}
function indexDocument(parts:Record<string,Uint8Array>):OfficeReferenceIndex{
  const result:OfficeReferenceIndex={images:[],rows:[],sheets:[]},path='word/document.xml',document=xml(parts[path]);if(!document)return result;
  const rels=relationships(parts,path);
  for(const paragraph of all(document,'p')){
    const text=all(paragraph,'t').map(t=>t.textContent||'').join(' ');
    for(const blip of all(paragraph,'blip')){const imagePath=rels.get(attr(blip,'embed'));const url=imagePath?imageUrl(parts,imagePath):null;if(url)result.images.push({url,paragraph:text})}
  }
  return result;
}
export function extractOfficeReference(bytes:ArrayBuffer,kind:'spreadsheet'|'document'){
  const parts=readParts(bytes);return kind==='spreadsheet'?indexSpreadsheet(parts):indexDocument(parts);
}
export function selectOfficeReference(index:OfficeReferenceIndex,hint:Hint){
  const name=hint.sheet?.split('›').pop()?.trim()||'',sheet=name?index.sheets.find(s=>s.toLowerCase()===name.toLowerCase()):index.sheets.length===1?index.sheets[0]:undefined;
  const description=norm(hint.description||''),excerpt=norm(hint.excerpt||'');
  const matches=(text:string)=>{const candidate=norm(text);return Boolean(candidate&&((description.length>=4&&candidate.includes(description))||(excerpt.length>=8&&(candidate.includes(excerpt)||(candidate.length>=12&&excerpt.includes(candidate))))))};
  const rows=index.rows.filter(r=>(!sheet||r.sheet===sheet)&&matches(r.text));
  // A repeated description is ambiguous, even when an old source row happens to match.
  const exact=rows.length===1?rows[0]:undefined;
  const selectedSheet=sheet||exact?.sheet;
  const target=exact?.row??hint.row;
  const related=index.images.filter(image=>{
    if(image.sheet){if(!selectedSheet||image.sheet!==selectedSheet||!target)return false;return Number(image.fromRow)<=target&&Number(image.toRow)>=target}
    return Boolean(image.paragraph&&matches(image.paragraph));
  });
  const verified=Boolean(exact||(!index.sheets.length&&related.length));
  // One picture: that one. Several touch the row: the one that starts on this very row belongs to it, while the others
  // are taller pictures that begin on the rows above and belong to those items.
  const starting=related.filter(image=>image.sheet&&image.fromRow===target);
  const only=related.length===1&&(!related[0].sheet||related[0].fromRow===target)?related[0]:null;
  const selected=verified?(only||(related.length>1&&starting.length===1?starting[0]:null)):null;
  return {related,selected,verified,row:exact?.row??hint.row,sheet:selectedSheet};
}
