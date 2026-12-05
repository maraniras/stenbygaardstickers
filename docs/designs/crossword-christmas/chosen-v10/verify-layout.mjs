import fs from 'node:fs'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

const folder = fileURLToPath(new URL('.', import.meta.url))
const layout = JSON.parse(fs.readFileSync(folder + '/best-layout.json', 'utf8'))
const input = JSON.parse(fs.readFileSync(folder + '/word-list.json', 'utf8'))
assert.deepEqual(layout.entries, input)
assert.equal(layout.search.trials, 0)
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
fs.writeFileSync(folder+'/audit.json',JSON.stringify(audit,null,2)+'\n')
console.log(audit)

const imageCells=new Set();let images=0;
for(const p of layout.placed)if(p.image){
 images++;const b=p.image,cx=p.x-(1-p.d),cy=p.y-p.d;assert(b.width>=3&&b.height>=3);assert(cx>=b.x&&cx<b.x+b.width&&cy>=b.y&&cy<b.y+b.height);
 for(let y=b.y;y<b.y+b.height;y++)for(let x=b.x;x<b.x+b.width;x++){const id=key(x,y);assert(!cells.has(id),'Image overlaps a letter');assert(!imageCells.has(id),'Image overlap');assert(!(clues.get(id)||[]).some(q=>q.id!==p.id),'Image covers another clue');assert(x>=layout.minX&&x<layout.minX+layout.width&&y>=layout.minY&&y<layout.minY+layout.height);imageCells.add(id)}
}
assert.equal(images,5);const snow=layout.placed.find(p=>input[p.id].word==='SNEDRIVE');assert.equal(snow.image.y+snow.image.height-1,snow.y);console.log({images,imageCells:imageCells.size,snedriveBottomAligned:true});
