// Re-fetch specific craft images, excluding watermark sites
import { readFileSync, writeFileSync, existsSync, unlinkSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { setGlobalDispatcher, ProxyAgent } from 'undici';
setGlobalDispatcher(new ProxyAgent('http://127.0.0.1:7890'));

const ROOT = 'F:\\craftatlas-v2';
const IMG_DIR = join(ROOT, 'public/crafts');
const MAP_PATH = join(ROOT, 'src/data/craftImages.ts');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const MIN_SIZE = 20000; // 20KB minimum

// Watermark sites to EXCLUDE
const WATERMARK_SITES = [
  'shutterstock', 'gettyimages', 'istock', 'dreamstime', '123rf', 'depositphotos',
  'alamy', 'adobestock', 'stock.adobe', 'istockphoto', 'stockphoto',
  'pond5', 'artstation', 'behance', 'pinterest', 'flickr',
  'canstock', 'vecteezy', 'freepik', 'pngtree', 'cleanpng',
  'picfair', 'stockfresh', 'imagebroker', 'imagestock', 'agefotostock',
  'superstock', 'imgur', 'watermark', 'stock-photo', 'royalty-free'
];

// Crafts to re-fetch with targeted queries
const CRAFTS_TO_REFETCH = [
  { slug: 'russian-piskun', queries: ['Russian clay whistle toy bird folk art', 'глиняная свистушка игрушка', 'Russian piskun clay whistle'] },
  { slug: 'russian-kokoshnik', queries: ['Russian kokoshnik traditional headdress ornate gold', 'кокошник русский головной убор', 'kokoshnik Russian crown jeweled'] },
  { slug: 'russian-gusli', queries: ['Russian gusli ancient psaltery string instrument wood', 'гусли русский народный инструмент', 'gusli Russian wing-shaped zither'] },
  { slug: 'russian-lapti', queries: ['Russian lapti bast shoes birch bark traditional peasant', 'лапти русские традиционные', 'lapti Russian woven bark shoes museum'] },
  { slug: 'kosiv-pottery', queries: ['Kosiv painted pottery Ukrainian Hutsul ceramic', 'Косівська кераміка розписна', 'Kosiv Ukrainian painted jug pottery'] },
  { slug: 'tajik-suzani', queries: ['Tajik suzani embroidery Central Asian textile', 'Таджикский сюзани вышивка', 'suzani Uzbek Tajik embroidered wall hanging'] },
  { slug: 'toquilla-straw', queries: ['Ecuador toquilla straw hat Panama hat weaving', 'sombrero de paja toquilla Ecuador', 'toquilla hat hand weaving craftsman'] },
  { slug: 'raquira-ceramics', queries: ['Raquira Colombian pottery ceramic figurine', 'cerámica Ráquira Colombia Boyacá', 'Raquira Colombian clay pottery traditional'] },
  { slug: 'agano-ware', queries: ['Agano ware Japanese pottery ceramic tea bowl', '_agano-yaki 鷹ノ口 陶器', 'Agano Japanese ceramic tea ceremony'] },
];

// Also search for slugs that might be different
const POSSIBLE_SLUGS = {
  'yengisar-knife': ['yengisar-knife', 'yengisar-knife-making', 'xinjiang-knife'],
  'nok-terracotta': ['nok-terracotta', 'nok-sculpture', 'nigerian-nok'],
  'minai-persian': ['minai-persian', 'minai-overglaze', 'persian-minai'],
  'villeroy-boch': ['villeroy-boch', 'villeroy-boch-ceramics'],
  'indonesian-bamboo': ['indonesian-bamboo', 'indonesian-bamboo-weaving'],
  'kingfisher': ['kingfisher-feather', 'kingfisher-inlay', 'tian-tsui', 'chinese-kingfisher'],
  'chuanbei-puppet': ['chuanbei-large-puppet', 'chuanbei-puppet', 'sichuan-puppet'],
  'straw-plaiting': ['chinese-straw-plaiting', 'caobian', 'straw-plaiting'],
  'kaifeng-embroidery': ['kaifeng-embroidery', 'bian-embroidery'],
  'banarasi-sari': ['banarasi-silk-sari', 'banarasi-sari', 'varanasi-silk'],
  'beijing-liaori': ['beijing-liaori', 'liaori-beijing'],
  'bezel-setting': ['bezel-gemstone', 'bezel-setting'],
  'pave-setting': ['pave-gemstone', 'pave-setting'],
};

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

function hasWatermark(url) {
  const lower = url.toLowerCase();
  return WATERMARK_SITES.some(site => lower.includes(site));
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
    return (data.results || []).map(r => ({ url: r.image, source: r.image || '' })).filter(r => r.url).slice(0, 25);
  } catch { return []; }
}

