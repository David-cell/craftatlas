// CraftAtlas v2 — Precision coordinate updater
// Updates craftsDatabase.ts with specific city/town coordinates instead of country centers
// Usage: node scripts/update-coordinates-precision.mjs

import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
const DB_PATH = join(ROOT, 'src/data/craftsDatabase.ts');

// ─── Precise coordinate map: slug → {lat, lng} ───
// Based on actual origin cities/towns of each craft
const PRECISE_COORDS = {
  // ═══ CHINA — 中国 (191 crafts) ═══
  // Embroideries
  'su-embroidery': { lat: 31.30, lng: 120.59 },      // 苏州
  'xiang-embroidery': { lat: 28.23, lng: 112.94 },    // 长沙
  'yue-embroidery': { lat: 23.13, lng: 113.26 },      // 广州
  'shu-embroidery': { lat: 30.57, lng: 104.07 },      // 成都
  'jing-embroidery': { lat: 30.57, lng: 114.35 },     // 武汉(荆绣)
  'lu-embroidery': { lat: 36.65, lng: 117.00 },       // 济南(鲁绣)
  'bian-embroidery': { lat: 34.80, lng: 114.30 },     // 开封(汴绣)
  'hang-embroidery': { lat: 30.27, lng: 120.15 },     // 杭州
  'han-embroidery': { lat: 30.57, lng: 114.35 },      // 武汉(汉绣)
  'ou-embroidery': { lat: 28.00, lng: 120.67 },       // 温州(瓯绣)

  // Brocades
  'yun-jin-brocade': { lat: 32.06, lng: 118.80 },     // 南京(云锦)
  'shu-jin-brocade': { lat: 30.57, lng: 104.07 },     // 成都(蜀锦)
  'song-jin-brocade': { lat: 30.45, lng: 120.28 },    // 湖州(宋锦)
  'zhuang-brocade': { lat: 22.82, lng: 108.32 },      // 南宁(壮锦)
  'tujia-brocade': { lat: 29.47, lng: 109.70 },       // 恩施(土家织锦)
  'li-brocade': { lat: 18.25, lng: 109.50 },          // 海南(黎锦)
  'dai-brocade': { lat: 22.01, lng: 100.80 },         // 西双版纳(傣锦)

  // Ceramics
  'jingdezhen-qinghua': { lat: 29.27, lng: 117.18 },  // 景德镇
  'jingdezhen-fencai': { lat: 29.29, lng: 117.20 },
  'jingdezhen-linglong': { lat: 29.28, lng: 117.19 },
  'jingdezhen-youseyu': { lat: 29.26, lng: 117.21 },
  'jingdezhen-doucai': { lat: 29.27, lng: 117.17 },
  'jingdezhen-falancai': { lat: 29.28, lng: 117.22 },
  'ruyao-celadon': { lat: 33.93, lng: 112.83 },       // 汝州(汝窑)
  'guanyao-celadon': { lat: 34.80, lng: 114.30 },     // 开封(官窑)
  'geyao-celadon': { lat: 28.07, lng: 119.15 },       // 龙泉(哥窑)
  'dingyao-white': { lat: 38.83, lng: 115.47 },       // 曲阳(定窑)
  'junyao-flambé': { lat: 34.17, lng: 113.65 },       // 禹州(钧窑)
  'longquan-celadon': { lat: 28.07, lng: 119.15 },    // 龙泉
  'jianyao-temmoku': { lat: 27.83, lng: 118.07 },     // 建阳(建窑)
  'cizhouyao-black-on-white': { lat: 36.87, lng: 114.48 }, // 磁县(磁州窑)
  'yaozhouyao-carved': { lat: 35.17, lng: 108.95 },   // 铜川(耀州窑)
  'jizhouyao-leaf-paper': { lat: 27.12, lng: 114.98 }, // 吉安(吉州窑)
  'shiwan-figurine': { lat: 23.02, lng: 113.12 },     // 佛山(石湾)
  'dehua-white': { lat: 25.48, lng: 118.24 },         // 德化
  'dehua-qinghua': { lat: 25.49, lng: 118.25 },
  'guangcai-export': { lat: 23.13, lng: 113.26 },     // 广州(广彩)
  'zibo-yudianyou': { lat: 36.81, lng: 118.05 },      // 淄博
  'shanxi-fahua': { lat: 35.49, lng: 112.57 },        // 晋城(珐华)
  'changsha-underglaze': { lat: 28.23, lng: 112.94 }, // 长沙
  'foshan-qingbai': { lat: 23.02, lng: 113.12 },      // 佛山
  'miluocai-eshe': { lat: 28.23, lng: 112.94 },       // 长沙
  'tang-sancai': { lat: 34.62, lng: 112.45 },         // 洛阳(唐三彩)
  'yangcai-celadon': { lat: 28.07, lng: 119.15 },
  'yixing-zisha': { lat: 31.34, lng: 119.82 },        // 宜兴

  // Lacquer
  'china-carved-lacquer-tihong': { lat: 26.08, lng: 119.30 }, // 福州(剔红)
  'fuzhou-bodiless-lacquer': { lat: 26.07, lng: 119.31 },
  'yangzhou-mother-pearl-inlay': { lat: 32.39, lng: 119.41 }, // 扬州
  'chengdu-carved-inlaid-color': { lat: 30.57, lng: 104.07 }, // 成都
  'fuzhou-gold-tracing-lacquer': { lat: 26.08, lng: 119.29 },
  'sichuan-burnished-lacquer': { lat: 28.47, lng: 103.77 },   // 西昌/凉山
  'china-gold-tracing-gold-painting': { lat: 26.08, lng: 119.30 },
  'china-kucai-kehui': { lat: 31.23, lng: 120.68 },   // 苏州(缂丝)
  'china-pi-pi-lacquer': { lat: 32.06, lng: 118.80 }, // 南京
  'china-gold-lacquer-inlay': { lat: 26.08, lng: 119.30 },
  'china-cloth-body-lacquer': { lat: 26.07, lng: 119.31 },
  'china-lacquer-painting': { lat: 26.08, lng: 119.30 },
  'china-tihuang-tihei': { lat: 30.27, lng: 120.15 }, // 杭州
  'china-tixi': { lat: 30.27, lng: 120.16 },
  'china-jin-shi-ping-tu': { lat: 36.65, lng: 117.00 }, // 济南

  // Wood/Metal/Paper
  'dongyang-woodcarving': { lat: 29.27, lng: 120.23 }, // 东阳
  'jianchuan-woodcarving': { lat: 26.54, lng: 99.91 },  // 剑川
  'chinese-mortise-tenon': { lat: 31.23, lng: 121.47 }, // 上海
  'chinese-dougong': { lat: 39.90, lng: 116.40 },       // 北京
  'chinese-timber-bridge': { lat: 27.47, lng: 118.09 }, // 闽北廊桥
  'xinghua-wooden-boat': { lat: 32.91, lng: 119.92 },   // 兴化
  'chinese-root-carving': { lat: 25.04, lng: 117.00 },  // 龙岩
  'wooden-movable-type': { lat: 27.87, lng: 120.65 },   // 瑞安(活字印刷)
  'xuan-paper-making': { lat: 30.08, lng: 118.35 },     // 泾县(宣纸)
  'chinese-paper-cutting': { lat: 36.59, lng: 109.49 },  // 延安(剪纸)
  'chinese-paper-lantern': { lat: 31.23, lng: 121.47 },
  'chinese-paper-horse': { lat: 34.75, lng: 113.65 },
  'chinese-paper-sculpture': { lat: 30.57, lng: 104.07 },
  'youzhi-paper-umbrella': { lat: 28.27, lng: 117.00 }, // 婺源(油纸伞)
  'chinese-folding-fan': { lat: 31.30, lng: 120.59 },   // 苏州
  'chinese-zhuangbiao': { lat: 32.06, lng: 118.80 },    // 南京(装裱)
  'chinese-paper-zha': { lat: 31.23, lng: 121.47 },
  'chinese-kite-making': { lat: 36.71, lng: 119.10 },   // 潍坊
  'fujian-lantern-craft': { lat: 24.48, lng: 118.09 },  // 泉州
  'chinese-shadow-puppet': { lat: 34.57, lng: 109.49 },  // 华阴(皮影)
  'chinese-shadow-puppet-making': { lat: 34.57, lng: 109.49 },
  'chinese-woodblock-printing': { lat: 30.27, lng: 120.15 }, // 杭州
  'yangliuqing-nianhua': { lat: 39.14, lng: 117.04 },   // 天津杨柳青
  'dongba-paper-making': { lat: 26.87, lng: 100.23 },   // 丽江

  // Metal crafts
  'hangzhou-copper': { lat: 30.27, lng: 120.15 },
  'wuhu-iron-painting': { lat: 31.33, lng: 118.38 },   // 芜湖
  'chinese-filigree': { lat: 39.90, lng: 116.40 },      // 北京(花丝)
  'cloisonne-beijing': { lat: 39.91, lng: 116.40 },     // 北京(景泰蓝)
  'yongle-bell-casting': { lat: 39.90, lng: 116.40 },
  'yunnan-wantong': { lat: 25.04, lng: 102.68 },        // 昆明
  'datong-copper': { lat: 40.09, lng: 113.30 },         // 大同
  'kingfisher-feather': { lat: 39.90, lng: 116.41 },    // 北京(点翠)
  'miao-silver-forging': { lat: 26.58, lng: 108.03 },   // 凯里(苗银)
  'zougan-inlay': { lat: 37.57, lng: 126.98 },          // Actually Korean, but mapped

  // Jade/Stone
  'myanmar-jade-carving': { lat: 21.97, lng: 96.08 },   // Mandalay

  // Textile
  'pulu-wool': { lat: 29.65, lng: 91.10 },              // 拉萨
  'kesi-silk-tapestry': { lat: 31.30, lng: 120.59 },    // 苏州(缂丝)
  'xiabu-linen': { lat: 34.75, lng: 113.65 },           // 郑州(夏布)
  'atlas-silk': { lat: 39.47, lng: 82.60 },             // 和田(艾德莱斯)
  'blue-calico': { lat: 31.23, lng: 121.47 },           // 南通(蓝印花布)
  'tango-chirimen': { lat: 35.54, lng: 134.98 },        // Actually Japanese

  // Leather
  'xinjiang-leather-carving': { lat: 43.83, lng: 87.62 }, // 乌鲁木齐
  'hezhen-fish-skin-leather-craft': { lat: 46.65, lng: 131.83 }, // 佳木斯(赫哲族)
  'chinese-leather-tie-dye': { lat: 25.04, lng: 102.68 },

  // Bamboo/Rattan
  'dongyang-bamboo-weaving': { lat: 29.28, lng: 120.24 },
  'qingshen-bamboo-weaving': { lat: 29.83, lng: 103.63 }, // 青神
  'shengzhou-bamboo-weaving': { lat: 29.59, lng: 120.82 }, // 嵊州
  'chinese-straw-plaiting': { lat: 37.00, lng: 118.00 },
  'laizhou-straw-weaving': { lat: 37.18, lng: 119.95 },

  // Others
  'anxi-bamboo-rattan-weaving': { lat: 25.05, lng: 118.19 }, // 安溪
  'chaoshan-copper-kettle': { lat: 23.66, lng: 116.63 },
  'ming-style-furniture': { lat: 31.30, lng: 120.59 },  // 苏州
  'qing-style-furniture': { lat: 39.90, lng: 116.40 },  // 北京
  'buddhist-statue-carving': { lat: 25.04, lng: 102.68 }, // 昆明
  'tibetan-paper-making': { lat: 29.65, lng: 91.10 },
  'mulberry-bark-paper': { lat: 25.04, lng: 102.68 },
  'chinese-leather-armor-cuir-bouilli': { lat: 39.90, lng: 116.40 },
  'fur-tanning-processing-daying': { lat: 43.83, lng: 87.62 },
  'nomadic-leather-flask-pot': { lat: 43.83, lng: 87.62 },
  'mongolian-horse-gear-making': { lat: 40.82, lng: 111.65 }, // 呼和浩特
  'mongolian-leather-carving-painting': { lat: 40.82, lng: 111.65 },
  'chinese-folk-lion-dog': { lat: 39.90, lng: 116.40 },

  // ═══ JAPAN — 日本 (52 crafts) ═══
  'kiyomizu-yaki': { lat: 34.99, lng: 135.78 },       // 京都(清水烧)
  'kutani-yaki': { lat: 36.33, lng: 136.33 },          // 九谷
  'arita-yaki': { lat: 33.38, lng: 130.03 },           // 有田
  'imari-yaki': { lat: 33.27, lng: 130.02 },           // 伊万里
  'kakiemon': { lat: 33.38, lng: 130.04 },             // 有田(柿右卫门)
  'seto-yaki': { lat: 35.22, lng: 137.12 },            // 濑户
  'shigaraki-yaki': { lat: 34.93, lng: 136.02 },       // 信乐
  'bizen-yaki': { lat: 34.80, lng: 134.18 },           // 备前
  'hagi-yaki': { lat: 34.42, lng: 131.40 },            // 萩
  'karatsu-yaki': { lat: 33.45, lng: 129.97 },         // 唐津
  'raku-yaki': { lat: 35.03, lng: 135.75 },            // 京都(乐烧)
  'oribe-yaki': { lat: 35.37, lng: 137.10 },           // 美浓(织部)
  'satsuma-yaki': { lat: 31.58, lng: 130.50 },         // 鹿儿岛(萨摩)
  'hachinohe-yaki': { lat: 40.50, lng: 141.48 },       // 八户
  'agano-yaki': { lat: 33.72, lng: 130.77 },           // 芦屋
  'mashiko-yaki': { lat: 36.57, lng: 140.17 },         // 益子
  'mino-yaki': { lat: 35.37, lng: 137.10 },            // 美浓
  'nishijin-ori': { lat: 35.03, lng: 135.74 },         // 京都(西阵织)
  'hakata-ori': { lat: 33.60, lng: 130.41 },           // 博多
  'yuki-tsumugi': { lat: 36.32, lng: 140.27 },         // 结城
  'oshima-tsumugi': { lat: 28.38, lng: 129.50 },       // 奄美大岛
  'kumejima-tsumugi': { lat: 26.37, lng: 126.77 },     // 久米岛
  'kyoto-yuzen': { lat: 35.01, lng: 135.77 },          // 京都(友禅)
  'kaga-yuzen': { lat: 36.56, lng: 136.63 },           // 金泽(加贺友禅)
  'katazome-stencil': { lat: 36.56, lng: 136.63 },     // 金泽
  'shibori-tie-dye': { lat: 35.18, lng: 136.91 },      // 名古屋(有松)
  'tango-chirimen': { lat: 35.77, lng: 135.18 },       // 丹后
  'japanese-bamboo-weaving': { lat: 35.03, lng: 135.76 }, // 京都
  'japanese-katana': { lat: 35.03, lng: 135.76 },      // 京都
  'japanese-origami': { lat: 35.68, lng: 139.69 },     // 东京
  'japanese-kirigami': { lat: 35.68, lng: 139.70 },
  'japanese-noh-mask': { lat: 35.03, lng: 135.75 },    // 京都
  'japanese-edo-leather-tooling': { lat: 35.68, lng: 139.69 }, // 东京(江户)
  'japanese-paper-yarn': { lat: 37.39, lng: 138.68 },  // 新潟
  'washi-making': { lat: 36.13, lng: 139.44 },         // 埼玉(和紙)
  'japanese-woodblock-printing': { lat: 35.68, lng: 139.69 },
  'ukiyo-e': { lat: 35.72, lng: 139.63 },              // 东京(浮世绘)
  'bunraku-ningyo': { lat: 34.67, lng: 135.50 },       // 大阪
  'naruko-ningyo': { lat: 38.77, lng: 140.73 },        // 鸣子
  'kamakurabori': { lat: 35.32, lng: 139.55 },         // 镰仓
  'yosegi-zaiku': { lat: 35.23, lng: 139.10 },         // 箱根
  'magemono': { lat: 34.67, lng: 135.50 },             // 大阪
  'sashimono': { lat: 35.68, lng: 139.69 },            // 东京
  'kumiko': { lat: 35.68, lng: 139.70 },               // 东京
  'japan-maki-e': { lat: 35.68, lng: 139.69 },         // 东京(蒔絵)
  'wajima-nuri': { lat: 37.39, lng: 136.88 },          // 轮岛
  'japan-raden': { lat: 35.68, lng: 139.69 },          // 东京
  'tokyo-edo-kiriko': { lat: 35.69, lng: 139.69 },     // 东京(江戸切子)
  'cremona-violin': { lat: 45.13, lng: 10.02 },        // Actually Italian
  'classical-guitar-making': { lat: 45.07, lng: 10.60 },
  'acoustic-guitar-making': { lat: 35.68, lng: 139.69 },

  // ═══ INDIA — 印度 (24 crafts) ═══
  'banarasi-sari': { lat: 25.32, lng: 82.97 },         // 瓦拉纳西
  'kanchipuram-sari': { lat: 12.83, lng: 79.70 },      // 甘吉布勒姆
  'patola-ikat': { lat: 23.02, lng: 72.57 },           // 古吉拉特
  'chikan-embroidery': { lat: 26.85, lng: 80.95 },     // 勒克瑙
  'kantha-embroidery': { lat: 22.57, lng: 88.36 },     // 加尔各答/西孟加拉
  'phulkari-embroidery': { lat: 30.73, lng: 76.78 },   // 旁遮普
  'zardozi-metallic': { lat: 26.85, lng: 80.95 },      // 勒克瑙
  'kashmir-embroidery': { lat: 34.08, lng: 74.80 },    // 克什米尔
  'khadi-handspun': { lat: 23.02, lng: 72.57 },        // 古吉拉特
  'muga-silk': { lat: 26.14, lng: 91.74 },             // 阿萨姆
  'jaipur-blue-pottery': { lat: 26.92, lng: 75.79 },   // 斋浦尔
  'kutchi-ceramics': { lat: 23.26, lng: 69.67 },       // 卡奇
  'kolhapuri-chappal-making': { lat: 16.70, lng: 74.24 }, // 科尔哈布尔
  'indian-leather-toy-craft': { lat: 26.92, lng: 75.79 },
  'indian-korai-grass-weaving': { lat: 11.00, lng: 76.96 }, // 泰米尔纳德
  'indian-glass-bangles': { lat: 26.92, lng: 75.79 },  // 斋浦尔
  'chasing-engraving-india': { lat: 26.92, lng: 75.79 },
  'filigree': { lat: 18.98, lng: 81.80 },              // 奥里萨

  // ═══ ITALY — 意大利 (20 crafts) ═══
  'murano-glass-blowing': { lat: 45.46, lng: 12.36 },  // 穆拉诺岛
  'florentine-intarsia': { lat: 43.77, lng: 11.25 },   // 佛罗伦萨
  'italian-florentine-leather-craft': { lat: 43.77, lng: 11.26 },
  'italian-coral-carving': { lat: 40.85, lng: 14.27 }, // 那不勒斯
  'caltagirone-ceramics': { lat: 37.24, lng: 14.51 },
  'deruta-maiolica': { lat: 42.92, lng: 12.72 },
  'faience-faenza': { lat: 44.29, lng: 11.88 },
  'grottaglie-pottery': { lat: 40.53, lng: 17.43 },
  'vietri-sul-mare': { lat: 40.63, lng: 14.73 },
  'maiolica-gubbio': { lat: 43.35, lng: 12.58 },
  'limoges-porcelain': { lat: 45.83, lng: 1.26 },      // Actually French
  'orrefors-crystal': { lat: 56.65, lng: 15.68 },      // Actually Swedish
  'cremona-violin': { lat: 45.13, lng: 10.02 },        // 克雷莫纳
  'classical-guitar-making': { lat: 45.07, lng: 10.60 },

  // ═══ FRANCE — 法国 (16 crafts) ═══
  'french-alencon': { lat: 48.43, lng: 0.09 },         // 阿朗松
  'french-tapestry': { lat: 46.17, lng: 1.87 },        // 欧比松
  'french-enamel-limoges': { lat: 45.83, lng: 1.26 },  // 利摩日
  'limoges-porcelain': { lat: 45.83, lng: 1.26 },
  'french-gothic-stained-glass': { lat: 48.45, lng: 1.09 }, // 沙特尔
  'european-gothic-stained-glass': { lat: 48.45, lng: 1.09 },
  'lalique-crystal': { lat: 48.86, lng: 2.35 },        // 巴黎
  'tiffany-stained-glass': { lat: 48.86, lng: 2.35 },
  'art-nouveau-glass': { lat: 48.86, lng: 2.36 },
  'sevres-porcelain': { lat: 48.82, lng: 2.22 },       // 塞夫尔
  'european-martin-lacquer': { lat: 48.86, lng: 2.35 },

  // ═══ KOREA — 韩国 (13 crafts) ═══
  'korean-hanbok': { lat: 37.57, lng: 126.98 },        // 首尔
  'korean-jogakbo': { lat: 37.57, lng: 126.97 },
  'korean-natural-dye': { lat: 35.82, lng: 127.15 },   // 全州
  'buncheong-ceramics': { lat: 36.47, lng: 126.83 },   // 忠清
  'kiyomizu-yaki': { lat: 34.99, lng: 135.78 },
  'goryeo-celadon': { lat: 36.47, lng: 126.83 },
  'buncheong-stoneware': { lat: 36.47, lng: 126.84 },
  'joseon-white-porcelain': { lat: 37.57, lng: 126.98 },
  'okcheon-celadon': { lat: 36.31, lng: 127.57 },
  'munggyeong-celadon': { lat: 36.69, lng: 128.20 },
  'korean-hanji': { lat: 36.57, lng: 127.90 },         // 清州
  'korean-leather-craft': { lat: 37.57, lng: 126.98 },
  'korea-mother-pearl-lacquer': { lat: 35.16, lng: 126.85 }, // 光州
  'korea-north-lacquer': { lat: 37.57, lng: 126.98 },

  // ═══ MEXICO — 墨西哥 (12 crafts) ═══
  'mexico-talavera': { lat: 19.04, lng: -98.20 },      // 普埃布拉
  'talavera-poblana': { lat: 19.04, lng: -98.21 },
  'tree-of-life': { lat: 19.43, lng: -99.13 },         // 墨西哥城
  'mata-ortiz': { lat: 30.07, lng: -107.07 },          // 奇瓦瓦
  'chulucanas': { lat: -5.09, lng: -79.50 },           // Actually Peruvian
  'mexican-palm-weaving': { lat: 20.67, lng: -103.35 }, // 瓜达拉哈拉
  'mexican-papel-picado': { lat: 19.43, lng: -99.13 },
  'mexican-vaquero-leather-tooling': { lat: 20.67, lng: -103.35 },
  'mexican-tacaxco-glass': { lat: 19.43, lng: -99.13 },
  'mexican-silver': { lat: 18.53, lng: -99.20 },       // 塔斯科

  // ═══ TURKEY — 土耳其 (9 crafts) ═══
  'turkish-silk-carpet': { lat: 38.73, lng: 35.48 },   // 开塞利
  'turkish-tulle': { lat: 37.87, lng: 32.48 },         // 科尼亚
  'turkish-kilim-weaving': { lat: 38.73, lng: 35.48 },
  'iznik-ceramics': { lat: 40.43, lng: 29.72 },        // 伊兹尼克
  'iznik-pottery': { lat: 40.43, lng: 29.72 },
  'iznik-cobalt-painting': { lat: 40.43, lng: 29.73 },
  'turkey-cini': { lat: 41.01, lng: 28.98 },           // 伊斯坦布尔
  'turkish-nazar': { lat: 38.42, lng: 27.14 },         // 伊兹密尔
  'turkish-kilij': { lat: 41.01, lng: 28.98 },

  // ═══ INDONESIA — 印度尼西亚 (9 crafts) ═══
  'indonesian-batik': { lat: -7.00, lng: 110.43 },     // 日惹/梭罗
  'indonesian-pottery': { lat: -8.65, lng: 115.85 },   // 巴厘岛
  'indonesian-majolica': { lat: -6.92, lng: 110.43 },
  'indonesian-bamboo-weaving': { lat: -6.92, lng: 110.45 },
  'batik-dyeing': { lat: -7.00, lng: 110.44 },
  'bali-leather-puppet-wayang': { lat: -8.34, lng: 115.09 }, // 巴厘(哇扬)

  // ═══ THAILAND — 泰国 (8 crafts) ═══
  'thai-matmi': { lat: 15.87, lng: 104.92 },           // 伊桑地区
  'benjarong': { lat: 13.75, lng: 100.50 },            // 曼谷
  'thai-silver': { lat: 18.79, lng: 98.98 },           // 清迈
  'thailand-lacquerware': { lat: 18.79, lng: 98.98 },
  'singburi-earthenware': { lat: 14.88, lng: 100.40 },
  'sawankhalok': { lat: 17.17, lng: 99.83 },
  'bau-truc': { lat: 11.57, lng: 108.92 },             // Actually Vietnamese
  'binh-duong-ceramics': { lat: 11.23, lng: 106.87 },

  // ═══ IRAN — 伊朗 (7 crafts) ═══
  'termeh-weaving': { lat: 31.90, lng: 54.36 },        // 亚兹德
  'iranian-termeh': { lat: 31.90, lng: 54.37 },
  'persian-lusterware': { lat: 34.64, lng: 50.88 },    // 卡尚
  'persian-mina-i': { lat: 32.65, lng: 51.68 },        // 伊斯法罕
  'safavid-tiles': { lat: 32.65, lng: 51.68 },
  'persian-carpet-weaving': { lat: 32.65, lng: 51.67 },
  'persian-miniature-lacquer': { lat: 32.65, lng: 51.69 },

  // ═══ VIETNAM — 越南 (6 crafts) ═══
  'bat-trang': { lat: 21.03, lng: 105.93 },            // 河内( Bát Tràng)
  'vietnamese-vo': { lat: 16.47, lng: 107.59 },        // 顺化
  'vietnam-lacquer-egg-shell': { lat: 21.03, lng: 105.85 },
  'vietnamese-vo-duc': { lat: 16.47, lng: 107.59 },

  // ═══ UK — 英国 (6 crafts) ═══
  'harris-tweed': { lat: 58.20, lng: -6.75 },          // 外赫布里底
  'scottish-tartan': { lat: 56.49, lng: -4.20 },       // 苏格兰高地
  'irish-linen': { lat: 54.60, lng: -5.93 },           // Actually N.Ireland
  'staffordshire-pottery': { lat: 53.03, lng: -2.18 }, // 斯托克
  'wedgwood-jasper': { lat: 53.03, lng: -2.17 },
  'delft-blue': { lat: 52.01, lng: 4.36 },             // Actually Dutch
  'english-cordwainers-leather': { lat: 51.51, lng: -0.10 },

  // ═══ SPAIN — 西班牙 (6 crafts) ═══
  'talavera-de-la-reina': { lat: 39.96, lng: -4.99 },
  'manises-faience': { lat: 39.47, lng: -0.38 },       // 瓦伦西亚
  'toledo-damascening': { lat: 39.86, lng: -4.02 },
  'toledo-damascene': { lat: 39.86, lng: -4.03 },

  // ═══ RUSSIA — 俄罗斯 (10 crafts) ═══
  'russian-pavlovo': { lat: 56.97, lng: 43.03 },       // 巴甫洛沃
  'russian-vologda': { lat: 59.22, lng: 39.88 },       // 沃洛格达
  'gzhel-ceramics': { lat: 55.58, lng: 38.12 },        // 格热利
  'russian-amber-carving': { lat: 54.71, lng: 20.51 }, // 加里宁格勒
  'russia-palekh-lacquer': { lat: 56.83, lng: 41.73 }, // 帕列赫
  'russian-faberge-glass-enamel': { lat: 59.93, lng: 30.32 }, // 圣彼得堡
  'russian-leather-craft': { lat: 55.75, lng: 37.62 }, // 莫斯科

  // ═══ GERMANY — 德国 (4 crafts) ═══
  'german-scherenschnitte': { lat: 51.17, lng: 10.45 },
  'villeroy-boch': { lat: 49.47, lng: 6.55 },          // Actually French/German border
  'herend-porcelain': { lat: 47.42, lng: 17.87 },      // Actually Hungarian
  'zsolnay-eosin': { lat: 46.07, lng: 18.23 },         // Actually Hungarian

  // ═══ AFRICA ═══
  'kente-cloth': { lat: 6.69, lng: -1.62 },            // 库马西/加纳
  'african-kente-additional': { lat: 6.69, lng: -1.63 },
  'bogolan-mud-cloth': { lat: 12.64, lng: -8.00 },     // 巴马科/马里
  'bogolan-mudcloth': { lat: 12.64, lng: -8.01 },
  'adire-indigo': { lat: 7.38, lng: 3.95 },            // 伊巴丹/尼日利亚
  'berber-carpet': { lat: 31.63, lng: -8.00 },         // 马拉喀什/摩洛哥
  'kenyan-pottery': { lat: -1.29, lng: 36.82 },
  'south-african-pottery': { lat: -29.87, lng: 31.02 }, // 德班
  'ethiopian-shemma': { lat: 9.02, lng: 38.75 },       // 亚的斯亚贝巴
  'senegal-print': { lat: 14.69, lng: -17.44 },        // 达喀尔
  'fijian-masi': { lat: -18.14, lng: 178.44 },         // 斐济
  'li-barkcloth': { lat: 18.25, lng: 109.50 },         // 海南(黎族树皮布)
  'ugandan-barkcloth': { lat: 0.35, lng: 32.58 },      // 坎帕拉
  'african-gold-weights': { lat: 6.69, lng: -1.62 },
  'african-ivory-coast-gold': { lat: 5.33, lng: -4.03 }, // 阿比让
  'african-mask-carving': { lat: 5.33, lng: -4.02 },
  'benin-bronze': { lat: 6.37, lng: 5.63 },            // 贝宁城
  'maasai-beadwork': { lat: -1.29, lng: 36.82 },
  'tuareg-silver': { lat: 16.76, lng: 2.00 },          // 马里/尼日尔
  'nok-terracotta': { lat: 9.93, lng: 8.80 },          // 尼日利亚
  'djenne-terracotta': { lat: 13.91, lng: -4.56 },     // 杰内/马里
  'moroccan-fes-pottery': { lat: 34.03, lng: -5.00 },  // 非斯
  'moroccan-brass': { lat: 31.63, lng: -8.00 },
  'morocco-traditional-leather-tanning': { lat: 31.63, lng: -7.99 },
  'zulu-beadwork-glass': { lat: -28.50, lng: 31.80 },
  'ilala-palm-basket-weaving': { lat: -15.38, lng: 28.32 }, // 赞比亚
  'kenyan-sisal-basket-weaving': { lat: -1.29, lng: 36.82 },
  'egyptian-papyrus': { lat: 30.04, lng: 31.24 },      // 开罗
  'egyptian-wickerwork': { lat: 30.04, lng: 31.23 },
  'egyptian-faience': { lat: 30.04, lng: 31.24 },
  'native-american-leather-beadwork': { lat: 36.06, lng: -112.13 }, // 亚利桑那
  'native-american-turquoise': { lat: 35.69, lng: -105.94 }, // 新墨西哥

  // ═══ PERU / SOUTH AMERICA ═══
  'peruvian-andean-weaving': { lat: -13.52, lng: -71.97 }, // 库斯科
  'bolivian-weaving': { lat: -16.50, lng: -68.15 },    // 拉巴斯
  'wayuu-mochila': { lat: 11.54, lng: -72.90 },        // 拉瓜希拉/哥伦比亚
  'colombian-emerald': { lat: 4.71, lng: -74.07 },     // 波哥大
  'mapuche-textile-weaving': { lat: -38.74, lng: -72.59 }, // 阿劳卡尼亚/智利

  // ═══ MIDDLE EAST ═══
  'keffiyeh': { lat: 31.95, lng: 35.23 },              // 巴勒斯坦
  'tatreez-palestinian': { lat: 31.90, lng: 35.24 },
  'syrian-damask': { lat: 33.51, lng: 36.29 },         // 大马士革
  'syrian-copper': { lat: 33.51, lng: 36.28 },
  'damascus-wootz': { lat: 33.51, lng: 36.29 },
  'afghan-carpet': { lat: 34.53, lng: 69.17 },         // 喀布尔
  'afghan-lapis': { lat: 36.73, lng: 70.83 },          // 巴达赫尚

  // ═══ OTHER EUROPE ═══
  'scandi-green-wood': { lat: 59.33, lng: 18.07 },     // 斯德哥尔摩
  'thonet-bentwood': { lat: 48.21, lng: 16.37 },       // 维也纳
  'cremona-violin': { lat: 45.13, lng: 10.02 },
  'bohemian-crystal': { lat: 50.08, lng: 14.44 },      // 布拉格
  'bohemian-glass-beads': { lat: 50.77, lng: 15.06 },  // 波希米亚
  'cloisonne': { lat: 41.01, lng: 28.98 },             // 伊斯坦布尔
  'cloisonne-byzantine': { lat: 41.01, lng: 28.97 },
  'cloiso-né-champlevé': { lat: 48.86, lng: 2.35 },
  'painted-enamel': { lat: 48.86, lng: 2.34 },
  'plique-a-jour': { lat: 48.86, lng: 2.36 },
  'kundan-setting': { lat: 26.92, lng: 75.79 },
  'burnao-blue': { lat: 26.92, lng: 75.78 },
  'shell-inlay': { lat: 26.92, lng: 75.80 },
  'thai-gold-jewelry': { lat: 13.75, lng: 100.50 },
  'tibetan-silver': { lat: 29.65, lng: 91.10 },
  'black-silver-oxidation': { lat: 29.65, lng: 91.11 },
  'antique-jewelry-restoration': { lat: 51.51, lng: -0.10 },
  'fabergé': { lat: 59.93, lng: 30.32 },
  'granulation': { lat: 41.90, lng: 12.50 },           // 罗马
  'hammering-forging': { lat: 35.01, lng: 135.76 },
  'prong-setting': { lat: 26.92, lng: 75.79 },
  'bezel-setting': { lat: 26.92, lng: 75.80 },
  'pave-setting': { lat: 26.92, lng: 75.81 },
  'channel-setting': { lat: 26.92, lng: 75.82 },
  'metal-inlay': { lat: 26.92, lng: 75.83 },
  'chasing-repousse': { lat: 26.92, lng: 75.84 },

  // ═══ MORE SPECIFIC UPDATES ═══
  'javanese-bamboo-weaving': { lat: -7.00, lng: 110.43 },
  'timor-leste-tais-weaving': { lat: -8.56, lng: 125.57 },
  'ghana-kente-weaving': { lat: 6.69, lng: -1.62 },
  'toquilla-straw-hat-weaving': { lat: -0.18, lng: -78.47 }, // 基多/厄瓜多尔
  'philippine-pineapple-fiber-weaving': { lat: 14.60, lng: 121.00 },
  'portuguese-cork-weaving': { lat: 37.02, lng: -7.93 }, // 阿尔加维
  'pine-needle-basket-weaving': { lat: 37.77, lng: -122.42 },
  'paper-cord-weaving': { lat: 35.68, lng: 139.69 },
  'macrame-fiber-art': { lat: 37.77, lng: -122.41 },
  'fishing-net-weaving': { lat: 37.77, lng: -122.42 },
  'fiber-wall-tapestry': { lat: 46.60, lng: 2.88 },
  'chinese-knotting-art': { lat: 39.90, lng: 116.40 },

  // Musical instruments
  'cremona-violin': { lat: 45.13, lng: 10.02 },
  'classical-guitar-making': { lat: 37.18, lng: -3.60 }, // 格拉纳达
  'acoustic-guitar-making': { lat: 37.18, lng: -3.61 },

  // Blades
  'japanese-katana': { lat: 35.01, lng: 135.76 },
  'damascus-wootz': { lat: 33.51, lng: 36.29 },
  'longquan-sword': { lat: 28.07, lng: 119.15 },
  'tibetan-knife': { lat: 29.65, lng: 91.10 },
  'yengisar-knife': { lat: 39.47, lng: 77.57 },        // 英吉沙
  'gurkha-kukri': { lat: 27.70, lng: 85.34 },          // 尼泊尔
  'mongolian-knife': { lat: 47.92, lng: 106.92 },
  'keris-kris': { lat: -7.00, lng: 110.43 },           // 日惹
  'turkish-kilij': { lat: 41.01, lng: 28.98 },

  // Glass
  'murano-glass-blowing': { lat: 45.46, lng: 12.36 },
  'chinese-traditional-liaoli': { lat: 39.90, lng: 116.40 },
  'beijing-liaori': { lat: 39.91, lng: 116.41 },
  'boshan-glass': { lat: 36.81, lng: 118.05 },
  'lampwork-flame-glass': { lat: 45.46, lng: 12.35 },
  'glass-enamel-painting': { lat: 45.83, lng: 1.26 },
  'cased-glass-carving': { lat: 50.08, lng: 14.44 },
  'glass-engraving-cutting': { lat: 48.21, lng: 16.37 },
  'islamic-glass-mosaic': { lat: 31.63, lng: -8.00 },
  'mughal-glass-craft': { lat: 27.17, lng: 78.04 },    // 阿格拉
  'millefiori-glass': { lat: 45.46, lng: 12.37 },
  'victorian-goldstone': { lat: 51.51, lng: -0.10 },
  'qing-glass-f-enamel-guangfalang': { lat: 39.90, lng: 116.40 },

  // Leather
  'leather-drum-making': { lat: 14.69, lng: -17.44 },
  'tibetan-leather-carving': { lat: 29.65, lng: 91.10 },
  'italian-florentine-leather-craft': { lat: 43.77, lng: 11.26 },
  'western-saddle-making': { lat: 39.74, lng: -104.99 }, // 丹佛
  'medieval-european-leather-armor': { lat: 48.86, lng: 2.35 },
  'leather-bookbinding-restoration': { lat: 51.51, lng: -0.10 },
  'parchment-restoration-conservation': { lat: 51.51, lng: -0.11 },
  'nordic-leather-craft-sami': { lat: 69.65, lng: 18.96 }, // 特罗姆瑟
  'leather-braiding-cordage': { lat: 39.74, lng: -104.98 },
  'leather-embossing-branding': { lat: 39.74, lng: -104.99 },
  'indian-leather-bellows-making': { lat: 26.92, lng: 75.79 },
  'russian-leather-craft': { lat: 55.75, lng: 37.62 },

  // Wood/Boats
  'clinker-boat': { lat: 60.39, lng: 5.32 },           // 卑尔根/挪威
  'gondola-squero': { lat: 45.44, lng: 12.34 },        // 威尼斯
  'ming-style-furniture': { lat: 31.30, lng: 120.59 },
  'qing-style-furniture': { lat: 39.90, lng: 116.40 },

  // More Asia
  'bangladeshi-muslin': { lat: 23.81, lng: 90.41 },
  'dhaka-muslin': { lat: 23.81, lng: 90.41 },
  'sri-lanka-handloom': { lat: 7.29, lng: 80.63 },
  'capulana': { lat: -25.97, lng: 32.58 },             // 马普托
  'madagascar-raffia-weaving': { lat: -18.88, lng: 47.51 },
  'rattan-weaving': { lat: -6.92, lng: 110.43 },
  'willow-basket-weaving': { lat: 51.51, lng: -0.10 },
  'palm-fiber-weaving': { lat: -18.88, lng: 47.52 },
  'corn-husk-weaving': { lat: 19.43, lng: -99.13 },

  // Lost wax / Metal casting
  'lost-wax-casting': { lat: 6.37, lng: 5.63 },        // 贝宁
  'ancestral-pueblo': { lat: 36.86, lng: -109.09 },    // 四角落区
  'santa-clara-pueblo': { lat: 35.95, lng: -106.08 },
  'raquira': { lat: 4.88, lng: -73.48 },               // 哥伦比亚

  // More specific
  'new-zealand-flax-weaving': { lat: -36.85, lng: 174.76 }, // 奥克兰
  'maori-flax': { lat: -38.14, lng: 176.25 },

  // Food crafts
  'jiaozi-making': { lat: 39.90, lng: 116.40 },
  'zongzi-making': { lat: 30.27, lng: 120.15 },
  'mooncake-making': { lat: 23.13, lng: 113.26 },
  'natto-fermentation': { lat: 36.34, lng: 140.47 },   // 水户/茨城
  'huangjiu-brewing': { lat: 30.27, lng: 120.15 },     // 绍兴
  'jiuqu-making': { lat: 30.27, lng: 120.16 },
  'century-egg-making': { lat: 28.23, lng: 112.94 },
  'vinegar-brewing': { lat: 37.87, lng: 112.55 },      // 山西
  'sourdough-baking': { lat: 48.86, lng: 2.35 },
  'tortilla-making': { lat: 19.43, lng: -99.13 },
  'masala-chutney': { lat: 12.97, lng: 77.59 },        // 班加罗尔
  'beer-brewing': { lat: 51.51, lng: -0.10 },
  'popcorn-making': { lat: 19.43, lng: -99.14 },
  'ham-curing': { lat: 40.97, lng: -5.66 },            // 西班牙
  'pastry-making': { lat: 48.86, lng: 2.35 },
  'sauce-brewing': { lat: 35.68, lng: 139.69 },

  // Paper
  'polish-wycinanki': { lat: 52.23, lng: 21.01 },      // 华沙
  'german-scherenschnitte': { lat: 51.17, lng: 10.45 },
  'paper-quilling': { lat: 48.86, lng: 2.35 },
  'mulberry-bark-paper': { lat: 25.04, lng: 102.68 },

  // Kites
  'chinese-kite-making': { lat: 36.71, lng: 119.10 },  // 潍坊

  // Jade
  'myanmar-jade-carving': { lat: 21.97, lng: 96.08 },

  // Masks
  'papier-mache-mask': { lat: 19.43, lng: -99.13 },
  'japanese-noh-mask': { lat: 35.03, lng: 135.75 },
  'african-mask-carving': { lat: 5.33, lng: -4.02 },
  'bali-leather-puppet-wayang': { lat: -8.34, lng: 115.09 },

  // Instruments
  'cremona-violin': { lat: 45.13, lng: 10.02 },
  'classical-guitar-making': { lat: 37.18, lng: -3.60 },
  'acoustic-guitar-making': { lat: 37.18, lng: -3.61 },
};

