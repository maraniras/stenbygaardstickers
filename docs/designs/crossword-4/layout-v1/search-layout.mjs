import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
const out=fileURLToPath(new URL('.',import.meta.url))
fs.mkdirSync(out,{recursive:true})
const entries=JSON.parse(fs.readFileSync(out+'/word-list.json','utf8'))
let seed=15122026
const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
const S=128,O=64*S+64,key=(x,y)=>O+x+y*S
let best,bestRectangle,complete=0
// A four-word staggered seed can create an actual open 2×2 without permitting
// arbitrary touching letters. Validate the entire module, including clue cells.
const modules=[]
function validModule(ps){
 const cells=new Map(),clues=new Set(),k=(x,y)=>`${x},${y}`
 for(const p of ps){const w=entries[p.id].word;clues.add(k(p.x-(1-p.d),p.y-p.d));for(let i=0;i<w.length;i++){const x=p.x+(1-p.d)*i,y=p.y+p.d*i,id=k(x,y),c=cells.get(id)||{l:w[i],owners:[]};if(c.l!==w[i]||c.owners.some(z=>z.d===p.d))return false;c.owners.push(p);cells.set(id,c)}}
 if([...clues].some(c=>cells.has(c)))return false
 for(const [id,c]of cells){const [x,y]=id.split(',').map(Number);for(const d of [0,1]){const n=cells.get(k(x+1-d,y+d));if(n&&!c.owners.some(p=>p.d===d&&n.owners.some(q=>q.id===p.id)))return false}}
 return true
}
for(const a of entries)for(const b of entries){if(a.id===b.id||a.image||b.image)continue;const x=a.word.slice(-2),y=b.word.slice(0,2);for(const c of entries){if(c.image||!c.word.endsWith(x[0]+y[0]))continue;for(const d of entries){if(d.image||!d.word.startsWith(x[1]+y[1])||new Set([a.id,b.id,c.id,d.id]).size<4)continue;const ps=[{id:a.id,x:2-a.word.length,y:0,d:0},{id:b.id,x:0,y:1,d:0},{id:c.id,x:0,y:2-c.word.length,d:1},{id:d.id,x:1,y:0,d:1}];if(validModule(ps))modules.push(ps)}}}
console.log(JSON.stringify({openRectangleSeeds:modules.length}))
function build(previous){
 const letters=new Uint16Array(S*S),dirs=new Uint8Array(S*S),clue=new Uint8Array(S*S),ends=new Uint8Array(S*S),ownersH=new Int16Array(S*S).fill(-1),ownersV=new Int16Array(S*S).fill(-1)
 const byLetter=new Map(),occupied=[],placed=[],done=new Set()
 let minX=0,minY=0,maxX=0,maxY=0,crossings=0
 const crossWeight=70+rand()*70,areaWeight=.06+rand()*.24,wallWeight=rand()*12,noise=rand()*15
 function candidate(e,x,y,d){
  const step=d?S:1,side=d?1:S,k=key(x,y),n=e.word.length,ck=k-step
  const image=e.image?{x:x-(d===0?3:1),y:y-(d===1?3:1),width:3,height:3}:null
  if(image)for(let yy=image.y;yy<image.y+3;yy++)for(let xx=image.x;xx<image.x+3;xx++)if(letters[key(xx,yy)]||clue[key(xx,yy)])return
  const nx=Math.min(minX,image?.x??x-(d===0?1:0)),ny=Math.min(minY,image?.y??y-(d===1?1:0)),mx=Math.max(maxX,x+(d===0?n-1:0),image?image.x+2:x),my=Math.max(maxY,y+(d===1?n-1:0),image?image.y+2:y)
  const w=mx-nx+1,h=my-ny+1
  if(w>45||h>45||x < -48||y < -48||x+n*(1-d)>49||y+n*d>49)return
  if(letters[ck]||letters[k+step*n]||(clue[ck]&(1<<d)))return
  if(e.icon&&clue[ck])return
  let cross=0,walls=0
  for(let i=0;i<n;i++){
   const p=k+step*i,ch=e.word.charCodeAt(i)
   if(clue[p]||(ends[p]&(1<<d)))return
   if(letters[p]){if(letters[p]!==ch||(dirs[p]&(1<<d)))return;cross++}
   else if(letters[p-side]||letters[p+side])return
  }
  if(placed.length&&!cross)return
  return{id:e.id,x,y,d,cross,image,nx,ny,mx,my,score:cross*crossWeight-(w*h-(maxX-minX+1)*(maxY-minY+1))*areaWeight+rand()*noise}
 }
 function put(c){
  const {id,x,y,d}=c,e=entries[id],step=d?S:1,k=key(x,y)
  for(let i=0;i<e.word.length;i++){
   const p=k+step*i,ch=e.word.charCodeAt(i)
   if(!letters[p]){occupied.push(p);if(!byLetter.has(ch))byLetter.set(ch,[]);byLetter.get(ch).push(p)}
   letters[p]=ch;dirs[p]|=1<<d;(d?ownersV:ownersH)[p]=id
  }
  if(c.image)for(let yy=c.image.y;yy<c.image.y+3;yy++)for(let xx=c.image.x;xx<c.image.x+3;xx++)clue[key(xx,yy)]=3
  else if(e.icon)clue[k-step]=3
  else clue[k-step]|=1<<d
  ends[k+step*e.word.length]=3
  placed.push({id,x,y,d,...(c.image?{image:c.image}:{})});done.add(id);crossings+=c.cross
  minX=c.nx;minY=c.ny;maxX=c.mx;maxY=c.my
 }
 if(previous){const rate=.06+rand()*.34;for(const p of previous.placed)if(rand()>rate){const c=candidate(entries[p.id],p.x,p.y,p.d);if(c)put(c)}}
 if(!placed.length&&modules.length){
  const ps=modules[Math.floor(rand()*modules.length)]
  for(const p of ps){const e=entries[p.id],n=e.word.length,step=p.d?S:1,k=key(p.x,p.y);let cross=0;for(let i=0;i<n;i++)if(letters[k+step*i])cross++;put({...p,cross,nx:Math.min(minX,p.x-(1-p.d)),ny:Math.min(minY,p.y-p.d),mx:Math.max(maxX,p.x+(1-p.d)*(n-1)),my:Math.max(maxY,p.y+p.d*(n-1))})}
 }
 const order=entries.filter(e=>!done.has(e.id)).map(e=>({e,s:e.word.length+rand()*15})).sort((a,b)=>b.s-a.s).map(a=>a.e)
 if(!placed.length){const e=order.shift();put(candidate(e,0,0,rand()<.5?0:1))}
 let todo=order
 for(let pass=0;pass<4&&todo.length;pass++){
  const missed=[]
  for(const e of todo){let choice
   for(let i=0;i<e.word.length;i++)for(const p of byLetter.get(e.word.charCodeAt(i))||[]){
    const mask=dirs[p];if(mask===3)continue
    const d=mask===1?1:0,y=Math.floor(p/S)-64,x=p%S-64
    const c=candidate(e,x-(d===0?i:0),y-(d===1?i:0),d)
    if(c&&(!choice||c.score>choice.score))choice=c
   }
   if(choice)put(choice);else missed.push(e)
  }
  if(missed.length===todo.length)break;todo=missed
 }
 const width=maxX-minX+1,height=maxY-minY+1
 let walls=0,blocks2=0,blocks23=0,blocks3=0,blocks24=0
 const sameH=(a,b)=>ownersH[a]>=0&&ownersH[a]===ownersH[b],sameV=(a,b)=>ownersV[a]>=0&&ownersV[a]===ownersV[b]
 const rectangle=(p,w,h)=>{for(let y=0;y<h;y++)for(let x=0;x<w;x++){const q=p+y*S+x;if(!letters[q]||x&& !sameH(q-1,q)||y&&!sameV(q-S,q))return false}return true}
 for(const p of occupied){
  if(letters[p+1]&&!sameH(p,p+1))walls++
  if(letters[p+S]&&!sameV(p,p+S))walls++
  if(rectangle(p,2,2))blocks2++
  if(rectangle(p,2,3))blocks23++
  if(rectangle(p,3,2))blocks23++
  if(rectangle(p,3,3))blocks3++
  if(rectangle(p,2,4))blocks24++
  if(rectangle(p,4,2))blocks24++
 }
 const score=walls?-Infinity:placed.length*1e9+crossings*1e6+blocks2*1000+blocks23*3000+blocks3*10000+blocks24*4000-width*height
 return{placed,crossings,width,height,minX,minY,walls,blocks2,blocks23,blocks3,blocks24,score}
}
const started=Date.now(),trials=20000
for(let i=0;i<trials;i++){
 const v=build(best&&i%4!==0?best:undefined)
 if(v.placed.length===entries.length)complete++
 if(v.blocks2 && (!bestRectangle||v.score>bestRectangle.score)){bestRectangle=v;fs.writeFileSync(out+'/rectangle-layout.json',JSON.stringify({...v,entries},null,2))}
 if(!best||v.score>best.score){best=v;fs.writeFileSync(out+'/best-layout.json',JSON.stringify({...best,entries,search:{trials:i+1,complete,seconds:(Date.now()-started)/1000}},null,2));console.log(JSON.stringify({improved:i,words:v.placed.length,crossings:v.crossings,blocks2:v.blocks2,walls:v.walls,size:[v.width,v.height]}))}
 if((i+1)%1000===0)console.log(JSON.stringify({progress:i+1,seconds:(Date.now()-started)/1000}))
}
fs.writeFileSync(out+'/best-layout.json',JSON.stringify({...best,entries,search:{trials,complete,seconds:(Date.now()-started)/1000}},null,2))
console.log(JSON.stringify({final:true,...best,placed:best.placed.length,seconds:(Date.now()-started)/1000}))
