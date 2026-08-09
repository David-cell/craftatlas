// CraftAtlas v2 — Wikimedia craft image batch fetcher
// Reads craftsDatabase.ts, queries Wikipedia REST API for each craft's thumbnail,
// downloads images to public/crafts/, and writes src/data/craftImages.ts mapping.
//
// Usage: node scripts/fetch-craft-images.mjs
// Rate: ~5 req/s (200ms delay), sequential, resumable.

import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setGlobalDispatcher, ProxyAgent } from 'undici';
setGlobalDispatcher(new ProxyAgent('http://127.0.0.1:7890'));

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DB_PATH = join(ROOT, 'src/data/craftsDatabase.ts');
const IMG_DIR = join(ROOT, 'public/crafts');
const MAP_PATH = join(ROOT, 'src/data/craftImages.ts');

// --- Parse crafts from TS source (regex, no TS compiler needed) ---
function parseCrafts(src) {
  const re = /\{\s*slug:\s*'([^']+)',\s*nameZh:\s*'([^']*)',\s*nameEn:\s*'([^']*)'/g;
  const crafts = [];
  let m;
  while ((m = re.exec(src)) !== null) {
    crafts.push({ slug: m[1], nameZh: m[2], nameEn: m[3] });
  }
  return crafts;
}

// --- Existing local images (for resume) ---
function existingSlugs() {
  if (!existsSync(IMG_DIR)) return new Set();
  return new Set(
    readdirSync(IMG_DIR).map((f) => {
      const dot = f.lastIndexOf('.');
      return dot > 0 ? f.slice(0, dot) : f;
    }),
  );
}

// --- Wikimedia REST API: page summary ---
async function fetchSummary(title) {
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'CraftAtlas/2.0 (craftatlas project; educational)' },
    });
    if (res.status === 429) {
      console.log('  [429 rate-limited, waiting 30s...]');
      await sleep(30000);
      return fetchSummary(title); // retry once
    }
    if (!res.ok) return null;
    const data = await res.json();
    return data.thumbnail?.source || null;
  } catch {
    return null;
  }
}

// --- MediaWiki search fallback ---
async function searchTitle(query) {
  const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=3&format=json&origin=*`;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'CraftAtlas/2.0 (craftatlas project; educational)' },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const results = data?.query?.search || [];
    for (const r of results) {
      if (r.title.toLowerCase().includes(query.toLowerCase().split(' ')[0])) return r.title;
    }
    return results[0]?.title || null;
  } catch {
    return null;
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// --- Download image to local file ---
async function downloadImage(url, slug) {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'CraftAtlas/2.0 (craftatlas project; educational)' },
    });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
  // Determine extension from URL or content-type
  const ct = res.headers.get('content-type') || '';
  let ext = '.jpg';
  if (ct.includes('png')) ext = '.png';
  else if (ct.includes('webp')) ext = '.webp';
  else if (ct.includes('gif')) ext = '.gif';
  else {
    const urlExt = url.split('.').pop().split('?')[0].toLowerCase();
    if (['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(urlExt)) ext = '.' + urlExt;
  }
    const filename = `${slug}${ext}`;
    writeFileSync(join(IMG_DIR, filename), buf);
    return `/crafts/${filename}`;
  } catch {
    return null;
  }
}

// --- Main ---
async function main() {
  const src = readFileSync(DB_PATH, 'utf8');
  const crafts = parseCrafts(src);
  console.log(`Found ${crafts.length} crafts in database`);

  mkdirSync(IMG_DIR, { recursive: true });
  const existing = existingSlugs();
  console.log(`Existing images: ${existing.size}`);

  const map = {};
  let ok = 0, skip = 0, fail = 0;

  for (let i = 0; i < crafts.length; i++) {
    const { slug, nameEn } = crafts[i];
    const label = `[${String(i + 1).padStart(3)}/${crafts.length}] ${slug}`;

    // Resume: skip if already downloaded
    if (existing.has(slug)) {
      // Find the actual file
      const files = readdirSync(IMG_DIR).filter((f) => f.startsWith(slug + '.'));
      if (files.length > 0) {
        map[slug] = `/crafts/${files[0]}`;
        skip++;
        if (skip % 50 === 0) console.log(`  ... ${skip} skipped so far`);
        continue;
      }
    }

    // Strategy 1: direct page lookup
    let thumbUrl = await fetchSummary(nameEn);

    // Strategy 2: search fallback with "craft" suffix
    if (!thumbUrl) {
      const query = `${nameEn} craft`;
      const title = await searchTitle(query);
      if (title) {
        thumbUrl = await fetchSummary(title);
      }
    }

    // Strategy 3: search without "craft" suffix
    if (!thumbUrl) {
      const title = await searchTitle(nameEn);
      if (title) {
        thumbUrl = await fetchSummary(title);
      }
    }

    if (thumbUrl) {
      const localPath = await downloadImage(thumbUrl, slug);
      if (localPath) {
        map[slug] = localPath;
        ok++;
        console.log(`  ${label} -> ${localPath}`);
      } else {
        fail++;
        console.log(`  ${label} FAIL download`);
      }
    } else {
      fail++;
      if (fail <= 10 || fail % 20 === 0) console.log(`  ${label} no Wikipedia image`);
    }

    // Rate limit (500ms to reduce 429s)
    await sleep(500);
  }

  // Write mapping file
  const entries = Object.entries(map)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `  '${k}': '${v}',`)
    .join('\n');
  const out = `// Auto-generated by scripts/fetch-craft-images.mjs (${new Date().toISOString().slice(0, 10)})\n// ${ok} images fetched, ${skip} skipped (already existed), ${fail} not found\nexport const craftImageMap: Record<string, string> = {\n${entries}\n};\n`;
  writeFileSync(MAP_PATH, out, 'utf8');

  console.log(`\nDone: ${ok} fetched, ${skip} skipped, ${fail} not found`);
  console.log(`Mapping written to ${MAP_PATH}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
