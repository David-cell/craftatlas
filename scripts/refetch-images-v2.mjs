// CraftAtlas v2 — Improved image refetcher v2
// Strategy: Wikipedia summary API first, then unquoted Commons search
// Filters portraits, avoids duplicates
// Usage: node scripts/refetch-images-v2.mjs [slugs.txt]

import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setGlobalDispatcher, ProxyAgent } from 'undici';
setGlobalDispatcher(new ProxyAgent('http://127.0.0.1:7890'));

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DB_PATH = join(ROOT, 'src/data/craftsDatabase.ts');
const IMG_DIR = join(ROOT, 'public/crafts');
const MAP_PATH = join(ROOT, 'src/data/craftImages.ts');

function parseCrafts(src) {
  const re = /\{\s*slug:\s*'([^']+)',\s*nameZh:\s*'([^']*)',\s*nameEn:\s*'([^']*)'/g;
  const crafts = [];
  let m;
  while ((m = re.exec(src)) !== null) crafts.push({ slug: m[1], nameZh: m[2], nameEn: m[3] });
  return crafts;
}

function readSlugs(path) {
  return readFileSync(path, 'utf8').split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'));
}

// Strategy 1: Wikipedia REST API page summary (original working method)
async function wikiSummary(name) {
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name)}`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'CraftAtlas/2.0 (educational)' } });
    if (res.status === 429) { await new Promise(r => setTimeout(r, 30000)); return null; }
    if (!res.ok) return null;
    const data = await res.json();
    if (data?.thumbnail?.source) {
      return { url: data.thumbnail.source, title: data.title, source: 'wiki-summary' };
    }
  } catch {}
  return null;
}

// Strategy 2: Wikipedia OpenSearch for alternative page titles
async function wikiOpenSearch(name) {
  const url = `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(name)}&limit=5&namespace=0&format=json&origin=*`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'CraftAtlas/2.0 (educational)' } });
    if (!res.ok) return [];
    const data = await res.json();
    return data[1] || []; // array of titles
  } catch { return []; }
}

// Strategy 3: Wikimedia Commons search (unquoted, broader)
async function commonsSearch(query, limit = 10) {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&list=search&srnamespace=6&srsearch=${encodeURIComponent(query)}&srlimit=${limit}&format=json&origin=*`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'CraftAtlas/2.0 (educational)' } });
    if (!res.ok) return [];
    const data = await res.json();
    return data?.query?.search || [];
  } catch { return []; }
}

