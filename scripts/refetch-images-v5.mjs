// CraftAtlas v2 — Missing image fetcher v5
// Only fetches images for crafts that don't have one yet
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
// Proxy via env if needed
try {
  const { setGlobalDispatcher, ProxyAgent } = await import('undici');
  setGlobalDispatcher(new ProxyAgent('http://127.0.0.1:7890'));
} catch { /* undici not available, skip proxy */ }

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = 'F:\\craftatlas-v2';
const DB_PATH = join(ROOT, 'src/data/craftsDatabase.ts');
const IMG_DIR = join(ROOT, 'public/crafts');
const MAP_PATH = join(ROOT, 'src/data/craftImages.ts');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

// ─── Parse database ───
function parseCrafts(src) {
  const entries = src.split(/(?=\{ slug:)/);
  const crafts = [];
  for (const e of entries) {
    const slugM = e.match(/slug:\s*'([^']+)'/);
    const nameZhM = e.match(/nameZh:\s*'([^']+)'/);
    const nameEnM = e.match(/nameEn:\s*'([^']+)'/);
    const countryM = e.match(/country:\s*'([^']+)'/);
    if (slugM && nameZhM && nameEnM) {
      crafts.push({ slug: slugM[1], nameZh: nameZhM[1], nameEn: nameEnM[1], country: countryM?.[1] || '' });
    }
  }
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
    const sig = buf.slice(0, 4);
    const isJpeg = sig[0] === 0xFF && sig[1] === 0xD8;
    const isPng = sig[0] === 0x89 && sig[1] === 0x50;
    const isWebp = buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP';
    if (!isJpeg && !isPng && !isWebp) return false;
    writeFileSync(destPath, buf);
    return true;
  } catch { return false; }
}

// ─── DuckDuckGo Image Search ───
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

// ─── Wikimedia Commons ───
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

// ─── Wikipedia ───
async function wikiSearch(query, lang = 'en') {
  try {
    const url = `https://${lang}.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(query)}&limit=5&namespace=0&format=json&origin=*`;
    const res = await fetch(url, { headers: { 'User-Agent': 'CraftAtlas/2.0 (educational)' } });
    if (!res.ok) return [];
    const data = await res.json();
    return data[1] || [];
  } catch { return []; }
}

async function wikiSummary(title, lang = 'en') {
  try {
    const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'CraftAtlas/2.0 (educational)' } });
    if (!res.ok) return null;
    const data = await res.json();
    return { title: data.title, thumbnail: data.thumbnail?.source || null };
  } catch { return null; }
}

// ─── Build smart queries ───
function buildQueries(craft) {
  const queries = [];
  queries.push(craft.nameEn);
  if (craft.nameZh) queries.push(craft.nameZh);
  queries.push(`${craft.nameEn} ${craft.country}`);

  const s = craft.slug.toLowerCase();
  const catKw = {
    'embroidery': 'embroidery', 'textile': 'textile fabric', 'ceramic': 'ceramic pottery',
    'lacquer': 'lacquerware', 'wood': 'woodcraft', 'metal': 'metalwork',
    'glass': 'glass art', 'leather': 'leather craft', 'basket': 'basket weaving',
    'instrument': 'musical instrument', 'food': 'traditional food',
    'jewelry': 'jewelry', 'toy': 'folk toy', 'mask': 'traditional mask',
    'hat': 'traditional hat', 'shoe': 'traditional shoe', 'boot': 'traditional boot',
    'knife': 'traditional knife', 'drum': 'traditional drum',
    'shawl': 'traditional shawl', 'scarf': 'traditional scarf',
    'egg': 'decorated egg', 'icon': 'icon painting',
    'cigar': 'cigar rolling handmade', 'bread': 'traditional bread baking',
    'gingerbread': 'traditional gingerbread', 'doll': 'traditional doll',
    'filigree': 'silver filigree', 'enamel': 'enamel craft',
    'bone': 'bone carving', 'amber': 'amber carving',
    'felt': 'felt craft', 'weaving': 'weaving loom',
    'painting': 'folk painting', 'miniature': 'miniature painting',
    'carving': 'wood carving', 'pipe': 'traditional pipe',
    'samovar': 'samovar tea', 'gingerbread': 'gingerbread',
  };
  for (const [kw, cat] of Object.entries(catKw)) {
    if (s.includes(kw)) { queries.push(`${craft.nameEn} ${cat}`); break; }
  }
  return [...new Set(queries.filter(q => q.length > 2))].slice(0, 6);
}

