// CraftAtlas v2 — Multi-source image refetcher v3
// Sources: Flickr, Bing, Yandex, DuckDuckGo, Wikimedia Commons categories, multi-lang Wikipedia
// Usage: node scripts/refetch-images-v3.mjs scripts/retry-slugs.txt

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

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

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

async function downloadImage(url, destPath) {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!res.ok) return false;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('image') && !ct.includes('octet')) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 5000) return false; // too small, probably an error page
    writeFileSync(destPath, buf);
    return true;
  } catch { return false; }
}

function isLikelyPortrait(filename) {
  const lower = filename.toLowerCase();
  const portraitKw = ['portrait', 'photo_of', 'photograph_of', 'picture_of', 'self_portrait',
    'headshot', '_person', '_people', '_woman', '_man', '_girl', '_boy', 'wearing', 'holding', 'posing',
    'face', 'smiling', 'standing in', 'sitting in'];
  const craftKw = ['weaving', 'loom', 'fabric', 'textile', 'pottery', 'ceramic', 'vase', 'bowl',
    'carving', 'sculpture', 'embroidery', 'stitch', 'lacquer', 'glass', 'metal', 'basket', 'hat',
    'shoe', 'instrument', 'tool', 'workshop', 'craft', 'pattern', 'design', 'art', 'artifact',
    'object', 'brocade', 'silk', 'dye', 'glaze', 'porcelain', 'shirt', 'skirt', 'dress', 'cloth',
    'kite', 'boat', 'bridge', 'bell', 'sword', 'knife', 'drum', 'flute', 'guitar', 'violin',
    'pot', 'pan', 'plate', 'cup', 'jar', 'jug', 'oven', 'forge', 'anvil', 'mill'];
  if (craftKw.some(k => lower.includes(k))) return false;
  return portraitKw.some(k => lower.includes(k));
}

// ─── Source 1: Flickr API (no auth needed for search) ───
async function searchFlickr(query) {
  const url = `https://www.flickr.com/services/rest/?method=flickr.photos.search&api_key=&text=${encodeURIComponent(query)}&sort=relevance&per_page=10&format=json&nojsoncallback=1&extras=url_m,url_o`;
  // Flickr requires API key, try alternative approach via search page
  try {
    const searchUrl = `https://www.flickr.com/search/?text=${encodeURIComponent(query)}&license=4%2C5%2C6%2C9%2C10`; // CC licenses
    const res = await fetch(searchUrl, { headers: { 'User-Agent': UA } });
    if (!res.ok) return [];
    const html = await res.text();
    // Extract photo URLs from the page
    const urls = [];
    const re = /https:\/\/live\.staticflickr\.com\/\d+\/\d+_[a-f0-9]+_[mzco].jpg/g;
    let m;
    const seen = new Set();
    while ((m = re.exec(html)) !== null) {
      const u = m[0];
      if (!seen.has(u)) { seen.add(u); urls.push(u); }
    }
    return urls.slice(0, 10);
  } catch { return []; }
}

// ─── Source 2: Bing Images ───
async function searchBing(query) {
  try {
    const url = `https://www.bing.com/images/search?q=${encodeURIComponent(query)}&qft=+filterui:photo-photo&form=IRFLTR&first=1`;
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!res.ok) return [];
    const html = await res.text();
    const urls = [];
    // Bing stores image URLs in murl parameter
    const re = /"murl":"(https?:[^"]+\.(?:jpg|jpeg|png|webp))"/gi;
    let m;
    const seen = new Set();
    while ((m = re.exec(html)) !== null) {
      const u = m[1].replace(/\\u0026/g, '&').replace(/\\\//g, '/');
      if (!seen.has(u)) { seen.add(u); urls.push(u); }
    }
    return urls.slice(0, 10);
  } catch { return []; }
}

