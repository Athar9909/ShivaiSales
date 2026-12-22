import {zipSync,strToU8} from 'fflate';
import {Product,currencyCode} from './api';

/** Exports the catalogue as CSV, Excel (.xlsx) or PDF. Everything is built in the browser from the products on screen. */

export type ExportFormat='xlsx'|'csv'|'pdf';
const COLUMNS=['SKU','Name','Category','Colour','Material','Finish','Description','Unit price','In stock','Available','Lead time (days)'] as const;

const cells=(p:Product):(string|number)[]=>[p.sku||'',p.name||'',p.category||'',p.color||'',p.material||'',p.finish||'',(p.description||'').replace(/\s+/g,' ').trim(),Math.round(Number(p.price||0))/100,Number(p.stock)||0,Number(p.availability?.available)||0,Number(p.lead_days)||0];

function save(name:string,type:string,data:BlobPart|Uint8Array){
  const url=URL.createObjectURL(new Blob([data as BlobPart],{type}));
  const link=document.createElement('a');link.href=url;link.download=name;document.body.appendChild(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),4000);
}

function csv(products:Product[]):string{
  // A leading ' stops Excel running a cell that starts with = + - @ as a formula.
  const q=(v:string|number)=>{let s=String(v);if(typeof v==='string'&&/^[=+\-@\t\r]/.test(s))s="'"+s;return /[",\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
  return '\ufeff'+[COLUMNS.map(q).join(','),...products.map(p=>cells(p).map(q).join(','))].join('\r\n');
}

const xml=(s:string)=>s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const colName=(i:number)=>String.fromCharCode(65+i);

function xlsx(products:Product[]):Uint8Array{
  const widths=[16,34,16,14,18,14,50,12,10,10,16];
  const row=(r:number,values:(string|number)[],header=false)=>`<row r="${r}">`+values.map((v,i)=>{
    const ref=colName(i)+r;
    if(typeof v==='number')return `<c r="${ref}"${i===7?' s="2"':''}><v>${v}</v></c>`;
    return `<c r="${ref}" t="inlineStr"${header?' s="1"':''}><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
  }).join('')+'</row>';
  const sheet=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${row(1,[...COLUMNS],true)}${products.map((p,i)=>row(i+2,cells(p))).join('')}</sheetData><autoFilter ref="A1:${colName(COLUMNS.length-1)}${products.length+1}"/></worksheet>`;
  const files:Record<string,Uint8Array>={
    '[Content_Types].xml':strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'),
    '_rels/.rels':strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    'xl/workbook.xml':strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Catalogue" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels':strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'),
    'xl/styles.xml':strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8EEFB"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'),
    'xl/worksheets/sheet1.xml':strToU8(sheet),
  };
  return zipSync(files);
}

// ---- PDF (landscape A4, Helvetica) ----
const latin=(s:string)=>s.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-').replace(/…/g,'...').replace(/[^\x20-\x7e]/g,'?');
const esc=(s:string)=>latin(s).replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');
const fit=(s:string,width:number,size:number)=>{const t=latin(s);const max=Math.max(1,Math.floor(width/(size*0.5)));return t.length>max?t.slice(0,Math.max(1,max-3))+'...':t};

function pdf(products:Product[],title:string):Uint8Array{
  const W=842,H=595,M=30;
  const cols:[string,number,boolean][]=[['SKU',92,false],['Name',210,false],['Category',92,false],['Colour',64,false],['Material',96,false],['Unit price',74,true],['In stock',56,true],['Available',58,true]];
  const used=cols.reduce((n,c)=>n+c[1],0);
  const rowsPerPage=Math.floor((H-M-70-30)/16);
  const pages:string[]=[];
  const total=Math.max(1,Math.ceil(products.length/rowsPerPage));
  const money=new Intl.NumberFormat('en',{minimumFractionDigits:2,maximumFractionDigits:2});
  for(let pageNo=0;pageNo<total;pageNo++){
    let s='';
    const text=(x:number,y:number,t:string,size=8.5,bold=false,right=0)=>{const w=right?latin(t).length*size*0.5:0;s+=`BT /${bold?'F2':'F1'} ${size} Tf ${(right?x+right-w:x).toFixed(1)} ${(H-y).toFixed(1)} Td (${esc(t)}) Tj ET\n`};
    text(M,M+14,title,15,true);
    text(M,M+30,`${products.length} product${products.length===1?'':'s'}  |  prices in ${currencyCode()}  |  ${new Date().toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}`,9);
    let y=M+56;
    s+=`0.91 0.93 0.98 rg ${M} ${H-y-4} ${used} 15 re f 0 g\n`;
    let x=M+4;for(const [name,w,right] of cols){text(x,y+7,name,8.5,true,right?w-8:0);x+=w}
    y+=16;
    for(const [index,p] of products.slice(pageNo*rowsPerPage,(pageNo+1)*rowsPerPage).entries()){
      if(index%2)s+=`0.97 0.98 1 rg ${M} ${H-y-4} ${used} 16 re f 0 g\n`;
      const values=[p.sku||'',p.name||'',p.category||'',p.color||'',p.material||'',money.format((Number(p.price)||0)/100),String(Number(p.stock)||0),String(Number(p.availability?.available)||0)];
      x=M+4;values.forEach((v,i)=>{const [,w,right]=cols[i];text(x,y+7,right?v:fit(v,w-8,8.5),8.5,false,right?w-8:0);x+=w});
      y+=16;
    }
    text(M,H-14,`Page ${pageNo+1} of ${total}`,8);
    pages.push(s);
  }
  // objects: 1 catalog, 2 pages, 3 F1, 4 F2, then page + content pairs
  const objs:string[]=[];
  const kids=pages.map((_,i)=>`${5+i*2} 0 R`).join(' ');
  objs[1]='<< /Type /Catalog /Pages 2 0 R >>';
  objs[2]=`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`;
  objs[3]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objs[4]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  pages.forEach((content,i)=>{
    objs[5+i*2]=`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6+i*2} 0 R >>`;
    objs[6+i*2]=`<< /Length ${content.length} >>\nstream\n${content}endstream`;
  });
  let out='%PDF-1.4\n';const offsets:number[]=[];
  for(let i=1;i<objs.length;i++){offsets[i]=out.length;out+=`${i} 0 obj\n${objs[i]}\nendobj\n`}
  const xref=out.length;
  out+=`xref\n0 ${objs.length}\n0000000000 65535 f \n`+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  const bytes=new Uint8Array(out.length);for(let i=0;i<out.length;i++)bytes[i]=out.charCodeAt(i)&255;
  return bytes;
}

export function exportCatalogue(products:Product[],format:ExportFormat,workspace=''){
  const day=new Date().toISOString().slice(0,10);
  const base=`catalogue-${day}`;
  if(format==='csv')save(base+'.csv','text/csv;charset=utf-8',csv(products));
  else if(format==='xlsx')save(base+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',xlsx(products));
  else save(base+'.pdf','application/pdf',pdf(products,workspace?`${workspace} - Product catalogue`:'Product catalogue'));
}
