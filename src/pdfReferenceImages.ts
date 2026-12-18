type Box={x:number;y:number;w:number;h:number};
export type ReferenceCrop={url:string;box:Box};
const multiply=(m:number[],n:ArrayLike<number>)=>[m[0]*n[0]+m[2]*n[1],m[1]*n[0]+m[3]*n[1],m[0]*n[2]+m[2]*n[3],m[1]*n[2]+m[3]*n[3],m[0]*n[4]+m[2]*n[5]+m[4],m[1]*n[4]+m[3]*n[5]+m[5]];

/** Read actual PDF image drawing bounds, in the rendered page coordinates. */
async function imageBounds(pdfjs:any,page:any,viewport:any):Promise<Box[]>{
  const ops=await page.getOperatorList(),O=pdfjs.OPS;
  const paint=new Set([O.paintImageXObject,O.paintInlineImageXObject,O.paintJpegXObject].filter((v:any)=>v!==undefined));
  let matrix=[1,0,0,1,0,0];const stack:number[][]=[],boxes:Box[]=[];
  for(let i=0;i<ops.fnArray.length;i++){
    const fn=ops.fnArray[i],args=ops.argsArray[i];
    if(fn===O.save)stack.push(matrix.slice());
    else if(fn===O.restore)matrix=stack.pop()||matrix;
    else if(fn===O.transform)matrix=multiply(matrix,args);
    else if(fn===O.paintFormXObjectBegin){stack.push(matrix.slice());if(args?.[0]?.length===6)matrix=multiply(matrix,args[0])}
    else if(fn===O.paintFormXObjectEnd)matrix=stack.pop()||matrix;
    else if(paint.has(fn)){
      const corners=[[0,0],[1,0],[0,1],[1,1]].map(([x,y])=>[matrix[0]*x+matrix[2]*y+matrix[4],matrix[1]*x+matrix[3]*y+matrix[5]]);
      const xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]);
      const rect=viewport.convertToViewportRectangle([Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]);
      const x=Math.max(0,Math.min(rect[0],rect[2])),y=Math.max(0,Math.min(rect[1],rect[3]));
      const w=Math.min(viewport.width,Math.max(rect[0],rect[2]))-x,h=Math.min(viewport.height,Math.max(rect[1],rect[3]))-y;
      if(w>=32&&h>=32&&w*h>=viewport.width*viewport.height*.005&&w*h<viewport.width*viewport.height*.85&&!boxes.some(b=>Math.abs(b.x-x)<4&&Math.abs(b.y-y)<4&&Math.abs(b.w-w)<4&&Math.abs(b.h-h)<4))boxes.push({x,y,w,h});
    }
  }
  return readingOrder(boxes).slice(0,24);
}

/** Pictures in the order a person reads the page: row by row, left to right. Pictures whose middles are close
 * in height belong to one row, so a few pixels of difference never swap two neighbours. */
export function readingOrder(boxes:Box[]):Box[]{
  if(boxes.length<2)return [...boxes];
  const tolerance=Math.min(...boxes.map(b=>b.h))*.5,byTop=[...boxes].sort((a,b)=>(a.y+a.h/2)-(b.y+b.h/2)),rows:Box[][]=[];
  for(const box of byTop){const row=rows[rows.length-1],mid=box.y+box.h/2;if(row&&Math.abs(mid-row.reduce((n,b)=>n+b.y+b.h/2,0)/row.length)<=tolerance)row.push(box);else rows.push([box])}
  return rows.flatMap(row=>row.sort((a,b)=>a.x-b.x));
}

/** Centres grouped into rows (or columns) of pictures that sit at about the same height (or place). */
function lines(values:number[],tolerance:number){
  const sorted=[...values].sort((a,b)=>a-b),centres:number[]=[];
  for(const v of sorted){const last=centres[centres.length-1];if(last===undefined||v-last>tolerance)centres.push(v);else centres[centres.length-1]=(last+v)/2}
  return centres;
}
const place=(centres:number[],value:number)=>centres.reduce((best,c,i)=>Math.abs(c-value)<Math.abs(centres[best]-value)?i:best,0);

