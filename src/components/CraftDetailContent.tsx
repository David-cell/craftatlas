'use client';

import Link from 'next/link';
import { CraftData } from '@/data/craftsDatabase';
import { CATEGORY_EN, STATUS_EN } from '@/lib/categories';
import { craftThumbUrl } from '@/lib/thumbs';
import { useLang } from '@/components/LangContext';

const CAT_EN_VERB: Record<string, string> = {
  '纺织': 'textile weaving', '陶瓷': 'ceramics', '金属': 'metalwork',
  '木工': 'woodworking', '纸艺': 'paper craft', '皮革': 'leatherwork',
  '编织': 'weaving', '漆器': 'lacquerware', '玻璃': 'glasswork',
  '首饰': 'jewelry making', '乐器': 'instrument making', '食品工艺': 'food craft',
};

function genHistoryEn(c: CraftData) {
  const verb = CAT_EN_VERB[c.category] || 'craft';
  const countryEn = CATEGORY_EN[c.category] ? c.country : c.country;
  let timeRef = 'has a long and storied history';
  if (c.year != null) {
    timeRef = c.year < 0
      ? `dates back to ${-c.year} BCE`
      : c.year < 500
        ? `spans nearly ${Math.ceil((2026 - c.year) / 100) * 100} years`
        : `dates back to around ${c.year} CE`;
  }
  return `${c.nameEn} is a traditional ${verb} craft from ${countryEn}, and ${timeRef}. ${c.description}. This craft has evolved over centuries, embodying the wisdom and creativity of its people and forming an important part of their cultural identity.`;
}

function genModernEn(c: CraftData) {
  const verb = CAT_EN_VERB[c.category] || 'craft';
  if (c.status === '繁荣') {
    return `Today, ${c.nameEn} continues to thrive. Artisans balance heritage techniques with contemporary aesthetics and market demands, bringing new vitality to this ancient ${verb} tradition. The craft attracts growing appreciation from both collectors and enthusiasts worldwide.`;
  }
  if (c.status === '稳定') {
    return `${c.nameEn} maintains a stable presence in its region of origin. While modern alternatives pose challenges, the handmade quality and cultural significance of this ${verb} craft continue to be valued by collectors and cultural enthusiasts. Practitioners seek a balance between preservation and innovation.`;
  }
  if (c.status === '濒危') {
    return `${c.nameEn} faces significant challenges in the modern era. Industrialization, changing lifestyles, and a shrinking pool of skilled practitioners threaten this ${verb} tradition. Documentation, policy support, and public awareness are crucial for its survival.`;
  }
  return `The original techniques of ${c.nameEn} are difficult to fully reconstruct today, yet its importance in cultural history is undeniable. Through historical records, museum collections, and oral accounts from elder artisans, we can still glimpse the former glory of this ${verb} tradition.`;
}

export default function CraftDetailContent({
  craft,
  related,
}: {
  craft: CraftData;
  related: CraftData[];
}) {
  const { lang, t } = useLang();

  const statusEn = STATUS_EN[craft.status] || 'Stable';
  const catEn = CATEGORY_EN[craft.category] || craft.category;

  const statusZhMap: Record<string, string> = {
    Thriving: '繁荣',
    Stable: '稳定',
    Endangered: '濒危',
    Lost: '失传',
  };
  const statusLabel = lang === 'zh' ? (statusZhMap[craft.status] || craft.status) : statusEn;
  const catLabel = lang === 'zh' ? craft.category : catEn;

  return (
    <>
      <Link href="/crafts" className="detail-back-link">
        {t('← 返回全部工艺', '← Back to all crafts')}
      </Link>

      <div className="detail-hero">
        <div className="detail-hero-img">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={craftThumbUrl(craft)} alt={craft.nameEn} />
        </div>
        <div className="detail-hero-body">
          <h1 className="detail-title">{lang === 'zh' ? craft.nameZh : craft.nameEn}</h1>
          <p className="detail-title-zh">{lang === 'zh' ? craft.nameEn : craft.nameZh}</p>

          <div className="detail-tags">
            <span className="detail-tag">{craft.country}</span>
            <span className="detail-tag">{catLabel}</span>
            <span className={`detail-tag status-${statusEn}`}>{statusLabel}</span>
            {craft.year != null && (
              <span className="detail-tag">
                {craft.year < 0
                  ? t(`公元前${Math.abs(craft.year)}年`, `${Math.abs(craft.year)} BCE`)
                  : t(`公元${craft.year}年`, `${craft.year} CE`)}
              </span>
            )}
            {craft.isIch && (
              <span className="detail-tag detail-tag-ich">🏛 {t('中国非遗', 'Chinese ICH')}</span>
            )}
          </div>

          <p className="detail-desc">{craft.description}</p>

          {/* 历史渊源 */}
          {craft.history && (
            <div className="detail-section">
              <h2 className="detail-section-title">{t('历史渊源', 'History & Origins')}</h2>
              <p className="detail-section-text">{lang === 'zh' ? craft.history : genHistoryEn(craft)}</p>
            </div>
          )}

          {/* 当代意义 */}
          {craft.modernSignificance && (
            <div className="detail-section">
              <h2 className="detail-section-title">{t('当代意义', 'Modern Significance')}</h2>
              <p className="detail-section-text">{lang === 'zh' ? craft.modernSignificance : genModernEn(craft)}</p>
            </div>
          )}

          {/* 濒危指数 */}
          {craft.dangerScore != null && (
            <div className="detail-danger-meter">
              <span className="ddm-label">{t('濒危指数', 'Endangerment Index')}</span>
              <div className="ddm-bar">
                <div
                  className="ddm-fill"
                  style={{
                    width: `${craft.dangerScore}%`,
                    background:
                      craft.dangerScore > 70
                        ? 'var(--danger)'
                        : craft.dangerScore > 40
                          ? 'var(--warn)'
                          : 'var(--ok)',
                  }}
                />
              </div>
              <span className="ddm-value">{craft.dangerScore}/100</span>
            </div>
          )}

          {craft.coordinates && (
            <p className="detail-coords">
              <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">
                <path
                  d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7z"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <circle cx="12" cy="9" r="2.5" fill="currentColor" />
              </svg>
              {Math.abs(craft.coordinates.lat).toFixed(2)}°{' '}
              {craft.coordinates.lat >= 0 ? 'N' : 'S'} —{' '}
              {Math.abs(craft.coordinates.lng).toFixed(2)}°{' '}
              {craft.coordinates.lng >= 0 ? 'E' : 'W'}
            </p>
          )}
        </div>
      </div>

      {/* Related crafts */}
      {related.length > 0 && (
        <section className="detail-related">
          <h2>{t('相关工艺', 'Related Crafts')}</h2>
          <div className="related-grid">
            {related.map((r) => (
              <Link key={r.slug} href={`/crafts/${r.slug}`} className="craft-card">
                <div className="craft-card-img">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={craftThumbUrl(r)} alt={r.nameEn} loading="lazy" />
                  {r.isIch && (
                    <span className="ich-badge" title="Chinese Intangible Cultural Heritage">
                      非遗
                    </span>
                  )}
                </div>
                <div className="craft-card-body">
                  <h3>{lang === 'zh' ? r.nameZh : r.nameEn}</h3>
                  <p className="craft-card-meta">
                    {r.country} · {lang === 'zh' ? r.category : (CATEGORY_EN[r.category] || r.category)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
