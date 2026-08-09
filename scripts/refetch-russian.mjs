// Re-fetch Russian craft images with better quality filtering
import { readFileSync, writeFileSync, existsSync, unlinkSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { setGlobalDispatcher, ProxyAgent } from 'undici';
setGlobalDispatcher(new ProxyAgent('http://127.0.0.1:7890'));

const ROOT = 'F:\\craftatlas-v2';
const DB_PATH = join(ROOT, 'src/data/craftsDatabase.ts');
const IMG_DIR = join(ROOT, 'public/crafts');
const MAP_PATH = join(ROOT, 'src/data/craftImages.ts');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';
const MIN_SIZE = 15000; // 15KB minimum to avoid watermarked thumbnails

// Russian crafts with targeted search queries
const RUSSIAN_CRAFTS = [
  { slug: 'russian-pavlovo', queries: ['Pavlovo Posad shawl Russian floral wool', 'Павловопосадский платок'] },
  { slug: 'russian-vologda', queries: ['Vologda bobbin lace traditional', 'Вологодское кружево'] },
  { slug: 'gzhel-ceramics', queries: ['Gzhel ceramics blue white Russian pottery', 'Гжель керамика'] },
  { slug: 'russian-leather-craft', queries: ['Russian leather craft traditional vyazniki', 'русская кожа плетение'] },
  { slug: 'russia-palekh-lacquer', queries: ['Palekh lacquer miniature painting Russian', 'Палех лаковая миниатюра'] },
  { slug: 'russian-faberge-glass-enamel', queries: ['Faberge enamel glass Russian imperial', 'Фаберже эмаль'] },
  { slug: 'fabergé', queries: ['Faberge egg jewelry Russian imperial', 'Фаберже ювелирное'] },
  { slug: 'russian-amber-carving', queries: ['Russian amber carving Baltic sculpture', 'янтарь резьба Россия'] },
  { slug: 'russian-ural-gems', queries: ['Ural gemstone carving malachite Russia', 'Уральские камни малахит'] },
  { slug: 'russian-bread-making', queries: ['Russian traditional black bread baking', 'русский хлеб каравай'] },
  { slug: 'russian-matryoshka', queries: ['Russian matryoshka doll hand painted traditional', 'матрёшка роспись'] },
  { slug: 'russian-khokhloma', queries: ['Khokhloma painting gold red black Russian', 'Хохлома роспись'] },
  { slug: 'russian-zhostovo', queries: ['Zhostovo tray painting flowers Russian', 'Жостовский поднос роспись'] },
  { slug: 'russian-dymkovo', queries: ['Dymkovo toy painted clay Russian folk', 'Дымковская игрушка'] },
  { slug: 'russian-tula-samovar', queries: ['Tula samovar Russian tea traditional copper', 'Тульский самовар'] },
  { slug: 'russian-filimonovo', queries: ['Filimonovo toy clay Russian folk', 'Филимоновская игрушка'] },
  { slug: 'russian-rostov-finift', queries: ['Rostov finift enamel miniature painting', 'Ростовская финифть'] },
  { slug: 'russian-vologda-lace', queries: ['Vologda lace bobbin weaving Russian traditional', 'Вологодское кружево плетение'] },
  { slug: 'russian-bogorodsk', queries: ['Bogorodsk wood carving bear figurine Russian', 'Богородская резьба по дереву'] },
  { slug: 'russian-birch-bark', queries: ['Russian birch bark craft basket box', 'береста плетение туес'] },
  { slug: 'russian-khokhloma-wood', queries: ['Khokhloma wooden spoon bowl Russian tableware', 'Хохлома ложка'] },
  { slug: 'russian-orenburg', queries: ['Orenburg goat down shawl warm Russian', 'Оренбургский пуховый платок'] },
  { slug: 'russian-valenki', queries: ['Russian valenki felt boots traditional winter', 'валенок войлок'] },
  { slug: 'russian-embroidery', queries: ['Russian folk embroidery traditional shirt pattern', 'русская народная вышивка'] },
  { slug: 'russian-kargopol', queries: ['Kargopol clay toy painted Russian folk', 'Каргопольская игрушка глиняная'] },
  { slug: 'russian-skopin', queries: ['Skopin ceramic pottery colorful Russian', 'Скопинская керамика'] },
  { slug: 'russian-kholmogory-bone', queries: ['Kholmogory bone carving Russian Arctic', 'Холмогорская резьба по кости'] },
  { slug: 'russian-veliky-ustyug', queries: ['Veliky Ustyug niello silver black Russian', 'Великий Устюг чернь серебро'] },
  { slug: 'russian-fedoskino', queries: ['Fedoskino lacquer miniature painting Russian', 'Федоскино лаковая миниатюра'] },
  { slug: 'russian-palekh-miniature', queries: ['Palekh miniature painting fairy tale Russian', 'Палехская миниатюра'] },
  { slug: 'russian-gusli', queries: ['Russian gusli ancient psaltery string instrument', 'гусли русский инструмент'] },
  { slug: 'russian-garmon', queries: ['Russian garmon accordion traditional folk', 'русская гармонь'] },
  { slug: 'russian-velvet-painting', queries: ['Russian velvet painting art decorative', 'бархатная живопись Россия'] },
  { slug: 'russian-tula-gingerbread', queries: ['Tula gingerbread pryanik Russian traditional', 'Тульский пряник'] },
  { slug: 'russian-silver-filigree', queries: ['Russian silver filigree skan jewelry', 'скань серебро Россия'] },
  { slug: 'russian-lapti', queries: ['Russian lapti bast shoes birch bark traditional', 'лапти русские'] },
  { slug: 'russian-kokoshnik', queries: ['Russian kokoshnik traditional headdress ornate', 'кокошник русский'] },
  { slug: 'russian-balalaika', queries: ['Russian balalaika triangle string instrument', 'балалайка русский инструмент'] },
  { slug: 'russian-zhaleika', queries: ['Russian zhaleika folk reed pipe instrument', 'жалейка русский'] },
  { slug: 'russian-icon', queries: ['Russian Orthodox icon painting traditional', 'русская икона живопись'] },
  { slug: 'russian-gold-embroidery', queries: ['Russian gold embroidery imperial church', 'золотое шитьё Россия'] },
  { slug: 'russian-ribbon-weaving', queries: ['Russian ribbon weaving belt traditional', 'русское ткачество пояс'] },
  { slug: 'russian-gorodets', queries: ['Gorodets painted wood carving Russian folk', 'Городецкая роспись'] },
  { slug: 'russian-petrovka', queries: ['Petrovka painting Russian folk wood craft', 'Петровская роспись'] },
  { slug: 'russian-abrashtsevo', queries: ['Abramtsevo ceramics pottery Russian art', 'Абрамцево керамика'] },
  { slug: 'russian-piskun', queries: ['Russian clay whistle toy bird folk', 'глиняная свистушка'] },
  { slug: 'russian-skufia', queries: ['Russian enamel jewelry cloisonne traditional', 'русская эмаль украшения'] },
  { slug: 'russian-easter-egg', queries: ['Russian pysanka Easter egg wax resist decorated', 'писанка пасхальное яйцо'] },
  { slug: 'russian-maslenitsa', queries: ['Russian Maslenitsa straw doll effigy festival', 'Масленица чучело'] },
  { slug: 'russian-valenki-decoration', queries: ['Russian valenki decorated embroidered felt boots', 'валенок вышивка украшение'] },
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
    return (data.results || []).map(r => r.image).filter(Boolean).slice(0, 20);
  } catch { return []; }
}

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
        const infoUrl = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=600&format=json&origin=*`;
        const infoRes = await fetch(infoUrl, { headers: { 'User-Agent': 'CraftAtlas/2.0 (educational)' } });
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
  console.log('Re-fetching Russian craft images with quality filtering (min 15KB)');
  console.log(`Processing ${RUSSIAN_CRAFTS.length} crafts\n`);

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

  for (let i = 0; i < RUSSIAN_CRAFTS.length; i++) {
    const craft = RUSSIAN_CRAFTS[i];
    let found = false;

    // Delete old image
    const oldPath = existingMap[craft.slug];
    if (oldPath) {
      const fullPath = join(ROOT, 'public' + oldPath);
      if (existsSync(fullPath)) {
        const stat = statSync(fullPath);
        // Only replace if small (< 50KB) or user flagged
        if (stat.size < 50000) {
          unlinkSync(fullPath);
          delete existingMap[craft.slug];
          console.log(`[${i+1}/${RUSSIAN_CRAFTS.length}] Deleted small image (${(stat.size/1024).toFixed(1)}KB): ${craft.slug}`);
        }
      }
    }

    // Try to fetch new image
    if (!existingMap[craft.slug]) {
      for (const query of craft.queries) {
        if (found) break;
        // DDG search
        const urls = await searchDDG(query);
        for (const url of urls) {
          if (found) break;
          if (usedUrls.has(url)) continue;
          // Skip watermark-prone sites
          if (/shutterstock|gettyimages|istock|alamy|dreamstime|123rf|depositphotos/i.test(url)) continue;
          const ext = url.includes('.png') ? 'png' : 'jpg';
          const destPath = join(IMG_DIR, `${craft.slug}.${ext}`);
          const ok = await downloadImage(url, destPath);
          if (ok) {
            existingMap[craft.slug] = `/crafts/${craft.slug}.${ext}`;
            usedUrls.add(url);
            replaced++;
            const stat = statSync(destPath);
            console.log(`  OK: ${craft.slug} (${(stat.size/1024).toFixed(1)}KB)`);
            found = true;
          }
        }
        await new Promise(r => setTimeout(r, 300));
      }

      // Fallback: Wikimedia Commons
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
              console.log(`  OK commons: ${craft.slug} (${(stat.size/1024).toFixed(1)}KB)`);
              found = true;
            }
          }
          await new Promise(r => setTimeout(r, 250));
        }
      }

      if (!found) {
        failed++;
        console.log(`  MISS: ${craft.slug}`);
      }
    }

    await new Promise(r => setTimeout(r, 200));
  }

  // Write updated map
  const entries = Object.entries(existingMap).sort(([a], [b]) => a.localeCompare(b));
  let out = '// Auto-generated by scripts/refetch-images-russian.mjs\n';
  out += '// ' + new Date().toISOString().split('T')[0] + '\n';
  out += `// ${entries.length} total, ${replaced} replaced\n`;
  out += 'export const craftImageMap: Record<string, string> = {\n';
  for (const [slug, path] of entries) out += `  '${slug}': '${path}',\n`;
  out += '};\n';
  writeFileSync(MAP_PATH, out);

  console.log(`\nDone! ${replaced} replaced, ${failed} failed`);
  console.log(`Total mappings: ${entries.length}`);
}

main().catch(console.error);
