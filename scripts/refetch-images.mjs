// CraftAtlas v2 — Improved image refetcher
// Searches Wikimedia Commons with better queries, filters portraits, avoids duplicates
// Usage: node scripts/refetch-images.mjs [slugs.txt]

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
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
  while ((m = re.exec(src)) !== null) {
    crafts.push({ slug: m[1], nameZh: m[2], nameEn: m[3] });
  }
  return crafts;
}

function readSlugs(path) {
  return readFileSync(path, 'utf8')
    .split('\n')
    .map(s => s.trim())
    .filter(s => s && !s.startsWith('#'));
}

async function commonsSearch(query, limit = 10) {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&list=search&srnamespace=6&srsearch=${encodeURIComponent(query)}&srlimit=${limit}&format=json&origin=*`;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'CraftAtlas/2.0 (educational project)' },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data?.query?.search || [];
  } catch { return []; }
}

async function getImageInfo(title) {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=400&format=json&origin=*`;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'CraftAtlas/2.0 (educational project)' },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const pages = data?.query?.pages;
    if (!pages) return null;
    const page = Object.values(pages)[0];
    const info = page?.imageinfo?.[0];
    if (!info) return null;
    return {
      thumbUrl: info.thumburl || info.url,
      width: info.width,
      height: info.height,
      mime: info.mime,
    };
  } catch { return null; }
}

async function downloadImage(url, destPath) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'CraftAtlas/2.0 (educational project)' },
    });
    if (!res.ok) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 3000) return false;
    writeFileSync(destPath, buf);
    return true;
  } catch { return false; }
}

function isLikelyPortrait(filename) {
  const lower = filename.toLowerCase();
  const portraitKeywords = [
    'portrait', 'photo_of', 'photograph_of', 'picture_of',
    'self_portrait', 'headshot', 'mugshot',
    '_person', '_people', '_woman', '_man', '_girl', '_boy',
    'wearing', 'holding', 'posing',
  ];
  const craftKeywords = [
    'weaving', 'loom', 'fabric', 'textile', 'pottery', 'ceramic', 'vase', 'bowl',
    'carving', 'sculpture', 'embroidery', 'stitch', 'lacquer', 'glass', 'metal',
    'basket', 'hat', 'shoe', 'instrument', 'tool', 'workshop', 'craft',
    'pattern', 'design', 'art', 'artifact', 'object',
  ];
  const hasPortrait = portraitKeywords.some(k => lower.includes(k));
  const hasCraft = craftKeywords.some(k => lower.includes(k));
  if (hasCraft) return false;
  return hasPortrait;
}

function buildQueries(craft) {
  const name = craft.nameEn;
  const queries = [];
  queries.push(`"${name}" craft`);
  queries.push(`"${name}"`);
  if (craft.slug.includes('weaving') || craft.slug.includes('textile') || craft.slug.includes('silk') || craft.slug.includes('brocade')) {
    queries.push(`"${name}" textile weaving fabric`);
  }
  if (craft.slug.includes('ceramic') || craft.slug.includes('pottery') || craft.slug.includes('yaki') || craft.slug.includes('celadon') || craft.slug.includes('porcelain')) {
    queries.push(`"${name}" pottery ceramic vase bowl`);
  }
  if (craft.slug.includes('embroidery') || craft.slug.includes('stitch')) {
    queries.push(`"${name}" embroidery needlework`);
  }
  if (craft.slug.includes('lacquer')) {
    queries.push(`"${name}" lacquerware`);
  }
  if (craft.slug.includes('wood') || craft.slug.includes('carving')) {
    queries.push(`"${name}" wood carving`);
  }
  if (craft.slug.includes('glass')) {
    queries.push(`"${name}" glass art`);
  }
  if (craft.slug.includes('metal') || craft.slug.includes('silver') || craft.slug.includes('bronze') || craft.slug.includes('copper')) {
    queries.push(`"${name}" metalwork`);
  }
  if (craft.slug.includes('leather')) {
    queries.push(`"${name}" leather craft`);
  }
  if (craft.slug.includes('bamboo') || craft.slug.includes('rattan') || craft.slug.includes('basket')) {
    queries.push(`"${name}" bamboo basket weaving`);
  }
  if (craft.slug.includes('instrument') || craft.slug.includes('pipa') || craft.slug.includes('erhu') || craft.slug.includes('guitar') || craft.slug.includes('violin')) {
    queries.push(`"${name}" musical instrument`);
  }
  if (craft.slug.includes('food') || craft.slug.includes('brewing') || craft.slug.includes('cooking') || craft.slug.includes('making')) {
    queries.push(`"${name}" traditional food preparation`);
  }
  return [...new Set(queries)];
}

