/* 幕间 · 数据源适配层
 * ---------------------------------------------------------------
 * 站点所有内容都来自「适配器」。每个适配器只需要实现：
 *   id      唯一标识
 *   name    展示名称（搜索结果里会显示来源标签）
 *   color   标签配色
 *   search(query)  -> Promise<Item[]>   Item 字段见 data/catalog.js
 * 可选：
 *   trending(n)    -> Promise<Item[]>   首页热门
 *   detail(id)     -> Promise<Item>     详情（含 episodeList）
 *   note          简短说明
 *
 * 目前内置两个源：
 *   1. local     —— 演示片库（data/catalog.js）
 *   2. jellyfin  —— 你自己的 Jellyfin / Emby 媒体库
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
        else errors.push({ source: Sources.enabledList()[i].name, message: String(r.reason && r.reason.message || r.reason) });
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
    },

    /** 取单个源 */
    get(id) {
      return adapters.find(a => a.id === id) || null;
    }
  };

  /** 同一个片子出现在多个源里时：优先保留能直接播放的那条 */
  function dedupe(items) {
    const map = new Map();
    items.forEach(it => {
      const key = (it.title || '') + '|' + (it.year || '');
      const old = map.get(key);
      if (!old) { map.set(key, it); return; }
      if (!old.video && it.video) map.set(key, it);
    });
    return Array.from(map.values());
  }

  window.Sources = Sources;

  /* =========================================================
     源 1：内置演示片库
     ========================================================= */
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

  /* =========================================================
     源 2：Jellyfin / Emby 私有媒体库
     配置存在 localStorage（mj.jf），只在本机生效
     ========================================================= */
  const JF_STORE = 'mj.jf';
  let jfUserId = null;

  function normServer(s) {
    s = String(s || '').trim().replace(/\/+$/, '');
    if (!s) return '';
    if (!/^https?:\/\//i.test(s)) s = 'http://' + s;
    return s;
  }

  function jfConfig() {
    try {
      const c = JSON.parse(localStorage.getItem(JF_STORE) || 'null');
      if (!c || !c.server) return null;
      return { server: normServer(c.server), key: String(c.key || '') };
    } catch (e) {
      return null;
    }
  }

  function jfSave(server, key) {
    const cfg = { server: normServer(server), key: String(key || '').trim() };
    localStorage.setItem(JF_STORE, JSON.stringify(cfg));
    jfUserId = null;
    return cfg;
  }

  function jfClear() {
    localStorage.removeItem(JF_STORE);
    jfUserId = null;
  }

  function jfUrl(cfg, path, params) {
    const url = new URL(cfg.server + path);
    Object.keys(params || {}).forEach(k => {
      const v = params[k];
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v);
    });
    if (cfg.key) url.searchParams.set('api_key', cfg.key);
    return url.toString();
  }

  async function jfGet(path, params, cfg) {
    const c = cfg || jfConfig();
    if (!c) throw new Error('还没配置媒体库');
    const res = await fetch(jfUrl(c, path, params), { headers: { Accept: 'application/json' } });
    if (res.status === 401) throw new Error('API Key 无效或已过期');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }

  async function jfUser(cfg) {
    if (jfUserId) return jfUserId;
    const me = await jfGet('/Users/Me', null, cfg);
    jfUserId = me.Id;
    return jfUserId;
  }

  const JF_FIELDS = 'Overview,Genres,ProductionYear,CommunityRating,RunTimeTicks,ImageTags,OriginalTitle,ProductionLocations,RecursiveItemCount,ChildCount';

  function jfImage(cfg, x) {
    const tag = x.ImageTags && (x.ImageTags.Primary || x.ImageTags.Thumb);
    if (!tag) return '';
    return cfg.server + '/Items/' + x.Id + '/Images/Primary?tag=' + encodeURIComponent(tag) +
      '&maxWidth=440&quality=88&api_key=' + encodeURIComponent(cfg.key);
  }

  function jfStream(cfg, id) {
    return cfg.server + '/Videos/' + id + '/stream?static=true&api_key=' + encodeURIComponent(cfg.key);
  }

  function pctRating(v) {
    return v ? Math.round(Number(v) * 10) / 10 : 0;
  }

  function jfMap(cfg, x) {
    const isSeries = x.Type === 'Series';
    const hours = x.RunTimeTicks ? Math.round(x.RunTimeTicks / 600000000) : 0;
    const count = x.RecursiveItemCount || x.ChildCount || 0;
    return {
      id: 'jellyfin:' + x.Id,
      jfId: x.Id,
      title: x.Name,
      en: x.OriginalTitle || '',
      year: x.ProductionYear || 0,
      type: isSeries ? 'tv' : 'movie',
      rating: pctRating(x.CommunityRating),
      region: (x.ProductionLocations && x.ProductionLocations[0]) || '',
      genres: x.Genres || [],
      runtime: isSeries ? (count ? '全 ' + count + ' 集' : '剧集') : (hours ? hours + ' 分钟' : ''),
      summary: x.Overview || '',
      hue: 168,
      origin: 'jellyfin',
      posterUrl: jfImage(cfg, x),
      episodes: isSeries ? count : 0,
      video: isSeries ? null : { url: jfStream(cfg, x.Id), label: '我的媒体库 · 直连' }
    };
  }

  const jellyfin = {
    id: 'jellyfin',
    name: '我的媒体库',
    color: '#3ddc97',
    note: 'Jellyfin / Emby · 私有片库',
    configured() {
      return !!jfConfig();
    },
    config: jfConfig,
    save: jfSave,
    clear: jfClear,

    async search(query) {
      const cfg = jfConfig();
      if (!cfg) return [];
      const uid = await jfUser(cfg);
      const data = await jfGet('/Users/' + uid + '/Items', {
        searchTerm: query,
        Recursive: 'true',
        IncludeItemTypes: 'Movie,Series',
        Fields: JF_FIELDS,
        Limit: 30,
        ImageTypeLimit: 1,
        EnableImageTypes: 'Primary'
      }, cfg);
      return (data.Items || []).map(x => jfMap(cfg, x));
    },

    async trending(n) {
      const cfg = jfConfig();
      if (!cfg) return [];
      const uid = await jfUser(cfg);
      const data = await jfGet('/Users/' + uid + '/Items', {
        Recursive: 'true',
        IncludeItemTypes: 'Movie,Series',
        SortBy: 'DateCreated',
        SortOrder: 'Descending',
        Fields: JF_FIELDS,
        Limit: n || 12,
        ImageTypeLimit: 1,
        EnableImageTypes: 'Primary'
      }, cfg);
      return (data.Items || []).map(x => jfMap(cfg, x));
    },

    /** 详情：剧集还要把每集取回来 */
    async detail(id) {
      const cfg = jfConfig();
      if (!cfg) throw new Error('还没配置媒体库');
      const jid = String(id).replace(/^jellyfin:/, '');
      const uid = await jfUser(cfg);
      const x = await jfGet('/Users/' + uid + '/Items/' + jid, null, cfg);
      const item = jfMap(cfg, x);

      if (item.type === 'tv') {
        const eps = await jfGet('/Shows/' + jid + '/Episodes', {
          userId: uid,
          Fields: 'Overview,RunTimeTicks,ImageTags,IndexNumber,ParentIndexNumber',
          ImageTypeLimit: 1,
          EnableImageTypes: 'Primary'
        }, cfg);

        item.episodeList = (eps.Items || []).map(e => {
          const sn = e.ParentIndexNumber, en = e.IndexNumber;
          const label = sn ? ('S' + sn + 'E' + en) : String(en || '');
          return {
            id: 'jellyfin:' + e.Id,
            jfId: e.Id,
            title: item.title,
            epLabel: label,
            epName: e.Name || '',
            type: 'movie',
            origin: 'jellyfin',
            year: item.year,
            rating: item.rating,
            region: item.region,
            genres: item.genres,
            runtime: e.RunTimeTicks ? Math.round(e.RunTimeTicks / 600000000) + ' 分钟' : '',
            summary: e.Overview || '',
            hue: item.hue,
            posterUrl: item.posterUrl,
            video: { url: jfStream(cfg, e.Id), label: '我的媒体库 · 直连' }
          };
        });
        item.episodes = item.episodeList.length || item.episodes;
      }
      return item;
    },

    /** 首页「我的媒体库」用 */
    async recent(n) {
      if (!jfConfig()) return [];
      return jellyfin.trending(n);
    },

    /** 测试连接：返回服务器名与版本 */
    async test(server, key) {
      const cfg = { server: normServer(server), key: String(key || '').trim() };
      if (!cfg.server) throw new Error('请先填服务器地址');
      const info = await jfGet('/System/Info/Public', null, cfg);
      await jfGet('/Users/Me', null, cfg);
      return { name: info.ServerName || 'Jellyfin', version: info.Version || '' };
    }
  };

  Sources.register(jellyfin);
  Sources.jellyfin = jellyfin;

  /* ---------------- 自定义源模板 ----------------
  Sources.register({
    id: 'my-api',
    name: '我的接口',
    color: '#3ddc97',
    note: '自建服务',
    async search(query) {
      const res = await fetch('https://your-domain.com/api/search?wd=' + encodeURIComponent(query));
      const json = await res.json();
      return (json.list || []).map(x => ({
        id: 'my-api:' + x.id,
        title: x.name,
        year: Number(x.year) || 0,
        type: x.type === 2 ? 'tv' : 'movie',
        rating: Number(x.score) || 0,
        genres: String(x.genre || '').split(',').filter(Boolean),
        summary: x.blurb,
        hue: 200,
        video: x.play_url ? { url: x.play_url, label: '自建片源' } : null
      }));
    }
  });
  ---------------------------------------------- */
})();
