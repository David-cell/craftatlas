// Fetch distinct images for the 6 renamed slugs, queries reflect each craft's true meaning
import { readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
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

const isBad = (url) => BAD_SITES.some(s => url.toLowerCase().includes(s));

// Queries crafted from each craft's real meaning (final product, no people)
const TASKS = [
  ['kazakh-felt-kz', ['kazakh traditional felt carpet syrmak ornament', 'kazakhstan nomad felt rug traditional pattern']],
  ['makonde-carving-tz', ['makonde wood carving ebony sculpture', 'african ebony wood carving sculpture']],
  ['jequitinhonha-pottery', ['vale do jequitinhonha pottery ceramic figurines', 'brazilian clay ceramic figurines artesanato']],
  ['egyptian-papyrus-art', ['hand painted egyptian papyrus artwork', 'egyptian papyrus painting pharaoh art']],
  ['mongolian-felt-mn', ['mongolian traditional felt rug pattern craft', 'mongolia nomad felt embroidery ornament']],
  ['benin-bronze-bj', ['abomey brass casting benin lost wax sculpture', 'west african lost wax bronze casting sculpture']],
];

let mapText = readFileSync(MAP_PATH, 'utf8');
const isCRLF = mapText.includes('\r\n');

for (const [slug, queries] of TASKS) {
  let found = false;
  for (const q of queries) {
    if (found) break;
    const urls = await searchDDG(q);
    console.log(`[${slug}] query "${q}" -> ${urls.length} results`);
    for (const u of urls) {
      if (isBad(u)) continue;
      const ext = u.match(/\.(jpe?g|png|webp)/i)?.[1] || 'jpg';
      const dest = join(IMG_DIR, `${slug}.${ext}`);
      if (await downloadImage(u, dest)) {
        console.log(`  OK: ${slug}.${ext} ${(statSync(dest).size / 1024).toFixed(1)}KB`);
        mapText = mapText.replace(
          /(export const craftImageMap[^{]*\{)/,
          `$1\n  '${slug}': '/crafts/${slug}.${ext}',`
        );
        found = true;
        break;
      }
    }
  }
  if (!found) console.log(`  FAILED: ${slug}`);
}

writeFileSync(MAP_PATH, isCRLF ? mapText.replace(/\n/g, '\r\n') : mapText);
console.log('Done!');
