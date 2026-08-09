import { craftImageMap } from '@/data/craftImages';
import { CraftData } from '@/data/craftsDatabase';

/* 确定性 SVG 缩略图生成器：按分类母题 + slug 哈希，离线可用 */

function hashStr(s: string): number {
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function hexMix(hex: string, t: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const m = (c: number) => Math.round(c + (255 - c) * t);
  return `rgb(${m(r)},${m(g)},${m(b)})`;
}

const CATEGORY_COLORS: Record<string, string> = {
  '纺织': '#e879f9',
  '陶瓷': '#f97316',
  '金属': '#a8a29e',
  '木工': '#b45309',
  '纸艺': '#fbbf24',
  '皮革': '#92400e',
  '编织': '#84cc16',
  '漆器': '#ef4444',
  '玻璃': '#38bdf8',
  '首饰': '#f472b6',
  '乐器': '#818cf8',
  '食品工艺': '#4ade80',
};

export function craftThumb(craft: CraftData): string {
  const color = CATEGORY_COLORS[craft.category] || '#94a3b8';
  const h = hashStr(craft.slug);
  const light = hexMix(color, 0.38);
  const faint = hexMix(color, 0.68);
  let motif = '';

  switch (craft.category) {
    case '纺织': {
      const x = 10 + (h % 24);
      motif = `<path d="M0 ${70 - (h % 12)} Q 30 ${28 + (h % 20)} 60 62 T 120 ${54 + (h % 14)}" fill="none" stroke="${faint}" stroke-width="10" opacity="0.7"/><path d="M0 ${92 - (h % 10)} Q 30 ${52 + (h % 18)} 60 86 T 120 80" fill="none" stroke="#ffffff" stroke-width="5" opacity="0.25"/><line x1="${x}" y1="0" x2="${x + 40}" y2="120" stroke="#ffffff" stroke-width="2" opacity="0.18"/>`;
      break;
    }
    case '陶瓷':
    case '玻璃': {
      const cy = 62 + (h % 10);
      motif = `<circle cx="60" cy="${cy}" r="36" fill="${faint}"/><circle cx="60" cy="${cy}" r="36" fill="none" stroke="${light}" stroke-width="3"/><path d="M24 ${cy + 22} Q 60 ${cy + 44} 96 ${cy + 22}" fill="none" stroke="${light}" stroke-width="4"/><circle cx="78" cy="${cy - 16}" r="6" fill="#ffffff" opacity="0.35"/>`;
      break;
    }
    case '金属':
    case '首饰': {
      const r = 22 + (h % 8);
      motif = `<circle cx="60" cy="58" r="${r}" fill="none" stroke="${light}" stroke-width="6"/><circle cx="60" cy="58" r="${r - 10}" fill="none" stroke="#ffffff" stroke-width="2" opacity="0.3"/><circle cx="60" cy="58" r="5" fill="#ffffff" opacity="0.5"/>`;
      break;
    }
    case '木工': {
      motif = `<path d="M60 58 m0 -24 a24 12 0 1 0 0 24 a24 12 0 1 0 0 -24" fill="none" stroke="${faint}" stroke-width="3"/><path d="M60 58 m0 -36 a36 18 0 1 0 0 36 a36 18 0 1 0 0 -36" fill="none" stroke="${light}" stroke-width="2.5"/><path d="M60 58 m0 -48 a48 24 0 1 0 0 48 a48 24 0 1 0 0 -48" fill="none" stroke="#ffffff" stroke-width="2" opacity="0.2"/>`;
      break;
    }
    case '编织': {
      const s = 18 + (h % 4);
      motif = `<rect x="${54 - s}" y="${52 - s}" width="${s * 1.6}" height="${s * 1.6}" transform="rotate(45 60 60)" fill="none" stroke="${light}" stroke-width="4"/><rect x="${54 - s * 1.6}" y="${52 - s * 1.6}" width="${s * 2.8}" height="${s * 2.8}" transform="rotate(45 60 60)" fill="none" stroke="#ffffff" stroke-width="2" opacity="0.22"/>`;
      break;
    }
    case '纸艺': {
      const cx = 52 + (h % 16);
      motif = `<path d="M${cx} 14 L${cx + 22} 58 L${cx} 102 L${cx - 22} 58 Z" fill="none" stroke="${light}" stroke-width="3"/><line x1="${cx}" y1="14" x2="${cx}" y2="102" stroke="#ffffff" stroke-width="1.5" opacity="0.3"/><line x1="${cx - 22}" y1="58" x2="${cx + 22}" y2="58" stroke="#ffffff" stroke-width="1.5" opacity="0.3"/>`;
      break;
    }
    default: {
      const rot = h % 90;
      motif = `<rect x="34" y="34" width="52" height="52" transform="rotate(${rot} 60 60)" fill="none" stroke="${light}" stroke-width="4"/><rect x="44" y="44" width="32" height="32" transform="rotate(${rot + 15} 60 60)" fill="none" stroke="#ffffff" stroke-width="2" opacity="0.25"/>`;
    }
  }

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#26262b"/><stop offset="1" stop-color="#101012"/></linearGradient></defs>` +
    `<rect width="120" height="120" fill="url(#g)"/>` +
    `<circle cx="${30 + (h % 60)}" cy="${28 + (h % 40)}" r="58" fill="${color}" opacity="0.10"/>` +
    motif +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function craftThumbUrl(craft: CraftData): string {
  const mapped = craftImageMap[craft.slug];
  if (mapped) return (process.env.NEXT_PUBLIC_BASE_PATH || '') + mapped;
  return craftThumb(craft);
}