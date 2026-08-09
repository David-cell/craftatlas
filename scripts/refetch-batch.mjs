import { readFileSync, writeFileSync, existsSync, unlinkSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { setGlobalDispatcher, ProxyAgent } from 'undici';
setGlobalDispatcher(new ProxyAgent('http://127.0.0.1:7890'));

const ROOT = 'F:\\craftatlas-v2';
const IMG_DIR = join(ROOT, 'public/crafts');
const MAP_PATH = join(ROOT, 'src/data/craftImages.ts');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';
const MIN_SIZE = 25000;

const BAD_SITES = [
  'shutterstock','gettyimages','istock','dreamstime','123rf','depositphotos',
  'alamy','adobestock','stock.adobe','istockphoto','stockphoto','pond5',
  'artstation','behance','pinterest','flickr','canstock','vecteezy',
  'freepik','pngtree','cleanpng','picfair','stockfresh','imagebroker',
  'imagestock','agefotostock','superstock','imgur','watermark','stock-photo','royalty-free',
  'alibaba','aliexpress','taobao','jd.com','amazon','ebay','etsy',
  'made-in-china','dhgate','banggood','wish','temu',
  'sohu.com','163.com','sina.com','baidu.com','zhihu.com','bilibili.com',
  'toutiao.com','douyin.com','xiaohongshu.com','weibo.com',
  'blogspot','wordpress.com','medium.com','tumblr.com','wixsite',
  'deviantart','500px','unsplash','pexels','pixabay'
];

const CRAFTS = [
  { slug: 'khadi-handspun', queries: ['Khadi handspun handloom cotton cloth India Gandhi charkha', 'khadi fabric weaving traditional Indian', 'khadi cloth handwoven cotton texture close-up'] },
  { slug: 'chuanbei-damuxi', queries: ['Chuanbei large puppet Sichuan Chinese traditional rod puppet', '川北大木偶 杖头木偶 表演', 'Chinese giant rod puppet traditional performance'] },
  { slug: 'jianchuan-woodcarving', queries: ['Jianchuan wood carving Bai ethnic Yunnan Chinese traditional', '剑川木雕 白族 云南', 'Jianchuan Bai woodcarving architectural decoration'] },
  { slug: 'agano-yaki', queries: ['Agano ware Japanese pottery ceramic tea bowl Agano-yaki', '上野焼 陶器 茶碗', 'Agano yaki traditional Japanese ceramic craft'] },
  { slug: 'zibo-yudianyou', queries: ['Zibo oil spot glaze Chinese ceramic yudian you teabowl', '淄博雨点釉 陶瓷 茶碗', 'Zibo oil drop glaze traditional Chinese pottery'] },
  { slug: 'ethiopian-shemma', queries: ['Ethiopian shemma cotton traditional white woven cloth netela', 'Ethiopian traditional cotton weaving shemma textile', 'Ethiopian habesha kemis cotton fabric handwoven'] },
  { slug: 'oshima-tsumugi', queries: ['Oshima tsumugi silk Japanese kasuse mud-dyed textile Amami', '大島紬 泥染 絹 伝統工芸', 'Oshima tsumugi traditional Japanese silk weaving craft'] },
  { slug: 'kashmir-embroidery', queries: ['Kashmiri sozni embroidery needlework pashmina shawl detail', 'Kashmir sozni hand embroidery fine needlework', 'Kashmiri traditional embroidery close-up stitch detail'] },
  { slug: 'jingdezhen-qinghua', queries: ['Jingdezhen blue and white porcelain traditional Chinese ceramic vase', '景德镇青花瓷 传统 手绘', 'Jingdezhen qinghua blue white porcelain handpainted craft'] },
];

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

function isBadSource(url) {
  const lower = url.toLowerCase();
  return BAD_SITES.some(s => lower.includes(s));
}

function likelyHasText(url, title) {
  const combined = (url + ' ' + title).toLowerCase();
  const patterns = ['text','label','logo','banner','poster','flyer','brochure','advertisement','ad-','promo','sale','discount','price','buy-now','hot-sale','new-arrival','featured','sponsored','watermark','copyright','registration','signboard','signage'];
  return patterns.some(p => combined.includes(p));
}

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
    return (data.results || []).map(r => ({ url: r.image, title: r.title || '' })).filter(r => r.url).slice(0, 30);
  } catch { return []; }
}