async function main() {
  const slugFile = process.argv[2];
  if (!slugFile) {
    console.log('Usage: node refetch-images.mjs <slugs.txt>');
    process.exit(1);
  }

  const slugs = readSlugs(slugFile);
  console.log(`Processing ${slugs.length} crafts...\n`);

  const dbSrc = readFileSync(DB_PATH, 'utf8');
  const allCrafts = parseCrafts(dbSrc);
  const craftMap = new Map(allCrafts.map(c => [c.slug, c]));

  const mapSrc = readFileSync(MAP_PATH, 'utf8');
  const existingMap = {};
  const mapRe = /'([^']+)':\s*'([^']+)'/g;
  let mm;
  while ((mm = mapRe.exec(mapSrc)) !== null) {
    existingMap[mm[1]] = mm[2];
  }

  const usedUrls = new Set(Object.values(existingMap));

  let fetched = 0;
  let notFound = 0;

  for (let i = 0; i < slugs.length; i++) {
    const slug = slugs[i];
    const craft = craftMap.get(slug);
    if (!craft) {
      console.log(`[${i+1}/${slugs.length}] SKIP: ${slug} (not in database)`);
      continue;
    }

    const queries = buildQueries(craft);
    let found = false;

    for (const query of queries) {
      if (found) break;
      const results = await commonsSearch(query, 8);

      for (const result of results) {
        if (found) break;
        const title = result.title;
        if (isLikelyPortrait(title)) continue;
        if (!/\.(jpg|jpeg|png|webp)$/i.test(title)) continue;

        const info = await getImageInfo(title);
        if (!info) continue;
        if (info.width < 200 || info.height < 200) continue;
        if (usedUrls.has(info.thumbUrl)) continue;

        const ext = info.mime?.includes('png') ? 'png' : 'jpg';
        const destPath = join(IMG_DIR, `${slug}.${ext}`);

        const ok = await downloadImage(info.thumbUrl, destPath);
        if (ok) {
          existingMap[slug] = `/crafts/${slug}.${ext}`;
          usedUrls.add(info.thumbUrl);
          fetched++;
          console.log(`[${i+1}/${slugs.length}] OK: ${slug} <- ${title} (${info.width}x${info.height})`);
          found = true;
        }
      }

      if (!found) await new Promise(r => setTimeout(r, 300));
    }

    if (!found) {
      notFound++;
      console.log(`[${i+1}/${slugs.length}] NOT FOUND: ${slug} (${craft.nameEn})`);
    }

    await new Promise(r => setTimeout(r, 400));
  }

  const entries = Object.entries(existingMap).sort(([a], [b]) => a.localeCompare(b));
  let out = '// Auto-generated by scripts/refetch-images.mjs\n';
  out += '// ' + new Date().toISOString().split('T')[0] + '\n';
  out += `// ${fetched} refetched, ${notFound} not found\n`;
  out += 'export const craftImageMap: Record<string, string> = {\n';
  for (const [slug, path] of entries) {
    out += `  '${slug}': '${path}',\n`;
  }
  out += '};\n';
  writeFileSync(MAP_PATH, out);

  console.log(`\nDone! ${fetched} fetched, ${notFound} not found`);
  console.log(`Total mappings: ${entries.length}`);
}

main().catch(console.error);