// ─── Source 3: Yandex Images ───
async function searchYandex(query) {
  try {
    const url = `https://yandex.com/images/search?text=${encodeURIComponent(query)}&isize=large`;
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!res.ok) return [];
    const html = await res.text();
    const urls = [];
    // Yandex stores image URLs in the page data
    const re = /"origUrl":"(https?:[^"]+\.(?:jpg|jpeg|png|webp))"/g;
    const re2 = /"url":"(https?:[^"]+\.(?:jpg|jpeg|png|webp))"/g;
    let m;
    const seen = new Set();
    while ((m = re.exec(html)) !== null) {
      const u = m[1].replace(/\\\//g, '/');
      if (!seen.has(u)) { seen.add(u); urls.push(u); }
    }
    while ((m = re2.exec(html)) !== null) {
      const u = m[1].replace(/\\\//g, '/');
      if (!seen.has(u) && !u.includes('yandex') && !u.includes('ya.ru')) { seen.add(u); urls.push(u); }
    }
    return urls.slice(0, 10);
  } catch { return []; }
}

// ─── Source 4: DuckDuckGo ───
async function searchDDG(query) {
  try {
    // First get the vqd token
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
    return (data.results || []).map(r => r.image).filter(Boolean).slice(0, 10);
  } catch { return []; }
}

// ─── Source 5: Wikimedia Commons (category search) ───
async function searchCommonsCategory(query) {
  try {
    const url = `https://commons.wikimedia.org/w/api.php?action=query&list=search&srnamespace=6&srsearch=${encodeURIComponent(query)}&srlimit=15&format=json&origin=*`;
    const res = await fetch(url, { headers: { 'User-Agent': 'CraftAtlas/2.0 (educational)' } });
    if (!res.ok) return [];
    const data = await res.json();
    const results = data?.query?.search || [];
    const urls = [];
    for (const r of results) {
      const title = r.title;
      if (!/\.(jpg|jpeg|png|webp)$/i.test(title)) continue;
      if (isLikelyPortrait(title)) continue;
      try {
        const infoUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=400&format=json&origin=*`;
        const infoRes = await fetch(infoUrl, { headers: { 'User-Agent': 'CraftAtlas/2.0 (educational)' } });
        const infoData = await infoRes.json();
        const pages = infoData?.query?.pages;
        if (!pages) continue;
        const info = Object.values(pages)[0]?.imageinfo?.[0];
        if (!info || info.width < 200 || info.height < 200) continue;
        urls.push({ url: info.thumburl || info.url, title });
      } catch {}
      if (urls.length >= 5) break;
    }
    return urls;
  } catch { return []; }
}

// ─── Source 6: Multi-language Wikipedia ───
async function searchMultiLangWikipedia(nameZh, nameEn) {
  const langs = ['zh', 'ja', 'ko', 'ru', 'fr', 'de', 'es'];
  const results = [];
  for (const lang of langs) {
    try {
      // Try searching in each language
      const searchUrl = `https://${lang}.wikipedia.org/w/api.php?action=query&list=search&srnamespace=0&srsearch=${encodeURIComponent(nameZh || nameEn)}&srlimit=3&format=json&origin=*`;
      const res = await fetch(searchUrl, { headers: { 'User-Agent': 'CraftAtlas/2.0 (educational)' } });
      if (!res.ok) continue;
      const data = await res.json();
      const searchResults = data?.query?.search || [];
      for (const sr of searchResults) {
        // Get the page summary for thumbnail
        const summaryUrl = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(sr.title)}`;
        const sRes = await fetch(summaryUrl, { headers: { 'User-Agent': 'CraftAtlas/2.0 (educational)' } });
        if (!sRes.ok) continue;
        const sData = await sRes.json();
        if (sData?.thumbnail?.source) {
          results.push({ url: sData.thumbnail.source, title: `${lang}:${sr.title}`, source: sData });
        }
        await new Promise(r => setTimeout(r, 100));
      }
    } catch {}
    if (results.length > 0) break; // Found something, stop
  }
  return results;
}

// ─── Source 7: Pinterest (via search page) ───
async function searchPinterest(query) {
  try {
    const url = `https://www.pinterest.com/resource/BaseSearchResource/get/?source_url=${encodeURIComponent('/search/pins/?q=' + encodeURIComponent(query))}&data=${encodeURIComponent(JSON.stringify({ options: { query, scope: 'pins' }, context: {} }))}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': UA,
        'Accept': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      }
    });
    if (!res.ok) return [];
    const data = await res.json();
    const pins = data?.resource_response?.data?.results || [];
    return pins.map(p => p?.images?.orig?.url || p?.image_large_url).filter(Boolean).slice(0, 10);
  } catch { return []; }
}

