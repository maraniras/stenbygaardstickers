import fs from 'node:fs'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const folder = fileURLToPath(new URL('.', import.meta.url))
const layout = JSON.parse(fs.readFileSync(folder + '/best-layout.json', 'utf8'))
const input = JSON.parse(fs.readFileSync(folder + '/word-list.json', 'utf8'))
assert.deepEqual(layout.entries, input)
assert.equal(layout.search.trials, 20000)
assert.equal(layout.placed.length, input.length)
assert.equal(new Set(layout.placed.map(p => p.id)).size, input.length)
const cells = new Map(), clues = new Map(), key = (x,y) => `${x},${y}`
for (const p of layout.placed) {
  const entry = input[p.id]
  assert.ok(entry)
  assert.ok(p.d === 0 || p.d === 1)
  for (let i=0; i<entry.word.length; i++) {
    const x=p.x+(p.d===0?i:0), y=p.y+(p.d===1?i:0), k=key(x,y)
    const cell=cells.get(k) ?? {x,y,letter:entry.word[i],owners:[]}
    assert.equal(cell.letter, entry.word[i])
    assert.ok(!cell.owners.some(q=>q.d===p.d))
    cell.owners.push(p)
    cells.set(k,cell)
  }
  const k=key(p.x-(1-p.d),p.y-p.d)
  const group=clues.get(k) ?? []
  assert.ok(!group.some(q=>q.d===p.d))
  group.push(p)
  clues.set(k,group)
}
for (const k of clues.keys()) assert.ok(!cells.has(k), 'Clue overlaps answer')
let walls=0
for (const c of cells.values()) for (const d of [0,1]) {
  const next=cells.get(key(c.x+1-d,c.y+d))
  if(next && !c.owners.some(p=>p.d===d && next.owners.some(q=>q.id===p.id))) walls++
}
assert.equal(walls,0,'A separator would be required')
const connected=new Set([layout.placed[0].id])
for(let i=0;i<input.length;i++) for(const c of cells.values()) {
  if(c.owners.some(p=>connected.has(p.id))) for(const p of c.owners) connected.add(p.id)
}
assert.equal(connected.size,input.length)
const crossings=[...cells.values()].filter(c=>c.owners.length===2).length
assert.equal(crossings,layout.crossings)
const rectangles={}
for(const [w,h] of [[2,2],[2,3],[3,2],[3,3],[2,4],[4,2]]) {
  let count=0
  for(const origin of cells.values()) {
    let valid=true
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const cell=cells.get(key(origin.x+x,origin.y+y))
      const left=cells.get(key(origin.x+x-1,origin.y+y))
      const above=cells.get(key(origin.x+x,origin.y+y-1))
      if(!cell || (x && !cell.owners.some(p=>p.d===0 && left?.owners.some(q=>q.id===p.id))) ||
        (y && !cell.owners.some(p=>p.d===1 && above?.owners.some(q=>q.id===p.id)))) valid=false
    }
    if(valid) count++
  }
  rectangles[`${w}x${h}`]=count
}
const xs=[...cells.values()].map(c=>c.x), ys=[...cells.values()].map(c=>c.y)
for(const k of clues.keys()) {const [x,y]=k.split(',').map(Number);xs.push(x);ys.push(y)}
assert.equal(layout.width,Math.max(...xs)-Math.min(...xs)+1)
assert.equal(layout.height,Math.max(...ys)-Math.min(...ys)+1)
const audit={words:input.length,crossings,uniqueLetters:cells.size,walls,connected:true,
  width:layout.width,height:layout.height,rectangles,trials:layout.search.trials,
  completeTrials:layout.search.complete,seconds:layout.search.seconds}
const occupiedImages=new Set();let images=0;
for(const p of layout.placed)if(p.image){
 images++;const box=p.image, clueX=p.x-(1-p.d), clueY=p.y-p.d;
 assert.ok(clueX>=box.x&&clueX<box.x+box.width&&clueY>=box.y&&clueY<box.y+box.height);
 for(let y=box.y;y<box.y+box.height;y++)for(let x=box.x;x<box.x+box.width;x++){const k=key(x,y);assert.ok(!cells.has(k),'Image overlaps an answer');assert.ok(!occupiedImages.has(k),'Images overlap');assert.ok(!(clues.get(k)||[]).some(q=>q.id!==p.id),'Image overlaps another clue');assert.ok(x>=layout.minX&&x<layout.minX+layout.width&&y>=layout.minY&&y<layout.minY+layout.height);occupiedImages.add(k)}
}
assert.equal(images,7);const sesam=layout.placed.find(p=>input[p.id].word==='SESAM');assert.equal(sesam.image.y+sesam.image.height-1,sesam.y);
for(const [word,w,h]of [['BANK',3,2],['TYVESYVOGTYVE',2,3],['SLALOM',2,2],['SESAM',3,3],['ENERGIBAR',2,2],['TRI',2,2],['AMAZON',2,2]]){const p=layout.placed.find(p=>input[p.id].word===word);assert.equal(p.image.width,w);assert.equal(p.image.height,h)}
audit.images=images;audit.imageCells=occupiedImages.size;audit.sesamBottomAligned=true;
fs.writeFileSync(folder+'/audit.json',JSON.stringify(audit,null,2)+'\n')
console.log(audit)
