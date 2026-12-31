/* 幕间 · 应用主逻辑
 * 路由：#/  #/search  #/detail/:id  #/play/:id  #/fav  #/me
 */
(function () {
  'use strict';

  const CATALOG = window.CATALOG || [];
  const BY_ID = new Map(CATALOG.map(i => [i.id, i]));
  const appEl = document.querySelector('.app');
  const screenEl = document.getElementById('screen');
  const tabbarEl = document.getElementById('tabbar');
  const toastEl = document.getElementById('toast');

  const K = { fav: 'mj.fav', his: 'mj.his', log: 'mj.log' };
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };

  const S = {
    favs: store.get(K.fav, []),
    his: store.get(K.his, []),
    logs: store.get(K.log, []),
    filter: 'all',
    query: ''
  };

  /* 外部源（Jellyfin）条目：会话缓存 + 持久缓存，保证收藏/记录刷新后仍能显示 */
  const REMOTE = new Map();
  const CACHE_KEY = 'mj.cache';
  const PERSIST = store.get(CACHE_KEY, {});

  function cacheItem(item) {
    if (!item || String(item.id).indexOf('jellyfin:') !== 0) return item;
    REMOTE.set(item.id, item);
    PERSIST[item.id] = item;
    const keys = Object.keys(PERSIST);
    if (keys.length > 300) keys.slice(0, keys.length - 300).forEach(k => delete PERSIST[k]);
    store.set(CACHE_KEY, PERSIST);
    return item;
  }

  function cacheMany(items) {
    const remote = (items || []).filter(it => it && String(it.id).indexOf('jellyfin:') === 0);
    if (!remote.length) return;
    remote.forEach(it => { REMOTE.set(it.id, it); PERSIST[it.id] = it; });
    store.set(CACHE_KEY, PERSIST);
  }

  function findItem(id) {
    return BY_ID.get(id) || REMOTE.get(id) || PERSIST[id] || null;
  }

  const isRemoteId = id => String(id || '').indexOf('jellyfin:') === 0;
  const jfReady = () => !!(window.Sources && window.Sources.jellyfin && window.Sources.jellyfin.configured());

  function jfConf() {
    try { return JSON.parse(localStorage.getItem('mj.jf') || 'null') || {}; } catch (e) { return {}; }
  }

  /* ================= 小工具 ================= */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  const TYPE_LABEL = { movie: '电影', tv: '剧集', anime: '动漫' };
  const typeOf = item => TYPE_LABEL[item.type] || '影视';

  const ICON = {
    star: '<svg viewBox="0 0 24 24"><path d="M12 3.6l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.5 9.8l5.9-.8z"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M8 5.2v13.6L19 12z"/></svg>',
    heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7.5-4.7-7.5-9.6A4.4 4.4 0 0 1 12 7.3a4.4 4.4 0 0 1 7.5 3.1C19.5 15.3 12 20 12 20z"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>',
    back: '<svg viewBox="0 0 24 24"><path d="M15 4.5 7.5 12 15 19.5"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M12 16V4m0 0L8 8m4-4 4 4"/><path d="M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14"/></svg>',
    arrow: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14M9 7V5h6v2m-8 0 1 13h8l1-13"/></svg>',
    film: '<svg viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="M7.5 4.5v15M16.5 4.5v15M3 12h18"/></svg>',
    empty: '<svg viewBox="0 0 24 24"><rect x="3" y="4.5" width="18" height="15" rx="2"/><path d="m3 16 5-5 4 4 3-3 6 6"/></svg>'
  };

  function posterHTML(item, opts) {
    const o = opts || {};
    const h = item.hue == null ? 210 : item.hue;
    const h2 = (h + 36) % 360;
    // 在 <a> 内部使用时要传 tag:'div'，避免链接嵌套导致标签被浏览器截断
    const tag = o.tag || 'a';
    const open = tag === 'a'
      ? '<a class="poster ' + (item.posterUrl ? 'has-img ' : '') + (o.cls || '') + '" href="#/detail/' + item.id + '" '
      : '<div class="poster ' + (item.posterUrl ? 'has-img ' : '') + (o.cls || '') + '" data-id="' + item.id + '" ';
    return open + 'style="--h:' + h + ';--h2:' + h2 + '" aria-label="' + esc(item.title) + '">' +
        (item.posterUrl ? '<img class="poster__img" src="' + esc(item.posterUrl) + '" alt="" loading="lazy" onerror="this.remove()">' : '') +
        '<span class="poster__kicker">' + typeOf(item) + '</span>' +
        (item.rating ? '<span class="poster__rate">' + ICON.star + item.rating.toFixed(1) + '</span>' : '') +
        '<span class="poster__art">' +
          '<span class="poster__title">' + esc(item.title) + '</span>' +
          '<span class="poster__year">' + (item.year || '') + '</span>' +
        '</span>' +
        (item.cc ? '<span class="poster__cc">可播放</span>' : '') +
      (tag === 'a' ? '</a>' : '</div>');
  }

  function providersFor(item) {
    if (item.origin === 'jellyfin') {
      const out = [];
      if (item.video) {
        out.push({ name: '幕间 · 站内播放', note: item.video.label || '我的媒体库', color: '#3ddc97', href: '#/play/' + item.id, internal: true });
      }
      const server = jfConf().server;
      if (server) {
        out.push({ name: 'Jellyfin 网页端', note: '在你的媒体库里打开', color: '#00a4ff', href: server, internal: false });
      }
      return out;
    }

    const q = encodeURIComponent(item.title);
    const list = [];
    if (item.video) {
      list.push({ name: '幕间 · 站内播放', note: item.video.label || '站内片源', color: '#ff5a3d', href: '#/play/' + item.id, internal: true });
    }
    list.push({ name: '哔哩哔哩', note: '正版番剧 / 影视专区', color: '#fb7299', href: 'https://search.bilibili.com/all?keyword=' + q });
    list.push({ name: '腾讯视频', note: '免费专区 / 会员片库', color: '#00a4ff', href: 'https://v.qq.com/x/search/?q=' + q });
    list.push({ name: '爱奇艺', note: '免费专区 / 会员片库', color: '#19c01e', href: 'https://so.iqiyi.com/so/q_' + q });
    list.push({ name: '优酷', note: '免费专区 / 会员片库', color: '#1aa3ff', href: 'https://so.youku.com/search_video/q_' + q });
    list.push({ name: '豆瓣电影', note: '评分 / 影评 / 演职员', color: '#2e963d', href: 'https://www.douban.com/search?q=' + q });
    list.push({ name: 'YouTube', note: '官方预告片', color: '#ff0033', href: 'https://www.youtube.com/results?search_query=' + encodeURIComponent((item.en || item.title) + ' official trailer') });
    return list;
  }

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toastEl.classList.remove('show'), 2000);
  }

  function isFav(id) { return S.favs.indexOf(id) > -1; }

  function toggleFav(id) {
    const i = S.favs.indexOf(id);
    if (i > -1) S.favs.splice(i, 1); else S.favs.unshift(id);
    store.set(K.fav, S.favs);
    toast(i > -1 ? '已取消收藏' : '已加入收藏');
    return i === -1;
  }

  function pushHistory(item, ep) {
    S.his = S.his.filter(h => h.id !== item.id);
    S.his.unshift({ id: item.id, ep: ep || null, t: Date.now() });
    S.his = S.his.slice(0, 20);
    store.set(K.his, S.his);
  }

  function pushLog(q) {
    q = (q || '').trim();
    if (!q) return;
    S.logs = [q].concat(S.logs.filter(x => x !== q)).slice(0, 10);
    store.set(K.log, S.logs);
  }

  function debounce(fn, ms) {
    let t;
    return function () {
      const args = arguments, ctx = this;
      clearTimeout(t);
      t = setTimeout(() => fn.apply(ctx, args), ms);
    };
  }

  /* ================= 路由 ================= */
  const scrollMemo = {};

  function parseHash() {
    const raw = (location.hash || '#/').replace(/^#/, '');
    const [pathPart, queryPart] = raw.split('?');
    const seg = pathPart.split('/').filter(Boolean);
    return {
      key: raw,
      seg,
      name: seg[0] || 'home',
      id: seg[1] || '',
      query: new URLSearchParams(queryPart || '')
    };
  }

  function render() {
    const route = parseHash();
    if (scrollMemo._cur) scrollMemo[scrollMemo._cur] = appEl.scrollTop;

    let html = '';
    let tab = 'home';
    let hideTab = false;
    let title = '幕间 · 影视聚合搜索';

    switch (route.name) {
      case 'home':
        html = viewHome(); tab = 'home'; break;
      case 'search':
        html = viewSearch(); tab = 'search'; break;
      case 'detail':
        html = viewDetail(route.id); tab = ''; hideTab = true; break;
      case 'play':
        html = viewPlay(route.id); tab = ''; hideTab = true; break;
      case 'fav':
        html = viewFav(); tab = 'fav'; break;
      case 'me':
        html = viewMe(); tab = 'me'; break;
      case 'settings':
        html = viewSettings(); tab = ''; hideTab = true; break;
      default:
        html = viewHome(); tab = 'home';
    }

    const item = route.name === 'detail' ? findItem(route.id) : null;
    if (item) title = item.title + ' · 幕间';

    document.title = title;
    // 播放页是 fixed 全屏层，不加动画包裹，避免祖先 transform 影响定位
    screenEl.innerHTML = route.name === 'play' ? html : '<div class="view-in">' + html + '</div>';
    document.body.classList.toggle('no-tab', hideTab);
    Array.prototype.forEach.call(tabbarEl.children, el => {
      el.classList.toggle('is-active', el.dataset.tab === tab);
    });

    scrollMemo._cur = route.key;
    const y = scrollMemo[route.key] || 0;
    requestAnimationFrame(() => { appEl.scrollTop = y; });

    afterRender(route);
  }

  function afterRender(route) {
    if (route.name === 'home') {
      initHeroDots();
      if (jfReady()) loadHomeRemote();
    }
    if (route.name === 'search') initSearchInput();
    if (route.name === 'play') {
      if (!findItem(route.id) && isRemoteId(route.id)) hydratePlay(route.id);
      else initPlayer(route.id);
    }
    if (route.name === 'detail' && document.getElementById('detailHost')) {
      hydrateDetail(route.id);
    }
  }

  /* ================= 首页 ================= */
  function viewHome() {
    const featured = CATALOG.filter(i => i.featured).slice(0, 4);
    const hot = CATALOG.filter(i => !i.cc).slice()
      .sort((a, b) => (b.year - a.year) || (b.rating - a.rating))
      .slice(0, 10);
    const rank = CATALOG.slice().sort((a, b) => b.rating - a.rating).slice(0, 8);
    const watching = S.his.map(h => findItem(h.id)).filter(Boolean).slice(0, 6);

    const heroHTML = featured.map((item, idx) => {
      const h = item.hue == null ? 210 : item.hue;
      return '' +
        '<div class="hero__slide" style="--h:' + h + ';--h2:' + ((h + 36) % 360) + '">' +
          '<span class="hero__ghost">' + esc(item.title) + '</span>' +
          '<div class="hero__body">' +
            '<span class="hero__kicker">' + (idx === 0 ? '今日推荐' : typeOf(item)) + '</span>' +
            '<h2 class="hero__title">' + esc(item.title) + '</h2>' +
            '<div class="hero__meta">' +
              '<span>' + item.year + '</span><span>·</span><span>' + typeOf(item) + '</span>' +
              '<span>·</span><span>' + esc(item.region) + '</span>' +
              '<span class="badge badge--rate">' + ICON.star.replace('<svg', '<svg style="width:10px;height:10px;vertical-align:-1px;fill:currentColor"') + ' ' + item.rating.toFixed(1) + '</span>' +
            '</div>' +
            '<p class="hero__desc">' + esc(item.summary) + '</p>' +
            '<div class="hero__actions">' +
              '<button class="btn btn--primary" data-act="play" data-id="' + item.id + '">' + ICON.play + '立即播放</button>' +
              '<a class="btn btn--ghost" href="#/detail/' + item.id + '">详情</a>' +
            '</div>' +
          '</div>' +
        '</div>';
    }).join('');

    return '' +
      '<header class="topbar">' +
        '<div class="brand"><span class="brand__name">幕间</span><i class="brand__dot"></i></div>' +
        '<a class="searchpill" href="#/search">' + ICON.search + '<span>搜索电影、剧集、动漫…</span></a>' +
      '</header>' +

      '<section class="hero no-sb">' + heroHTML + '</section>' +
      '<div class="dots" id="heroDots">' + featured.map((_, i) => '<i class="' + (i === 0 ? 'on' : '') + '"></i>').join('') + '</div>' +

      (jfReady() ? '<section class="section" id="homeRemote"></section>' : '') +

      (watching.length ? '<section class="section">' +
        '<div class="section__head"><h2>继续观看</h2><a class="section__more" href="#/me">记录</a></div>' +
        '<div class="row no-sb">' + watching.map(item => {
          const h = item.hue == null ? 210 : item.hue;
          const rec = S.his.find(x => x.id === item.id) || {};
          return '<a class="rowitem" href="#/detail/' + item.id + '">' +
            '<div class="poster" style="--h:' + h + ';--h2:' + ((h + 36) % 360) + '">' +
              '<span class="poster__kicker">' + typeOf(item) + '</span>' +
              '<span class="poster__art"><span class="poster__title">' + esc(item.title) + '</span></span>' +
            '</div>' +
            '<div class="rowitem__cap">' + esc(item.title) + '</div>' +
            '<div class="rowitem__sub">' + (rec.ep ? '看到 ' + rec.ep : '上次查看') + '</div>' +
          '</a>';
        }).join('') + '</div></section>' : '') +

      '<section class="section">' +
        '<div class="section__head"><h2>近期热门<em>按年份排序</em></h2></div>' +
        '<div class="row no-sb">' + hot.map((item, i) => '<div class="rowitem">' + posterHTML(item) +
          '<div class="rowitem__cap">' + esc(item.title) + '</div>' +
          '<div class="rowitem__sub">' + item.year + ' · ' + typeOf(item) + '</div></div>').join('') + '</div>' +
      '</section>' +

      '<section class="section">' +
        '<div class="section__head"><h2>高分榜单<em>Top 8</em></h2></div>' +
        '<div class="row no-sb">' + rank.map((item, i) =>
          '<div class="rowitem">' + posterHTML(item) +
            '<div class="rowitem__cap"><b class="rank__num">' + (i + 1) + '</b>' + esc(item.title) + '</div>' +
            '<div class="rowitem__sub">' + item.rating.toFixed(1) + ' 分</div>' +
          '</div>').join('') + '</div>' +
      '</section>' +

      '<section class="section">' +
        '<div class="section__head"><h2>片库<em id="libCount"></em></h2></div>' +
        filterChipsHTML() +
        '<div id="libGrid" style="margin-top:14px">' + libGridHTML() + '</div>' +
      '</section>';
  }

  function filterChipsHTML() {
    const defs = [
      { k: 'all', label: '全部' },
      { k: 'movie', label: '电影' },
      { k: 'tv', label: '剧集' },
      { k: 'anime', label: '动漫' },
      { k: 'cc', label: '可播放' }
    ];
    return '<div class="chips no-sb" id="chips">' + defs.map(d =>
      '<button class="chip ' + (S.filter === d.k ? 'is-on' : '') + '" data-act="filter" data-key="' + d.k + '">' + d.label + '</button>'
    ).join('') + '</div>';
  }

  function filteredCatalog() {
    if (S.filter === 'all') return CATALOG;
    if (S.filter === 'cc') return CATALOG.filter(i => i.cc);
    return CATALOG.filter(i => i.type === S.filter);
  }

  function libGridHTML() {
    const list = filteredCatalog();
    if (!list.length) return '<div class="empty">' + ICON.empty + '<br>这个分类暂时没有条目</div>';
    return '<div class="grid">' + list.map(item =>
      '<div>' + posterHTML(item) +
        '<div class="grid__cap">' + esc(item.title) + '</div>' +
        '<div class="grid__sub">' + item.year + ' · ' + item.rating.toFixed(1) + '</div>' +
      '</div>'
    ).join('') + '</div>';
  }

  function refreshLib() {
    const grid = document.getElementById('libGrid');
    if (grid) grid.innerHTML = libGridHTML();
    const count = document.getElementById('libCount');
    if (count) count.textContent = filteredCatalog().length + ' 部';
    const chips = document.getElementById('chips');
    if (chips) {
      Array.prototype.forEach.call(chips.children, c => {
        c.classList.toggle('is-on', c.dataset.key === S.filter);
      });
    }
  }

  function initHeroDots() {
    const hero = document.querySelector('.hero');
    const dots = document.getElementById('heroDots');
    if (!hero || !dots) return;
    const update = () => {
      const slides = hero.children;
      let best = 0, min = 1e9;
      for (let i = 0; i < slides.length; i++) {
        const d = Math.abs(slides[i].offsetLeft - hero.scrollLeft - 16);
        if (d < min) { min = d; best = i; }
      }
      Array.prototype.forEach.call(dots.children, (el, i) => el.classList.toggle('on', i === best));
    };
    hero.addEventListener('scroll', debounce(update, 60), { passive: true });
    const count = document.getElementById('libCount');
    if (count) count.textContent = filteredCatalog().length + ' 部';
  }

  /** 首页「我的媒体库」：最近添加的片子 */
  async function loadHomeRemote() {
    const host = document.getElementById('homeRemote');
    if (!host) return;
    try {
      const list = await window.Sources.jellyfin.recent(12);
      if (!host.isConnected) return;
      if (!list.length) { host.innerHTML = ''; return; }
      cacheMany(list);
      host.innerHTML =
        '<div class="section__head"><h2>我的媒体库<em>最近添加</em></h2><a class="section__more" href="#/search">搜索</a></div>' +
        '<div class="row no-sb">' + list.map(item =>
          '<div class="rowitem">' + posterHTML(item) +
            '<div class="rowitem__cap">' + esc(item.title) + '</div>' +
            '<div class="rowitem__sub">' + (item.year || '') + ' · ' + typeOf(item) + '</div>' +
          '</div>').join('') + '</div>';
    } catch (e) {
      if (!host.isConnected) return;
      host.innerHTML = '<div class="section__head"><h2>我的媒体库<em>连接失败</em></h2><a class="section__more" href="#/settings">设置</a></div>' +
        '<div class="notice" style="margin:0 16px">' + esc(e && e.message || e) + '</div>';
    }
  }

  /* ================= 搜索页 ================= */
  function viewSearch() {
    return '' +
      '<div class="searchbar">' +
        '<div class="searchbar__field">' + ICON.search +
          '<input id="qInput" type="search" inputmode="search" enterkeyhint="search" placeholder="输入片名、演员、类型" value="' + esc(S.query) + '" autocomplete="off">' +
        '</div>' +
        '<a class="searchbar__cancel" href="#/">取消</a>' +
      '</div>' +
      '<div id="searchStage">' + searchStageHTML() + '</div>';
  }

  function searchStageHTML() {
    if (!S.query) {
      const logs = S.logs.length
        ? '<div class="section" style="margin-top:18px"><div class="section__head"><h2>搜索历史</h2><button class="section__more" data-act="clear-log">清空</button></div>' +
          '<div class="wordrow">' + S.logs.map(w => '<button class="word" data-act="word" data-w="' + esc(w) + '">' + esc(w) + '</button>').join('') + '</div></div>'
        : '';
      return logs +
        '<div class="section" style="margin-top:18px"><div class="section__head"><h2>大家在搜</h2></div>' +
        '<div class="wordrow">' + (window.HOT_KEYWORDS || []).map(w =>
          '<button class="word" data-act="word" data-w="' + esc(w) + '">' + esc(w) + '</button>'
        ).join('') + '</div></div>' +
        '<div class="section"><div class="section__head"><h2>可免费播放</h2><em>CC 授权片源</em></div>' +
        '<div class="row no-sb">' + CATALOG.filter(i => i.cc).map(item =>
          '<div class="rowitem">' + posterHTML(item) +
            '<div class="rowitem__cap">' + esc(item.title) + '</div>' +
            '<div class="rowitem__sub">站内可播</div></div>'
        ).join('') + '</div></div>';
    }
    return '<div id="searchResults"><div class="result"><div class="result__poster skeleton" style="aspect-ratio:2/3"></div>' +
      '<div class="result__body"><div class="skeleton" style="height:16px;width:60%"></div>' +
      '<div class="skeleton" style="height:12px;width:90%;margin-top:10px"></div>' +
      '<div class="skeleton" style="height:12px;width:75%;margin-top:8px"></div></div></div></div>';
  }

  function resultHTML(item) {
    return '' +
      '<a class="result" href="#/detail/' + item.id + '">' +
        '<div class="result__poster">' + posterHTML(item, { tag: 'div' }) + '</div>' +
        '<div class="result__body">' +
          '<div class="result__title">' + esc(item.title) +
            (item.cc ? '<span class="badge badge--cc">可播放</span>' : '') +
          '</div>' +
          (item.en ? '<div class="result__en">' + esc(item.en) + '</div>' : '') +
          '<div class="result__meta">' +
            '<span class="badge badge--rate">' + item.rating.toFixed(1) + ' 分</span>' +
            '<span class="badge">' + typeOf(item) + '</span>' +
            '<span>' + item.year + '</span><span>·</span><span>' + esc(item.region) + '</span>' +
            (item.runtime ? '<span>·</span><span>' + esc(item.runtime) + '</span>' : '') +
          '</div>' +
          '<div class="result__summary">' + esc(item.summary) + '</div>' +
          '<div class="result__meta" style="margin-top:8px">' +
            '<span class="badge badge--src" style="color:' + (item.sourceColor || '#8b93a7') + '">来源 · ' + esc(item.sourceName || '内置片库') + '</span>' +
            (item.genres || []).slice(0, 2).map(g => '<span>' + esc(g) + '</span>').join('') +
          '</div>' +
        '</div>' +
      '</a>';
  }

  async function doSearch(q) {
    S.query = q;
    const stage = document.getElementById('searchStage');
    if (!stage) return;

    if (!q) { stage.innerHTML = searchStageHTML(); return; }

    stage.innerHTML = '<div class="searchhint">正在搜索「<b>' + esc(q) + '</b>」…</div>';
    const res = await window.Sources.search(q);

    const items = res.items.map(it => {
      const local = BY_ID.get(it.id);
      return local ? Object.assign({}, local, { sourceName: it.sourceName, sourceColor: it.sourceColor }) : it;
    });
    cacheMany(items);

    const errHint = (res.errors && res.errors.length)
      ? '<div class="searchhint" style="color:#ff9b8a"><span>' +
          res.errors.map(x => esc(x.source) + '：' + esc(x.message)).join('、') +
        '</span><span><a href="#/settings" style="color:var(--accent)">检查设置</a></span></div>'
      : '';

    if (!items.length) {
      stage.innerHTML = errHint +
        '<div class="empty">' + ICON.empty + '<br>没有找到「' + esc(q) + '」<br>换个片名或去下面的平台试试</div>' + morePlatformsHTML(q);
      return;
    }

    stage.innerHTML =
      '<div class="searchhint"><span>找到 <b>' + items.length + '</b> 个结果</span><span>来自 ' +
        Array.from(new Set(items.map(i => i.sourceName))).join(' / ') + '</span></div>' +
      errHint +
      '<div>' + items.map(resultHTML).join('') + '</div>' +
      morePlatformsHTML(q);
  }

  function morePlatformsHTML(q) {
    const eq = encodeURIComponent(q);
    const list = [
      { n: '哔哩哔哩', u: 'https://search.bilibili.com/all?keyword=' + eq, c: '#fb7299' },
      { n: '腾讯视频', u: 'https://v.qq.com/x/search/?q=' + eq, c: '#00a4ff' },
      { n: '爱奇艺', u: 'https://so.iqiyi.com/so/q_' + eq, c: '#19c01e' },
      { n: '豆瓣', u: 'https://www.douban.com/search?q=' + eq, c: '#2e963d' }
    ];
    return '<div class="section" style="margin-bottom:20px"><div class="section__head"><h2>在其它平台搜索「' + esc(q) + '」</h2></div>' +
      '<div class="wordrow">' + list.map(x =>
        '<a class="word" href="' + x.u + '" target="_blank" rel="noopener">' + x.n + '</a>'
      ).join('') + '</div></div>';
  }

  function initSearchInput() {
    const input = document.getElementById('qInput');
    if (!input) return;
    const run = debounce(() => {
      pushLog(input.value);
      doSearch(input.value.trim());
    }, 260);

    input.addEventListener('input', () => {
      const v = input.value.trim();
      if (!v) { doSearch(''); return; }
      run();
    });

    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
    });

    if (!S.query) setTimeout(() => input.focus(), 120);
    else if (input.value) doSearch(input.value.trim());
  }

  /* ================= 详情页 ================= */
  function viewDetail(id) {
    const item = findItem(id);
    if (item) {
      // 剧集条目可能只有封面信息（来自搜索结果），先把壳渲染出来，随后补取选集
      if (isRemoteId(id) && item.type === 'tv' && !item.episodeList) {
        return '<div id="detailHost">' + detailHTML(item) + '</div>';
      }
      return detailHTML(item);
    }
    if (isRemoteId(id)) return '<div id="detailHost">' + detailSkeleton() + '</div>';
    return '<div class="empty" style="padding-top:120px">' + ICON.empty + '<br>没有这个条目<br><a href="#/" style="color:var(--accent)">回首页</a></div>';
  }

  function detailSkeleton() {
    return '' +
      '<div style="--h:168;--h2:204">' +
        '<div class="detail__hero">' +
          '<div class="detail__nav"><button class="iconbtn" data-act="back" aria-label="返回">' + ICON.back + '</button></div>' +
        '</div>' +
        '<div class="detail__head">' +
          '<div class="detail__poster skeleton"></div>' +
          '<div class="detail__info">' +
            '<div class="skeleton" style="height:22px;width:70%"></div>' +
            '<div class="skeleton" style="height:12px;width:45%;margin-top:10px"></div>' +
            '<div class="skeleton" style="height:12px;width:60%;margin-top:10px"></div>' +
          '</div>' +
        '</div>' +
        '<div class="detail__body">' +
          '<div class="skeleton" style="height:44px;border-radius:22px"></div>' +
          '<div class="skeleton" style="height:72px;margin-top:18px"></div>' +
        '</div>' +
      '</div>';
  }

  /** 远端条目的详情要等接口返回，回来后直接替换占位内容 */
  async function hydrateDetail(id) {
    const host = document.getElementById('detailHost');
    if (!host) return;
    try {
      const item = cacheItem(await window.Sources.jellyfin.detail(id));
      if (!host.isConnected) return;
      host.innerHTML = detailHTML(item);
      document.title = item.title + ' · 幕间';
    } catch (e) {
      if (!host.isConnected) return;
      host.innerHTML = '<div class="empty" style="padding-top:100px">' + ICON.empty +
        '<br>没能从媒体库读到这部片<br><span style="font-size:12px">' + esc(e && e.message || e) + '</span>' +
        '<br><a href="#/settings" style="color:var(--accent)">检查连接设置</a></div>';
    }
  }

  function detailHTML(item) {
    const h = item.hue == null ? 210 : item.hue;
    const h2 = (h + 36) % 360;
    const fav = isFav(item.id);
    const isJf = item.origin === 'jellyfin';
    const related = isJf ? [] : CATALOG.filter(x => x.id !== item.id && x.type === item.type).slice(0, 8);
    const providers = providersFor(item);

    const eps = item.episodeList || [];
    const epHTML = eps.length
      ? '<div class="block" id="epsBlock"><div class="block__title">选集<span>共 ' + eps.length + ' 集</span></div>' +
        '<div class="eplist">' + eps.map(e =>
          '<a class="ep" href="#/play/' + e.id + '">' + esc(e.epLabel || e.epName || '') + '</a>'
        ).join('') + '</div></div>'
      : (item.episodes && item.episodes > 1
        ? '<div class="block" id="epsBlock"><div class="block__title">选集<span>共 ' + item.episodes + ' 集</span></div>' +
          '<div class="eplist">' + Array.from({ length: Math.min(item.episodes, 64) }, (_, i) =>
            '<button class="ep" data-act="play-ep" data-id="' + item.id + '" data-ep="' + (i + 1) + '">' + (i + 1) + '</button>'
          ).join('') + '</div></div>'
        : '');

    const primaryAct = item.video ? 'play' : (isJf ? 'to-eps' : 'play');
    const primaryText = item.video ? '立即播放' : (isJf ? (eps.length ? '选集播放' : '暂无片源') : '在哪里看');
    const noticeText = isJf
      ? '片源来自你自己的 Jellyfin 媒体库，直连播放，不经过任何第三方。'
      : '幕间本身不存储、不转码任何影视文件。' +
        (item.video ? '标注「可播放」的条目为 CC 授权开源影片，片源直接来自公共 CDN。' : '标注平台仅提供搜索入口，能否免费观看以平台实际片库为准。');

    return '' +
      '<div style="--h:' + h + ';--h2:' + h2 + '">' +
        '<div class="detail__hero">' +
          '<span class="detail__ghost">' + esc(String(item.title).slice(0, 4)) + '</span>' +
          '<div class="detail__nav">' +
            '<button class="iconbtn" data-act="back" aria-label="返回">' + ICON.back + '</button>' +
            '<button class="iconbtn" data-act="share" data-id="' + item.id + '" aria-label="分享">' + ICON.share + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="detail__head">' +
          '<div class="detail__poster">' + posterHTML(item) + '</div>' +
          '<div class="detail__info">' +
            '<h1 class="detail__title">' + esc(item.title) + '</h1>' +
            (item.en ? '<div class="detail__en">' + esc(item.en) + '</div>' : '') +
            '<div class="detail__score"><b>' + (item.rating ? item.rating.toFixed(1) : '—') + '</b><span>' + (item.rating ? '分' : '暂无评分') + '</span></div>' +
            '<div class="detail__metaline">' + [
              item.year, typeOf(item), item.runtime, item.region
            ].filter(Boolean).map(esc).join(' · ') + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="detail__body">' +
          '<div class="tagrow">' +
            (item.genres || []).map(g => '<span class="tag">' + esc(g) + '</span>').join('') +
            (item.cc ? '<span class="tag" style="color:#6ff0b6;border-color:rgba(61,220,151,.3)">免费可播</span>' : '') +
            (isJf ? '<span class="tag" style="color:#6ff0b6;border-color:rgba(61,220,151,.3)">我的媒体库</span>' : '') +
          '</div>' +
          '<div class="actions">' +
            '<button class="btn btn--primary" data-act="' + primaryAct + '" data-id="' + item.id + '">' + ICON.play + primaryText + '</button>' +
            '<button class="iconbtn ' + (fav ? 'is-on' : '') + '" data-act="fav" data-id="' + item.id + '" aria-label="收藏">' + ICON.heart + '</button>' +
          '</div>' +

          '<div class="block">' +
            '<div class="block__title">简介</div>' +
            '<p class="summary is-clamp" id="summaryText">' + esc(item.summary) +
              (item.director ? '\n导演：' + esc(item.director) : '') +
              (item.cast && item.cast.length ? '\n主演：' + item.cast.map(esc).join(' / ') : '') +
            '</p>' +
            '<button class="morebtn" data-act="toggle-summary">展开全部</button>' +
          '</div>' +

          epHTML +

          (providers.length && !(isJf && item.type === 'tv') ? '<div class="block">' +
            '<div class="block__title">' + (isJf ? '播放源' : '观看渠道') + '<span>' + (isJf ? '来自你的媒体库' : '跳转正版平台') + '</span></div>' +
            '<div class="providers">' + providers.map(p =>
              '<a class="provider" href="' + p.href + '"' + (p.internal ? '' : ' target="_blank" rel="noopener"') + '>' +
                '<span class="provider__dot" style="--pc:' + p.color + '"></span>' +
                '<span><span class="provider__name">' + p.name + '</span><span class="provider__note">' + p.note + '</span></span>' +
                '<span class="provider__go">' + (p.internal ? '播放' : '前往') + ICON.arrow + '</span>' +
              '</a>'
            ).join('') + '</div>' +
            '<div class="notice">' + noticeText + '</div>' +
          '</div>' : '') +

          (isJf && item.type === 'tv' ? '<div class="notice" style="margin-top:-8px">' + noticeText + '</div>' : '') +

          (related.length ? '<div class="block"><div class="block__title">相关推荐</div>' +
            '<div class="row no-sb" style="padding-left:0;padding-right:0">' + related.map(x =>
              '<div class="rowitem">' + posterHTML(x) +
                '<div class="rowitem__cap">' + esc(x.title) + '</div>' +
                '<div class="rowitem__sub">' + x.year + '</div></div>'
            ).join('') + '</div></div>' : '') +
        '</div>' +
      '</div>';
  }

  /* ================= 播放页 ================= */
  function viewPlay(id) {
    const item = findItem(id);
    if (!item) {
      if (isRemoteId(id)) {
        return '' +
          '<div class="player">' +
            '<div class="player__stage">' +
              '<div class="player__nav">' +
                '<button class="iconbtn" data-act="back" aria-label="返回">' + ICON.back + '</button>' +
                '<h3>正在连接媒体库…</h3>' +
              '</div>' +
              '<div class="noplay" id="playHint">正在读取片源…</div>' +
            '</div>' +
          '</div>';
      }
      return '<div class="empty" style="padding-top:120px">没有这个条目</div>';
    }

    const hasVideo = item.video && item.video.url;
    const fullTitle = item.epLabel ? item.title + ' · ' + item.epLabel : item.title;
    const stage = hasVideo
      ? '<video id="vPlayer" src="' + esc(item.video.url) + '" controls playsinline preload="metadata"></video>'
      : '<div class="noplay">这部片子在站内没有片源<br>下面可以跳转到正版平台</div>';

    const providers = providersFor(item).filter(p => !p.internal);
    const tip = !hasVideo ? '' : (item.origin === 'jellyfin'
      ? '来自你的媒体库 · 直连播放。如果画面卡住或只有声音，说明这个文件的编码浏览器不认，可在 Jellyfin 里对该片开启转码。'
      : esc(item.video.label || '站内片源') + ' · CC 授权开源影片，可自由观看与传播。播放器支持全屏。');

    return '' +
      '<div class="player">' +
        '<div class="player__stage">' +
          '<div class="player__nav" id="playerNav">' +
            '<button class="iconbtn" data-act="back" aria-label="返回">' + ICON.back + '</button>' +
            '<h3>' + esc(fullTitle) + '</h3>' +
          '</div>' +
          stage +
        '</div>' +
        '<div class="player__body">' +
          '<div class="player__title">' + esc(fullTitle) + '</div>' +
          '<div class="player__meta">' + [item.year, typeOf(item), item.region, item.runtime].filter(Boolean).map(esc).join(' · ') + '</div>' +
          (tip ? '<div class="player__tip">' + tip + '</div>' : '') +
          (providers.length ? '<div class="block"><div class="block__title">' + (item.origin === 'jellyfin' ? '在别处打开' : '换一个平台看') + '</div>' +
            '<div class="providers">' + providers.map(p =>
              '<a class="provider" href="' + p.href + '" target="_blank" rel="noopener">' +
                '<span class="provider__dot" style="--pc:' + p.color + '"></span>' +
                '<span><span class="provider__name">' + p.name + '</span><span class="provider__note">' + p.note + '</span></span>' +
                '<span class="provider__go">前往' + ICON.arrow + '</span>' +
              '</a>').join('') + '</div></div>' : '') +
          (item.summary ? '<div class="block"><div class="block__title">简介</div><p class="summary">' + esc(item.summary) + '</p></div>' : '') +
        '</div>' +
      '</div>';
  }

  /** 直接打开远端播放链接时，先取回条目再重新渲染 */
  async function hydratePlay(id) {
    try {
      cacheItem(await window.Sources.jellyfin.detail(id));
      const cur = parseHash();
      if (cur.name === 'play' && cur.id === id) render();
    } catch (e) {
      const hint = document.getElementById('playHint');
      if (hint) hint.innerHTML = '读取失败：' + esc(e && e.message || e) + '<br><a href="#/settings" style="color:var(--accent)">检查连接设置</a>';
    }
  }

  function initPlayer(id) {
    const item = findItem(id);
    if (item) pushHistory(item, item.epLabel || null);
    const nav = document.getElementById('playerNav');
    const video = document.getElementById('vPlayer');
    if (video) {
      video.addEventListener('error', () => {
        toast('片源读取失败：可能是编码不被浏览器支持，或媒体库地址无法直连');
      });
    }
    if (nav && video) {
      let timer;
      const show = () => {
        nav.classList.remove('hide');
        clearTimeout(timer);
        timer = setTimeout(() => { if (!video.paused) nav.classList.add('hide'); }, 2600);
      };
      ['touchstart', 'mousemove', 'play'].forEach(ev => video.addEventListener(ev, show, { passive: true }));
      video.addEventListener('pause', () => nav.classList.remove('hide'));
      video.play().catch(() => {});
      show();
    }
  }

  /* ================= 收藏 ================= */
  function viewFav() {
    const items = S.favs.map(id => findItem(id)).filter(Boolean);
    return '' +
      '<header class="topbar" style="padding-bottom:6px">' +
        '<div class="brand"><span class="brand__name">收藏</span><i class="brand__dot"></i></div>' +
        '<span style="margin-left:auto;font-size:12px;color:var(--dim-2)">' + items.length + ' 部</span>' +
      '</header>' +
      (items.length
        ? '<div class="grid" style="margin-top:14px">' + items.map(item =>
            '<div>' + posterHTML(item) +
              '<div class="grid__cap">' + esc(item.title) + '</div>' +
              '<div class="grid__sub">' + item.year + ' · ' + item.rating.toFixed(1) + '</div>' +
            '</div>').join('') + '</div>'
        : '<div class="empty" style="padding-top:90px">' + ICON.empty + '<br>还没有收藏<br>在详情页点右上角的心形就能存下来</div>');
  }

  /* ================= 连接设置 ================= */
  function viewSettings() {
    const c = jfConf();
    const server = c.server || '';
    const key = c.key || '';
    return '' +
      '<header class="topbar">' +
        '<button class="iconbtn" data-act="back" aria-label="返回">' + ICON.back + '</button>' +
        '<h2 style="font-size:16px;font-weight:700">连接媒体库</h2>' +
      '</header>' +
      '<div class="form">' +
        '<p class="form__lead">接入你自己的 Jellyfin / Emby，站内就能搜索、选集、播放你库里的片子，片源始终在你自己的服务器上。</p>' +
        '<label class="field"><span>服务器地址</span>' +
          '<input id="jfServer" type="url" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" ' +
            'placeholder="http://192.168.1.10:8096" value="' + esc(server) + '"></label>' +
        '<label class="field"><span>API 密钥</span>' +
          '<input id="jfKey" type="text" autocapitalize="off" autocorrect="off" spellcheck="false" ' +
            'placeholder="在 Jellyfin 控制台 → API 密钥 里创建" value="' + esc(key) + '"></label>' +
        '<div class="form__row">' +
          '<button class="btn btn--ghost" data-act="jf-test">测试连接</button>' +
          '<button class="btn btn--primary" data-act="jf-save">保存并启用</button>' +
        '</div>' +
        (server ? '<button class="btn btn--ghost btn--block" style="margin-top:10px" data-act="jf-clear">断开连接</button>' : '') +
        '<div class="notice">' +
          '<b style="color:var(--dim)">怎么拿 API 密钥：</b>Jellyfin 网页端 → 右上角头像 → 控制台 → API 密钥 → 新建，名称随便填，复制生成的那串字符。' +
          '<br><br>' +
          '<b style="color:var(--dim)">连不上多半是这两件事：</b>手机和服务器不在同一网络；或者网站是 https 而媒体库是 http，浏览器会按混合内容拦截，建议给媒体库也上 https 或做内网穿透。' +
        '</div>' +
      '</div>';
  }

  /* ================= 我的 ================= */
  function viewMe() {
    const srcs = window.Sources.list();
    const his = S.his.map(h => ({ h, item: findItem(h.id) })).filter(x => x.item);

    return '' +
      '<div class="profile">' +
        '<h1 class="profile__title">我的</h1>' +
        '<p class="profile__sub">收藏 ' + S.favs.length + ' 部 · 观看记录 ' + his.length + ' 条 · 已接入 ' + srcs.length + ' 个数据源</p>' +

        '<div class="block"><div class="block__title">数据源</div>' +
          '<div class="list">' + srcs.map(s => {
            const on = s.id === 'jellyfin' ? (window.Sources.jellyfin.configured()) : true;
            return '<div class="srcrow"' + (s.id === 'jellyfin' ? ' data-act="open-settings"' : '') + '>' +
              '<span class="srcrow__dot" style="background:' + (on ? (s.color || '#ff5a3d') : '#4a5162') + ';' +
                (on ? 'box-shadow:0 0 10px ' + (s.color || '#ff5a3d') : '') + '"></span>' +
              '<span><span class="srcrow__name">' + esc(s.name) + '</span><span class="srcrow__note">' + esc(s.note || '') + '</span></span>' +
              '<span class="val"' + (on ? '' : ' style="color:var(--dim-2)"') + '>' + (on ? '已启用' : '未连接') + '</span>' +
            '</div>';
          }).join('') +
          '</div>' +
          '<div class="notice">' +
            (window.Sources.jellyfin.configured()
              ? '我的媒体库已连接，搜索结果会和内置片库一起出现，并标注来源。'
              : '点上面的「我的媒体库」接入你的 Jellyfin / Emby，库里的片子就能在站内直接播放。') +
            '　新增其它数据源：在 assets/sources.js 里 Sources.register({...}) 实现 search()，页面会自动聚合结果。' +
          '</div>' +
        '</div>' +

        '<div class="block"><div class="block__title">观看记录<span>' + his.length + ' 条</span></div>' +
          (his.length
            ? his.map(x =>
                '<div class="hisrow">' +
                  '<div class="hisrow__poster">' + posterHTML(x.item) + '</div>' +
                  '<div><div class="hisrow__t">' + esc(x.item.title) + '</div>' +
                  '<div class="hisrow__s">' + (x.h.ep ? x.h.ep + ' · ' : '') + timeAgo(x.h.t) + '</div></div>' +
                  '<button class="hisrow__del" data-act="del-his" data-id="' + x.item.id + '" aria-label="删除">' + ICON.trash + '</button>' +
                '</div>').join('') +
              '<div style="padding:12px 0"><button class="btn btn--ghost btn--block" data-act="clear-his">清空观看记录</button></div>'
            : '<div class="empty" style="padding:28px 0">' + '还没有观看记录' + '</div>') +
        '</div>' +

        '<div class="block"><div class="block__title">其它</div>' +
          '<div class="list">' +
            '<div class="list__row" data-act="open-settings">' + ICON.film + '连接我的媒体库<span class="val">' + (window.Sources.jellyfin.configured() ? '已连接' : '未连接') + '</span></div>' +
            '<div class="list__row" data-act="clear-fav">' + ICON.trash + '清空收藏<span class="val">' + S.favs.length + '</span></div>' +
            '<div class="list__row" data-act="clear-log">' + ICON.trash + '清空搜索历史<span class="val">' + S.logs.length + '</span></div>' +
            '<div class="list__row" data-act="about">' + ICON.film + '关于幕间<span class="val">v1.1</span></div>' +
          '</div>' +
        '</div>' +

        '<div class="about">' +
          '<b>声明</b><br>' +
          '幕间本身不存储、不提供任何影视文件，也不做片源转码。' +
          '站内可直接播放的内容只有两类：CC 授权开源影片，以及你自己 Jellyfin / Emby 媒体库里的文件。' +
          '其余条目仅提供正版平台的搜索入口，能否免费观看以平台实际片库为准。' +
        '</div>' +
      '</div>' +
      '<div style="height:20px"></div>';
  }

  function timeAgo(t) {
    const d = Date.now() - t;
    const m = Math.floor(d / 60000);
    if (m < 1) return '刚刚';
    if (m < 60) return m + ' 分钟前';
    const h = Math.floor(m / 60);
    if (h < 24) return h + ' 小时前';
    const day = Math.floor(h / 24);
    if (day < 30) return day + ' 天前';
    return new Date(t).toLocaleDateString('zh-CN');
  }

  /* ================= 弹层 ================= */
  function openProvidersSheet(item) {
    const list = providersFor(item).filter(p => !p.internal);
    const html = '' +
      '<div class="sheet__mask" data-act="close-sheet"></div>' +
      '<div class="sheet">' +
        '<div class="sheet__grab"></div>' +
        '<h4>《' + esc(item.title) + '》在哪里看</h4>' +
        '<p>站内暂无这部片的片源，下面跳转到正版平台搜索，能否免费观看以平台片库为准。</p>' +
        '<div class="providers">' + list.map(p =>
          '<a class="provider" href="' + p.href + '" target="_blank" rel="noopener">' +
            '<span class="provider__dot" style="--pc:' + p.color + '"></span>' +
            '<span><span class="provider__name">' + p.name + '</span><span class="provider__note">' + p.note + '</span></span>' +
            '<span class="provider__go">前往' + ICON.arrow + '</span>' +
          '</a>').join('') + '</div>' +
        '<div style="height:8px"></div>' +
        '<button class="btn btn--ghost btn--block" data-act="close-sheet">关闭</button>' +
      '</div>';
    document.body.insertAdjacentHTML('beforeend', html);
  }

  function closeSheet() {
    const mask = document.querySelector('.sheet__mask');
    const sheet = document.querySelector('.sheet');
    if (mask) mask.remove();
    if (sheet) sheet.remove();
  }

  /* ================= 事件 ================= */
  document.addEventListener('click', async e => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    const id = el.dataset.id;

    switch (act) {
      case 'back':
        e.preventDefault();
        if (history.length > 1) history.back(); else location.hash = '#/';
        break;

      case 'open-settings':
        e.preventDefault();
        location.hash = '#/settings';
        break;

      case 'to-eps': {
        e.preventDefault();
        const block = document.getElementById('epsBlock');
        if (block) block.scrollIntoView({ behavior: 'smooth', block: 'start' });
        else toast('这部片在你库里还没有可播放的集数');
        break;
      }

      case 'jf-test': {
        e.preventDefault();
        const s = (document.getElementById('jfServer') || {}).value || '';
        const k = (document.getElementById('jfKey') || {}).value || '';
        const label = el.textContent;
        el.disabled = true;
        el.textContent = '连接中…';
        try {
          const info = await window.Sources.jellyfin.test(s, k);
          toast('连接成功：' + info.name + (info.version ? ' ' + info.version : ''));
        } catch (err) {
          toast('连接失败：' + (err && err.message || err));
        } finally {
          el.disabled = false;
          el.textContent = label;
        }
        break;
      }

      case 'jf-save': {
        e.preventDefault();
        const s = (document.getElementById('jfServer') || {}).value || '';
        const k = (document.getElementById('jfKey') || {}).value || '';
        if (!String(s).trim()) { toast('请先填服务器地址'); break; }
        window.Sources.jellyfin.save(s, k);
        toast('已保存，试着搜一下你库里的片');
        location.hash = '#/';
        break;
      }

      case 'jf-clear': {
        e.preventDefault();
        window.Sources.jellyfin.clear();
        toast('已断开媒体库');
        render();
        break;
      }

      case 'play': {
        e.preventDefault();
        const item = findItem(id);
        if (!item) break;
        if (item.video && item.video.url) { location.hash = '#/play/' + item.id; }
        else { openProvidersSheet(item); }
        break;
      }

      case 'play-ep': {
        e.preventDefault();
        const item = findItem(id);
        if (!item) break;
        if (item.video && item.video.url) { pushHistory(item, Number(el.dataset.ep)); location.hash = '#/play/' + item.id; }
        else { openProvidersSheet(item); }
        break;
      }

      case 'fav': {
        e.preventDefault();
        const on = toggleFav(id);
        el.classList.toggle('is-on', on);
        break;
      }

      case 'share': {
        e.preventDefault();
        const item = findItem(id);
        if (!item) break;
        const url = location.origin + location.pathname + '#/detail/' + item.id;
        if (navigator.share) navigator.share({ title: item.title, text: '在幕间看看《' + item.title + '》', url }).catch(() => {});
        else if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toast('链接已复制')).catch(() => toast('复制失败'));
        else toast('请手动复制地址栏链接');
        break;
      }

      case 'toggle-summary': {
        const p = document.getElementById('summaryText');
        if (!p) break;
        const on = p.classList.toggle('is-clamp');
        el.textContent = on ? '展开全部' : '收起';
        break;
      }

      case 'filter':
        S.filter = el.dataset.key;
        refreshLib();
        break;

      case 'word': {
        const w = el.dataset.w;
        const input = document.getElementById('qInput');
        if (input) input.value = w;
        S.query = w;
        pushLog(w);
        doSearch(w);
        break;
      }

      case 'clear-log':
        S.logs = [];
        store.set(K.log, S.logs);
        if (location.hash.indexOf('search') > -1) { S.query = S.query; doSearch(S.query); }
        toast('已清空搜索历史');
        break;

      case 'clear-his':
        S.his = [];
        store.set(K.his, S.his);
        toast('已清空观看记录');
        render();
        break;

      case 'del-his': {
        S.his = S.his.filter(h => h.id !== id);
        store.set(K.his, S.his);
        render();
        break;
      }

      case 'clear-fav':
        S.favs = [];
        store.set(K.fav, S.favs);
        toast('已清空收藏');
        render();
        break;

      case 'about':
        toast('幕间 v1.0 · 纯界面演示，数据源可插拔');
        break;

      case 'close-sheet':
        closeSheet();
        break;
    }
  });

  window.addEventListener('hashchange', render);

  /* 启动 */
  if (!location.hash) history.replaceState(null, '', '#/');
  render();

  // 预热：把收藏/记录里失效的 id 清掉
  S.favs = S.favs.filter(id => findItem(id));
  store.set(K.fav, S.favs);
})();