// ─── Build search queries ───
function buildQueries(craft) {
  const queries = [craft.nameEn];
  if (craft.nameZh) queries.push(craft.nameZh);
  // Add craft-type-specific queries
  const slug = craft.slug;
  const nameEn = craft.nameEn;
  if (slug.includes('embroidery') || slug.includes('stitch')) {
    queries.push(nameEn.replace(/Embroidery|Stitch/g, '').trim() + ' embroidery');
    if (craft.nameZh) queries.push(craft.nameZh + ' 刺绣');
  }
  if (slug.includes('weaving') || slug.includes('textile') || slug.includes('silk') || slug.includes('brocade')) {
    queries.push(nameEn.replace(/Weaving|Textile|Silk|Brocade/g, '').trim() + ' textile');
    if (craft.nameZh) queries.push(craft.nameZh + ' 织锦');
  }
  if (slug.includes('ceramic') || slug.includes('pottery') || slug.includes('yaki') || slug.includes('celadon') || slug.includes('porcelain')) {
    queries.push(nameEn.replace(/Pottery|Ceramic|Ware|Porcelain|Celadon/g, '').trim() + ' pottery ceramic');
    if (craft.nameZh) queries.push(craft.nameZh + ' 陶瓷');
  }
  if (slug.includes('lacquer')) {
    queries.push(nameEn.replace(/Lacquer/g, '').trim() + ' lacquerware');
    if (craft.nameZh) queries.push(craft.nameZh + ' 漆器');
  }
  if (slug.includes('wood') || slug.includes('carving')) {
    queries.push(nameEn.replace(/Wood|Carving/g, '').trim() + ' wood carving');
    if (craft.nameZh) queries.push(craft.nameZh + ' 木雕');
  }
  if (slug.includes('silver') || slug.includes('metal') || slug.includes('bronze') || slug.includes('copper')) {
    if (craft.nameZh) queries.push(craft.nameZh + ' 金属工艺');
  }
  if (slug.includes('bamboo') || slug.includes('rattan') || slug.includes('basket')) {
    if (craft.nameZh) queries.push(craft.nameZh + ' 竹编');
  }
  if (slug.includes('leather')) {
    if (craft.nameZh) queries.push(craft.nameZh + ' 皮革');
  }
  if (slug.includes('glass')) {
    if (craft.nameZh) queries.push(craft.nameZh + ' 玻璃');
  }
  if (slug.includes('making') || slug.includes('brewing') || slug.includes('cooking')) {
    queries.push(nameEn + ' traditional');
  }
  if (slug.includes('instrument') || slug.includes('pipa') || slug.includes('erhu') || slug.includes('guzheng')) {
    if (craft.nameZh) queries.push(craft.nameZh + ' 乐器');
  }
  return [...new Set(queries.filter(q => q.length > 2))];
}

