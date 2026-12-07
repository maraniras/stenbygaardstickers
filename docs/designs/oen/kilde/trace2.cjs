const sharp=require(require.resolve('sharp',{paths:['C:/Git/StenbygaardStickers']}));
const fs=require('fs');
const [src,out,photoOut]=process.argv.slice(2);
const W=250,P=20;
function trace(data,w,h,thr){
  const inside=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&data[y*w+x]>thr;
  let sx=-1,sy=-1;
  {const x=Math.floor(w/2);for(let y=0;y<h;y++)if(inside(x,y)){sx=x;sy=y;break;}}
  const dirs=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
  let pts=[[sx,sy]],cx=sx,cy=sy,d=1;
  for(let i=0;i<40000;i++){let f=false;
    for(let k=0;k<8;k++){const nd=(d+6+k)%8,nx=cx+dirs[nd][0],ny=cy+dirs[nd][1];
      if(inside(nx,ny)){cx=nx;cy=ny;d=nd;f=true;break;}}
    if(!f||(cx===sx&&cy===sy))break; pts.push([cx,cy]);}
  function rdp(p,e){if(p.length<3)return p;const a=p[0],b=p[p.length-1];let md=0,mi=0;
    for(let i=1;i<p.length-1;i++){const[x,y]=p[i];const dx=b[0]-a[0],dy=b[1]-a[1];const L=Math.hypot(dx,dy)||1;
      const dd=Math.abs(dy*x-dx*y+b[0]*a[1]-b[1]*a[0])/L;if(dd>md){md=dd;mi=i;}}
    if(md>e){const l=rdp(p.slice(0,mi+1),e),r=rdp(p.slice(mi),e);return l.slice(0,-1).concat(r);}return[a,b];}
  console.log("raw",pts.length,"start",sx,sy,"count",[...data].filter(v=>v>thr).length);const half=Math.floor(pts.length/2);
  return rdp(pts.slice(0,half+1),0.7).slice(0,-1).concat(rdp(pts.slice(half),0.7)).map(([x,y])=>[x-P,y-P]);
}
(async()=>{
  const base=sharp(src).ensureAlpha().resize(W).extend({top:P,bottom:P,left:P,right:P,background:{r:0,g:0,b:0,alpha:0}}).extractChannel(3);
  const raw=await base.raw().toBuffer({resolveWithObject:true});const N=raw.info.width;const A=Buffer.from(raw.data);
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const ex=(x-P-135)/128,ey=(y-P-110)/140;if(ex*ex+ey*ey>1)A[y*N+x]=0;}
  const buf=await sharp(A,{raw:{width:N,height:N,channels:1}}).png().toBuffer();
  const get=async s=>{const r=await sharp(buf).blur(s).extractChannel(0).raw().toBuffer({resolveWithObject:true});return r;};
  const g=await get(1.6), s=await get(4);console.log(g.info,s.info);
  const grass=trace(g.data,g.info.width,g.info.height,128);
  const sand=trace(s.data,s.info.width,s.info.height,35);
  fs.writeFileSync(out,JSON.stringify({grass,sand}));
  const photo=await sharp(src).resize(W).webp({quality:70}).toBuffer();
  fs.writeFileSync(photoOut,photo.toString('base64'));
  console.log(grass.length,sand.length,photo.length);
})();
