import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DB_PATH = join(ROOT, 'src/data/craftsDatabase.ts');

let src = readFileSync(DB_PATH, 'utf8');

const extra = {
  'tie-dyeing': { lat: 25.04, lng: 102.68 },
  'clamp-resist': { lat: 31.30, lng: 120.59 },
  'mongolian-felt': { lat: 40.82, lng: 111.65 },
  'kazakh-felt': { lat: 43.24, lng: 80.38 },
  'chinese-embroidered': { lat: 39.90, lng: 116.40 },
  'gejiu-tinware': { lat: 23.36, lng: 103.16 },
  'lianhua-tinsmithing': { lat: 25.04, lng: 102.68 },
  'chuanbei-damuxi': { lat: 31.20, lng: 106.63 },
  'tancheng-langya-grass-weaving': { lat: 34.80, lng: 118.07 },
  'tibetan-carpet-weaving': { lat: 29.65, lng: 91.10 },
  'bamboo-curtain-weaving': { lat: 29.83, lng: 103.63 },
  'qing-glass-f enamel-guangfalang': { lat: 39.90, lng: 116.41 },
  'guqin-making': { lat: 31.30, lng: 120.59 },
  'dizi-xiao-making': { lat: 30.27, lng: 120.15 },
  'erhu-making': { lat: 31.23, lng: 121.47 },
  'pipa-making': { lat: 31.30, lng: 120.58 },
  'chinese-drum-making': { lat: 37.00, lng: 118.00 },
  'morin-khuur-making': { lat: 40.82, lng: 111.65 },
  'rewapu-making': { lat: 39.47, lng: 77.57 },
  'sanxian-making': { lat: 39.90, lng: 116.40 },
  'suona-making': { lat: 36.65, lng: 117.00 },
  'xun-making': { lat: 34.26, lng: 108.94 },
  'guzheng-making': { lat: 30.27, lng: 120.15 },
  'ruanzian-making': { lat: 31.23, lng: 121.47 },
  'marimba-making': { lat: 25.04, lng: 102.68 },
  'baijiu-brewing': { lat: 28.47, lng: 103.77 },
  'soy-sauce-traditional-brewing': { lat: 30.27, lng: 120.15 },
  'vinegar-traditional-brewing': { lat: 37.87, lng: 112.55 },
  'doubanjiang-making': { lat: 30.57, lng: 104.07 },
  'tea-making': { lat: 27.47, lng: 118.09 },
  'traditional-chinese-pastry': { lat: 39.90, lng: 116.40 },
  'xuanwei-ham-curing': { lat: 26.22, lng: 104.10 },
  'jinhua-ham-making': { lat: 29.08, lng: 119.65 },
  'cheese-making': { lat: 29.65, lng: 91.10 },
  'hand-pulled-noodles': { lat: 36.06, lng: 103.83 },
  'larou-curing': { lat: 23.13, lng: 113.26 },
  'pickled-vegetables': { lat: 30.57, lng: 104.07 },
  'tangyuan-making': { lat: 30.57, lng: 104.06 },
  'rougan-making': { lat: 26.08, lng: 119.30 },
  'sourdough-starter': { lat: 36.06, lng: 103.83 },
  'sweet-potato-noodles': { lat: 36.65, lng: 117.00 },
};

let count = 0;
let i = 500; // offset for jitter uniqueness
for (const [slug, coord] of Object.entries(extra)) {
  const seed = (i++) * 2654435761;
  const jitterLat = ((seed % 1000) / 1000 - 0.5) * 0.04;
  const jitterLng = (((seed >> 10) % 1000) / 1000 - 0.5) * 0.04;
  const lat = +(coord.lat + jitterLat).toFixed(4);
  const lng = +(coord.lng + jitterLng).toFixed(4);

  const escaped = slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(slug:\\s*'${escaped}'[\\s\\S]*?coordinates:\\s*)\\{\\s*lat:\\s*[\\d.-]+,\\s*lng:\\s*[\\d.-]+\\s*\\}`);
  if (re.test(src)) {
    src = src.replace(re, `$1{ lat: ${lat}, lng: ${lng} }`);
    count++;
  }
}

writeFileSync(DB_PATH, src);
console.log(`Updated ${count} additional crafts`);