async function getImageInfo(title) {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=400&format=json&origin=*`;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'CraftAtlas/2.0 (educational)' } });
    if (!res.ok) return null;
    const data = await res.json();
    const pages = data?.query?.pages;
    if (!pages) return null;
    const page = Object.values(pages)[0];
    const info = page?.imageinfo?.[0];
    if (!info) return null;
    return { thumbUrl: info.thumburl || info.url, width: info.width, height: info.height, mime: info.mime };
  } catch { return null; }
}

async function downloadImage(url, destPath) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'CraftAtlas/2.0 (educational)' } });
    if (!res.ok) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 3000) return false;
    writeFileSync(destPath, buf);
    return true;
  } catch { return false; }
}

function isLikelyPortrait(filename) {
  const lower = filename.toLowerCase();
  const portraitKw = ['portrait', 'photo_of', 'photograph_of', 'picture_of', 'self_portrait', 'headshot', '_person', '_people', '_woman', '_man', '_girl', '_boy', 'wearing', 'holding', 'posing'];
  const craftKw = ['weaving', 'loom', 'fabric', 'textile', 'pottery', 'ceramic', 'vase', 'bowl', 'carving', 'sculpture', 'embroidery', 'stitch', 'lacquer', 'glass', 'metal', 'basket', 'hat', 'shoe', 'instrument', 'tool', 'workshop', 'craft', 'pattern', 'design', 'art', 'artifact', 'object', 'brocade', 'silk', 'dye', 'glaze', 'porcelain'];
  if (craftKw.some(k => lower.includes(k))) return false;
  return portraitKw.some(k => lower.includes(k));
}

function buildSearchTerms(craft) {
  const name = craft.nameEn;
  const terms = [name]; // primary: just the name, no quotes
  // Add category-specific broader terms
  if (craft.slug.includes('embroidery') || craft.slug.includes('stitch')) {
    terms.push(name.replace('Embroidery', '').replace('Stitch', '').trim());
  }
  if (craft.slug.includes('weaving') || craft.slug.includes('textile') || craft.slug.includes('silk') || craft.slug.includes('brocade')) {
    terms.push(name.replace(/Weaving|Textile|Silk|Brocade/g, '').trim());
  }
  if (craft.slug.includes('ceramic') || craft.slug.includes('pottery') || craft.slug.includes('yaki') || craft.slug.includes('celadon') || craft.slug.includes('porcelain')) {
    terms.push(name.replace(/Pottery|Ceramic|Ware|Porcelain|Celadon/g, '').trim());
  }
  if (craft.slug.includes('wood') || craft.slug.includes('carving')) {
    terms.push(name.replace(/Wood|Carving/g, '').trim());
  }
  if (craft.slug.includes('lacquer')) {
    terms.push(name.replace(/Lacquer/g, '').trim());
  }
  return [...new Set(terms.filter(t => t.length > 2))];
}

async function main() {
  const slugFile = process.argv[2];
  if (!slugFile) { console.log('Usage: node refetch-images-v2.mjs <slugs.txt>'); process.exit(1); }

  const slugs = readSlugs(slugFile);
  console.log(`Processing ${slugs.length} crafts...\n`);

  const dbSrc = readFileSync(DB_PATH, 'utf8');
  const allCrafts = parseCrafts(dbSrc);
  const craftMap = new Map(allCrafts.map(c => [c.slug, c]));

  const mapSrc = readFileSync(MAP_PATH, 'utf8');
  const existingMap = {};
  const mapRe = /'([^']+)':\s*'([^']+)'/g;
  let mm;
  while ((mm = mapRe.exec(mapSrc)) !== null) existingMap[mm[1]] = mm[2];

  const usedUrls = new Set(Object.values(existingMap));
  let fetched = 0, notFound = 0;

  for (let i = 0; i < slugs.length; i++) {
    const slug = slugs[i];
    const craft = craftMap.get(slug);
    if (!craft) { console.log(`[${i+1}/${slugs.length}] SKIP: ${slug} (not in DB)`); continue; }

    let found = false;

    // Strategy 1: Wikipedia summary for the craft name
    const terms = buildSearchTerms(craft);
    for (const term of terms) {
      if (found) break;
      const result = await wikiSummary(term);
      if (result && !isLikelyPortrait(result.title) && !usedUrls.has(result.url)) {
        const ext = result.url.includes('.png') ? 'png' : 'jpg';
        const destPath = join(IMG_DIR, `${slug}.${ext}`);
        const ok = await downloadImage(result.url, destPath);
        if (ok) {
          existingMap[slug] = `/crafts/${slug}.${ext}`;
          usedUrls.add(result.url);
          fetched++;
          console.log(`[${i+1}/${slugs.length}] OK (wiki): ${slug} <- ${result.title}`);
          found = true;
        }
      }
      await new Promise(r => setTimeout(r, 250));
    }

    // Strategy 2: Wikipedia OpenSearch for alternative titles
    if (!found) {
      const alts = await wikiOpenSearch(terms[0]);
      for (const altTitle of alts) {
        if (found) break;
        if (altTitle.toLowerCase().includes('disambiguation')) continue;
        const result = await wikiSummary(altTitle);
        if (result && !isLikelyPortrait(result.title) && !usedUrls.has(result.url)) {
          const ext = result.url.includes('.png') ? 'png' : 'jpg';
          const destPath = join(IMG_DIR, `${slug}.${ext}`);
          const ok = await downloadImage(result.url, destPath);
          if (ok) {
            existingMap[slug] = `/crafts/${slug}.${ext}`;
            usedUrls.add(result.url);
            fetched++;
            console.log(`[${i+1}/${slugs.length}] OK (wiki-alt): ${slug} <- ${altTitle}`);
            found = true;
          }
        }
        await new Promise(r => setTimeout(r, 250));
      }
    }

    // Strategy 3: Commons search with unquoted terms
    if (!found) {
      for (const term of terms) {
        if (found) break;
        const results = await commonsSearch(term, 10);
        for (const result of results) {
          if (found) break;
          const title = result.title;
          if (isLikelyPortrait(title)) continue;
          if (!/\.(jpg|jpeg|png|webp)$/i.test(title)) continue;
          const info = await getImageInfo(title);
          if (!info || info.width < 200 || info.height < 200) continue;
          if (usedUrls.has(info.thumbUrl)) continue;
          const ext = info.mime?.includes('png') ? 'png' : 'jpg';
          const destPath = join(IMG_DIR, `${slug}.${ext}`);
          const ok = await downloadImage(info.thumbUrl, destPath);
          if (ok) {
            existingMap[slug] = `/crafts/${slug}.${ext}`;
            usedUrls.add(info.thumbUrl);
            fetched++;
            console.log(`[${i+1}/${slugs.length}] OK (commons): ${slug} <- ${title}`);
            found = true;
          }
        }
        await new Promise(r => setTimeout(r, 300));
      }
    }

    if (!found) {
      notFound++;
      console.log(`[${i+1}/${slugs.length}] NOT FOUND: ${slug} (${craft.nameEn})`);
    }

    await new Promise(r => setTimeout(r, 200));
  }

  const entries = Object.entries(existingMap).sort(([a], [b]) => a.localeCompare(b));
  let out = '// Auto-generated by scripts/refetch-images-v2.mjs\n';
  out += '// ' + new Date().toISOString().split('T')[0] + '\n';
  out += `// ${fetched} refetched, ${notFound} not found\n`;
  out += 'export const craftImageMap: Record<string, string> = {\n';
  for (const [slug, path] of entries) out += `  '${slug}': '${path}',\n`;
  out += '};\n';
  writeFileSync(MAP_PATH, out);

  console.log(`\nDone! ${fetched} fetched, ${notFound} not found, Total: ${entries.length}`);
}

main().catch(console.error);
