// CraftAtlas v2 — Smart image refetcher v4
// Strategy: Understand each craft first → build targeted queries → DDG primary + fallbacks
// Processes ALL crafts, global URL dedup, portrait filtering
// Usage: node scripts/refetch-images-v4.mjs

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setGlobalDispatcher, ProxyAgent } from 'undici';
setGlobalDispatcher(new ProxyAgent('http://127.0.0.1:7890'));

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DB_PATH = join(ROOT, 'src/data/craftsDatabase.ts');
const IMG_DIR = join(ROOT, 'public/crafts');
const MAP_PATH = join(ROOT, 'src/data/craftImages.ts');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

// ─── Parse database ───
function parseCrafts(src) {
  const re = /\{\s*slug:\s*'([^']+)',\s*nameZh:\s*'([^']*)',\s*nameEn:\s*'([^']*)'/g;
  const crafts = [];
  let m;
  while ((m = re.exec(src)) !== null) crafts.push({ slug: m[1], nameZh: m[2], nameEn: m[3] });
  return crafts;
}

// ─── Download & validate image ───
async function downloadImage(url, destPath) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow' });
    if (!res.ok) return false;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('image') && !ct.includes('octet-stream')) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 5000) return false;
    // Validate JPEG/PNG/WebP magic bytes
    const sig = buf.slice(0, 4);
    const isJpeg = sig[0] === 0xFF && sig[1] === 0xD8;
    const isPng = sig[0] === 0x89 && sig[1] === 0x50;
    const isWebp = buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP';
    if (!isJpeg && !isPng && !isWebp) return false;
    writeFileSync(destPath, buf);
    return true;
  } catch { return false; }
}

// ─── Portrait filter ───
function isLikelyPortrait(url) {
  const lower = url.toLowerCase();
  const portraitKw = ['portrait', 'photo_of', 'photograph_of', 'self_portrait', 'headshot',
    '_person', '_people', '_woman_', '_man_', '_girl', '_boy', 'wearing', 'holding', 'posing',
    'face', 'smiling', 'mugshot', 'stock-photo-', 'shutterstock', 'gettyimages', 'istockphoto'];
  const craftKw = ['weaving', 'loom', 'fabric', 'textile', 'pottery', 'ceramic', 'vase', 'bowl',
    'carving', 'sculpture', 'embroidery', 'lacquer', 'glass', 'metal', 'basket', 'hat', 'shoe',
    'instrument', 'tool', 'workshop', 'craft', 'pattern', 'brocade', 'silk', 'dye', 'glaze',
    'porcelain', 'shirt', 'skirt', 'dress', 'cloth', 'boat', 'bridge', 'bell', 'sword', 'knife',
    'drum', 'flute', 'guitar', 'violin', 'pot', 'plate', 'cup', 'jar', 'kite', 'mask', 'rug',
    'carpet', 'tapestry', 'quilt', 'batik', 'ikat', 'batik', 'indigo', 'paper', 'lantern',
    'furniture', 'chair', 'table', 'screen', 'panel', 'tile', 'mosaic', 'jade', 'amber',
    'enamel', 'cloisonn', 'silver', 'gold', 'bronze', 'copper', 'iron', 'tin', 'wood'];
  if (craftKw.some(k => lower.includes(k))) return false;
  return portraitKw.some(k => lower.includes(k));
}

// ─── Source: DuckDuckGo Image Search ───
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

// ─── Source: Wikimedia Commons ───
async function searchCommons(query) {
  try {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&list=search&srnamespace=6&srsearch=${encodeURIComponent(query)}&srlimit=10&format=json&origin=*`;
    const res = await fetch(url, { headers: { 'User-Agent': 'CraftAtlas/2.0 (educational)' } });
    if (!res.ok) return [];
    const data = await res.json();
    const results = data?.query?.search || [];
    const items = [];
    for (const r of results) {
      const title = r.title;
      if (!/\.(jpg|jpeg|png|webp)$/i.test(title)) continue;
      if (isLikelyPortrait(title)) continue;
      try {
        const infoUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=400&format=json&origin=*`;
        const infoRes = await fetch(infoUrl, { headers: { 'User-Agent': 'CraftAtlas/2.0 (educational)' } });
        const infoData = await infoRes.json();
        const info = Object.values(infoData?.query?.pages || {})[0]?.imageinfo?.[0];
        if (!info || info.width < 200 || info.height < 200) continue;
        items.push({ url: info.thumburl || info.url, title });
      } catch {}
    }
    return items;
  } catch { return []; }
}