const ORDINALS=['first','second','third','fourth','fifth','sixth','seventh','eighth','ninth','tenth'];
/** "first image", "3rd picture", "Image 2", "picture #4", "photo no. 5": the number of the picture the note names, from 1. */
export function pictureNumber(text:string):number|null{
  const lower=text.toLowerCase();
  const noun='(?:image|picture|photo|pic|img|figure|fig)s?';
  const word=lower.match(new RegExp('\\b('+ORDINALS.join('|')+')\\s+'+noun+'\\b'));
  if(word)return ORDINALS.indexOf(word[1])+1;
  const short=lower.match(new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)\\s+'+noun+'\\b'));
  if(short)return Number(short[1]);
  const plain=lower.match(new RegExp('\\b'+noun.replace('s?','')+'\\.?\\s*(?:no\\.?|number|nr\\.?|#|n°)?\\s*(\\d{1,2})\\b'));
  return plain?Number(plain[1]):null;
}

/** Select a crop only when the extracted source note identifies its position. */
export function suggestedCrop(boxes:Box[],note:string,width:number,height:number):number|null{
  if(boxes.length===1)return 0;
  if(!boxes.length)return null;
  const text=(note||'').toLowerCase();
  const middle=/\b(middle|centre|center|central|mid)\b/.test(text);
  // Rows and columns are the real layout of the pictures on this page, so "top", "middle" and "bottom" mean
  // the first, middle and last row, however many rows the page has.
  const rows=lines(boxes.map(b=>b.y+b.h/2),Math.min(...boxes.map(b=>b.h))*.5),cols=lines(boxes.map(b=>b.x+b.w/2),Math.min(...boxes.map(b=>b.w))*.5);
  const pick=(low:RegExp,high:RegExp,count:number):number|null=>{
    if(low.test(text))return 0;if(high.test(text))return count-1;
    return null;
  };
  let row=pick(/\b(top|upper)\b/,/\b(bottom|lower)\b/,rows.length),col=pick(/\bleft\b/,/\bright\b/,cols.length);
  // A bare "middle": the middle row when the picture is not placed in a column, otherwise the middle row too (as in "Middle left").
  if(middle&&row===null&&rows.length>=3)row=Math.floor((rows.length-1)/2);
  else if(middle&&row===null&&col!==null&&rows.length===2)return null;
  else if(middle&&col===null&&row!==null&&cols.length>=3)col=Math.floor((cols.length-1)/2);
  if(row!==null||col!==null){
    let best=0,bestDistance=Infinity;
    boxes.forEach((b,i)=>{
      const r=place(rows,b.y+b.h/2),c=place(cols,b.x+b.w/2);
      const distance=(row===null?0:Math.abs(r-row))*10+(col===null?0:Math.abs(c-col))*10+Math.abs(b.y+b.h/2-(row===null?0:rows[row]))/height+Math.abs(b.x+b.w/2-(col===null?0:cols[col]))/width;
      if(distance<bestDistance){best=i;bestDistance=distance}
    });
    return best;
  }
  const number=pictureNumber(text);
  const chosen=number===null?-1:number-1;
  return chosen>=0&&chosen<boxes.length?chosen:null;
}

export async function extractPdfReference(bytes:ArrayBuffer,pageNumber:number):Promise<{crops:ReferenceCrop[];width:number;height:number}>{
  const pdfjs:any=await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc=new URL('pdfjs-dist/build/pdf.worker.min.mjs',import.meta.url).toString();
  const task=pdfjs.getDocument({data:new Uint8Array(bytes.slice(0))});
  const pdf=await task.promise;
  try{
    if(pageNumber<1||pageNumber>pdf.numPages)throw new Error('PDF page is unavailable');
    const page=await pdf.getPage(pageNumber),natural=page.getViewport({scale:1});
    const scale=Math.min(1.5,2000/Math.max(natural.width,natural.height)),viewport=page.getViewport({scale});
    const boxes=await imageBounds(pdfjs,page,viewport);
    if(!boxes.length)return {crops:[],width:viewport.width,height:viewport.height};
    const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
    const context=canvas.getContext('2d');if(!context)throw new Error('Could not render PDF');
    await page.render({canvasContext:context,viewport}).promise;
    const crops=boxes.map(box=>{const output=document.createElement('canvas');const max=640,ratio=Math.min(1,max/Math.max(box.w,box.h));output.width=Math.max(1,Math.round(box.w*ratio));output.height=Math.max(1,Math.round(box.h*ratio));const ctx=output.getContext('2d');if(!ctx)throw new Error('Could not crop PDF image');ctx.drawImage(canvas,box.x,box.y,box.w,box.h,0,0,output.width,output.height);return {url:output.toDataURL('image/png'),box}});
    canvas.width=0;canvas.height=0;
    return {crops,width:viewport.width,height:viewport.height};
  }finally{await pdf.destroy()}
}
