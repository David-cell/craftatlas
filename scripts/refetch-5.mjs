import { readFileSync, writeFileSync, existsSync, unlinkSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { setGlobalDispatcher, ProxyAgent } from 'undici';
setGlobalDispatcher(new ProxyAgent('http://127.0.0.1:7890'));

const ROOT = 'F:\\craftatlas-v2';
const IMG_DIR = join(ROOT, 'public/crafts');
const MAP_PATH = join(ROOT, 'src/data/craftImages.ts');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const MIN_SIZE = 25000;

const BAD_SITES = [
  'shutterstock','gettyimages','istock','dreamstime','123rf','depositphotos',
  'alamy','adobestock','stock.adobe','istockphoto','stockphoto','pond5',
  'artstation','behance','pinterest','flickr','canstock','vecteezy',
  'freepik','pngtree','cleanpng','picfair','stockfresh','imagebroker',
  'imagestock','agefotostock','superstock','imgur','watermark','stock-photo','royalty-free',
  'alibaba','aliexpress','taobao','jd.com','amazon','ebay','etsy',
  'made-in-china','dhgate','banggood','wish','temu',
  'xiaohongshu','weibo','bilibili','douyin','tiktok','instagram','facebook',
  'redbubble','society6','zazzle','cafepress','deviantart'
];

async function fetchOk(url, retries = 3) {
  for (let i = 0; i < retries; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow' });
      if (r.ok) return r;
    } catch { /* retry */ }
    await new Promise(r => setTimeout(r, 1000));
  }
  return null;
}

// DDG proper API: get vqd token then call image API
async function searchDDG(query) {
  try {
    const tokenUrl = `https://duckduckgo.com/?q=${encodeURIComponent(query)}&iax=images&ia=images`;
    const tokenRes = await fetch(tokenUrl, { headers: { 'User-Agent': UA } });
    const tokenHtml = await tokenRes.text();
    const vqdMatch = tokenHtml.match(/vqd=['"]?([^'"&]+)/);
    if (!vqdMatch) return [];
    const vqd = vqdMatch[1];
    const apiUrl = `https://duckduckgo.com/i.js?l=us-en&o=json&q=${encodeURIComponent(query)}&vqd=${vqd}&f=size:Large,type:photo`;
    const apiRes = await fetch(apiUrl, { headers: { 'User-Agent': UA } });
    if (!apiRes.ok) return [];
    const data = await apiRes.json();
    return (data.results || []).map(r => r.image).filter(Boolean).slice(0, 15);
  } catch { return []; }
}

async function downloadImage(url, destPath) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow' });
    if (!res.ok) return false;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('image') && !ct.includes('octet-stream')) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < MIN_SIZE) return false;
    const sig = buf.slice(0, 4);
    const isJpeg = sig[0] === 0xFF && sig[1] === 0xD8;
    const isPng = sig[0] === 0x89 && sig[1] === 0x50;
    const isWebp = buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP';
    if (!isJpeg && !isPng && !isWebp) return false;
    writeFileSync(destPath, buf);
    return true;
  } catch { return false; }
}

function isBad(url) {
  const low = url.toLowerCase();
  return BAD_SITES.some(s => low.includes(s));
}

const CRAFTS = [
  { slug: 'western-saddle-making', queries: ['Western saddle making traditional leather craft', 'Western saddle handmade tooling cowboy'] },
  { slug: 'zhamunie-making', queries: ['Zhamunie Tibetan lute traditional instrument', 'Tibetan drumnyen lute stringed instrument'] },
  { slug: 'mexican-palm-weaving', queries: ['Mexican palm weaving traditional hat basket', 'Sombrero de palma mexicano artesanal tejido'] },
  { slug: 'cheese-making', queries: ['Traditional cheese making artisan handmade', 'Artisan cheese production handcrafted wheel'] },
  { slug: 'iraqi-carpet', queries: ['Iraqi carpet weaving traditional Kurdish rug', 'Mesopotamian carpet handwoven wool geometric'] },
];

let mapText = readFileSync(MAP_PATH, 'utf8');
const isCRLF = mapText.includes('\r\n');

for (const craft of CRAFTS) {
  console.log(`\n=== ${craft.slug} ===`);

  // Delete old image
  const mapRe = new RegExp(`'${craft.slug}':\\s*'([^']+)'`);
  const mapM = mapText.match(mapRe);
  if (mapM) {
    const oldPath = join(ROOT, 'public' + mapM[1]);
    if (existsSync(oldPath)) {
      const sz = (statSync(oldPath).size / 1024).toFixed(1);
      unlinkSync(oldPath);
      console.log(`  Deleted old: ${sz}KB`);
      mapText = mapText.replace(new RegExp(`\\s*'${craft.slug}':\\s*'[^']+',?\\s*\\n`), '\n');
    }
  }

  // Search and download
  let found = false;
  for (const q of craft.queries) {
    if (found) break;
    console.log(`  Searching: ${q}`);
    const urls = await searchDDG(q);
    console.log(`  Found ${urls.length} results`);
    for (const u of urls) {
      if (isBad(u)) { console.log(`  Skip (bad site): ${u.substring(0, 60)}`); continue; }
      const ext = u.match(/\.(jpe?g|png|webp)/i)?.[1] || 'jpg';
      const dest = join(IMG_DIR, `${craft.slug}.${ext}`);
      const ok = await downloadImage(u, dest);
      if (ok) {
        const sz = (statSync(dest).size / 1024).toFixed(1);
        console.log(`  OK: ${sz}KB`);
        const imgPath = `/crafts/${craft.slug}.${ext}`;
        // Add to map - insert after the opening brace
        if (!mapText.includes(`'${craft.slug}'`)) {
          mapText = mapText.replace(
            /(export const craftImageMap[^{]*\{)/,
            `$1\n  '${craft.slug}': '${imgPath}',`
          );
        }
        found = true;
        break;
      }
    }
  }
  if (!found) console.log(`  FAILED`);
}

const mapOut = isCRLF ? mapText.replace(/\n/g, '\r\n') : mapText;
writeFileSync(MAP_PATH, mapOut);
console.log('\nDone!');