// ─── Main ───
async function main() {
  console.log('CraftAtlas v5 — Missing image fetcher');
  console.log('Only processes crafts without existing images\n');

  const dbSrc = readFileSync(DB_PATH, 'utf8');
  const allCrafts = parseCrafts(dbSrc);
  console.log(`Total crafts in DB: ${allCrafts.length}`);

  const existingMap = {};
  if (existsSync(MAP_PATH)) {
    const mapSrc = readFileSync(MAP_PATH, 'utf8');
    const mapRe = /'([^']+)':\s*'([^']+)'/g;
    let m;
    while ((m = mapRe.exec(mapSrc)) !== null) existingMap[m[1]] = m[2];
  }
  console.log(`Existing images: ${Object.keys(existingMap).length}`);

  const missing = allCrafts.filter(c => !existingMap[c.slug]);
  console.log(`Missing images: ${missing.length}\n`);

  if (missing.length === 0) { console.log('All crafts already have images!'); return; }

  const usedUrls = new Set(Object.values(existingMap));
  let fetched = 0, notFound = 0;

  for (let i = 0; i < missing.length; i++) {
    const craft = missing[i];
    let found = false;

    // Step 1: Wikipedia thumbnail
    const wikiResults = await wikiSearch(craft.nameEn, 'en');
    if (wikiResults.length > 0) {
      const info = await wikiSummary(wikiResults[0], 'en');
      if (info?.thumbnail && !usedUrls.has(info.thumbnail)) {
        const ext = info.thumbnail.includes('.png') ? 'png' : 'jpg';
        const destPath = join(IMG_DIR, `${craft.slug}.${ext}`);
        const ok = await downloadImage(info.thumbnail, destPath);
        if (ok) {
          existingMap[craft.slug] = `/crafts/${craft.slug}.${ext}`;
          usedUrls.add(info.thumbnail);
          fetched++;
          console.log(`[${i+1}/${missing.length}] OK wiki: ${craft.slug} (${craft.nameZh})`);
          found = true;
        }
      }
    }
    await new Promise(r => setTimeout(r, 150));

    // Step 2: DuckDuckGo
    if (!found) {
      const queries = buildQueries(craft);
      for (const query of queries) {
        if (found) break;
        const urls = await searchDDG(query + ' traditional handmade');
        for (const url of urls) {
          if (found) break;
          if (usedUrls.has(url)) continue;
          const ext = url.includes('.png') ? 'png' : 'jpg';
          const destPath = join(IMG_DIR, `${craft.slug}.${ext}`);
          const ok = await downloadImage(url, destPath);
          if (ok) {
            existingMap[craft.slug] = `/crafts/${craft.slug}.${ext}`;
            usedUrls.add(url);
            fetched++;
            console.log(`[${i+1}/${missing.length}] OK ddg: ${craft.slug} (${craft.nameZh})`);
            found = true;
          }
        }
        await new Promise(r => setTimeout(r, 250));
      }
    }

    // Step 3: Wikimedia Commons
    if (!found) {
      const queries = buildQueries(craft).slice(0, 3);
      for (const query of queries) {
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
            console.log(`[${i+1}/${missing.length}] OK commons: ${craft.slug} (${craft.nameZh})`);
            found = true;
          }
        }
        await new Promise(r => setTimeout(r, 200));
      }
    }

    if (!found) {
      notFound++;
      console.log(`[${i+1}/${missing.length}] MISS: ${craft.slug} (${craft.nameEn} / ${craft.nameZh})`);
    }

    if ((i + 1) % 20 === 0) {
      console.log(`\n--- Progress: ${i+1}/${missing.length} | OK: ${fetched} | Miss: ${notFound} ---\n`);
    }
    await new Promise(r => setTimeout(r, 150));
  }

  // Write updated map
  const entries = Object.entries(existingMap).sort(([a], [b]) => a.localeCompare(b));
  let out = '// Auto-generated by scripts/refetch-images-v5.mjs\n';
  out += '// ' + new Date().toISOString().split('T')[0] + '\n';
  out += `// ${entries.length} total, ${fetched} new, ${notFound} missing\n`;
  out += 'export const craftImageMap: Record<string, string> = {\n';
  for (const [slug, path] of entries) out += `  '${slug}': '${path}',\n`;
  out += '};\n';
  writeFileSync(MAP_PATH, out);

  console.log(`\n═══════════════════════════════════════`);
  console.log(`Done! ${fetched} new images fetched`);
  console.log(`${notFound} crafts still missing images`);
  console.log(`Total mappings: ${entries.length}`);
  console.log(`═══════════════════════════════════════`);
}

main().catch(console.error);
