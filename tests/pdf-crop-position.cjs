// Which picture of a PDF page a line points at: "Top right", "Middle left", "Bottom left"...
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {transformSync}=require('esbuild');
const code=transformSync(fs.readFileSync(path.join(__dirname,'../src/pdfReferenceImages.ts'),'utf8'),{loader:'ts',format:'cjs'}).code;
const mod={exports:{}};new Function('module','exports','require',code)(mod,mod.exports,require);
const {suggestedCrop}=mod.exports;
// A page with six pictures: two columns, three rows (as in the Abu Dhabi reference PDF).
const W=600,H=900,box=(c,r)=>({x:40+c*290,y:40+r*290,w:250,h:250});
const boxes=[box(0,0),box(1,0),box(0,1),box(1,1),box(0,2),box(1,2)];
const pick=note=>suggestedCrop(boxes,note,W,H);
assert.equal(pick('Top left Qty: 5'),0);assert.equal(pick('Top right Qty: 12 units'),1);
assert.equal(pick('Middle left Qty: 45 units'),2,'Middle left is the left picture in the middle row');
assert.equal(pick('Middle right Qty: 6 units'),3);
assert.equal(pick('Bottom left Qty: 8 units'),4);assert.equal(pick('Bottom right'),5);
assert.equal(pick('Centre left – 7 units'),2);
assert.equal(pick('third picture'),2,'a number picks that picture');
assert.equal(pick('Qty: 3'),null);
// Order of the boxes does not matter, and a page of two pictures still works.
assert.equal(suggestedCrop([...boxes].reverse(),'Middle left',W,H),3,'reversed list: same picture, new index');
const two=[{x:40,y:40,w:250,h:250},{x:310,y:40,w:250,h:250}];
assert.equal(suggestedCrop(two,'Left',W,H),0);assert.equal(suggestedCrop(two,'Right',W,H),1);
assert.equal(suggestedCrop([box(0,0)],'anything',W,H),0);
console.log('PASS: pictures are found by top, middle and bottom rows and left and right columns.');
