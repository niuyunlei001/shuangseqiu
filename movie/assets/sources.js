/* 幕间 · 数据源适配层
 * ---------------------------------------------------------------
 * 站点所有内容都来自「适配器」。每个适配器只需要实现：
 *   id      唯一标识
 *   name    展示名称（搜索结果里会显示来源标签）
 *   color   标签配色
 *   search(query)  -> Promise<Item[]>   Item 字段见 data/catalog.js
 * 可选：
 *   trending(n)    -> Promise<Item[]>   首页热门
 *   note          简短说明
 *
 * 想接入自己的接口，取消文件末尾模板的注释即可，页面其余代码都不用改。
 * ---------------------------------------------------------------
 */
(function () {
  'use strict';

  const adapters = [];

  const Sources = {
    register(adapter) {
      adapters.push(Object.assign({ enabled: true }, adapter));
      return Sources;
    },
    list() {
      return adapters.slice();
    },
    enabledList() {
      return adapters.filter(a => a.enabled);
    },

    /** 并发查询所有已启用的源，单个源失败不影响其它源 */
    async search(query) {
      const q = String(query || '').trim();
      if (!q) return { items: [], errors: [] };

      const settled = await Promise.allSettled(
        Sources.enabledList().map(async a => {
          const raw = await a.search(q);
          return (raw || []).map(it => Object.assign({}, it, {
            sourceId: a.id,
            sourceName: a.name,
            sourceColor: a.color
          }));
        })
      );

      const errors = [];
      const merged = [];
      settled.forEach((r, i) => {
        if (r.status === 'fulfilled') merged.push.apply(merged, r.value);
        else errors.push({ source: Sources.enabledList()[i].name, message: String(r.reason) });
      });

      return { items: dedupe(merged), errors };
    },

    async trending(n) {
      const out = [];
      for (const a of Sources.enabledList()) {
        if (typeof a.trending === 'function') {
          try {
            const list = await a.trending(n);
            (list || []).forEach(it => out.push(Object.assign({}, it, { sourceId: a.id, sourceName: a.name })));
          } catch (e) { /* 忽略单个源的失败 */ }
        }
      }
      return dedupe(out);
    }
  };

  function dedupe(items) {
    const seen = new Map();
    items.forEach(it => {
      const key = (it.title || '') + '|' + (it.year || '');
      if (!seen.has(key)) seen.set(key, it);
    });
    return Array.from(seen.values());
  }

  window.Sources = Sources;

  /* ---------------- 内置样例源 ---------------- */
  function normalize(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/\s+/g, '');
  }

  function score(item, q) {
    const title = normalize(item.title);
    const en = normalize(item.en);
    const hay = normalize([
      item.title, item.en, item.director,
      (item.cast || []).join(' '),
      (item.genres || []).join(' '),
      item.region, item.year
    ].join(' '));

    if (title === q) return 100;
    if (title.indexOf(q) === 0) return 92;
    if (title.indexOf(q) > -1) return 84;
    if (en && en.indexOf(q) === 0) return 80;
    if (en && en.indexOf(q) > -1) return 72;
    if (hay.indexOf(q) > -1) return 50;
    return 0;
  }

  Sources.register({
    id: 'local',
    name: '内置片库',
    color: '#ff5a3d',
    note: '演示数据 · 可在 data/catalog.js 替换',
    async search(query) {
      const q = normalize(query);
      const catalog = window.CATALOG || [];
      return catalog
        .map(item => ({ item, s: score(item, q) }))
        .filter(x => x.s > 0)
        .sort((a, b) => b.s - a.s || (b.item.rating || 0) - (a.item.rating || 0))
        .map(x => x.item);
    },
    async trending(n) {
      const catalog = window.CATALOG || [];
      return catalog
        .filter(i => i.featured || i.cc)
        .sort((a, b) => (b.rating || 0) - (a.rating || 0))
        .slice(0, n || 10);
    }
  });

  /* ---------------- 自定义源模板 ----------------
  Sources.register({
    id: 'my-api',
    name: '我的接口',
    color: '#3ddc97',
    note: '自建服务',
    async search(query) {
      const res = await fetch('https://your-domain.com/api/search?wd=' + encodeURIComponent(query));
      const json = await res.json();
      // 把接口字段映射成站点字段
      return (json.list || []).map(x => ({
        id: 'my-api:' + x.id,
        title: x.name,
        en: x.name_en,
        year: Number(x.year) || 0,
        type: x.type === 2 ? 'tv' : 'movie',
        rating: Number(x.score) || 0,
        region: x.area,
        genres: String(x.genre || '').split(',').filter(Boolean),
        runtime: x.remarks,
        summary: x.blurb,
        hue: 200,
        video: x.play_url ? { url: x.play_url, label: '自建片源' } : null
      }));
    }
  });
  ---------------------------------------------- */
})();
