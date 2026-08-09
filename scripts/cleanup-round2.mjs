// Round 2: re-fetch the 5 images that failed visual verification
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
  { slug: 'myanmar-longyi', queries: ['longyi Myanmar traditional dress man wearing', 'Myanmar longyi street market fabric'] },
  { slug: 'chinese-mortise-tenon', queries: ['mortise tenon joint wood closeup', 'traditional Chinese wooden architecture joint carpentry'] },
  { slug: 'clinker-boat', queries: ['clinker built wooden boat hull planks', 'lapstrake wooden rowing boat'] },
  { slug: 'tokyo-edo-kiriko', queries: ['Edo kiriko glass blue cut crystal', 'Japanese cut glass crystal kiriko pattern'] },
  { slug: 'pipa-making', queries: ['Chinese pipa instrument museum collection', 'pipa lute traditional Chinese instrument wood'] },
];

let mapText = readFileSync(MAP_PATH, 'utf8');
const isCRLF = mapText.includes('\r\n');

for (const craft of CRAFTS) {
  console.log(`\n=== ${craft.slug} ===`);
  const mapRe = new RegExp(`'${craft.slug}':\\s*'([^']+)'`);
  const mapM = mapText.match(mapRe);
  if (mapM) {
    const oldPath = join(ROOT, 'public' + mapM[1]);
    if (existsSync(oldPath)) {
      unlinkSync(oldPath);
      console.log('  Deleted old');
    }
    mapText = mapText.replace(new RegExp(`\\s*'${craft.slug}':\\s*'[^']+',`), '');
  }

  let found = false;
  for (const q of craft.queries) {
    if (found) break;
    const urls = await searchDDG(q);
    console.log(`  [${q}] ${urls.length} results`);
    for (const u of urls) {
      if (isBad(u)) continue;
      const ext = u.match(/\.(jpe?g|png|webp)/i)?.[1] || 'jpg';
      const dest = join(IMG_DIR, `${craft.slug}.${ext}`);
      if (await downloadImage(u, dest)) {
        console.log(`  OK: ${(statSync(dest).size / 1024).toFixed(1)}KB`);
        mapText = mapText.replace(
          /(export const craftImageMap[^{]*\{)/,
          `$1\n  '${craft.slug}': '/crafts/${craft.slug}.${ext}',`
        );
        found = true;
        break;
      }
    }
  }
  if (!found) console.log('  FAILED');
}

writeFileSync(MAP_PATH, isCRLF ? mapText.replace(/\n/g, '\r\n') : mapText);
console.log('\nDone!');
