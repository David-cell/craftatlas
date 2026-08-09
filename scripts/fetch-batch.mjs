// Batch refetch for 345 flagged slugs; queries from queries.json (meaning-aware)
import { readFileSync, writeFileSync, existsSync, unlinkSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { setGlobalDispatcher, ProxyAgent } from 'undici';
setGlobalDispatcher(new ProxyAgent('http://127.0.0.1:7890'));

const ROOT = 'F:\\craftatlas-v2';
const IMG_DIR = join(ROOT, 'public/crafts');
const MAP_PATH = join(ROOT, 'src/data/craftImages.ts');
const STAGE = 'c:\\Users\\Administrator\\Documents\\Qoder\\2026-08-08\\chat-3\\staging';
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
    return (data.results || []).map(r => r.image).filter(Boolean).slice(0, 12);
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

const isBad = (url) => BAD_SITES.some(s => url.toLowerCase().includes(s));

const queries = JSON.parse(readFileSync(join(STAGE, 'queries.json'), 'utf8'));
const slugs = Object.keys(queries);
console.log('Total slugs to refetch:', slugs.length);

let mapText = readFileSync(MAP_PATH, 'utf8');
const isCRLF = mapText.includes('\r\n');

// 1. Remove old files + map entries
for (const slug of slugs) {
  const m = mapText.match(new RegExp(`'${slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}':\\s*'([^']+)'`));
  if (m) {
    const oldPath = join(ROOT, 'public' + m[1]);
    if (existsSync(oldPath)) unlinkSync(oldPath);
    mapText = mapText.replace(new RegExp(`\\s*'${slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}':\\s*'[^']+',`), '');
  }
}

// 2. Fetch with pool of 3
const ok = [], failed = [];
let done = 0;
async function worker(slug) {
  for (const q of queries[slug]) {
    const urls = await searchDDG(q);
    for (const u of urls) {
      if (isBad(u)) continue;
      const ext = u.match(/\.(jpe?g|png|webp)/i)?.[1] || 'jpg';
      const dest = join(IMG_DIR, `${slug}.${ext}`);
      if (await downloadImage(u, dest)) {
        ok.push({ slug, ext });
        done++;
        console.log(`[${done}/${slugs.length}] OK ${slug} (${(statSync(dest).size / 1024).toFixed(0)}KB)`);
        return;
      }
    }
  }
  failed.push(slug);
  done++;
  console.log(`[${done}/${slugs.length}] FAILED ${slug}`);
}

const queue = [...slugs];
async function runner() {
  while (queue.length) {
    const s = queue.shift();
    await worker(s);
  }
}
await Promise.all([runner(), runner(), runner()]);

// 3. Insert new map entries
for (const { slug, ext } of ok) {
  mapText = mapText.replace(
    /(export const craftImageMap[^{]*\{)/,
    `$1\n  '${slug}': '/crafts/${slug}.${ext}',`
  );
}
writeFileSync(MAP_PATH, isCRLF ? mapText.replace(/\n/g, '\r\n') : mapText);
writeFileSync(join(STAGE, 'failed.json'), JSON.stringify(failed, null, 1));
console.log(`\nDONE ok=${ok.length} failed=${failed.length}`);
if (failed.length) console.log('FAILED LIST:', failed.join(', '));