// ─── Source: Wikipedia summary (for understanding + thumbnail) ───
async function wikiSummary(title, lang = 'en') {
  try {
    const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'CraftAtlas/2.0 (educational)' } });
    if (!res.ok) return null;
    const data = await res.json();
    return {
      title: data.title,
      description: data.description || '',
      extract: data.extract || '',
      thumbnail: data.thumbnail?.source || null,
    };
  } catch { return null; }
}

// ─── Source: Wikipedia search ───
async function wikiSearch(query, lang = 'en') {
  try {
    const url = `https://${lang}.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(query)}&limit=5&namespace=0&format=json&origin=*`;
    const res = await fetch(url, { headers: { 'User-Agent': 'CraftAtlas/2.0 (educational)' } });
    if (!res.ok) return [];
    const data = await res.json();
    return data[1] || [];
  } catch { return []; }
}

// ─── Categorize craft by slug/name ───
function categorize(craft) {
  const s = craft.slug.toLowerCase();
  const n = craft.nameEn.toLowerCase();
  const categories = [];
  if (s.includes('embroidery') || s.includes('stitch') || s.includes('shu-emb') || s.includes('yue-emb') || s.includes('xiang-emb') || s.includes('su-emb'))
    categories.push('embroidery');
  if (s.includes('weaving') || s.includes('textile') || s.includes('silk') || s.includes('brocade') || s.includes('ikat') || s.includes('batik') || s.includes('kente') || s.includes('kente') || s.includes('jogakbo') || s.includes('hanbok') || s.includes('sinh') || s.includes('longyi') || s.includes('matmi') || s.includes('yuzen') || s.includes('hakata') || s.includes('shibori') || s.includes('tie-dye') || s.includes('tapa') || s.includes('barkcloth') || s.includes('adire') || s.includes('bogolan') || s.includes('mud-cloth') || s.includes('wayuu') || s.includes('mochila') || s.includes('macrame') || s.includes('fiber') || s.includes('tapestry') || s.includes('knotting'))
    categories.push('textile');
  if (s.includes('ceramic') || s.includes('pottery') || s.includes('yaki') || s.includes('celadon') || s.includes('porcelain') || s.includes('terracotta') || s.includes('faience') || s.includes('earthenware') || s.includes('majolica') || s.includes('stoneware') || s.includes('fazhua') || s.includes('fahua') || s.includes('yudianyou') || s.includes('qinghua') || s.includes('fencai') || s.includes('doucai') || s.includes('youseyu') || s.includes('qingbai') || s.includes('white') || s.includes('carved'))
    categories.push('ceramic');
  if (s.includes('lacquer'))
    categories.push('lacquer');
  if (s.includes('wood') || s.includes('timber') || s.includes('carving') || s.includes('dougong') || s.includes('mortise') || s.includes('kumiko') || s.includes('sashimono') || s.includes('magemono') || s.includes('bentwood') || s.includes('boat') || s.includes('bridge'))
    categories.push('wood');
  if (s.includes('silver') || s.includes('metal') || s.includes('bronze') || s.includes('copper') || s.includes('iron') || s.includes('tin') || s.includes('gold') || s.includes('cloisonne') || s.includes('damascen') || s.includes('ivory') || s.includes('amber') || s.includes('emerald') || s.includes('gem') || s.includes('jewel') || s.includes('badge') || s.includes('medal') || s.includes('kundan') || s.includes('chasing') || s.includes('inlay') || s.includes('kingfisher') || s.includes('oxidation') || s.includes('faberge') || s.includes('tuareg') || s.includes('bell'))
    categories.push('metal');
  if (s.includes('glass') || s.includes('crystal') || s.includes('stained') || s.includes('faience') || s.includes('shippo') || s.includes('enamel') || s.includes('liaori') || s.includes('liaoli') || s.includes('lalique') || s.includes('tiffany'))
    categories.push('glass');
  if (s.includes('leather'))
    categories.push('leather');
  if (s.includes('bamboo') || s.includes('rattan') || s.includes('basket') || s.includes('straw') || s.includes('palm') || s.includes('corn-husk') || s.includes('willow') || s.includes('raffia') || s.includes('sisal') || s.includes('net') || s.includes('grass'))
    categories.push('basketry');
  if (s.includes('instrument') || s.includes('pipa') || s.includes('erhu') || s.includes('guzheng') || s.includes('suona') || s.includes('dizi') || s.includes('xiao') || s.includes('shamisen') || s.includes('gayageum') || s.includes('rewapu') || s.includes('mandolin') || s.includes('guitar') || s.includes('violin'))
    categories.push('instrument');
  if (s.includes('brewing') || s.includes('sauce') || s.includes('ham') || s.includes('pastry') || s.includes('vinegar') || s.includes('beer') || s.includes('zongzi') || s.includes('mooncake') || s.includes('tortilla') || s.includes('bread') || s.includes('masala') || s.includes('sourdough') || s.includes('jiuqu') || s.includes('century-egg') || s.includes('popcorn') || s.includes('jiaozi') || s.includes('natto') || s.includes('huangjiu'))
    categories.push('food');
  if (s.includes('paper') || s.includes('kirigami') || s.includes('origami') || s.includes('zha'))
    categories.push('paper');
  if (s.includes('kite'))
    categories.push('kite');
  if (s.includes('jade'))
    categories.push('jade');
  if (s.includes('mask'))
    categories.push('mask');
  if (s.includes('sword') || s.includes('knife') || s.includes('kukri'))
    categories.push('blade');
  if (categories.length === 0) categories.push('general');
  return categories;
}

