'use client';

import { useState, useMemo } from 'react';
import { craftsDatabase } from '@/data/craftsDatabase';
import { craftImageMap } from '@/data/craftImages';
import { craftThumbUrl } from '@/lib/thumbs';
import { CATEGORY_EN } from '@/lib/categories';
import SiteNav from '@/components/SiteNav';

export default function ReviewImagesPage() {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('All');
  const [hasImage, setHasImage] = useState<'all' | 'yes' | 'no'>('all');
  const [flagged, setFlagged] = useState<Set<string>>(new Set());

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(craftsDatabase.map((c) => c.category))).sort()],
    [],
  );

  const items = useMemo(() => {
    let list = craftsDatabase.map((c) => ({
      craft: c,
      hasImg: !!craftImageMap[c.slug],
      url: craftThumbUrl(c),
      isSvg: !craftImageMap[c.slug],
    }));

    if (cat !== 'All') list = list.filter((x) => x.craft.category === cat);
    if (hasImage === 'yes') list = list.filter((x) => x.hasImg);
    if (hasImage === 'no') list = list.filter((x) => !x.hasImg);
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      list = list.filter(
        (x) =>
          x.craft.nameEn.toLowerCase().includes(q) ||
          x.craft.nameZh.includes(q) ||
          x.craft.slug.includes(q),
      );
    }
    return list;
  }, [query, cat, hasImage]);

  const toggleFlag = (slug: string) => {
    setFlagged((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  };

  const stats = useMemo(() => {
    const total = craftsDatabase.length;
    const withImg = craftsDatabase.filter((c) => craftImageMap[c.slug]).length;
    const withoutImg = total - withImg;
    return { total, withImg, withoutImg, flagged: flagged.size };
  }, [flagged]);

  return (
    <div className="sub-page">
      <SiteNav />
      <main className="review-page">
        <section className="page-hero">
          <h1 className="page-hero-title">Image Review</h1>
          <p className="page-hero-sub">
            {stats.total} crafts · {stats.withImg} with images · {stats.withoutImg} without ·{' '}
            <span style={{ color: '#f87171' }}>{stats.flagged} flagged</span>
          </p>
        </section>

        {/* Controls */}
        <div className="review-controls">
          <div className="review-search">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name or slug…"
            />
          </div>
          <div className="review-filters">
            <div className="filter-row">
              <span className="filter-label">Category</span>
              <div className="chip-row">
                {categories.map((c) => (
                  <button
                    key={c}
                    className={`chip ${cat === c ? 'active' : ''}`}
                    onClick={() => setCat(c)}
                  >
                    {c === 'All' ? c : CATEGORY_EN[c] || c}
                  </button>
                ))}
              </div>
            </div>
            <div className="filter-row">
              <span className="filter-label">Image</span>
              <div className="chip-row">
                {(['all', 'yes', 'no'] as const).map((v) => (
                  <button
                    key={v}
                    className={`chip ${hasImage === v ? 'active' : ''}`}
                    onClick={() => setHasImage(v)}
                  >
                    {v === 'all' ? 'All' : v === 'yes' ? 'Has Image' : 'No Image'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Flagged list export */}
        {flagged.size > 0 && (
          <div className="flagged-bar">
            <span>{flagged.size} flagged for review:</span>
            <code>{Array.from(flagged).join(', ')}</code>
            <button
              className="chip"
              onClick={() => {
                navigator.clipboard.writeText(Array.from(flagged).join('\n'));
              }}
            >
              Copy
            </button>
            <button className="chip" onClick={() => setFlagged(new Set())}>
              Clear
            </button>
          </div>
        )}

        {/* Grid */}
        <div className="review-grid">
          {items.map(({ craft, url, isSvg }) => {
            const isFlagged = flagged.has(craft.slug);
            return (
              <div
                key={craft.slug}
                className={`review-card ${isFlagged ? 'flagged' : ''} ${isSvg ? 'no-image' : ''}`}
                onClick={() => toggleFlag(craft.slug)}
              >
                <div className="review-card-img">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt={craft.nameEn} loading="lazy" />
                  {isFlagged && <span className="flag-badge">!</span>}
                  {isSvg && <span className="no-img-badge">SVG</span>}
                </div>
                <div className="review-card-body">
                  <p className="review-slug">{craft.slug}</p>
                  <h3>{craft.nameEn}</h3>
                  <p className="review-zh">{craft.nameZh}</p>
                  <p className="review-meta">
                    {craft.country} · {CATEGORY_EN[craft.category] || craft.category}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {items.length === 0 && (
          <div className="crafts-empty">
            <p>No crafts match your filters.</p>
          </div>
        )}
      </main>
    </div>
  );
}
