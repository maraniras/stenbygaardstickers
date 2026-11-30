import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../../..')
const manifest = JSON.parse(await fs.readFile(path.join(here, 'prompts.json'), 'utf8'))
const assets = [manifest.assets[0], { id: 'stenbygaard-stickers', ticker: 'SS', name: 'Stenbygaard Stickers' }, ...manifest.assets.slice(1)]
const output = path.join(root, 'public/market/companies')
await fs.mkdir(output, { recursive: true })
const escape = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
const composites = []
for (let i = 0; i < assets.length; i++) {
  const a = assets[i]
  const source = a.id === 'stenbygaard-stickers' ? path.join(root, 'branding/logo.png') : a.source ? path.join(here, a.source) : path.join(here, 'originals', a.id + '.png')
  await sharp(source).resize(512, 512, { fit: 'contain', background: '#00000000' }).webp({ quality: 88 }).toFile(path.join(output, (a.fileName || a.id) + '.webp'))
  const left = (i % 4) * 300, top = 120 + Math.floor(i / 4) * 310
  const words = a.name.split(' '), lines = ['']
  for (const word of words) {
    if ((lines.at(-1) + ' ' + word).trim().length > 28) lines.push(word)
    else lines[lines.length - 1] = (lines.at(-1) + ' ' + word).trim()
  }
  const card = `<svg width="300" height="310"><rect x="8" y="8" width="284" height="294" rx="22" fill="#ffffff"/><text x="25" y="38" font-family="Arial" font-size="15" font-weight="700" fill="#486549">${a.ticker}</text>${lines.map((line,n)=>`<text x="150" y="${265+n*20}" text-anchor="middle" font-family="Arial" font-size="16" font-weight="700" fill="#173323">${escape(line)}</text>`).join('')}</svg>`
  composites.push({ input: Buffer.from(card), left, top })
  if (a.id === 'run-together-aalborg') composites.push({ input: Buffer.from('<svg width="205" height="205"><rect width="205" height="205" rx="20" fill="#173323"/></svg>'), left: left + 48, top: top + 45 })
  composites.push({ input: await sharp(source).resize(205, 205, { fit: 'contain', background: '#00000000' }).png().toBuffer(), left: left + 48, top: top + 45 })
}
const heading = Buffer.from(`<svg width="1200" height="120"><text x="25" y="52" font-family="Arial" font-size="32" font-weight="700" fill="#173323">Aktiemarked · De ${assets.length} firmaer</text><text x="25" y="87" font-family="Arial" font-size="18" fill="#486549">Firmaikoner til Stenbygaardland 3.0</text></svg>`)
await sharp({ create: { width: 1200, height: 120 + Math.ceil(assets.length / 4) * 310 + 10, channels: 4, background: '#e9efe7' } }).composite([{ input: heading, left: 0, top: 0 }, ...composites]).png().toFile(path.join(here, 'oversigt.png'))
await sharp(path.join(here, 'oversigt.png')).extract({ left: 0, top: 120 + 5 * 310, width: 1200, height: 310 }).png().toFile(path.join(here, 'nye-firmaer.png'))
await sharp(path.join(here, 'nye-firmaer.png')).extract({ left: 0, top: 0, width: 600, height: 310 }).png().toFile(path.join(here, 'rettelser-v2.png'))
console.log(`Prepared ${assets.length} company icons and overview`)