// ─── Build smart search queries based on understanding ───
function buildSmartQueries(craft, wikiInfo) {
  const queries = [];
  const cats = categorize(craft);
  const cat = cats[0];

  // Base query: English name
  queries.push(craft.nameEn);
  // Chinese name query (very effective for Chinese crafts)
  if (craft.nameZh) queries.push(craft.nameZh);

  // Category-enhanced queries
  const catKeywords = {
    embroidery: 'embroidery artwork',
    textile: 'textile weaving fabric',
    ceramic: 'ceramic pottery',
    lacquer: 'lacquerware',
    wood: 'woodcraft woodworking',
    metal: 'metalwork handicraft',
    glass: 'glass art craft',
    leather: 'leather craft handmade',
    basketry: 'basket weaving handmade',
    instrument: 'musical instrument traditional',
    food: 'traditional food handmade',
    paper: 'paper art craft',
    kite: 'traditional kite',
    jade: 'jade carving',
    mask: 'traditional mask craft',
    blade: 'traditional sword forging',
    general: 'traditional craft handmade',
  };

  // Add category-specific English query
  const coreName = craft.nameEn.replace(/\s*(Making|Craft|Art|Traditional|Handmade)/gi, '').trim();
  if (catKeywords[cat]) {
    queries.push(`${coreName} ${catKeywords[cat]}`);
  }

  // Chinese + category query
  if (craft.nameZh && catKeywords[cat]) {
    queries.push(`${craft.nameZh} ${catKeywords[cat].split(' ')[0]}`);
  }

  // If we got Wikipedia info, use the description for a more targeted query
  if (wikiInfo) {
    const desc = wikiInfo.description || wikiInfo.extract || '';
    if (desc.length > 10) {
      // Extract key terms from Wikipedia description
      const keyTerms = desc.split(/[,;()]/).slice(0, 2).join(' ').trim();
      if (keyTerms.length > 5 && keyTerms.length < 80) {
        queries.push(`${craft.nameEn} ${keyTerms}`);
      }
    }
  }

  // Deduplicate and filter
  return [...new Set(queries.filter(q => q.length > 2))].slice(0, 6);
}

