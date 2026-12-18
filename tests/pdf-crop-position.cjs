// Which picture of a PDF page a line points at: "Top right", "Middle left", "Bottom left"...
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {transformSync}=require('esbuild');
const code=transformSync(fs.readFileSync(path.join(__dirname,'../src/pdfReferenceImages.ts'),'utf8'),{loader:'ts',format:'cjs'}).code;
const mod={exports:{}};new Function('module','exports','require',code)(mod,mod.exports,require);
const {suggestedCrop,pictureNumber,readingOrder}=mod.exports;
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
// "Image 1", "picture #2", "3rd photo": the number names the picture, in reading order.
const five=[box(0,0),box(1,0),box(0,1),box(1,1),box(0,2)];
for(const [note,n] of [['Image 1: Ergonomic high-back chair',1],['image 2 - blue shell chair',2],['Picture #3',3],['the 4th photo',4],['Photo no. 5: leather',5],['IMG 2',2],['fifth image',5],['Image No 1',1]])assert.equal(pictureNumber(note),n,note);
assert.equal(pictureNumber('Office chair, 5-star base'),null);assert.equal(pictureNumber('Qty: 45 units'),null);
for(const [note,i] of [['Image 1: Ergonomic high-back office chair with headrest',0],['Image 2: Blue shell chair',1],['Image 3: black mesh',2],['Image 4: bar stool',3],['Image 5: tan leather',4]])assert.equal(suggestedCrop(five,note,W,H),i,note);
assert.equal(suggestedCrop(five,'Image 9',W,H),null,'no such picture, no guess');
// Neighbours in one row stay in order even when one picture starts a few pixels higher.
const jitter=readingOrder([{x:300,y:38,w:250,h:250},{x:40,y:42,w:250,h:250}]);assert.deepEqual(jitter.map(b=>b.x),[40,300],'left before right');
console.log('PASS: pictures are found by top, middle and bottom rows and left and right columns.');
