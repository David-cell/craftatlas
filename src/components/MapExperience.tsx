'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CraftData } from '@/data/craftsDatabase';
import { CATEGORY_EN, STATUS_EN } from '@/lib/categories';
import { zhCountryFor } from '@/lib/countryNames';
import { craftThumbUrl } from '@/lib/thumbs';
import SiteNav from '@/components/SiteNav';
import { useLang } from '@/components/LangContext';

type Selection =
  | { kind: 'craft'; craft: CraftData }
  | { kind: 'region'; countryZh: string; countryEn: string };

const DEFAULT_CENTER: [number, number] = [24, 12];
const DEFAULT_ZOOM = 2;

const STATUS_ZH_MAP: Record<string, string> = {
  Thriving: '繁荣',
  Stable: '稳定',
  Endangered: '濒危',
  Lost: '失传',
};

function coordKey(lat: number, lng: number) {
  return `${lat.toFixed(4)},${lng.toFixed(4)}`;
}

export default function MapExperience({ crafts }: { crafts: CraftData[] }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const LRef = useRef<any>(null);
  const clusterRef = useRef<any>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const clusterTooltipRef = useRef<HTMLDivElement | null>(null);

  const { lang, t } = useLang();

  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [searchFocus, setSearchFocus] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [modalCraft, setModalCraft] = useState<CraftData | null>(null);
  const [coords, setCoords] = useState('35.68° N — 139.69° E');
  const [mapReady, setMapReady] = useState(false);

  // 分类标签：中文模式显示中文，英文模式显示英文
  const catLabel = (cat: string) => (lang === 'zh' ? cat : CATEGORY_EN[cat] || cat);
  const statusLabel = (s: string) => (lang === 'zh' ? (STATUS_ZH_MAP[s] || s) : STATUS_EN[s] || s);

  const craftsWithCoords = useMemo(() => crafts.filter((c) => c.coordinates), [crafts]);

  const visibleCrafts = useMemo(
    () =>
      activeCategory
        ? craftsWithCoords.filter((c) => c.category === activeCategory)
        : craftsWithCoords,
    [craftsWithCoords, activeCategory],
  );

  // 按坐标分组：同位置多个 craft 悬停时一起显示
  const coordGroups = useMemo(() => {
    const groups = new Map<string, CraftData[]>();
    visibleCrafts.forEach((c) => {
      const { lat, lng } = c.coordinates!;
      const key = coordKey(lat, lng);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(c);
    });
    return groups;
  }, [visibleCrafts]);

  const countriesCount = useMemo(() => new Set(crafts.map((c) => c.country)).size, [crafts]);
  const categories = useMemo(() => Array.from(new Set(crafts.map((c) => c.category))), [crafts]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return crafts
      .filter(
        (c) =>
          c.nameZh.toLowerCase().includes(q) ||
          (c.nameEn || '').toLowerCase().includes(q) ||
          c.country.toLowerCase().includes(q) ||
          c.category.toLowerCase().includes(q) ||
          (CATEGORY_EN[c.category] || '').toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [query, crafts]);

  const regionCrafts = useMemo(() => {
    if (selection?.kind !== 'region' || !selection.countryZh) return [];
    return craftsWithCoords.filter((c) => c.country === selection.countryZh);
  }, [selection, craftsWithCoords]);

  /* ---------- 初始化 Leaflet（一次性） ---------- */
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    let cancelled = false;
    let cleanup: (() => void) | undefined;

    const init = async () => {
      const Lmod = await import('leaflet');
      const L = Lmod.default ?? Lmod;
      (window as any).L = L;
      try {
        await import('leaflet.markercluster');
      } catch (err) {
        console.warn('[cluster] markercluster import error:', err);
      }
      const hasCluster = typeof (L as any).MarkerClusterGroup === 'function';
      console.log('[cluster] MarkerClusterGroup loaded:', hasCluster);
      const topojson = await import('topojson-client');
      if (cancelled || !containerRef.current) return;

      const map = L.map(containerRef.current, {
        center: DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
        minZoom: 2,
        maxZoom: 18,
        zoomControl: false,
        attributionControl: false,
        worldCopyJump: true,
      });

      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        maxZoom: 19,
        subdomains: 'abcd',
      }).addTo(map);

      map.on('mousemove', (e: any) => {
        const { lat, lng } = e.latlng;
        setCoords(
          `${Math.abs(lat).toFixed(2)}° ${lat >= 0 ? 'N' : 'S'} — ${Math.abs(lng).toFixed(2)}° ${lng >= 0 ? 'E' : 'W'}`,
        );
      });

      try {
        const res = await fetch((process.env.NEXT_PUBLIC_BASE_PATH || '') + '/data/world-110m.json');
        if (res.ok) {
          const raw = (await res.text()).replace(/^\uFEFF/, '');
          const data: any = JSON.parse(raw);
          let geo: any = null;
          if (data?.type === 'FeatureCollection' && Array.isArray(data.features)) {
            geo = data;
          } else if (data?.objects) {
            const objKey = data.objects.countries
              ? 'countries'
              : Object.keys(data.objects)[0];
            if (objKey) geo = topojson.feature(data, data.objects[objKey]);
          }
          if (geo) {
            L.geoJSON(geo, {
              style: () => ({
                fillColor: '#0e1115',
                fillOpacity: 0.72,
                color: 'rgba(255,255,255,0.07)',
                weight: 0.7,
              }),
              onEachFeature: (feature: any, layer: any) => {
                layer.on('mouseover', () => layer.setStyle({ fillColor: '#1d2329', fillOpacity: 0.82 }));
                layer.on('mouseout', () => layer.setStyle({ fillColor: '#0e1115', fillOpacity: 0.72 }));
                layer.on('click', () => {
                  const p = feature?.properties || {};
                  const neName: string = p.name || p.NAME || p.ADMIN || '';
                  const zh = zhCountryFor(neName);
                  map.fitBounds(layer.getBounds(), { padding: [70, 70], maxZoom: 8 });
                  setSelection({ kind: 'region', countryZh: zh, countryEn: neName || 'Region' });
                });
              },
            }).addTo(map);
          }
        } else {
          console.warn(
            '[craftatlas-v2] /data/world-110m.json missing — country shapes disabled until data migration.',
          );
        }
      } catch (err) {
        console.warn('[craftatlas-v2] world map data unavailable:', err);
      }

      // 创建聚类 tooltip DOM 元素
      const clusterTip = document.createElement('div');
      clusterTip.className = 'cluster-hover-tip';
      clusterTip.style.display = 'none';
      containerRef.current.appendChild(clusterTip);
      clusterTooltipRef.current = clusterTip;

      let cluster: any;
      if (hasCluster) {
        cluster = (L as any).markerClusterGroup({
          chunkedLoading: true,
          chunkInterval: 200,
          maxClusterRadius: 80,
          spiderfyOnMaxZoom: true,
          disableClusteringAtZoom: 10,
          showCoverageOnHover: false,
          zoomToBoundsOnClick: true,
          animate: true,
          iconCreateFunction: (c: any) => {
            const count = c.getChildCount();
            const zoom = map.getZoom();
            let size: number;
            if (zoom <= 2) size = count > 100 ? 76 : count > 30 ? 58 : 40;
            else if (zoom <= 4) size = count > 50 ? 56 : count > 15 ? 42 : 30;
            else if (zoom <= 6) size = count > 20 ? 44 : count > 5 ? 32 : 24;
            else if (zoom <= 8) size = count > 10 ? 36 : 26;
            else size = count > 5 ? 30 : 22;
            const fs = size > 50 ? 15 : size > 35 ? 13 : 11;
            return L.divIcon({
              className: 'pulse-cluster-wrap',
              html: `<div class="pulse-cluster" style="width:${size}px;height:${size}px"><span class="pulse-ring"></span><span class="pulse-ring r2"></span><span class="pulse-core" style="font-size:${fs}px">${count}</span></div>`,
              iconSize: [size, size],
              iconAnchor: [size / 2, size / 2],
            });
          },
        });

        // 聚类悬停事件：显示缩略图预览
        cluster.on('clustermouseover', (e: any) => {
          const c = e.layer;
          const children = c.getAllChildMarkers();
          const clusterCrafts: CraftData[] = [];
          children.forEach((m: any) => {
            if (m._craftGroup) {
              m._craftGroup.forEach((cr: CraftData) => clusterCrafts.push(cr));
            }
          });
          if (clusterCrafts.length === 0) return;

          const unique = Array.from(new Map(clusterCrafts.map((cr) => [cr.slug, cr])).values());
          const show = unique.slice(0, 6);
          const remaining = unique.length - show.length;

          let html = `<div class="cluster-tip-inner"><div class="cluster-tip-thumbs">`;
          show.forEach((cr) => {
            html += `<img src="${craftThumbUrl(cr)}" alt="${cr.nameZh}" title="${cr.nameEn || cr.nameZh}" />`;
          });
          html += `</div><div class="cluster-tip-info"><span class="cluster-tip-count">${unique.length} ${lang === 'zh' ? '种工艺' : 'crafts'}</span>`;
          if (remaining > 0) html += `<span class="cluster-tip-more">${lang === 'zh' ? '更多' : '+N more'}</span>`;
          html += `</div></div>`;

          clusterTip.innerHTML = html;
          clusterTip.style.display = 'block';
        });

        cluster.on('clustermouseout', () => {
          clusterTip.style.display = 'none';
        });

        cluster.on('clustermousemove', (e: any) => {
          const containerRect = containerRef.current!.getBoundingClientRect();
          const x = e.originalEvent.clientX - containerRect.left;
          const y = e.originalEvent.clientY - containerRect.top;
          clusterTip.style.left = `${x + 16}px`;
          clusterTip.style.top = `${y - 10}px`;
        });

        map.addLayer(cluster);
      } else {
        cluster = L.featureGroup();
        map.addLayer(cluster);
        console.warn('[cluster] Falling back to FeatureGroup — no clustering');
      }

      mapRef.current = map;
      LRef.current = L;
      clusterRef.current = cluster;
      setMapReady(true);

      cleanup = () => {
        if (clusterTip.parentNode) clusterTip.parentNode.removeChild(clusterTip);
        map.remove();
        mapRef.current = null;
        LRef.current = null;
        clusterRef.current = null;
      };
    };

    init();
    return () => {
      cancelled = true;
      if (cleanup) cleanup();
    };
  }, []);

  /* ---------- 标记点随筛选重建 ---------- */
  useEffect(() => {
    const L = LRef.current;
    const cluster = clusterRef.current;
    if (!L || !cluster) return;
    cluster.clearLayers();

    // 已处理的坐标集合，避免同一位置重复添加 marker
    const placedKeys = new Set<string>();

    visibleCrafts.forEach((craft) => {
      const { lat, lng } = craft.coordinates!;
      const key = coordKey(lat, lng);

      // 同位置只放一个 marker，但 tooltip 显示该位置所有 craft
      if (placedKeys.has(key)) return;
      placedKeys.add(key);

      const group = coordGroups.get(key) || [craft];

      // 构建悬停 tooltip HTML
      const displayName = lang === 'zh' ? craft.nameZh : (craft.nameEn || craft.nameZh);
      let tooltipHtml: string;
      if (group.length === 1) {
        tooltipHtml = `<div class="marker-tip"><img src="${craftThumbUrl(craft)}" alt="${craft.nameZh}" width="64" height="64" /><span class="marker-tip-name">${displayName}</span></div>`;
      } else {
        const first = group[0];
        const firstName = lang === 'zh' ? first.nameZh : (first.nameEn || first.nameZh);
        tooltipHtml = `<div class="marker-tip marker-tip-stack"><img src="${craftThumbUrl(first)}" alt="${first.nameZh}" width="72" height="72" /><span class="marker-tip-name">${firstName}</span><span class="marker-tip-count">${group.length} ${lang === 'zh' ? '种工艺' : 'crafts here'}</span></div>`;
      }

      const m = L.marker([lat, lng], {
        icon: L.divIcon({
          className: 'glow-dot-wrap',
          html: '<span class="glow-dot"></span>',
          iconSize: [10, 10],
          iconAnchor: [5, 5],
        }),
      });

      // 在 marker 上存储 craft 数据，供聚类悬停使用
      (m as any)._craftGroup = group;

      m.bindTooltip(tooltipHtml, {
        direction: 'top',
        offset: [0, -12],
        className: 'atlas-tooltip marker-tip-wrap',
        opacity: 1,
      });

      m.on('click', () => {
        setSelection({ kind: 'craft', craft: group[0] });
        mapRef.current?.flyTo([lat, lng], 12, { duration: 0.8 });
      });

      cluster.addLayer(m);
    });
  }, [visibleCrafts, mapReady, coordGroups, lang]);

  /* ---------- 交互 ---------- */
  const resetView = () => {
    mapRef.current?.setView(DEFAULT_CENTER, DEFAULT_ZOOM, { animate: true });
    setSelection(null);
  };

  const focusCraft = (craft: CraftData) => {
    setSelection({ kind: 'craft', craft });
    setQuery('');
    if (craft.coordinates) {
      mapRef.current?.flyTo([craft.coordinates.lat, craft.coordinates.lng], 12, {
        duration: 0.8,
      });
    }
  };

  return (
    <div className="atlas-page">
      <SiteNav />

      <div className="atlas-map-shell">
        <div className="atlas-map" ref={containerRef} />
        <div className="atlas-vignette" />

        {/* 左上探索面板 */}
        <aside className="explore-panel">
          <h1 className="explore-title">{t('探索', 'Explore')}</h1>
          <div className="explore-search">
            <input
              ref={searchRef}
              value={query}
              placeholder={t('搜索工艺、国家…', 'Search crafts, countries…')}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => setSearchFocus(true)}
              onBlur={() => setTimeout(() => setSearchFocus(false), 150)}
            />
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
              <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
              <line x1="16.5" y1="16.5" x2="21" y2="21" stroke="currentColor" strokeWidth="2" />
            </svg>
            {searchFocus && searchResults.length > 0 && (
              <ul className="search-results">
                {searchResults.map((c) => (
                  <li key={c.slug}>
                    <button
                      onMouseDown={(e) => {
                        e.preventDefault();
                        focusCraft(c);
                      }}
                    >
                      <span className="sr-name">{lang === 'zh' ? c.nameZh : (c.nameEn || c.nameZh)}</span>
                      <span className="sr-meta">
                        {c.country} · {catLabel(c.category)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="explore-chips">
            <button
              className={`chip ${activeCategory === null ? 'active' : ''}`}
              onClick={() => setActiveCategory(null)}
            >
              {t('全部', 'All')}
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                className={`chip ${activeCategory === cat ? 'active' : ''}`}
                onClick={() => setActiveCategory(cat === activeCategory ? null : cat)}
              >
                {catLabel(cat)}
              </button>
            ))}
          </div>
          <p className="explore-stats">
            {t('{n} 种工艺 · {c} 个国家', '{n} crafts · {c} countries').replace('{n}', String(crafts.length)).replace('{c}', String(countriesCount))}
          </p>
        </aside>

        {/* 右下：单技艺详情卡 */}
        {selection?.kind === 'craft' && (
          <div className="craft-card-float">
            <button className="ccf-close" aria-label="Close" onClick={() => setSelection(null)}>
              ✕
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className="ccf-img"
              src={craftThumbUrl(selection.craft)}
              alt={selection.craft.nameZh}
            />
            <div className="ccf-body">
              <h3>{lang === 'zh' ? selection.craft.nameZh : (selection.craft.nameEn || selection.craft.nameZh)}</h3>
              <p className="ccf-zh">{lang === 'zh' ? selection.craft.nameEn : selection.craft.nameZh}</p>
              <p className="ccf-meta">
                {selection.craft.country} · {catLabel(selection.craft.category)}
              </p>
              {selection.craft.description && (
                <p className="ccf-desc">{selection.craft.description}</p>
              )}
              <button className="ccf-link" onClick={() => setModalCraft(selection.craft)}>
                &gt; {t('查看详情', 'View full details')}
              </button>
            </div>
          </div>
        )}

        {/* 右下：区域技艺列表 */}
        {selection?.kind === 'region' && (
          <div className="region-panel">
            <div className="region-head">
              <div>
                <h3>{lang === 'zh' ? selection.countryZh : selection.countryEn}</h3>
                <p>
                  {selection.countryZh
                    ? `${regionCrafts.length} ${t('种工艺已收录', 'crafts recorded')}`
                    : t('该地区暂无工艺记录', 'Crafts not yet indexed for this region')}
                </p>
              </div>
              <button aria-label="Close" onClick={() => setSelection(null)}>
                ✕
              </button>
            </div>
            <div className="region-list">
              {regionCrafts.map((c) => (
                <button key={c.slug} className="region-row" onClick={() => focusCraft(c)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={craftThumbUrl(c)} alt={c.nameZh} />
                  <span className="rr-body">
                    <span className="rr-title">
                      {lang === 'zh' ? c.nameZh : (c.nameEn || c.nameZh)}
                      <em>{lang === 'zh' ? c.nameEn : c.nameZh}</em>
                    </span>
                    <span className="rr-desc">{c.description}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 左下控件 */}
        <div className="map-controls">
          <button aria-label="Zoom in" onClick={() => mapRef.current?.zoomIn()}>
            +
          </button>
          <button aria-label="Zoom out" onClick={() => mapRef.current?.zoomOut()}>
            −
          </button>
          <button aria-label="Reset view" onClick={resetView}>
            <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
              <path
                d="M12 21s-7-6.1-7-11a7 7 0 1 1 14 0c0 4.9-7 11-7 11z"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              />
              <circle cx="12" cy="10" r="2.5" fill="currentColor" />
            </svg>
          </button>
        </div>

        {/* 底部经纬度 */}
        <div className="coord-caption">{coords}</div>
      </div>

      {/* 技艺详情弹层 */}
      {modalCraft && (
        <div className="craft-modal" onClick={() => setModalCraft(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" aria-label="Close" onClick={() => setModalCraft(null)}>
              ✕
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={craftThumbUrl(modalCraft)} alt={modalCraft.nameZh} />
            <h2>{lang === 'zh' ? modalCraft.nameZh : (modalCraft.nameEn || modalCraft.nameZh)}</h2>
            <p className="modal-zh">{lang === 'zh' ? modalCraft.nameEn : modalCraft.nameZh}</p>
            <div className="modal-meta">
              <span>{modalCraft.country}</span>
              <span>{catLabel(modalCraft.category)}</span>
              {modalCraft.year != null && (
                <span>{modalCraft.year < 0 ? t(`公元前${-modalCraft.year}年`, `${-modalCraft.year} BCE`) : t(`公元${modalCraft.year}年`, `${modalCraft.year} CE`)}</span>
              )}
              <span className={`status-${STATUS_EN[modalCraft.status] || 'Stable'}`}>
                {statusLabel(modalCraft.status)}
              </span>
            </div>
            <p className="modal-desc">{modalCraft.description}</p>
          </div>
        </div>
      )}
    </div>
  );
}