// ─── Main ───
async function main() {
  console.log('CraftAtlas v4 — Smart image refetcher');
  console.log('Strategy: Understand → Smart queries → DDG primary + fallbacks\n');

  const dbSrc = readFileSync(DB_PATH, 'utf8');
  const allCrafts = parseCrafts(dbSrc);
  console.log(`Total crafts: ${allCrafts.length}`);

  // Read existing image map
  const existingMap = {};
  if (existsSync(MAP_PATH)) {
    const mapSrc = readFileSync(MAP_PATH, 'utf8');
    const mapRe = /'([^']+)':\s*'([^']+)'/g;
    let m;
    while ((m = mapRe.exec(mapSrc)) !== null) existingMap[m[1]] = m[2];
  }

  // Global URL dedup set — track ALL used URLs
  const usedUrls = new Set(Object.values(existingMap));

  // Also track content hashes for near-duplicate detection
  const usedContentHashes = new Set();

  let fetched = 0, skipped = 0, notFound = 0;

  for (let i = 0; i < allCrafts.length; i++) {
    const craft = allCrafts[i];
    let found = false;

    // ─── Step 1: Understand the craft via Wikipedia ───
    let wikiInfo = null;
    const wikiResults = await wikiSearch(craft.nameEn, 'en');
    if (wikiResults.length > 0) {
      wikiInfo = await wikiSummary(wikiResults[0], 'en');
    }
    if (!wikiInfo && craft.nameZh) {
      const zhResults = await wikiSearch(craft.nameZh, 'zh');
      if (zhResults.length > 0) {
        wikiInfo = await wikiSummary(zhResults[0], 'zh');
      }
    }
    await new Promise(r => setTimeout(r, 150));

    // If Wikipedia has a good thumbnail and we don't have one yet, use it
    if (wikiInfo?.thumbnail && !usedUrls.has(wikiInfo.thumbnail)) {
      const ext = wikiInfo.thumbnail.includes('.png') ? 'png' : 'jpg';
      const destPath = join(IMG_DIR, `${craft.slug}.${ext}`);
      const ok = await downloadImage(wikiInfo.thumbnail, destPath);
      if (ok) {
        existingMap[craft.slug] = `/crafts/${craft.slug}.${ext}`;
        usedUrls.add(wikiInfo.thumbnail);
        fetched++;
        console.log(`[${i+1}/${allCrafts.length}] OK (wiki): ${craft.slug} <- ${wikiInfo.title}`);
        found = true;
      }
    }
    await new Promise(r => setTimeout(r, 150));

    // ─── Step 2: Build smart queries based on understanding ───
    const queries = buildSmartQueries(craft, wikiInfo);

    // ─── Step 3: Search DuckDuckGo (primary source) ───
    if (!found) {
      for (const query of queries) {
        if (found) break;
        const urls = await searchDDG(query + ' traditional handmade craft');
        for (const url of urls) {
          if (found) break;
          if (usedUrls.has(url)) continue;
          if (isLikelyPortrait(url)) continue;
          const ext = url.includes('.png') ? 'png' : 'jpg';
          const destPath = join(IMG_DIR, `${craft.slug}.${ext}`);
          const ok = await downloadImage(url, destPath);
          if (ok) {
            existingMap[craft.slug] = `/crafts/${craft.slug}.${ext}`;
            usedUrls.add(url);
            fetched++;
            console.log(`[${i+1}/${allCrafts.length}] OK (ddg): ${craft.slug} <- ${url.substring(0, 80)}`);
            found = true;
          }
        }
        await new Promise(r => setTimeout(r, 250));
      }
    }

    // ─── Step 4: Fallback to Wikimedia Commons ───
    if (!found) {
      for (const query of queries.slice(0, 3)) {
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
            fetched++;
            console.log(`[${i+1}/${allCrafts.length}] OK (commons): ${craft.slug} <- ${r.title}`);
            found = true;
          }
        }
        await new Promise(r => setTimeout(r, 200));
      }
    }

    if (!found) {
      notFound++;
      console.log(`[${i+1}/${allCrafts.length}] NOT FOUND: ${craft.slug} (${craft.nameEn} / ${craft.nameZh})`);
    }

    // Progress report every 50 crafts
    if ((i + 1) % 50 === 0) {
      console.log(`\n--- Progress: ${i+1}/${allCrafts.length} | OK: ${fetched} | Not found: ${notFound} ---\n`);
    }

    await new Promise(r => setTimeout(r, 150));
  }

  // ─── Write final map ───
  const entries = Object.entries(existingMap).sort(([a], [b]) => a.localeCompare(b));
  let out = '// Auto-generated by scripts/refetch-images-v4.mjs\n';
  out += '// ' + new Date().toISOString().split('T')[0] + '\n';
  out += `// ${fetched} refetched, ${notFound} not found, ${allCrafts.length} total\n`;
  out += 'export const craftImageMap: Record<string, string> = {\n';
  for (const [slug, path] of entries) out += `  '${slug}': '${path}',\n`;
  out += '};\n';
  writeFileSync(MAP_PATH, out);

  console.log(`\n═══════════════════════════════════════`);
  console.log(`Done! ${fetched} fetched, ${notFound} not found`);
  console.log(`Total mappings: ${entries.length}`);
  console.log(`Unique URLs: ${usedUrls.size}`);
  console.log(`═══════════════════════════════════════`);
}

main().catch(console.error);