async function main() {
  const slugFile = process.argv[2];
  if (!slugFile) { console.log('Usage: node refetch-images-v3.mjs <retry-slugs.txt>'); process.exit(1); }

  const lines = readSlugs(slugFile);
  const slugs = [];
  const craftInfoMap = new Map();
  for (const line of lines) {
    const parts = line.split('|');
    if (parts.length >= 3) {
      slugs.push(parts[0]);
      craftInfoMap.set(parts[0], { slug: parts[0], nameZh: parts[1], nameEn: parts[2] });
    }
  }
  console.log(`Processing ${slugs.length} crafts with multi-source search...\n`);

  // Read current image map
  const mapSrc = readFileSync(MAP_PATH, 'utf8');
  const existingMap = {};
  const mapRe = /'([^']+)':\s*'([^']+)'/g;
  let mm;
  while ((mm = mapRe.exec(mapSrc)) !== null) existingMap[mm[1]] = mm[2];

  const usedUrls = new Set(Object.values(existingMap));
  let fetched = 0, notFound = 0;

  for (let i = 0; i < slugs.length; i++) {
    const slug = slugs[i];
    const craft = craftInfoMap.get(slug);
    if (!craft) { console.log(`[${i+1}/${slugs.length}] SKIP: ${slug}`); continue; }

    const queries = buildQueries(craft);
    let found = false;

    // ─── Try Source 1: Bing Images ───
    if (!found) {
      for (const query of queries) {
        if (found) break;
        const urls = await searchBing(query + ' craft traditional');
        for (const url of urls) {
          if (found) break;
          if (usedUrls.has(url)) continue;
          if (isLikelyPortrait(url)) continue;
          const ext = url.includes('.png') ? 'png' : 'jpg';
          const destPath = join(IMG_DIR, `${slug}.${ext}`);
          const ok = await downloadImage(url, destPath);
          if (ok) {
            existingMap[slug] = `/crafts/${slug}.${ext}`;
            usedUrls.add(url);
            fetched++;
            console.log(`[${i+1}/${slugs.length}] OK (bing): ${slug} <- ${url.substring(0, 80)}`);
            found = true;
          }
        }
        await new Promise(r => setTimeout(r, 300));
      }
    }

    // ─── Try Source 2: Yandex Images ───
    if (!found) {
      for (const query of queries) {
        if (found) break;
        const urls = await searchYandex(query + ' traditional craft');
        for (const url of urls) {
          if (found) break;
          if (usedUrls.has(url)) continue;
          if (isLikelyPortrait(url)) continue;
          const ext = url.includes('.png') ? 'png' : 'jpg';
          const destPath = join(IMG_DIR, `${slug}.${ext}`);
          const ok = await downloadImage(url, destPath);
          if (ok) {
            existingMap[slug] = `/crafts/${slug}.${ext}`;
            usedUrls.add(url);
            fetched++;
            console.log(`[${i+1}/${slugs.length}] OK (yandex): ${slug} <- ${url.substring(0, 80)}`);
            found = true;
          }
        }
        await new Promise(r => setTimeout(r, 300));
      }
    }

    // ─── Try Source 3: DuckDuckGo ───
    if (!found) {
      for (const query of queries) {
        if (found) break;
        const urls = await searchDDG(query + ' traditional handmade');
        for (const url of urls) {
          if (found) break;
          if (usedUrls.has(url)) continue;
          if (isLikelyPortrait(url)) continue;
          const ext = url.includes('.png') ? 'png' : 'jpg';
          const destPath = join(IMG_DIR, `${slug}.${ext}`);
          const ok = await downloadImage(url, destPath);
          if (ok) {
            existingMap[slug] = `/crafts/${slug}.${ext}`;
            usedUrls.add(url);
            fetched++;
            console.log(`[${i+1}/${slugs.length}] OK (ddg): ${slug} <- ${url.substring(0, 80)}`);
            found = true;
          }
        }
        await new Promise(r => setTimeout(r, 300));
      }
    }

    // ─── Try Source 4: Flickr ───
    if (!found) {
      for (const query of queries) {
        if (found) break;
        const urls = await searchFlickr(query + ' traditional craft');
        for (const url of urls) {
          if (found) break;
          if (usedUrls.has(url)) continue;
          if (isLikelyPortrait(url)) continue;
          const ext = url.includes('.png') ? 'png' : 'jpg';
          const destPath = join(IMG_DIR, `${slug}.${ext}`);
          const ok = await downloadImage(url, destPath);
          if (ok) {
            existingMap[slug] = `/crafts/${slug}.${ext}`;
            usedUrls.add(url);
            fetched++;
            console.log(`[${i+1}/${slugs.length}] OK (flickr): ${slug} <- ${url.substring(0, 80)}`);
            found = true;
          }
        }
        await new Promise(r => setTimeout(r, 300));
      }
    }

    // ─── Try Source 5: Multi-language Wikipedia ───
    if (!found) {
      const results = await searchMultiLangWikipedia(craft.nameZh, craft.nameEn);
      for (const r of results) {
        if (found) break;
        if (usedUrls.has(r.url)) continue;
        const ext = r.url.includes('.png') ? 'png' : 'jpg';
        const destPath = join(IMG_DIR, `${slug}.${ext}`);
        const ok = await downloadImage(r.url, destPath);
        if (ok) {
          existingMap[slug] = `/crafts/${slug}.${ext}`;
          usedUrls.add(r.url);
          fetched++;
          console.log(`[${i+1}/${slugs.length}] OK (wiki-${r.title}): ${slug}`);
          found = true;
        }
      }
    }

    // ─── Try Source 6: Pinterest ───
    if (!found) {
      for (const query of queries) {
        if (found) break;
        const urls = await searchPinterest(query);
        for (const url of urls) {
          if (found) break;
          if (usedUrls.has(url)) continue;
          if (isLikelyPortrait(url)) continue;
          const ext = url.includes('.png') ? 'png' : 'jpg';
          const destPath = join(IMG_DIR, `${slug}.${ext}`);
          const ok = await downloadImage(url, destPath);
          if (ok) {
            existingMap[slug] = `/crafts/${slug}.${ext}`;
            usedUrls.add(url);
            fetched++;
            console.log(`[${i+1}/${slugs.length}] OK (pinterest): ${slug} <- ${url.substring(0, 80)}`);
            found = true;
          }
        }
        await new Promise(r => setTimeout(r, 300));
      }
    }

    // ─── Try Source 7: Wikimedia Commons (broader) ───
    if (!found) {
      for (const query of queries) {
        if (found) break;
        const results = await searchCommonsCategory(query);
        for (const r of results) {
          if (found) break;
          if (usedUrls.has(r.url)) continue;
          const ext = r.url.includes('.png') ? 'png' : 'jpg';
          const destPath = join(IMG_DIR, `${slug}.${ext}`);
          const ok = await downloadImage(r.url, destPath);
          if (ok) {
            existingMap[slug] = `/crafts/${slug}.${ext}`;
            usedUrls.add(r.url);
            fetched++;
            console.log(`[${i+1}/${slugs.length}] OK (commons): ${slug} <- ${r.title}`);
            found = true;
          }
        }
        await new Promise(r => setTimeout(r, 200));
      }
    }

    if (!found) {
      notFound++;
      console.log(`[${i+1}/${slugs.length}] NOT FOUND: ${slug} (${craft.nameEn} / ${craft.nameZh})`);
    }

    await new Promise(r => setTimeout(r, 200));
  }

  // Write updated map
  const entries = Object.entries(existingMap).sort(([a], [b]) => a.localeCompare(b));
  let out = '// Auto-generated by scripts/refetch-images-v3.mjs\n';
  out += '// ' + new Date().toISOString().split('T')[0] + '\n';
  out += `// ${fetched} refetched, ${notFound} not found\n`;
  out += 'export const craftImageMap: Record<string, string> = {\n';
  for (const [slug, path] of entries) out += `  '${slug}': '${path}',\n`;
  out += '};\n';
  writeFileSync(MAP_PATH, out);

  console.log(`\nDone! ${fetched} fetched, ${notFound} not found, Total: ${entries.length}`);
}

main().catch(console.error);