async function searchCommons(query) {
  try {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&list=search&srnamespace=6&srsearch=${encodeURIComponent(query)}&srlimit=10&format=json&origin=*`;
    const res = await fetch(url, { headers: { 'User-Agent': 'CraftAtlas/2.0' } });
    if (!res.ok) return [];
    const data = await res.json();
    const results = data?.query?.search || [];
    const items = [];
    for (const r of results) {
      const title = r.title;
      if (!/\.(jpg|jpeg|png|webp)$/i.test(title)) continue;
      try {
        const infoUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=600&format=json&origin=*`;
        const infoRes = await fetch(infoUrl, { headers: { 'User-Agent': 'CraftAtlas/2.0' } });
        const infoData = await infoRes.json();
        const info = Object.values(infoData?.query?.pages || {})[0]?.imageinfo?.[0];
        if (!info || info.width < 400 || info.height < 400) continue;
        items.push({ url: info.url, title });
      } catch {}
    }
    return items;
  } catch { return []; }
}

async function main() {
  const existingMap = {};
  const mapSrc = readFileSync(MAP_PATH, 'utf8');
  const mapRe = /'([^']+)':\s*'([^']+)'/g;
  let m;
  while ((m = mapRe.exec(mapSrc)) !== null) existingMap[m[1]] = m[2];

  const usedUrls = new Set(Object.values(existingMap));
  let replaced = 0, failed = 0;

  for (let i = 0; i < CRAFTS.length; i++) {
    const craft = CRAFTS[i];
    console.log(`\n[${i+1}/${CRAFTS.length}] ${craft.slug}`);

    const oldPath = existingMap[craft.slug];
    if (oldPath) {
      const fullPath = join(ROOT, 'public' + oldPath);
      if (existsSync(fullPath)) {
        const stat = statSync(fullPath);
        console.log(`  Deleted old: ${(stat.size/1024).toFixed(1)}KB`);
        unlinkSync(fullPath);
        delete existingMap[craft.slug];
      }
    }

    let found = false;
    for (const query of craft.queries) {
      if (found) break;
      const results = await searchDDG(query);
      for (const r of results) {
        if (found) break;
        if (usedUrls.has(r.url)) continue;
        if (isBadSource(r.url)) { console.log(`  SKIP bad: ${r.url.substring(0, 50)}`); continue; }
        if (likelyHasText(r.url, r.title)) { console.log(`  SKIP text: ${(r.title || r.url).substring(0, 50)}`); continue; }
        const ext = r.url.includes('.png') ? 'png' : 'jpg';
        const destPath = join(IMG_DIR, `${craft.slug}.${ext}`);
        const ok = await downloadImage(r.url, destPath);
        if (ok) {
          existingMap[craft.slug] = `/crafts/${craft.slug}.${ext}`;
          usedUrls.add(r.url);
          replaced++;
          const stat = statSync(destPath);
          console.log(`  OK: ${(stat.size/1024).toFixed(1)}KB`);
          found = true;
        }
      }
      await new Promise(r => setTimeout(r, 300));
    }

    if (!found) {
      for (const query of craft.queries.slice(0, 2)) {
        if (found) break;
        const results = await searchCommons(query);
        for (const r of results) {
          if (found) break;
          if (usedUrls.has(r.url)) continue;
          const ext = r.url.includes('.png') ? 'png' : 'jpg';
          const destPath = join(IMG_DIR, `${craft.slug}.${ext}`);
          const ok = await downloadImage(r.url, destPath);
          if (ok) {
            existingMap[craft.slug] = `/crafts/${craft.slug}.${ext}`;
            usedUrls.add(r.url);
            replaced++;
            const stat = statSync(destPath);
            console.log(`  OK commons: ${(stat.size/1024).toFixed(1)}KB`);
            found = true;
          }
        }
        await new Promise(r => setTimeout(r, 250));
      }
    }

    if (!found) { failed++; console.log('  MISS'); }
    await new Promise(r => setTimeout(r, 200));
  }

  const entries = Object.entries(existingMap).sort(([a], [b]) => a.localeCompare(b));
  let out = '// Auto-generated\n';
  out += '// ' + new Date().toISOString().split('T')[0] + '\n';
  out += `// ${entries.length} total\n`;
  out += 'export const craftImageMap: Record<string, string> = {\n';
  for (const [slug, path] of entries) out += `  '${slug}': '${path}',\n`;
  out += '};\n';
  writeFileSync(MAP_PATH, out);
  console.log(`\nDone! ${replaced} replaced, ${failed} failed. Total: ${entries.length}`);
}

main().catch(console.error);
