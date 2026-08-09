// Fix space-slugs, refetch 2 failures, then hash-dedup report
import { readFileSync, writeFileSync, existsSync, renameSync, unlinkSync, statSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { setGlobalDispatcher, ProxyAgent } from 'undici';
setGlobalDispatcher(new ProxyAgent('http://127.0.0.1:7890'));

const ROOT = 'F:\\craftatlas-v2';
const IMG_DIR = join(ROOT, 'public/crafts');
const MAP_PATH = join(ROOT, 'src/data/craftImages.ts');
const DB_PATH = join(ROOT, 'src/data/craftsDatabase.ts');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const MIN_SIZE = 25000;
const BAD_SITES = ['shutterstock','gettyimages','istock','dreamstime','123rf','depositphotos','alamy','adobestock','stock.adobe','istockphoto','stockphoto','pond5','artstation','behance','pinterest','flickr','canstock','vecteezy','freepik','pngtree','cleanpng','picfair','stockfresh','imagebroker','imagestock','agefotostock','superstock','imgur','watermark','stock-photo','royalty-free','alibaba','aliexpress','taobao','jd.com','amazon','ebay','etsy','made-in-china','dhgate','banggood','wish','temu','xiaohongshu','weibo','bilibili','douyin','tiktok','instagram','facebook','redbubble','society6','zazzle','cafepress','deviantart'];

async function searchDDG(query) {
  try {
    const tokenUrl = `https://duckduckgo.com/?q=${encodeURIComponent(query)}&iax=images&ia=images`;
    const tokenRes = await fetch(tokenUrl, { headers: { 'User-Agent': UA } });
    const tokenHtml = await tokenRes.text();
    const vqdMatch = tokenHtml.match(/vqd=['"]?([^'"&]+)/);
    if (!vqdMatch) return [];
    const apiUrl = `https://duckduckgo.com/i.js?l=us-en&o=json&q=${encodeURIComponent(query)}&vqd=${vqdMatch[1]}&f=size:Large,type:photo`;
    const apiRes = await fetch(apiUrl, { headers: { 'User-Agent': UA } });
    if (!apiRes.ok) return [];
    return ((await apiRes.json()).results || []).map(r => r.image).filter(Boolean).slice(0, 15);
  } catch { return []; }
}
async function downloadImage(url, destPath) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow' });
    if (!res.ok) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < MIN_SIZE) return false;
    const sig = buf.slice(0, 4);
    const ok = (sig[0] === 0xFF && sig[1] === 0xD8) || (sig[0] === 0x89 && sig[1] === 0x50) || (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP');
    if (!ok) return false;
    writeFileSync(destPath, buf);
    return true;
  } catch { return false; }
}
const isBad = (u) => BAD_SITES.some(s => u.toLowerCase().includes(s));
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// 1. Rename space-slugs in DB + map + file
const RENAMES = [
  ['vietnamese-vo Duc', 'vietnamese-ao-dai'],
  ['qing-glass-f enamel-guangfalang', 'qing-glass-body-enamel'],
];
let db = readFileSync(DB_PATH, 'utf8');
let map = readFileSync(MAP_PATH, 'utf8');
const isCRLF = map.includes('\r\n');
for (const [oldS, newS] of RENAMES) {
  db = db.split("slug: '" + oldS + "'").join("slug: '" + newS + "'");
  const m = map.match(new RegExp(`'${esc(oldS)}':\\s*'([^']+)'`));
  if (m) {
    const oldFile = join(ROOT, 'public' + m[1]);
    const ext = m[1].match(/\.[^.]+$/)[0];
    const newFile = join(IMG_DIR, newS + ext);
    if (existsSync(oldFile)) renameSync(oldFile, newFile);
    map = map.replace(new RegExp(`'${esc(oldS)}':\\s*'[^']+'`), `'${newS}': '/crafts/${newS}${ext}'`);
    console.log('Renamed slug+file:', oldS, '->', newS);
  }
}

// 2. Refetch 2 failures
const RETRY = [
  ['turkish-nazar', ['nazar boncugu evil eye amulet glass', 'turkish evil eye blue glass charm']],
  ['cheese-making', ['artisan cheese wheel aged cave', 'traditional cheese wheels market']],
];
for (const [slug, queries] of RETRY) {
  let found = false;
  for (const q of queries) {
    const urls = await searchDDG(q);
    console.log(`[${slug}] "${q}" -> ${urls.length}`);
    for (const u of urls) {
      if (isBad(u)) continue;
      const ext = u.match(/\.(jpe?g|png|webp)/i)?.[1] || 'jpg';
      const dest = join(IMG_DIR, `${slug}.${ext}`);
      if (await downloadImage(u, dest)) {
        map = map.replace(/(export const craftImageMap[^{]*\{)/, `$1\n  '${slug}': '/crafts/${slug}.${ext}',`);
        console.log('  OK', (statSync(dest).size / 1024).toFixed(0) + 'KB');
        found = true;
        break;
      }
    }
    if (found) break;
  }
  if (!found) console.log('  STILL FAILED', slug);
}

writeFileSync(DB_PATH, db);
writeFileSync(MAP_PATH, isCRLF ? map.replace(/\n/g, '\r\n') : map);

// 3. Hash dedup across all files
const byHash = {};
for (const f of readdirSync(IMG_DIR)) {
  const h = createHash('md5').update(readFileSync(join(IMG_DIR, f))).digest('hex');
  (byHash[h] = byHash[h] || []).push(f);
}
let dupes = 0;
for (const [h, files] of Object.entries(byHash)) {
  if (files.length > 1) { dupes++; console.log('DUP:', files.join(' == ')); }
}
console.log('dup groups:', dupes);
console.log('All done');
