'use client';

import { useMemo, useState, useEffect } from 'react';
import Link from 'next/link';
import { craftsDatabase, CraftData } from '@/data/craftsDatabase';
import { CATEGORY_EN, STATUS_EN } from '@/lib/categories';
import { craftThumbUrl } from '@/lib/thumbs';
import SiteNav from '@/components/SiteNav';
import { useLang } from '@/components/LangContext';

const ALL = 'All';
const STATUS_LIST = ['All', 'Thriving', 'Stable', 'Endangered', 'Lost'];
const STATUS_ZH: Record<string, string> = { All: '全部', Thriving: '繁荣', Stable: '稳定', Endangered: '濒危', Lost: '失传' };
const STATUS_EN_MAP: Record<string, string> = { All: 'All', Thriving: 'Thriving', Stable: 'Stable', Endangered: 'Endangered', Lost: 'Lost' };

export default function CraftsPage() {
  const { lang, t } = useLang();
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState(ALL);
  const [status, setStatus] = useState('All');
  const [ichOnly, setIchOnly] = useState(false);
  const [sortByDanger, setSortByDanger] = useState(false);

  // Restore scroll position when returning from detail page
  useEffect(() => {
    const saved = sessionStorage.getItem('crafts-scroll-y');
    if (saved) {
      const y = parseInt(saved, 10);
      sessionStorage.removeItem('crafts-scroll-y');
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          window.scrollTo(0, y);
        });
      });
    }
  }, []);

  // Save scroll position before navigating to detail
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest('a[href^="/crafts/"]');
      if (a) sessionStorage.setItem('crafts-scroll-y', String(window.scrollY));
    };
    document.addEventListener('click', handler);
    return () => document.removeEventListener('click', handler);
  }, []);

  const categories = useMemo(
    () => [ALL, ...Array.from(new Set(craftsDatabase.map((c) => c.category))).sort()],
    [],
  );

  const filtered = useMemo(() => {
    let list: CraftData[] = craftsDatabase;
    if (cat !== ALL) list = list.filter((c) => c.category === cat);
    if (status !== 'All') list = list.filter((c) => STATUS_EN[c.status] === status);
    if (ichOnly) list = list.filter((c) => c.isIch);
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      list = list.filter(
        (c) =>
          c.nameZh.toLowerCase().includes(q) ||
          c.nameEn.toLowerCase().includes(q) ||
          c.country.toLowerCase().includes(q) ||
          (CATEGORY_EN[c.category] || c.category).toLowerCase().includes(q),
      );
    }
    if (sortByDanger) {
      list = [...list].sort((a, b) => (b.dangerScore ?? 50) - (a.dangerScore ?? 50));
    }
    return list;
  }, [query, cat, status, ichOnly, sortByDanger]);

  const statusClass = (s: string) => `status-dot status-${STATUS_EN[s] || 'Stable'}`;

  const statusLabel = (s: string) => {
    if (s === 'All') return t('全部', 'All');
    return lang === 'zh' ? (STATUS_ZH[s] || s) : s;
  };

  return (
    <div className="sub-page">
      <SiteNav />
      <main className="crafts-page">
        {/* Hero */}
        <section className="page-hero">
          <h1 className="page-hero-title">{t('手工技艺', 'Crafts')}</h1>
          <p className="page-hero-sub">
            {t(
              `收录全球 ${craftsDatabase.length} 种传统手工技艺`,
              `Browse ${craftsDatabase.length} traditional handicrafts from around the world`
            )}
          </p>
        </section>

        {/* Controls */}
        <div className="crafts-controls">
          <div className="crafts-search">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('搜索工艺、国家…', 'Search crafts, countries…')}
            />
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
              <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
              <line x1="16.5" y1="16.5" x2="21" y2="21" stroke="currentColor" strokeWidth="2" />
            </svg>
          </div>
          <div className="crafts-filters">
            <div className="filter-row">
              <span className="filter-label">{t('分类', 'Category')}</span>
              <div className="chip-row">
                {categories.map((c) => (
                  <button
                    key={c}
                    className={`chip ${cat === c ? 'active' : ''}`}
                    onClick={() => setCat(c)}
                  >
                    {c === ALL ? t('全部', 'All') : (lang === 'zh' ? c : (CATEGORY_EN[c] || c))}
                  </button>
                ))}
              </div>
            </div>
            <div className="filter-row">
              <span className="filter-label">{t('状态', 'Status')}</span>
              <div className="chip-row">
                {STATUS_LIST.map((s) => (
                  <button
                    key={s}
                    className={`chip ${status === s ? 'active' : ''}`}
                    onClick={() => setStatus(s)}
                  >
                    {statusLabel(s)}
                  </button>
                ))}
              </div>
            </div>
            <div className="filter-row">
              <span className="filter-label">{t('特色', 'Special')}</span>
              <div className="chip-row">
                <button
                  className={`chip ich-chip ${ichOnly ? 'active' : ''}`}
                  onClick={() => setIchOnly(!ichOnly)}
                >
                  🏛 {t('中国非遗', 'Chinese ICH')}
                </button>
                <button
                  className={`chip ${sortByDanger ? 'active' : ''}`}
                  onClick={() => setSortByDanger(!sortByDanger)}
                >
                  {sortByDanger ? '⚠ ' + t('濒危优先', 'Endangered first') : '⚠ ' + t('按濒危排序', 'Sort by endangerment')}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Results count */}
        <p className="crafts-count">
          {t(`找到 ${filtered.length} 种工艺`, `${filtered.length} ${filtered.length === 1 ? 'craft' : 'crafts'} found`)}
          {ichOnly && <span className="crafts-ich-badge"> 🏛 {t('中国非遗', 'Chinese ICH')}</span>}
          {sortByDanger && <span className="crafts-sort-badge"> · {t('按濒危程度排序', 'sorted by endangerment')}</span>}
        </p>

        {/* Grid */}
        <div className="crafts-grid">
          {filtered.map((c) => (
            <Link key={c.slug} href={`/crafts/${c.slug}`} className="craft-card">
              <div className="craft-card-img">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={craftThumbUrl(c)} alt={c.nameEn} loading="lazy" />
                <span className={statusClass(c.status)} title={STATUS_EN[c.status]}>
                  <i />
                </span>
                {c.isIch && <span className="ich-badge" title="Chinese Intangible Cultural Heritage">非遗</span>}
              </div>
              <div className="craft-card-body">
                <h3>{lang === 'zh' ? c.nameZh : c.nameEn}</h3>
                <p className="craft-card-zh">{lang === 'zh' ? c.nameEn : c.nameZh}</p>
                <p className="craft-card-meta">
                  {c.country} · {lang === 'zh' ? c.category : (CATEGORY_EN[c.category] || c.category)}
                </p>
              </div>
            </Link>
          ))}
          {filtered.length === 0 && (
            <div className="crafts-empty">
              <p>{t('没有找到匹配的工艺', 'No crafts match your filters.')}</p>
              <button className="chip active" onClick={() => { setQuery(''); setCat(ALL); setStatus('All'); setIchOnly(false); setSortByDanger(false); }}>
                {t('重置筛选', 'Reset filters')}
              </button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