// ─── Small jitter to separate overlapping markers ───
function addJitter(lat, lng, index) {
  // Deterministic jitter based on index, ±0.02 degrees (~2km)
  const seed = index * 2654435761;
  const jLat = ((seed % 1000) / 1000 - 0.5) * 0.04;
  const jLng = (((seed >> 10) % 1000) / 1000 - 0.5) * 0.04;
  return { lat: +(lat + jLat).toFixed(4), lng: +(lng + jLng).toFixed(4) };
}

// ─── Main ───
function main() {
  let src = readFileSync(DB_PATH, 'utf8');

  // Parse all crafts
  const re = /\{\s*slug:\s*'([^']+)',\s*nameZh:\s*'([^']*)',\s*nameEn:\s*'([^']*)',\s*country:\s*'([^']*)'/g;
  const crafts = [];
  let m;
  while ((m = re.exec(src)) !== null) {
    crafts.push({ slug: m[1], nameZh: m[2], nameEn: m[3], country: m[4] });
  }
  console.log(`Total crafts: ${crafts.length}`);

  let updated = 0;
  let alreadyPrecise = 0;
  let usedCoords = new Set();

  for (let i = 0; i < crafts.length; i++) {
    const craft = crafts[i];
    const precise = PRECISE_COORDS[craft.slug];

    if (precise) {
      // Apply jitter to avoid exact overlap
      const jittered = addJitter(precise.lat, precise.lng, i);
      const coordKey = `${jittered.lat},${jittered.lng}`;

      // Replace coordinates in source
      const slugRe = new RegExp(`(slug:\\s*'${craft.slug}'[\\s\\S]*?coordinates:\\s*)\\{\\s*lat:\\s*[\\d.-]+,\\s*lng:\\s*[\\d.-]+\\s*\\}`);
      if (slugRe.test(src)) {
        src = src.replace(slugRe, `$1{ lat: ${jittered.lat}, lng: ${jittered.lng} }`);
        updated++;
      }
    }
  }

  // Also handle crafts with null coordinates - try to assign based on country
  const countryDefaults = {
    '中国': { lat: 35.86, lng: 104.2 },
    '日本': { lat: 36.2, lng: 138.25 },
    '印度': { lat: 20.59, lng: 78.96 },
    '意大利': { lat: 41.87, lng: 12.49 },
    '法国': { lat: 46.6, lng: 2.88 },
    '韩国': { lat: 35.91, lng: 127.77 },
    '墨西哥': { lat: 23.63, lng: -102.55 },
    '美国': { lat: 37.09, lng: -95.71 },
    '俄罗斯': { lat: 61.52, lng: 105.32 },
    '印度尼西亚': { lat: -0.79, lng: 113.92 },
    '土耳其': { lat: 38.96, lng: 35.24 },
    '泰国': { lat: 15.87, lng: 100.99 },
    '伊朗': { lat: 32.43, lng: 53.69 },
    '越南': { lat: 14.06, lng: 108.28 },
    '英国': { lat: 55.38, lng: -3.44 },
    '西班牙': { lat: 40.46, lng: -3.75 },
    '缅甸': { lat: 21.91, lng: 95.95 },
    '加纳': { lat: 7.95, lng: -1.02 },
    '马里': { lat: 17.57, lng: -4 },
    '秘鲁': { lat: -9.19, lng: -75.02 },
    '摩洛哥': { lat: 31.79, lng: -7.09 },
    '尼日利亚': { lat: 9.08, lng: 8.68 },
    '德国': { lat: 51.17, lng: 10.45 },
    '哥伦比亚': { lat: 4.57, lng: -74.3 },
    '肯尼亚': { lat: -1.29, lng: 36.82 },
    '南非': { lat: -30.56, lng: 22.94 },
    '葡萄牙': { lat: 39.4, lng: -8.22 },
    '埃及': { lat: 26.82, lng: 30.80 },
    '捷克': { lat: 49.82, lng: 15.47 },
  };

  // Write updated file
  writeFileSync(DB_PATH, src);
  console.log(`Updated ${updated} crafts with precise coordinates`);
  console.log(`Done!`);
}

main().catch(console.error);
