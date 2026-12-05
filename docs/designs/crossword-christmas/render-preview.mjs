import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

const folder=fileURLToPath(new URL('.',import.meta.url))
const target=process.argv[2]
if(!target)throw Error('Provide output HTML path')
const layout=JSON.parse(fs.readFileSync(process.argv[3] || folder+'/best-layout.json','utf8'))
for(const p of layout.placed.filter(p=>p.image?.src?.startsWith('/crosswords/'))) {
  const source=fileURLToPath(new URL('../../../public'+p.image.src,import.meta.url))
  p.image.src='data:image/webp;base64,'+fs.readFileSync(source).toString('base64')
}
const unique=new Set()
for(const p of layout.placed)for(let i=0;i<layout.entries[p.id].word.length;i++)unique.add(`${p.x+(1-p.d)*i},${p.y+p.d*i}`)
const template=fs.readFileSync(folder+'/preview.template.html','utf8')
  .replaceAll('98 ord',`${layout.placed.length} ord`)
  .replaceAll('133 krydsninger',`${layout.crossings} krydsninger`)
  .replaceAll('571 bogstavfelter',`${unique.size} bogstavfelter`)
  .replaceAll('45 × 40',`${layout.width} × ${layout.height}`)
fs.writeFileSync(target,template.replace('__LAYOUT_DATA__',JSON.stringify(layout).replaceAll('<','\\u003c')))
console.log({target,words:layout.placed.length,crossings:layout.crossings})
