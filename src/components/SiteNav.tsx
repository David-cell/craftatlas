'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLang } from '@/components/LangContext';
import { useMemo, useState, useRef, useEffect } from 'react';
import { craftsDatabase } from '@/data/craftsDatabase';
import { CATEGORY_EN, STATUS_EN } from '@/lib/categories';
import { craftThumbUrl } from '@/lib/thumbs';

export default function SiteNav() {
  const pathname = usePathname();
  const { lang, toggle, t } = useLang();

  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return craftsDatabase
      .filter(
        (c) =>
          c.nameZh.toLowerCase().includes(q) ||
          (c.nameEn || '').toLowerCase().includes(q) ||
          c.country.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          (CATEGORY_EN[c.category] || c.category).toLowerCase().includes(q),
      )
      .slice(0, 10);
  }, [query]);

  // 点击外部关闭搜索
  useEffect(() => {
    if (!searchOpen) return;
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [searchOpen]);

  // ESC 关闭
  useEffect(() => {
    if (!searchOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [searchOpen]);

  // 打开时聚焦输入框
  useEffect(() => {
    if (searchOpen) inputRef.current?.focus();
  }, [searchOpen]);

  const navLinks = [
    { href: '/', label: t('地图', 'Map') },
    { href: '/crafts', label: t('工艺', 'Crafts') },
  ];

  return (
    <>
      <header className="site-nav">
        <div className="nav-brand-group">
          <Link href="/" className="nav-brand">
            <svg viewBox="0 0 200 200" width="30" height="30" aria-hidden="true">
              <path d="M62 52 C62 40, 80 34, 100 34 C120 34, 138 40, 138 52 C138 58, 130 62, 120 62 C110 62, 100 58, 100 58 C100 58, 90 62, 80 62 C70 62, 62 58, 62 52Z" fill="none" stroke="#e0996a" strokeWidth="3.5" strokeLinecap="round"/>
              <path d="M62 52 C50 70, 42 90, 42 110 C42 140, 60 165, 100 165 C140 165, 158 140, 158 110 C158 90, 150 70, 138 52" fill="none" stroke="#e0996a" strokeWidth="3.5" strokeLinecap="round"/>
              <path d="M55 75 C70 90, 85 100, 100 100 C115 100, 130 90, 145 75" fill="none" stroke="#e0996a" strokeWidth="3" strokeLinecap="round"/>
              <path d="M48 95 C65 112, 82 122, 100 122 C118 122, 135 112, 152 95" fill="none" stroke="#e0996a" strokeWidth="3" strokeLinecap="round"/>
              <path d="M45 115 C62 130, 80 140, 100 140 C120 140, 138 130, 155 115" fill="none" stroke="#e0996a" strokeWidth="3" strokeLinecap="round"/>
              <path d="M50 132 C65 144, 82 152, 100 152 C118 152, 135 144, 150 132" fill="none" stroke="#e0996a" strokeWidth="2.5" strokeLinecap="round"/>
            </svg>
            CraftAtlas
          </Link>
          <button className="nav-lang-toggle" onClick={toggle} title={lang === 'zh' ? 'Switch to English' : '切换中文'}>
            {lang === 'zh' ? 'EN' : '中'}
          </button>
        </div>
        <nav className="nav-links" aria-label="Main navigation">
          {navLinks.map((l, i) => (
            <span key={l.href} className="nav-link-group">
              {i > 0 && <span className="nav-sep">/</span>}
              <Link
                href={l.href}
                className={
                  pathname === l.href || (l.href !== '/' && pathname.startsWith(l.href))
                    ? 'active'
                    : ''
                }
              >
                {l.label}
              </Link>
            </span>
          ))}
        </nav>
        <button
          className={`nav-search-btn ${searchOpen ? 'active' : ''}`}
          onClick={() => setSearchOpen(!searchOpen)}
          aria-label={t('搜索工艺', 'Search crafts')}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
            <line x1="16.5" y1="16.5" x2="21" y2="21" stroke="currentColor" strokeWidth="2" />
          </svg>
        </button>
      </header>

      {/* 搜索悬浮面板 */}
      {searchOpen && (
        <div className="nav-search-overlay" ref={searchRef}>
          <div className="nav-search-box">
            <div className="nav-search-input-wrap">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className="nav-search-icon">
                <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
                <line x1="16.5" y1="16.5" x2="21" y2="21" stroke="currentColor" strokeWidth="2" />
              </svg>
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('搜索工艺名称、国家、描述…', 'Search crafts, countries, descriptions…')}
                className="nav-search-input"
              />
              {query && (
                <button className="nav-search-clear" onClick={() => setQuery('')}>✕</button>
              )}
            </div>
            {results.length > 0 && (
              <ul className="nav-search-results">
                {results.map((c) => (
                  <li key={c.slug}>
                    <Link
                      href={`/crafts/${c.slug}`}
                      className="nav-search-item"
                      onClick={() => { setSearchOpen(false); setQuery(''); }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={craftThumbUrl(c)} alt={c.nameZh} className="nav-search-thumb" />
                      <div className="nav-search-item-body">
                        <span className="nav-search-name">{lang === 'zh' ? c.nameZh : (c.nameEn || c.nameZh)}</span>
                        <span className="nav-search-zh">{lang === 'zh' ? c.nameEn : c.nameZh}</span>
                        <span className="nav-search-meta">
                          {c.country} · {lang === 'zh' ? c.category : (CATEGORY_EN[c.category] || c.category)}
                          {c.isIch && <span className="nav-search-ich"> {lang === 'zh' ? '非遗' : 'ICH'}</span>}
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {query && results.length === 0 && (
              <div className="nav-search-empty">
                {t('没有找到匹配的工艺', 'No crafts found')}
              </div>
            )}
            {!query && (
              <div className="nav-search-hint">
                {t(`输入关键词搜索 ${craftsDatabase.length} 种手工技艺`, `Type to search ${craftsDatabase.length} crafts worldwide`)}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