async function searchCommons(query) {
  try {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&list=search&srnamespace=6&srsearch=${encodeURIComponent(query)}&srlimit=15&format=json&origin=*`;
    const res = await fetch(url, { headers: { 'User-Agent': 'CraftAtlas/2.0 (educational)' } });
    if (!res.ok) return [];
    const data = await res.json();
    const results = data?.query?.search || [];
    const items = [];
    for (const r of results) {
      const title = r.title;
      if (!/\.(jpg|jpeg|png|webp)$/i.test(title)) continue;
      try {
        const infoUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=600&format=json&origin=*`;
        const infoRes = await fetch(infoUrl, { headers: { 'User-Agent': 'CraftAtlas/2.0 (educational)' } });
        const infoData = await infoRes.json();
        const info = Object.values(infoData?.query?.pages || {})[0]?.imageinfo?.[0];
        if (!info || info.width < 400 || info.height < 400) continue;
        items.push({ url: info.url, source: title });
      } catch {}
    }
    return items;
  } catch { return []; }
}

async function main() {
  console.log('Re-fetching images with watermark site exclusion');
  console.log(`Excluding ${WATERMARK_SITES.length} watermark sites\n`);

  // Read existing map
  const existingMap = {};
  if (existsSync(MAP_PATH)) {
    const mapSrc = readFileSync(MAP_PATH, 'utf8');
    const mapRe = /'([^']+)':\s*'([^']+)'/g;
    let m;
    while ((m = mapRe.exec(mapSrc)) !== null) existingMap[m[1]] = m[2];
  }

  const usedUrls = new Set(Object.values(existingMap));
  let replaced = 0, failed = 0;

  // Process known crafts
  for (let i = 0; i < CRAFTS_TO_REFETCH.length; i++) {
    const craft = CRAFTS_TO_REFETCH[i];
    console.log(`\n[${i+1}/${CRAFTS_TO_REFETCH.length}] ${craft.slug}`);
    
    // Delete old image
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
    // Try DDG
    for (const query of craft.queries) {
      if (found) break;
      const results = await searchDDG(query);
      for (const r of results) {
        if (found) break;
        if (usedUrls.has(r.url)) continue;
        if (hasWatermark(r.url)) {
          console.log(`  SKIP watermark: ${r.source.substring(0, 60)}`);
          continue;
        }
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

    // Fallback: Commons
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

    if (!found) {
      failed++;
      console.log(`  MISS`);
    }
    await new Promise(r => setTimeout(r, 200));
  }

  // Write updated map
  const entries = Object.entries(existingMap).sort(([a], [b]) => a.localeCompare(b));
  let out = '// Auto-generated by scripts/refetch-exclude-watermark.mjs\n';
  out += '// ' + new Date().toISOString().split('T')[0] + '\n';
  out += `// ${entries.length} total, ${replaced} replaced, ${failed} failed\n`;
  out += 'export const craftImageMap: Record<string, string> = {\n';
  for (const [slug, path] of entries) out += `  '${slug}': '${path}',\n`;
  out += '};\n';
  writeFileSync(MAP_PATH, out);

  console.log(`\n═══════════════════════════════════════`);
  console.log(`Done! ${replaced} replaced, ${failed} failed`);
  console.log(`Total mappings: ${entries.length}`);
  console.log(`═══════════════════════════════════════`);
}

main().catch(console.error);
