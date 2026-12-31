/* 双色球 / 大乐透 · 开奖记录 / 选号 / 推荐 / 统计 */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var GAMES = {
    ssq: {
      key: 'ssq', name: '双色球', file: 'data/ssq.json',
      red: { count: 6, max: 33 }, blue: { count: 1, max: 16 },
      redLabel: '红球', blueLabel: '蓝球',
      sumMin: 75, sumMax: 130, sumLo: 85, sumHi: 110,
      oddMin: 2, oddMax: 4, maxDup: 2
    },
    dlt: {
      key: 'dlt', name: '大乐透', file: 'data/dlt.json',
      red: { count: 5, max: 35 }, blue: { count: 2, max: 12 },
      redLabel: '前区', blueLabel: '后区',
      sumMin: 45, sumMax: 155, sumLo: 70, sumHi: 110,
      oddMin: 1, oddMax: 4, maxDup: 2
    }
  };

  var APP_VERSION = '14';   // 与 sw.js 的 CACHE 版本号保持一致

  var state = {
    game: 'ssq',    view: 'records',
    year: 'all',
    q: '',
    page: 1,
    pageSize: 30,
    pickHistory: [],
    advice: null,
    adviceMode: 'stat',
    seg: 'red'
  };

  var store = {};          // { ssq: {meta, draws}, dlt: {...} }
  var loading = {};

  function cfg() { return GAMES[state.game]; }
  function data() { return store[state.game]; }

  /* ---------------- utils ---------------- */
  function issue(code) { return '20' + code; }
  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function fmtNum(n) { return (n || 0).toLocaleString('zh-CN'); }
  function money(n) {
    if (!n) return '—';
    if (n >= 1e8) return (n / 1e8).toFixed(2) + '亿';
    if (n >= 1e4) return Math.round(n / 1e4) + '万';
    return fmtNum(n) + '元';
  }
  function weekday(dateStr) {
    var d = new Date(dateStr + 'T00:00:00');
    return '周' + '日一二三四五六'[d.getDay()];
  }
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.hidden = true; }, 1600);
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('已复制到剪贴板'); },
        function () { legacyCopy(text); });
    } else { legacyCopy(text); }
  }
  function legacyCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast('已复制到剪贴板'); }
    catch (e) { toast('复制失败，请长按选择'); }
    document.body.removeChild(ta);
  }
  function ticketText(t) {
    return t.r.map(pad2).join(' ') + ' + ' + t.b.map(pad2).join(' ');
  }

  /* ---------------- 号码球 ---------------- */
  function ballHTML(n, color, size) {
    return '<span class="ball ' + color + ' ' + (size || 'sm') + '">' + pad2(n) + '</span>';
  }
  function ticketHTML(reds, blues, size) {
    var h = '';
    for (var i = 0; i < reds.length; i++) h += ballHTML(reds[i], 'red', size);
    h += '<span class="plus">+</span>';
    for (var j = 0; j < blues.length; j++) h += ballHTML(blues[j], 'blue', size);
    return h;
  }

  /* 组合数 / 复式·胆拖展开 */
  function comb(n, k) {
    if (k < 0 || n < k) return 0;
    var r = 1;
    for (var i = 1; i <= k; i++) r = r * (n - k + i) / i;
    return Math.round(r);
  }
  function tkDan(t) { return t.dan || []; }
  function tkTuo(t) { return t.tuo || t.r || []; }
  function ticketCount(t, c) {
    var need = c.red.count - tkDan(t).length;
    return comb(tkTuo(t).length, need) * comb(t.b.length, c.blue.count);
  }
  function ticketBalls(t, c, size) {
    var h = '';
    tkDan(t).forEach(function (n) {
      h += '<span class="ball red ' + (size || 'sm') + ' is-dan">' + pad2(n) + '</span>';
    });
    tkTuo(t).forEach(function (n) { h += ballHTML(n, 'red', size); });
    h += '<span class="plus">+</span>';
    t.b.forEach(function (n) { h += ballHTML(n, 'blue', size); });
    return h;
  }
  function expandTicket(t, c, cap) {
    cap = cap || 2000;
    var dan = tkDan(t), tuo = tkTuo(t);
    var need = c.red.count - dan.length;
    var reds = [], blues = [], out = [];
    if (need <= 0) {
      reds.push(dan.slice());
    } else {
      var cur = [];
      (function walk(start) {
        if (cur.length === need) { reds.push(dan.concat(cur)); return; }
        for (var i = start; i < tuo.length; i++) {
          cur.push(tuo[i]);
          walk(i + 1);
          cur.pop();
        }
      })(0);
    }
    var curB = [];
    (function walkB(start) {
      if (curB.length === c.blue.count) { blues.push(curB.slice()); return; }
      for (var i = start; i < t.b.length; i++) {
        curB.push(t.b[i]);
        walkB(i + 1);
        curB.pop();
      }
    })(0);
    for (var a = 0; a < reds.length; a++) {
      for (var b = 0; b < blues.length; b++) {
        if (out.length >= cap) return out;
        out.push({
          r: reds[a].slice().sort(function (x, y) { return x - y; }),
          b: blues[b].slice().sort(function (x, y) { return x - y; })
        });
      }
    }
    return out;
  }

  /* ---------------- 数据加载 ---------------- */
  function loadGame(key, cb) {
    if (store[key]) { cb && cb(); return; }
    if (loading[key]) return;
    loading[key] = true;
    fetch(GAMES[key].file)
      .then(function (r) { return r.json(); })
      .then(function (d) {
        store[key] = d;
        loading[key] = false;
        cb && cb();
      })
      .catch(function () {
        loading[key] = false;
        toast('数据加载失败，请检查网络');
      });
  }

  function boot() {
    $('#drawList').innerHTML = Array(6).join('<div class="skeleton" style="height:74px"></div>');
    loadGame('ssq', function () {
      renderAll();
      bindEvents();
      registerSW();
      checkInstallTip();
      // 后台预取另一彩种，切换时无需等待
      setTimeout(function () { loadGame('dlt'); }, 1200);
    });
  }

  function renderAll() {
    var d = data();
    $('#brandName').textContent = cfg().name;
    $('#headerMeta').innerHTML = '<span class="pulse"></span>最新 ' + d.meta.latestIssue;
    renderLatest();
    buildYearChips();
    renderRecords(true);
    renderPick();
    state.advice = null;
    if (state.view === 'advice') computeAdvice();
    if (state.view === 'stats') { renderStats(); }
    renderNext();
    renderTickets();
    updateStaticLabels();
  }

  function updateStaticLabels() {
    var c = cfg();
    $$('#statsSeg button').forEach(function (b) {
      var map = { red: c.redLabel, blue: c.blueLabel, miss: '遗漏', sum: '和值' };
      b.textContent = map[b.dataset.seg];
    });
  }

  /* ---------------- 记录页 ---------------- */
  function renderLatest() {
    var d = data().draws[0];
    var c = cfg();
    var sum = d.r.reduce(function (a, b) { return a + b; }, 0);
    $('#latestCard').innerHTML =
      '<div class="latest-card__top">' +
        '<div class="latest-card__issue"><span class="badge">最新开奖</span><b>第 ' + issue(d.i) + ' 期</b></div>' +
        '<span class="latest-card__date">' + d.d + ' ' + weekday(d.d) + '</span>' +
      '</div>' +
      '<div class="ball-row ball-row--xl">' + ticketHTML(d.r, d.b, 'xl') + '</div>' +
      '<div class="latest-card__foot">' +
        '<span>和值 <b>' + sum + '</b></span>' +
        '<span>一等奖 <b>' + (d.f[0] || 0) + ' 注</b></span>' +
        '<span>奖池 <b>' + money(d.p) + '</b></span>' +
      '</div>';

    var updated = data().meta.generatedAt || d.d;
    $('#dataStamp').innerHTML =
      '数据截至 <b>' + d.d + '</b> 第 ' + issue(d.i) + ' 期 · 更新于 <b>' + updated + '</b>' +
      ' · <span class="stamp-ver">v' + APP_VERSION + '</span>';
    if (c.red.count !== 6) { /* 保持结构一致，无额外分支 */ }
  }

  function years() {
    var set = {}, arr = [];
    data().draws.forEach(function (d) {
      var y = '20' + d.i.slice(0, 2);
      if (!set[y]) { set[y] = 1; arr.push(y); }
    });
    return arr;
  }

  function buildYearChips() {
    var html = '<button class="chip' + (state.year === 'all' ? ' is-active' : '') + '" data-year="all">全部</button>';
    years().forEach(function (y) {
      html += '<button class="chip' + (state.year === y ? ' is-active' : '') + '" data-year="' + y + '">' + y + '年</button>';
    });
    $('#yearChips').innerHTML = html;
  }

  function filtered() {
    var q = state.q.trim().toLowerCase();
    var y = state.year;
    return data().draws.filter(function (d) {
      if (y !== 'all' && ('20' + d.i.slice(0, 2)) !== y) return false;
      if (!q) return true;
      return issue(d.i).indexOf(q) > -1 || d.d.indexOf(q) > -1;
    });
  }

  function renderRecords(reset) {
    var list = filtered();
    if (reset) { state.page = 1; }
    var shown = list.slice(0, state.page * state.pageSize);

    $('#listCount').textContent = '共 ' + fmtNum(list.length) + ' 期';
    $('#listHint').textContent = state.year === 'all'
      ? (data().meta.first.slice(0, 4) + ' 年至今') : state.year + ' 年';

    if (!list.length) {
      $('#drawList').innerHTML = '';
      $('#emptyState').hidden = false;
      $('#loadMore').hidden = true;
      return;
    }
    $('#emptyState').hidden = true;

    var html = '';
    shown.forEach(function (d) {
      html += '<button class="draw-item" data-issue="' + d.i + '">' +
        '<div class="draw-item__main">' +
          '<div class="draw-item__head">' +
            '<span class="draw-item__issue">第 ' + issue(d.i) + ' 期</span>' +
            '<span class="draw-item__date">' + d.d + '</span>' +
            (d.i === data().draws[0].i ? '<span class="badge badge--gray">最新</span>' : '') +
          '</div>' +
          '<div class="draw-item__balls">' + ticketHTML(d.r, d.b, 'sm') + '</div>' +
        '</div>' +
        '<div class="draw-item__side"><b>' + money(d.p) + '</b>奖池</div>' +
      '</button>';
    });
    $('#drawList').innerHTML = html;
    $('#loadMore').hidden = shown.length >= list.length;
  }

  function openDetail(code) {
    var draws = data().draws;
    var idx = -1;
    for (var i = 0; i < draws.length; i++) { if (draws[i].i === code) { idx = i; break; } }
    if (idx < 0) return;
    var d = draws[idx];
    var prev = draws[idx + 1];
    var sum = d.r.reduce(function (a, b) { return a + b; }, 0);
    var odd = d.r.filter(function (n) { return n % 2; }).length;
    var c = cfg();

    var repeat = '';
    if (prev) {
      var same = d.r.filter(function (n) { return prev.r.indexOf(n) > -1; });
      repeat = same.length
        ? '与上期重号 ' + same.length + ' 个（' + same.map(pad2).join('、') + '）'
        : '与上期无重号';
    }

    $('#sheetBody').innerHTML =
      '<div class="detail__head">' +
        '<div><div class="detail__issue">第 ' + issue(d.i) + ' 期</div>' +
        '<div class="detail__date">' + d.d + ' ' + weekday(d.d) + ' · ' + c.name + '</div></div>' +
        '<span class="badge">开奖号码</span>' +
      '</div>' +
      '<div class="detail__balls">' + ticketHTML(d.r, d.b, 'lg') + '</div>' +
      '<div class="detail__grid">' +
        cell('一等奖', (d.f[0] || 0) + ' 注', money(d.f[1]) + ' / 注') +
        cell('二等奖', (d.t[0] || 0) + ' 注', money(d.t[1]) + ' / 注') +
        cell('奖池滚存', money(d.p), '下期滚存') +
        cell('本期销售额', money(d.s), '全国合计') +
      '</div>' +
      '<div class="detail__grid" style="margin-top:8px">' +
        cell(c.redLabel + '和值', String(sum), '前区号码总和') +
        cell('奇偶比', odd + ':' + (c.red.count - odd), '奇数:偶数') +
      '</div>' +
      '<div class="detail__note">' + repeat + '<br>数据来源：' + c.name + '官方开奖公告</div>';

    $('#modal').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function cell(label, value, hint) {
    return '<div class="detail__cell"><span>' + label + '</span><b>' + value + '</b>' +
      (hint ? '<div style="font-size:10.5px;color:var(--text-3);margin-top:2px">' + hint + '</div>' : '') + '</div>';
  }

  function closeSheet() {
    $('#modal').hidden = true;
    document.body.style.overflow = '';
  }

  /* ---------------- 选号页 ---------------- */
  function randomTicket() {
    var c = cfg();
    var pool = [];
    for (var i = 1; i <= c.red.max; i++) pool.push(i);
    for (var j = pool.length - 1; j > 0; j--) {
      var k = Math.floor(Math.random() * (j + 1));
      var tmp = pool[j]; pool[j] = pool[k]; pool[k] = tmp;
    }
    var reds = pool.slice(0, c.red.count).sort(function (a, b) { return a - b; });
    return { r: reds, b: randomBlues(c) };
  }

  function randomBlues(c) {
    var pool = [], out = [];
    for (var i = 1; i <= c.blue.max; i++) pool.push(i);
    for (var j = pool.length - 1; j > 0; j--) {
      var k = Math.floor(Math.random() * (j + 1));
      var tmp = pool[j]; pool[j] = pool[k]; pool[k] = tmp;
    }
    out = pool.slice(0, c.blue.count).sort(function (a, b) { return a - b; });
    return out;
  }

  function renderPick() {
    if (!state.pickHistory.length) state.pickHistory.push(randomTicket());
    var c = cfg();
    var t = state.pickHistory[0];
    $('#pickBalls').innerHTML = ticketHTML(t.r, t.b, 'xl');
    var sum = t.r.reduce(function (a, b) { return a + b; }, 0);
    var odd = t.r.filter(function (n) { return n % 2; }).length;
    $('#pickMeta').innerHTML = c.redLabel + ' ' + c.red.max + ' 选 ' + c.red.count +
      ' · ' + c.blueLabel + ' ' + c.blue.max + ' 选 ' + c.blue.count + ' · 单注 2 元<br>' +
      '和值 ' + sum + ' · 奇偶 ' + odd + ':' + (c.red.count - odd);
    renderPickHistory();
  }

  function renderPickHistory() {
    var list = state.pickHistory.slice(0, 8);
    $('#pickHistoryHint').textContent = list.length ? '（本次会话 · ' + cfg().name + '）' : '';
    $('#pickHistory').innerHTML = list.map(function (t, i) {
      return '<div class="ticket-item">' +
        '<div class="ball-row">' + ticketHTML(t.r, t.b, 'sm') + '</div>' +
        '<button class="ticket-item__copy" data-save="' + i + '">守号</button>' +
        '<button class="ticket-item__copy" data-copy="' + i + '">复制</button>' +
      '</div>';
    }).join('');
  }

  /* ---------------- 推荐算法 ---------------- */
  function buildModel(draws, win) {
    var c = cfg();
    win = win || 100;
    var redFreq = new Array(c.red.max + 1).fill(0);
    var redAll = new Array(c.red.max + 1).fill(0);
    var redMiss = new Array(c.red.max + 1).fill(draws.length);
    var blueFreq = new Array(c.blue.max + 1).fill(0);
    var blueAll = new Array(c.blue.max + 1).fill(0);
    var blueMiss = new Array(c.blue.max + 1).fill(draws.length);

    for (var i = 0; i < draws.length; i++) {
      var d = draws[i];
      for (var j = 0; j < d.r.length; j++) {
        var n = d.r[j];
        redAll[n]++;
        if (i < win) redFreq[n]++;
        if (redMiss[n] === draws.length) redMiss[n] = i;
      }
      for (var k = 0; k < d.b.length; k++) {
        var bn = d.b[k];
        blueAll[bn]++;
        if (i < win) blueFreq[bn]++;
        if (blueMiss[bn] === draws.length) blueMiss[bn] = i;
      }
    }

    function norm(arr) {
      var max = 0, o = new Array(arr.length).fill(0);
      for (var i = 1; i < arr.length; i++) if (arr[i] > max) max = arr[i];
      if (!max) max = 1;
      for (var k = 1; k < arr.length; k++) o[k] = arr[k] / max;
      return o;
    }
    var rf = norm(redFreq), rm = norm(redMiss), ra = norm(redAll);
    var bf = norm(blueFreq), bm = norm(blueMiss), ba = norm(blueAll);

    var redW = new Array(c.red.max + 1).fill(0);
    var blueW = new Array(c.blue.max + 1).fill(0);
    for (var x = 1; x <= c.red.max; x++) redW[x] = 0.5 * rf[x] + 0.35 * rm[x] + 0.15 * ra[x];
    for (var y = 1; y <= c.blue.max; y++) blueW[y] = 0.5 * bf[y] + 0.35 * bm[y] + 0.15 * ba[y];

    return {
      win: Math.min(win, draws.length),
      redW: redW, blueW: blueW,
      redFreq: redFreq, redMiss: redMiss,
      blueFreq: blueFreq, blueMiss: blueMiss
    };
  }

  function weightedPick(weights, used, max) {
    var total = 0, n;
    for (n = 1; n <= max; n++) if (!used[n]) total += weights[n];
    if (total <= 0) {
      for (n = 1; n <= max; n++) if (!used[n]) return n;
      return 1;
    }
    var r = Math.random() * total;
    for (n = 1; n <= max; n++) {
      if (used[n]) continue;
      r -= weights[n];
      if (r <= 0) return n;
    }
    for (n = max; n >= 1; n--) if (!used[n]) return n;
    return 1;
  }

  function zoneOf(n, max) { return Math.min(2, Math.floor((n - 1) / (max / 3))); }

  function structureOk(reds, lastReds) {
    var c = cfg();
    var sum = 0, odd = 0, z = [0, 0, 0], consec = 0;
    for (var i = 0; i < reds.length; i++) {
      sum += reds[i];
      if (reds[i] % 2) odd++;
      z[zoneOf(reds[i], c.red.max)]++;
      if (i && reds[i] - reds[i - 1] === 1) consec++;
    }
    if (sum < c.sumMin || sum > c.sumMax) return false;
    if (odd < c.oddMin || odd > c.oddMax) return false;
    if (z[0] < 1 || z[1] < 1 || z[2] < 1) return false;
    if (z[0] > 3 || z[1] > 3 || z[2] > 3) return false;
    if (consec > 1) return false;
    if (lastReds && lastReds.length) {
      var dup = reds.filter(function (n) { return lastReds.indexOf(n) > -1; }).length;
      if (dup > c.maxDup) return false;
    }
    return true;
  }

  function scoreTicket(reds, model, lastReds) {
    var c = cfg();
    var s = 0, sum = 0, odd = 0;
    for (var i = 0; i < reds.length; i++) {
      s += model.redW[reds[i]];
      sum += reds[i];
      if (reds[i] % 2) odd++;
    }
    if (sum >= c.sumLo && sum <= c.sumHi) s += 1.1;
    else if (sum >= c.sumMin && sum <= c.sumMax) s += 0.5;
    if (odd === Math.round(c.red.count / 2)) s += 0.35;
    if (lastReds && lastReds.length) {
      var dup = reds.filter(function (n) { return lastReds.indexOf(n) > -1; }).length;
      if (dup === 0) s += 0.18;
      else if (dup === 1) s += 0.1;
    }
    return s;
  }

  function sumRangeShare(draws, win, lo, hi) {
    var n = Math.min(win, draws.length), hit = 0;
    for (var i = 0; i < n; i++) {
      var s = draws[i].r.reduce(function (a, b) { return a + b; }, 0);
      if (s >= lo && s <= hi) hit++;
    }
    return Math.round(hit / n * 100);
  }

  function generate(draws, count, candidates, win) {
    var c = cfg();
    var model = buildModel(draws, win || 100);
    var lastReds = draws.length ? draws[0].r : null;
    var pool = [];
    var seen = {};

    for (var n = 0; n < candidates; n++) {
      var used = {}, reds = [];
      for (var k = 0; k < c.red.count; k++) {
        var num = weightedPick(model.redW, used, c.red.max);
        used[num] = 1;
        reds.push(num);
      }
      reds.sort(function (a, b) { return a - b; });
      if (!structureOk(reds, lastReds)) continue;
      var key = reds.join(',');
      if (seen[key]) continue;
      seen[key] = 1;
      pool.push({ r: reds, score: scoreTicket(reds, model, lastReds) });
    }

    pool.sort(function (a, b) { return b.score - a.score; });

    if (!pool.length) {
      for (var p = 0; p < count; p++) {
        var fb = {}, fr = [];
        while (fr.length < c.red.count) {
          var m = 1 + Math.floor(Math.random() * c.red.max);
          if (!fb[m]) { fb[m] = 1; fr.push(m); }
        }
        pool.push({ r: fr.sort(function (a, b) { return a - b; }), score: 0 });
      }
    }

    var blueRank = [];
    for (var b = 1; b <= c.blue.max; b++) blueRank.push(b);
    blueRank.sort(function (x, y) { return model.blueW[y] - model.blueW[x]; });

    var result = [];
    for (var i = 0; i < count; i++) {
      if (!pool.length) break;
      var blues = blueRank.slice(0, c.blue.count).sort(function (a, b) { return a - b; });
      if (i > 0) {
        var rotated = blueRank.slice(i).concat(blueRank.slice(0, i));
        blues = rotated.slice(0, c.blue.count).sort(function (a, b) { return a - b; });
      }
      result.push({ r: pool[i].r, b: blues, score: pool[i].score });
    }
    return { tickets: result, model: model, blueRank: blueRank, lastReds: lastReds };
  }

  function topN(arr, n) {
    var idx = [];
    for (var i = 1; i < arr.length; i++) idx.push(i);
    idx.sort(function (a, b) { return arr[b] - arr[a]; });
    return idx.slice(0, n);
  }

  /* ---------------- AI 推测：马尔可夫转移 + 蒙特卡洛 ---------------- */
  function aiPredict(draws, win, sims) {
    var c = cfg();
    win = Math.min(win || 300, draws.length);
    sims = sims || 20000;
    var N = c.red.max, B = c.blue.max;
    var freq = new Array(N + 1).fill(0);
    var gap = new Array(N + 1).fill(draws.length);
    var trans = [];
    for (var i = 0; i <= N; i++) trans.push(new Array(N + 1).fill(0));
    var bFreq = new Array(B + 1).fill(0), bGap = new Array(B + 1).fill(draws.length);

    for (var t = 0; t < win; t++) {
      var d = draws[t];
      for (var a = 0; a < d.r.length; a++) {
        var n = d.r[a];
        freq[n]++;
        if (gap[n] === draws.length) gap[n] = t;
        if (t + 1 < win) {
          var prev = draws[t + 1].r;
          for (var p = 0; p < prev.length; p++) if (prev[p] !== n) trans[prev[p]][n]++;
        }
      }
      for (var q = 0; q < d.b.length; q++) {
        var bn = d.b[q];
        bFreq[bn]++;
        if (bGap[bn] === draws.length) bGap[bn] = t;
      }
    }

    // 条件概率：上期出现的号码 → 本期某号出现的转移概率
    var lastSet = draws[0].r;
    var cond = new Array(N + 1).fill(0);
    for (var j = 1; j <= N; j++) {
      var acc = 0;
      for (var k = 0; k < lastSet.length; k++) {
        var base = lastSet[k];
        acc += (trans[base][j] + 0.5) / (freq[base] + 1);
      }
      cond[j] = lastSet.length ? acc / lastSet.length : 0;
    }

    function maxOf(arr) {
      var m = 0;
      for (var i = 1; i < arr.length; i++) if (arr[i] > m) m = arr[i];
      return m || 1;
    }
    var mF = maxOf(freq), mG = Math.min(maxOf(gap), 60), mC = maxOf(cond);
    var w = new Array(N + 1).fill(0);
    for (var x = 1; x <= N; x++) {
      w[x] = 0.40 * (cond[x] / mC)
           + 0.30 * (freq[x] / mF)
           + 0.20 * (Math.min(gap[x], 60) / mG)
           + 0.10 / N;
    }

    var hit = new Array(N + 1).fill(0);
    var valid = 0;
    for (var s = 0; s < sims; s++) {
      var used = {}, pick = [];
      for (var y = 0; y < c.red.count; y++) {
        var num = weightedPick(w, used, N);
        used[num] = 1;
        pick.push(num);
      }
      pick = pick.slice().sort(function (a, b) { return a - b; });
      if (!structureOk(pick, lastSet)) continue;
      valid++;
      for (var z = 0; z < pick.length; z++) hit[pick[z]]++;
    }

    // 确定性求解：在权重最高的号码中枚举合法组合，取后验概率最大的那注
    var order = [];
    for (var o = 1; o <= N; o++) order.push(o);
    order.sort(function (a, b) { return w[b] - w[a]; });

    function enumerate(poolSize) {
      var pool = order.slice(0, poolSize), out = [];
      (function walk(start, chosen) {
        if (chosen.length === c.red.count) {
          var reds = chosen.slice().sort(function (a, b) { return a - b; });
          if (structureOk(reds, lastSet)) {
            var sc = 0;
            for (var si = 0; si < reds.length; si++) sc += Math.log(w[reds[si]] + 1e-6);
            out.push({ r: reds, score: sc });
          }
          return;
        }
        for (var ci = start; ci < pool.length; ci++) {
          chosen.push(pool[ci]);
          walk(ci + 1, chosen);
          chosen.pop();
        }
      })(0, []);
      return out;
    }

    // 候选池逐步扩大，直到能凑够 5 注满足结构约束的组合
    var combos = [];
    var sizes = [c.red.count + 5, c.red.count + 9, c.red.count + 14, N];
    for (var li = 0; li < sizes.length; li++) {
      combos = enumerate(Math.min(N, sizes[li]));
      if (combos.length >= 5) break;
    }
    combos.sort(function (a, b) { return b.score - a.score; });

    var bMaxF = maxOf(bFreq), bMaxG = Math.min(maxOf(bGap), 40) || 1;
    var bw = new Array(B + 1).fill(0);
    for (var bb = 1; bb <= B; bb++) {
      bw[bb] = 0.6 * (bFreq[bb] / bMaxF) + 0.4 * (Math.min(bGap[bb], 40) / bMaxG);
    }
    var blueRank = [];
    for (var v = 1; v <= B; v++) blueRank.push(v);
    blueRank.sort(function (a2, b2) { return bw[b2] - bw[a2]; });

    var probs = [];
    for (var m = 1; m <= N; m++) probs.push({ n: m, p: valid ? hit[m] / valid : 0 });
    probs.sort(function (a3, b3) { return b3.p - a3.p; });

    var tickets = [];
    for (var r = 0; r < 5 && r < combos.length; r++) {
      var rot = blueRank.slice(r % B).concat(blueRank.slice(0, r % B));
      tickets.push({ r: combos[r].r, b: rot.slice(0, c.blue.count).sort(function (a4, b4) { return a4 - b4; }) });
    }
    if (!tickets.length) {
      var fb = {}, fr = [];
      while (fr.length < c.red.count) {
        var mm = 1 + Math.floor(Math.random() * N);
        if (!fb[mm]) { fb[mm] = 1; fr.push(mm); }
      }
      tickets.push({ r: fr.sort(function (a5, b5) { return a5 - b5; }), b: blueRank.slice(0, c.blue.count) });
    }

    return {
      tickets: tickets, probs: probs, sims: sims, win: win, valid: valid,
      blueRank: blueRank, blueFreq: bFreq, blueGap: bGap
    };
  }

  function computeAI() {
    var c = cfg(), draws = data().draws;
    var res = aiPredict(draws, 300, 20000);
    var t = res.tickets[0];
    var sum = t.r.reduce(function (a, b) { return a + b; }, 0);
    var odd = t.r.filter(function (n) { return n % 2; }).length;
    var z = [0, 0, 0];
    t.r.forEach(function (n) { z[zoneOf(n, c.red.max)]++; });
    var dup = t.r.filter(function (n) { return draws[0].r.indexOf(n) > -1; }).length;

    state.advice = {
      mode: 'ai',
      tickets: res.tickets,
      factors: {
        sum: sum, odd: odd, zone: z, dup: dup,
        win: res.win, total: draws.length, sims: res.sims, valid: res.valid,
        count: c.red.count, redLabel: c.redLabel, blueLabel: c.blueLabel,
        probs: res.probs, blue: t.b[0],
        blueFreq: res.blueFreq[t.b[0]] || 0,
        blueGap: res.blueGap[t.b[0]] || 0
      }
    };
    renderAdvice();
  }

  function computeAdvice() {
    if (state.adviceMode === 'ai') { computeAI(); return; }
    var c = cfg();
    var draws = data().draws;
    var res = generate(draws, 5, 2600, 100);
    var t = res.tickets[0];
    var model = res.model;

    var hot = topN(model.redFreq, 3).map(function (n) { return { n: n, c: model.redFreq[n] }; });
    var cold = topN(model.redMiss, 3).map(function (n) { return { n: n, c: model.redMiss[n] }; });
    var sum = t.r.reduce(function (a, b) { return a + b; }, 0);
    var odd = t.r.filter(function (n) { return n % 2; }).length;
    var z = [0, 0, 0];
    t.r.forEach(function (n) { z[zoneOf(n, c.red.max)]++; });
    var dup = res.lastReds ? t.r.filter(function (n) { return res.lastReds.indexOf(n) > -1; }).length : 0;
    var share = sumRangeShare(draws, 100, c.sumLo, c.sumHi);
    var blueMain = t.b[0];

    state.advice = {
      tickets: res.tickets,
      factors: {
        hot: hot, cold: cold, sum: sum, odd: odd, zone: z, dup: dup, share: share,
        blue: blueMain, blueFreq: model.blueFreq[blueMain], blueMiss: model.blueMiss[blueMain],
        win: model.win, total: draws.length,
        sumLo: c.sumLo, sumHi: c.sumHi, count: c.red.count,
        redLabel: c.redLabel, blueLabel: c.blueLabel
      }
    };
    renderAdvice();
  }

  function renderAdvice() {
    var a = state.advice;
    if (!a) return;
    var main = a.tickets[0], f = a.factors;

    $('#adviceIssue').textContent = a.mode === 'ai' ? '下一期 · AI 推测结果' : '下一期 · 尚未开奖';
    $('#adviceMain').innerHTML = ticketHTML(main.r, main.b, 'xl');
    $('#adviceSub').innerHTML = '和值 <b style="color:var(--text)">' + f.sum + '</b> · 奇偶 ' + f.odd + ':' + (f.count - f.odd) +
      ' · 三区 ' + f.zone.join(':') + ' · 与上期重号 ' + f.dup + ' 个';

    var alts = a.tickets.slice(1);
    $('#adviceAlts').innerHTML = alts.length ? alts.map(function (t, i) {
      return '<div class="ticket-item ticket-item--alt">' +
        '<span style="font-size:11px;color:var(--text-3);width:26px">备' + (i + 1) + '</span>' +
        '<div class="ball-row">' + ticketHTML(t.r, t.b, 'sm') + '</div>' +
        '<button class="ticket-item__copy" data-copy-adv="' + (i + 1) + '">复制</button>' +
      '</div>';
    }).join('') : '<div class="muted">暂无备选</div>';

    if (a.mode === 'ai') {
      var topProbs = f.probs.slice(0, 5).map(function (h) {
        return pad2(h.n) + ' · ' + (h.p * 100).toFixed(1) + '%';
      }).join('　');
      $('#adviceFactors').innerHTML =
        factor('模型', '马尔可夫 + 蒙特卡洛', '模拟 ' + fmtNum(f.sims) + ' 次（有效 ' + fmtNum(f.valid) + ' 次），样本近 ' + f.win + ' 期', 'wide') +
        factor('入选概率最高（' + f.redLabel + '）', topProbs, '按模型后验概率排序', 'wide') +
        factor('和值', String(f.sum), f.redLabel + '总和') +
        factor('奇偶 / 三区', f.odd + ':' + (f.count - f.odd), '三区 ' + f.zone.join(':')) +
        factor(f.blueLabel + ' ' + main.b.map(pad2).join(' '),
          '近' + f.win + '期 ' + f.blueFreq + ' 次',
          '已连续 ' + f.blueGap + ' 期未出', 'wide');
    } else {
      var hotTxt = f.hot.map(function (h) { return pad2(h.n) + ' · ' + h.c + '次'; }).join('　');
      var coldTxt = f.cold.map(function (h) { return pad2(h.n) + ' · ' + h.c + '期'; }).join('　');

      $('#adviceFactors').innerHTML =
        factor('分析样本', '近 ' + f.win + ' 期', '全量 ' + fmtNum(f.total) + ' 期历史数据', 'wide') +
        factor('热号（' + f.redLabel + '出现最多）', hotTxt, '近' + f.win + '期统计') +
        factor('冷号（遗漏最久）', coldTxt, '距上次开出') +
        factor('和值', String(f.sum), '近' + f.win + '期有 ' + f.share + '% 落在 ' + f.sumLo + '–' + f.sumHi) +
        factor('奇偶 / 三区', f.odd + ':' + (f.count - f.odd), '三区 ' + f.zone.join(':')) +
        factor(f.blueLabel + ' ' + pad2(f.blue),
          '近' + f.win + '期 ' + f.blueFreq + ' 次',
          '已连续 ' + f.blueMiss + ' 期未出', 'wide');
    }
  }

  function factor(label, value, hint, cls) {
    return '<div class="factor' + (cls === 'wide' ? ' factor--wide' : '') + '">' +
      '<div class="factor__label">' + label + '</div>' +
      '<div class="factor__value">' + value + '</div>' +
      (hint ? '<div class="factor__hint">' + hint + '</div>' : '') +
    '</div>';
  }

  /* ---------------- 回测 ---------------- */
  function runBacktest(periods) {
    var c = cfg();
    var draws = data().draws;
    periods = Math.min(periods || 30, draws.length - 120);
    var redTotal = 0, blueHit = 0, best = 0, four = 0;
    for (var i = 0; i < periods; i++) {
      var hist = draws.slice(i + 1);
      var res = generate(hist, 1, 600, 100);
      if (!res.tickets.length) continue;
      var t = res.tickets[0];
      var actual = draws[i];
      var hit = t.r.filter(function (n) { return actual.r.indexOf(n) > -1; }).length;
      redTotal += hit;
      if (hit >= 4) four++;
      if (hit > best) best = hit;
      var bhit = t.b.filter(function (n) { return actual.b.indexOf(n) > -1; }).length;
      if (bhit === c.blue.count) blueHit++;
    }
    return {
      periods: periods,
      avgRed: (redTotal / periods).toFixed(2),
      four: four,
      best: best,
      blueHit: blueHit,
      redCount: c.red.count, blueCount: c.blue.count,
      redMax: c.red.max
    };
  }

  function renderBacktest(bt) {
    var expectRed = (bt.redCount * bt.redCount / bt.redMax).toFixed(2);
    var expectBlue = (bt.periods / Math.pow(GAMES[state.game].blue.max, bt.blueCount)).toFixed(1);
    $('#backtestResult').innerHTML =
      '<div class="bt-row"><span>回测期数</span><b>' + bt.periods + ' 期</b></div>' +
      '<div class="bt-row"><span>' + cfg().redLabel + '平均命中</span><b>' + bt.avgRed + ' 个/期</b></div>' +
      '<div class="bt-row"><span>' + cfg().redLabel + '命中 4 个以上</span><b>' + bt.four + ' 期</b></div>' +
      '<div class="bt-row"><span>单期最多命中</span><b>' + bt.best + ' 个</b></div>' +
      '<div class="bt-row"><span>' + cfg().blueLabel + '全中</span><b>' + bt.blueHit + ' 期</b></div>' +
      '<p class="muted" style="margin:10px 0 0">纯随机机选的平均命中约 ' + expectRed +
      ' 个/期。回测结果若接近该值，说明任何统计方法都无法突破随机性。</p>';
    $('#backtestResult').hidden = false;
  }

  /* ---------------- 统计页 ---------------- */
  var statsCache = {};

  function computeStats() {
    var c = cfg();
    var draws = data().draws;
    var red = new Array(c.red.max + 1).fill(0), blue = new Array(c.blue.max + 1).fill(0);
    var redMiss = new Array(c.red.max + 1).fill(draws.length), blueMiss = new Array(c.blue.max + 1).fill(draws.length);
    for (var i = 0; i < draws.length; i++) {
      var d = draws[i];
      for (var j = 0; j < d.r.length; j++) {
        var n = d.r[j];
        red[n]++;
        if (redMiss[n] === draws.length) redMiss[n] = i;
      }
      for (var k = 0; k < d.b.length; k++) {
        var bn = d.b[k];
        blue[bn]++;
        if (blueMiss[bn] === draws.length) blueMiss[bn] = i;
      }
    }
    var buckets = {};
    draws.forEach(function (d) {
      var s = d.r.reduce(function (a, b) { return a + b; }, 0);
      var key = Math.floor(s / 10) * 10;
      buckets[key] = (buckets[key] || 0) + 1;
    });
    return { red: red, blue: blue, redMiss: redMiss, blueMiss: blueMiss, buckets: buckets, total: draws.length };
  }

  function renderStats() {
    var c = cfg();
    if (!statsCache[state.game]) statsCache[state.game] = computeStats();
    var s = statsCache[state.game];
    var html = '';

    if (state.seg === 'red') {
      var order = [];
      for (var i = 1; i <= c.red.max; i++) order.push(i);
      order.sort(function (a, b) { return s.red[b] - s.red[a]; });
      var mn = s.red[order[order.length - 1]], mx = s.red[order[0]];
      html = '<div class="bar-list">' + order.map(function (n) {
        return barRow(pad2(n), ratio(s.red[n], mn, mx), 'red', s.red[n] + ' 次');
      }).join('') + '</div>';
      $('#statsNote').textContent = '统计范围：全部 ' + fmtNum(s.total) + ' 期。理论平均每个' + c.redLabel +
        '出现 ' + Math.round(s.total * c.red.count / c.red.max) + ' 次，最高与最低相差 ' + (mx - mn) + ' 次。';
    } else if (state.seg === 'blue') {
      var order2 = [];
      for (var j = 1; j <= c.blue.max; j++) order2.push(j);
      order2.sort(function (a, b) { return s.blue[b] - s.blue[a]; });
      var mn2 = s.blue[order2[order2.length - 1]], mx2 = s.blue[order2[0]];
      html = '<div class="bar-list">' + order2.map(function (n) {
        return barRow(pad2(n), ratio(s.blue[n], mn2, mx2), 'blue', s.blue[n] + ' 次');
      }).join('') + '</div>';
      $('#statsNote').textContent = '每期开出 ' + c.blue.count + ' 个' + c.blueLabel + '，理论平均每个出现 ' +
        Math.round(s.total * c.blue.count / c.blue.max) + ' 次（共 ' + fmtNum(s.total) + ' 期）。';
    } else if (state.seg === 'miss') {
      var order3 = [];
      for (var k = 1; k <= c.red.max; k++) order3.push(k);
      order3.sort(function (a, b) { return s.redMiss[b] - s.redMiss[a]; });
      var mn3 = s.redMiss[order3[order3.length - 1]], mx3 = s.redMiss[order3[0]];
      html = '<div class="bar-list">' + order3.map(function (n) {
        return barRow(pad2(n), ratio(s.redMiss[n], mn3, mx3), 'red', s.redMiss[n] + ' 期', n);
      }).join('') + '</div>';
      $('#statsNote').textContent = '遗漏 = 从最新一期往前数，该号码已连续多少期未出现；0 表示最新一期刚开出。点任意一行可查看该号码的详细遗漏。';
    } else if (state.seg === 'trend') {
      html = trendHTML(c);
      $('#statsNote').textContent = '号码走势图：列是号码、行是最近 30 期（自上而下由新到旧）。红球表示该期开出，灰数字表示该期时的遗漏期数。';
    } else {
      var keys = Object.keys(s.buckets).map(Number).sort(function (a, b) { return a - b; });
      var maxV = Math.max.apply(null, keys.map(function (k) { return s.buckets[k]; }));
      html = '<div class="bar-list">' + keys.map(function (k) {
        var pct = (s.buckets[k] / s.total * 100).toFixed(1);
        return '<div class="bar-row">' +
          '<span class="bar-row__num" style="width:52px">' + k + '–' + (k + 9) + '</span>' +
          '<div class="bar-row__track"><div class="bar-row__fill red" style="width:' +
          Math.max(2, s.buckets[k] / maxV * 100) + '%"></div></div>' +
          '<span class="bar-row__val">' + pct + '%</span></div>';
      }).join('') + '</div>';
      $('#statsNote').textContent = '和值 = ' + c.red.count + ' 个' + c.redLabel + '之和。';
    }

    $('#statsPanel').innerHTML = html;
  }

  function ratio(v, min, max) {
    if (max === min) return 1;
    return 0.16 + 0.84 * (v - min) / (max - min);
  }

  function barRow(label, r, color, val, num) {
    return '<div class="bar-row"' + (num ? ' data-num="' + num + '"' : '') + '>' +
      '<span class="bar-row__num">' + label + '</span>' +
      '<div class="bar-row__track"><div class="bar-row__fill ' + color + '" style="width:' +
      Math.max(2, r * 100) + '%"></div></div>' +
      '<span class="bar-row__val">' + val + '</span>' +
    '</div>';
  }

  /* 走势图：号码走势表格（列=号码，行=期次）+ 指标折线 */
  function trendHTML(c) {
    var draws = data().draws, N = 30;
    if (!draws.length) return '<div class="empty">暂无数据</div>';
    var arr = draws.slice(0, N).reverse();   // 旧 → 新

    function buildGrid(max, pick, cls) {
      var miss = new Array(max + 1).fill(0), rows = [];
      for (var i = 0; i < arr.length; i++) {
        var d = arr[i], hits = pick(d), cells = [];
        for (var n = 1; n <= max; n++) {
          if (hits.indexOf(n) > -1) { cells.push(0); miss[n] = 0; }
          else { miss[n] += 1; cells.push(miss[n]); }
        }
        rows.push({ i: d.i, cells: cells });
      }
      var head = '<tr><th class="trend-grid__corner"></th>';
      for (var h = 1; h <= max; h++) head += '<th>' + pad2(h) + '</th>';
      head += '</tr>';
      var body = rows.slice().reverse().map(function (row) {
        return '<tr><th>' + row.i + '</th>' + row.cells.map(function (v, k) {
          return v === 0
            ? '<td class="trend-cell is-hit">' + pad2(k + 1) + '</td>'
            : '<td class="trend-cell is-gap">' + v + '</td>';
        }).join('') + '</tr>';
      }).join('');
      return '<div class="trend-grid-wrap"><table class="trend-grid ' + (cls || '') + '">' +
        '<thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>';
    }

    var redGrid = buildGrid(c.red.max, function (d) { return d.r; }, '');
    var blueGrid = buildGrid(c.blue.max, function (d) { return d.b; }, 'trend-grid--blue');

    var sums = [], odds = [], reps = [];
    for (var i = 0; i < arr.length; i++) {
      var d = arr[i];
      sums.push(d.r.reduce(function (a, b) { return a + b; }, 0));
      odds.push(d.r.filter(function (n) { return n % 2 === 1; }).length);
      var prev = i > 0 ? arr[i - 1] : draws[N];
      var rep = 0;
      if (prev) for (var k = 0; k < d.r.length; k++) if (prev.r.indexOf(d.r[k]) > -1) rep++;
      reps.push(rep);
    }

    return '<div class="trend-sec-title">' + c.redLabel + '走势 · 上→下由新到旧，格内数字为该期时的遗漏期数</div>' +
      redGrid +
      '<div class="trend-sec-title">' + c.blueLabel + '走势</div>' +
      blueGrid +
      '<div class="trend-sec-title">指标走势</div>' +
      trendBlock('和值走势', sums, '#e4393c', '') +
      trendBlock('奇数个数', odds, '#f0b74a', ' 个') +
      trendBlock('与上期重号', reps, '#4a8ef0', ' 个') +
      '<div class="trend-axis"><span>' + issue(arr[0].i) + '</span><span>' +
        issue(arr[arr.length - 1].i) + '</span></div>';
  }

  function trendBlock(title, vals, color, unit) {
    var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
    var avg = vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
    return '<div class="trend-block">' +
      '<div class="trend-head"><span>' + title + '</span>' +
        '<span class="trend-meta">最新 <b>' + vals[vals.length - 1] + unit + '</b> · 均 ' +
          avg.toFixed(1) + ' · ' + mn + '–' + mx + '</span></div>' +
      svgLine(vals, color) +
    '</div>';
  }

  function svgLine(vals, color) {
    var w = 300, h = 76, pad = 5, n = vals.length;
    var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
    if (mx === mn) mx = mn + 1;
    var pts = vals.map(function (v, i) {
      var x = n === 1 ? w / 2 : pad + (w - pad * 2) * i / (n - 1);
      var y = h - pad - (h - pad * 2) * (v - mn) / (mx - mn);
      return [x.toFixed(1), y.toFixed(1)];
    });
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" class="trend-svg">' +
      '<polyline points="' + pts.map(function (p) { return p[0] + ',' + p[1]; }).join(' ') +
        '" fill="none" stroke="' + color + '" stroke-width="1.6" stroke-linejoin="round" ' +
        'stroke-linecap="round"/>' +
      pts.map(function (p) {
        return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="1.4" fill="' + color + '"/>';
      }).join('') +
    '</svg>';
  }

  /* ---------------- 下期开奖倒计时 ---------------- */
  var SCHEDULE = {
    ssq: { days: [0, 2, 4], h: 21, m: 15, text: '每周二、四、日 21:15' },
    dlt: { days: [1, 3, 6], h: 21, m: 25, text: '每周一、三、六 21:25' }
  };
  var nextTimer = null;

  function nextDrawTime(g, now) {
    var s = SCHEDULE[g];
    if (!s) return null;
    for (var i = 0; i <= 7; i++) {
      var d = new Date(now.getTime());
      d.setDate(d.getDate() + i);
      d.setHours(s.h, s.m, 0, 0);
      if (s.days.indexOf(d.getDay()) > -1 && d.getTime() > now.getTime()) return d;
    }
    return null;
  }

  function nextIssueLabel(last, when) {
    var yy = +last.i.slice(0, 2), seq = +last.i.slice(2) + 1;
    var wy = when.getFullYear() % 100;
    if (wy > yy) { yy = wy; seq = 1; }
    var pad = seq < 10 ? '00' : (seq < 100 ? '0' : '');
    return '20' + (yy < 10 ? '0' + yy : yy) + pad + seq;
  }

  function renderNext() {
    var card = $('#nextCard');
    if (!card) return;
    var d = data();
    if (!d || !d.draws.length) { card.hidden = true; return; }
    var when = nextDrawTime(state.game, new Date());
    if (!when) { card.hidden = true; return; }
    card.hidden = false;
    $('#nextIssue').textContent = '第 ' + nextIssueLabel(d.draws[0], when) + ' 期 · ' + SCHEDULE[state.game].text;
    tickNext();
    if (nextTimer) clearInterval(nextTimer);
    nextTimer = setInterval(tickNext, 1000);
  }

  function tickNext() {
    var when = nextDrawTime(state.game, new Date());
    var box = $('#nextCount');
    if (!when || !box) return;
    var diff = when.getTime() - Date.now();
    if (diff <= 0) { box.textContent = '正在开奖'; return; }
    var s = Math.floor(diff / 1000);
    var dd = Math.floor(s / 86400), hh = Math.floor(s % 86400 / 3600), mm = Math.floor(s % 3600 / 60);
    box.innerHTML = dd > 0
      ? '<b>' + dd + '</b> 天 ' + hh + ' 时 ' + mm + ' 分'
      : '<b>' + hh + '</b> 时 ' + mm + ' 分 ' + (s % 60) + ' 秒';
  }

  /* ---------------- 号码遗漏详情 ---------------- */
  function missDetail(num) {
    var c = cfg();
    if (num > c.red.max) return;
    var draws = data().draws;
    var pos = [];
    for (var i = 0; i < draws.length; i++) if (draws[i].r.indexOf(num) > -1) pos.push(i);
    var gaps = [];
    for (var k = 0; k < pos.length; k++) {
      var prev = k + 1 < pos.length ? pos[k + 1] : draws.length;
      gaps.push(prev - pos[k] - 1);
    }
    var cur = pos.length ? pos[0] : draws.length;
    var avg = gaps.length ? (gaps.reduce(function (a, b) { return a + b; }, 0) / gaps.length) : 0;
    var mx = gaps.length ? Math.max.apply(null, gaps) : 0;
    var expect = draws.length * c.red.count / c.red.max;
    var recent = pos.slice(0, 8).map(function (p) { return issue(draws[p].i); });

    $('#sheetBody').innerHTML =
      '<div class="detail__head"><div><div class="detail__issue">' + c.redLabel + ' ' + pad2(num) + ' 遗漏详情</div>' +
        '<div class="detail__date">统计全部 ' + fmtNum(draws.length) + ' 期</div></div>' +
        '<button class="btn btn--ghost btn--sm" data-close>关闭</button></div>' +
      '<div class="detail__grid">' +
        '<div class="detail__cell"><span>当前遗漏</span><b>' + cur + ' 期</b></div>' +
        '<div class="detail__cell"><span>平均遗漏</span><b>' + avg.toFixed(1) + ' 期</b></div>' +
        '<div class="detail__cell"><span>最大遗漏</span><b>' + mx + ' 期</b></div>' +
        '<div class="detail__cell"><span>出现次数</span><b>' + fmtNum(pos.length) + ' 次</b></div>' +
        '<div class="detail__cell"><span>理论期望</span><b>' + fmtNum(Math.round(expect)) + ' 次</b></div>' +
        '<div class="detail__cell"><span>当前处于</span><b>' +
          (cur > avg * 1.5 ? '偏冷' : (cur < avg * 0.5 ? '偏热' : '正常')) + '</b></div>' +
      '</div>' +
      '<div class="detail__note">最近开出：' + (recent.length ? recent.join('、') : '从未开出') + '</div>';
    $('#modal').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  /* ---------------- 推荐战绩账本（CI 预生成） ---------------- */
  function ensureAdviceLog() {
    if (state.adviceLog !== undefined) return;
    state.adviceLog = null;
    if (typeof fetch !== 'function') return;
    fetch('data/advice_log.json').then(function (r) {
      return r && r.ok !== false ? r.json() : null;
    }).then(function (j) {
      state.adviceLog = j;
      renderAdviceLog();
    }).catch(function () {});
  }

  function renderAdviceLog() {
    var wrap = $('#adviceLogCard');
    if (!wrap) return;
    var j = state.adviceLog, g = state.game, c = cfg();
    var d = j && j.games && j.games[g];
    if (!d || !d.items || !d.items.length) { wrap.hidden = true; return; }
    wrap.hidden = false;
    var expect = j.rndExpect && j.rndExpect[g];
    $('#adviceLogDesc').innerHTML = '近 ' + d.window + ' 期平均命中 <b>' + d.avgR + '</b> 个' +
      c.redLabel + '、<b>' + d.avgB + '</b> 个' + c.blueLabel +
      '。由 CI 在开奖后自动生成，只用当期之前的数据计算' +
      (expect ? '，纯随机期望约 ' + expect + ' 个' + c.redLabel : '') + '。';
    $('#adviceLogList').innerHTML = d.items.map(function (it) {
      var hot = it.hr + it.hb >= 2;
      return '<div class="log-row">' +
        '<span class="log-issue">' + issue(it.i) + '</span>' +
        '<span class="log-balls">' + it.r.map(pad2).join(' ') + ' <i>+</i> ' +
          it.b.map(pad2).join(' ') + '</span>' +
        '<span class="log-hit' + (hot ? ' is-hot' : '') + '">' + it.hr + '+' + it.hb + '</span>' +
      '</div>';
    }).join('');
  }

  /* ---------------- 守号（我的号码） ---------------- */
  var TICKET_KEY = 'ssq_tickets_v1';
  var PRIZE_NAMES = {
    ssq: ['未中奖', '一等奖', '二等奖', '三等奖', '四等奖', '五等奖', '六等奖'],
    dlt: ['未中奖', '一等奖', '二等奖', '三等奖', '四等奖', '五等奖', '六等奖', '七等奖', '八等奖', '九等奖']
  };
  // 固定奖级金额（元）；一二等奖按当期官方单注金额计算
  var FIXED_PRIZE = {
    ssq: { 3: 3000, 4: 200, 5: 10, 6: 5 },
    dlt: { 3: 10000, 4: 3000, 5: 300, 6: 200, 7: 100, 8: 15, 9: 5 }
  };

  function prizeMoney(p, draw, g) {
    if (!p) return 0;
    if (p === 1) return draw.f[1] || 0;
    if (p === 2) return draw.t[1] || 0;
    return (FIXED_PRIZE[g] || {})[p] || 0;
  }

  function ticketsAll() {
    try { return JSON.parse(localStorage.getItem(TICKET_KEY)) || {}; }
    catch (e) { return {}; }
  }
  function ticketsOf(g) { return ticketsAll()[g] || []; }
  function saveTickets(g, list) {
    var all = ticketsAll();
    all[g] = list;
    try { localStorage.setItem(TICKET_KEY, JSON.stringify(all)); }
    catch (e) { toast('保存失败'); }
  }
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function prizeOf(rh, bh, g) {
    if (g === 'ssq') {
      if (rh === 6 && bh === 1) return 1;
      if (rh === 6) return 2;
      if (rh === 5 && bh === 1) return 3;
      if (rh === 5 || (rh === 4 && bh === 1)) return 4;
      if (rh === 4 || (rh === 3 && bh === 1)) return 5;
      if (bh === 1) return 6;
      return 0;
    }
    if (rh === 5 && bh === 2) return 1;
    if (rh === 5 && bh === 1) return 2;
    if (rh === 5) return 3;
    if (rh === 4 && bh === 2) return 4;
    if (rh === 4 && bh === 1) return 5;
    if (rh === 3 && bh === 2) return 6;
    if (rh === 4) return 7;
    if ((rh === 3 && bh === 1) || (rh === 2 && bh === 2)) return 8;
    if (rh === 3 || (rh === 2 && bh === 1) || (rh === 1 && bh === 2) || bh === 2) return 9;
    return 0;
  }

  function evaluateTicket(t) {
    var g = state.game, c = cfg();
    var draws = data().draws;
    var combos = expandTicket(t, c, 2000);
    var count = ticketCount(t, c) || 1;
    var total = 0, best = 0, bestDraw = null, last = null;
    var money = 0, hits = 0, pending = false;
    for (var i = draws.length - 1; i >= 0; i--) {
      var d = draws[i];
      if (d.d < t.ts) continue;
      total++;
      var dMoney = 0, dBest = 0, dRh = 0, dBh = 0;
      for (var k = 0; k < combos.length; k++) {
        var cm = combos[k], rh = 0, bh = 0, q;
        for (q = 0; q < cm.r.length; q++) if (d.r.indexOf(cm.r[q]) > -1) rh++;
        for (q = 0; q < cm.b.length; q++) if (d.b.indexOf(cm.b[q]) > -1) bh++;
        var p = prizeOf(rh, bh, g);
        if (p) {
          hits++;
          dMoney += prizeMoney(p, d, g);
          if (p <= 2 && !prizeMoney(p, d, g)) pending = true;
          if (!dBest || p < dBest) dBest = p;
          if (!best || p < best) { best = p; bestDraw = d; }
        }
        if (rh > dRh) dRh = rh;
        if (bh > dBh) dBh = bh;
      }
      money += dMoney;
      last = { d: d, rh: dRh, bh: dBh };
    }
    return {
      total: total, best: best, bestDraw: bestDraw, last: last,
      money: money, hits: hits, pending: pending, count: count, combos: combos.length
    };
  }

  function addTicket(t) {
    var g = state.game;
    var list = ticketsOf(g);
    var key = tkDan(t).join(',') + '|' + tkTuo(t).join(',') + '|' + t.b.join(',');
    for (var i = 0; i < list.length; i++) {
      if (tkDan(list[i]).join(',') + '|' + tkTuo(list[i]).join(',') + '|' + list[i].b.join(',') === key) {
        toast('这注已经在守号里了');
        return;
      }
    }
    list.unshift({ dan: (t.dan || []).slice(), tuo: (t.tuo || []).slice(), b: t.b.slice(), ts: todayKey() });
    saveTickets(g, list);
    renderTickets();
    toast('已加入守号');
  }

  function renderTickets() {
    var g = state.game, c = cfg();
    var list = ticketsOf(g);
    var evs = list.map(function (t) { return evaluateTicket(t); });
    $('#ticketEmpty').hidden = list.length > 0;

    var invest = 0, gain = 0, totalBets = 0;
    list.forEach(function (t, i) {
      invest += evs[i].total * evs[i].count * 2;
      gain += evs[i].money;
      totalBets += evs[i].count;
    });
    var sum = $('#ticketSummary');
    if (sum) {
      sum.hidden = !list.length;
      if (list.length) {
        var net = gain - invest;
        sum.innerHTML =
          '<span>累计投入 <b>¥' + fmtNum(invest) + '</b></span>' +
          '<span>累计中奖 <b>¥' + fmtNum(gain) + '</b></span>' +
          '<span class="' + (net >= 0 ? 'pos' : 'neg') + '">' + (net >= 0 ? '盈' : '亏') +
            ' <b>¥' + fmtNum(Math.abs(net)) + '</b></span>';
      }
    }

    $('#ticketList').innerHTML = list.map(function (t, i) {
      var ev = evs[i];
      var dan = tkDan(t), tuo = tkTuo(t);
      var kind = dan.length ? '胆拖'
        : (tuo.length > c.red.count || t.b.length > c.blue.count ? '复式' : '单式');
      var spec = kind === '单式' ? ''
        : kind + ' ' + (dan.length ? dan.length + '胆' : '') + (dan.length + tuo.length) + '+' + t.b.length +
          ' · ' + ev.count + ' 注/期';
      var name = ev.best ? PRIZE_NAMES[g][ev.best] : '';
      var lastTxt = ev.last
        ? ('最近第 ' + issue(ev.last.d.i) + ' 期 · 中 ' + ev.last.rh + '+' + ev.last.bh)
        : '等待开奖';
      var moneyTxt = ev.money
        ? ' · 中奖 <b>¥' + fmtNum(ev.money) + '</b>' + (ev.pending ? '（含待公布）' : '')
        : (ev.hits ? ' · 中奖 <b>—</b>（待公布）' : '');
      return '<div class="ticket-card' + (ev.best && ev.best <= 2 ? ' ticket-card--hit' : '') + '">' +
        '<div class="ticket-card__balls"><div class="ball-row">' + ticketBalls(t, c, 'sm') + '</div></div>' +
        (spec ? '<div class="ticket-card__spec">' + spec + '</div>' : '') +
        '<div class="ticket-card__foot">' +
          '<div class="ticket-card__stat">已跟 <b>' + ev.total + '</b> 期 · 投入 <b>' +
            fmtNum(ev.total * ev.count * 2) + '</b> 元' + moneyTxt + '<br>' + lastTxt + '</div>' +
          '<div class="ticket-card__right">' +
            (name ? '<span class="prize-tag">最佳 ' + name + '</span>' : '<span class="muted">未中奖</span>') +
            '<button class="ticket-del" data-del="' + i + '">删除</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function openExport() {
    var txt = JSON.stringify({ v: 1, tickets: ticketsAll() });
    state.backupText = txt;
    $('#sheetBody').innerHTML =
      '<div class="detail__head"><div><div class="detail__issue">导出守号备份</div>' +
        '<div class="detail__date">复制下面这段文字保存，换设备后用「导入备份」恢复</div></div>' +
        '<button class="btn btn--ghost btn--sm" data-close>关闭</button></div>' +
      '<textarea class="backup-area" readonly>' + txt + '</textarea>' +
      '<button class="btn btn--primary btn--block" data-backup-copy>复制备份内容</button>';
    $('#modal').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function openImport() {
    $('#sheetBody').innerHTML =
      '<div class="detail__head"><div><div class="detail__issue">导入守号备份</div>' +
        '<div class="detail__date">粘贴之前导出的内容，会与现有守号合并（重复的自动跳过）</div></div>' +
        '<button class="btn btn--ghost btn--sm" data-close>关闭</button></div>' +
      '<textarea class="backup-area" id="backupInput" placeholder="在这里粘贴备份内容"></textarea>' +
      '<button class="btn btn--primary btn--block" data-backup-ok>开始导入</button>';
    $('#modal').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function doImport() {
    var area = $('#backupInput');
    var raw = (area && area.value) || '';
    if (!raw.trim()) { toast('请先粘贴备份内容'); return; }
    var obj;
    try { obj = JSON.parse(raw); } catch (e) { toast('内容格式不正确'); return; }
    var src = obj && obj.tickets ? obj.tickets : obj;
    if (!src || typeof src !== 'object') { toast('内容格式不正确'); return; }
    var added = 0;
    ['ssq', 'dlt'].forEach(function (g) {
      var list = ticketsOf(g);
      var arr = src[g];
      if (!arr || !arr.length) return;
      arr.forEach(function (t) {
        if (!t || !t.b || !t.b.length) return;
        var dan = t.dan || [], tuo = t.tuo || t.r || [];
        if (!tuo.length) return;
        var key = dan.join(',') + '|' + tuo.join(',') + '|' + t.b.join(',');
        for (var i = 0; i < list.length; i++) {
          if (tkDan(list[i]).join(',') + '|' + tkTuo(list[i]).join(',') + '|' + list[i].b.join(',') === key) return;
        }
        list.push({ dan: dan, tuo: tuo, b: t.b, ts: t.ts || todayKey() });
        added++;
      });
      saveTickets(g, list);
    });
    closeSheet();
    renderTickets();
    toast(added ? '已导入 ' + added + ' 注' : '没有新的号码');
  }

  function openPicker() {
    state.picker = { dan: [], tuo: [], b: [] };
    renderPicker();
    $('#modal').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function renderPicker() {
    var c = cfg(), p = state.picker;
    var rh = '', bh = '', i;
    for (i = 1; i <= c.red.max; i++) {
      var cls = 'pick-num';
      if (p.dan.indexOf(i) > -1) cls += ' is-on is-dan';
      else if (p.tuo.indexOf(i) > -1) cls += ' is-on';
      rh += '<button class="' + cls + '" data-pick="r" data-num="' + i + '">' + pad2(i) + '</button>';
    }
    for (i = 1; i <= c.blue.max; i++) {
      bh += '<button class="pick-num' + (p.b.indexOf(i) > -1 ? ' is-on' : '') +
        '" data-pick="b" data-num="' + i + '">' + pad2(i) + '</button>';
    }
    var need = c.red.count - p.dan.length;
    var cnt = (need > 0 ? comb(p.tuo.length, need) : 0) * comb(p.b.length, c.blue.count);
    var ready = need > 0 && p.tuo.length >= need && p.b.length >= c.blue.count && cnt > 0 && cnt <= 2000;
    var tip;
    if (cnt) {
      tip = '<b>' + cnt + '</b> 注 · <b>' + cnt * 2 + '</b> 元' +
        (p.dan.length ? ' · 胆码每注必含' : (cnt > 1 ? ' · 复式投注' : ''));
    } else {
      tip = '至少选 ' + c.red.count + ' 个' + c.redLabel + ' + ' + c.blue.count + ' 个' + c.blueLabel;
    }
    $('#sheetBody').innerHTML =
      '<div class="detail__head"><div><div class="detail__issue">添加守号 · ' + c.name + '</div>' +
        '<div class="detail__date">' + c.redLabel + '：点 1 次为拖码，再点 1 次设为胆码，第 3 次取消</div></div>' +
        '<button class="btn btn--ghost btn--sm" data-close>关闭</button></div>' +
      '<div class="pick-label">' + c.redLabel +
        '<span>' + (p.dan.length ? '胆 ' + p.dan.length + ' · ' : '') +
        '共 ' + (p.dan.length + p.tuo.length) + ' 个</span></div>' +
      '<div class="pick-grid">' + rh + '</div>' +
      '<div class="pick-label">' + c.blueLabel +
        '<span>' + p.b.length + ' 个' + (p.b.length > c.blue.count ? '（复式）' : '') + '</span></div>' +
      '<div class="pick-grid">' + bh + '</div>' +
      '<div class="pick-total">' + tip + '</div>' +
      '<button class="btn btn--primary btn--block" data-picker-ok' +
        (ready ? '' : ' disabled') + '>' +
        (ready ? '保存 · ' + cnt + ' 注 ' + cnt * 2 + ' 元' : '保存这注号码') + '</button>';
  }

  /* ---------------- 交互 ---------------- */
  function switchGame(key) {
    if (key === state.game && store[key]) return;
    state.game = key;
    state.advice = null;
    state.picker = null;
    state.pickHistory = [];
    state.year = 'all';
    state.q = '';
    $('#searchInput').value = '';
    $('#searchClear').hidden = true;
    $$('#gameSwitch button').forEach(function (b) {
      b.classList.toggle('is-active', b.dataset.game === key);
    });
    if (!store[key]) {
      $('#drawList').innerHTML = Array(4).join('<div class="skeleton" style="height:74px"></div>');
      $('#latestCard').innerHTML = '<div class="skeleton" style="height:96px"></div>';
    }
    loadGame(key, function () { renderAll(); renderAdviceLog(); window.scrollTo(0, 0); });
  }

  function switchView(view) {
    state.view = view;
    $$('.view').forEach(function (el) { el.hidden = el.dataset.view !== view; });
    $$('#tabbar button').forEach(function (b) {
      b.classList.toggle('is-active', b.dataset.view === view);
    });
    window.scrollTo(0, 0);
    if (view === 'advice' && !state.advice) computeAdvice();
    if (view === 'advice') { ensureAdviceLog(); renderAdviceLog(); }
    if (view === 'stats') renderStats();
    if (view === 'pick') renderPickHistory();
    if (view === 'tickets') renderTickets();
  }

  function bindEvents() {
    $('#gameSwitch').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-game]');
      if (b) switchGame(b.dataset.game);
    });

    $('#tabbar').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-view]');
      if (b) switchView(b.dataset.view);
    });

    var input = $('#searchInput');
    var timer = null;
    input.addEventListener('input', function () {
      state.q = input.value;
      $('#searchClear').hidden = !input.value;
      clearTimeout(timer);
      timer = setTimeout(function () { renderRecords(true); }, 120);
    });
    $('#searchClear').addEventListener('click', function () {
      input.value = '';
      state.q = '';
      $('#searchClear').hidden = true;
      renderRecords(true);
    });

    $('#yearChips').addEventListener('click', function (e) {
      var b = e.target.closest('.chip');
      if (!b) return;
      state.year = b.dataset.year;
      buildYearChips();
      renderRecords(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    $('#drawList').addEventListener('click', function (e) {
      var b = e.target.closest('.draw-item');
      if (b) openDetail(b.dataset.issue);
    });

    $('#loadMore').addEventListener('click', function () {
      state.page++;
      renderRecords(false);
    });

    $('#modal').addEventListener('click', function (e) {
      if (e.target.hasAttribute('data-close') || e.target.closest('[data-close]')) closeSheet();
    });

    $('#pickOne').addEventListener('click', function () {
      state.pickHistory.unshift(randomTicket());
      state.pickHistory = state.pickHistory.slice(0, 8);
      renderPick();
    });
    $('#pickFive').addEventListener('click', function () {
      for (var i = 0; i < 5; i++) state.pickHistory.unshift(randomTicket());
      state.pickHistory = state.pickHistory.slice(0, 8);
      renderPick();
      toast('已生成 5 注');
    });
    $('#pickHistory').addEventListener('click', function (e) {
      var s = e.target.closest('[data-save]');
      if (s) {
        var tk = state.pickHistory[+s.dataset.save];
        addTicket({ dan: [], tuo: tk.r, b: tk.b });
        return;
      }
      var b = e.target.closest('[data-copy]');
      if (!b) return;
      copyText(ticketText(state.pickHistory[+b.dataset.copy]));
    });

    $('#adviceRefresh').addEventListener('click', function () {
      computeAdvice();
      toast('已重新计算');
    });
    $('#adviceMode').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-mode]');
      if (!b || b.dataset.mode === state.adviceMode) return;
      state.adviceMode = b.dataset.mode;
      $$('#adviceMode button').forEach(function (x) { x.classList.toggle('is-active', x === b); });
      state.advice = null;
      computeAdvice();
    });
    $('#adviceCopy').addEventListener('click', function () {
      copyText(ticketText(state.advice.tickets[0]));
    });
    $('#adviceSave').addEventListener('click', function () {
      if (!state.advice) return;
      var t = state.advice.tickets[0];
      addTicket({ dan: [], tuo: t.r, b: t.b });
    });
    $('#adviceAlts').addEventListener('click', function (e) {
      var b = e.target.closest('[data-copy-adv]');
      if (!b) return;
      copyText(ticketText(state.advice.tickets[+b.dataset.copyAdv]));
    });
    $('#backtestBtn').addEventListener('click', function () {
      var btn = $('#backtestBtn');
      btn.disabled = true;
      btn.textContent = '计算中…';
      setTimeout(function () {
        renderBacktest(runBacktest(30));
        btn.hidden = true;
      }, 30);
    });

    $('#statsSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-seg]');
      if (!b) return;
      state.seg = b.dataset.seg;
      $$('#statsSeg button').forEach(function (x) { x.classList.toggle('is-active', x === b); });
      renderStats();
    });

    $('#ticketExport').addEventListener('click', openExport);
    $('#ticketImport').addEventListener('click', openImport);
    $('#statsPanel').addEventListener('click', function (e) {
      var row = e.target.closest('[data-num]');
      if (row) missDetail(+row.dataset.num);
    });
    $('#ticketAdd').addEventListener('click', openPicker);
    $('#ticketList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-del]');
      if (!b) return;
      var list = ticketsOf(state.game);
      list.splice(+b.dataset.del, 1);
      saveTickets(state.game, list);
      renderTickets();
      toast('已删除');
    });
    $('#sheetBody').addEventListener('click', function (e) {
      function asc(x, y) { return x - y; }
      var n = e.target.closest('[data-pick]');
      if (n && state.picker) {
        var c = cfg(), p = state.picker, num = +n.dataset.num;
        if (n.dataset.pick === 'b') {
          var bi = p.b.indexOf(num);
          if (bi > -1) p.b.splice(bi, 1);
          else if (p.b.length >= c.blue.max) { toast('最多选 ' + c.blue.max + ' 个'); return; }
          else p.b.push(num);
          p.b.sort(asc);
          renderPicker();
          return;
        }
        var di = p.dan.indexOf(num), ti = p.tuo.indexOf(num);
        if (ti > -1) {
          if (p.dan.length >= c.red.count - 1) { toast('胆码最多 ' + (c.red.count - 1) + ' 个'); return; }
          p.tuo.splice(ti, 1);
          p.dan.push(num);
        } else if (di > -1) {
          p.dan.splice(di, 1);
        } else {
          if (p.dan.length + p.tuo.length >= c.red.max) { toast('最多选 ' + c.red.max + ' 个'); return; }
          p.tuo.push(num);
        }
        p.dan.sort(asc);
        p.tuo.sort(asc);
        renderPicker();
        return;
      }
      if (e.target.closest('[data-backup-copy]')) {
        copyText(state.backupText || '');
        return;
      }
      if (e.target.closest('[data-backup-ok]')) {
        doImport();
        return;
      }
      if (e.target.closest('[data-picker-ok]') && state.picker) {
        var c2 = cfg(), p2 = state.picker;
        var need = c2.red.count - p2.dan.length;
        var cnt = (need > 0 ? comb(p2.tuo.length, need) : 0) * comb(p2.b.length, c2.blue.count);
        if (!cnt || cnt > 2000) return;
        state.picker = null;
        closeSheet();
        addTicket({ dan: p2.dan, tuo: p2.tuo, b: p2.b });
      }
    });

    var tipClose = $('#installTipClose');
    if (tipClose) tipClose.addEventListener('click', function () {
      $('#installTip').hidden = true;
      try { localStorage.setItem('ssq_tip', '1'); } catch (err) {}
    });
  }

  function checkInstallTip() {
    var standalone = window.navigator.standalone === true ||
      window.matchMedia('(display-mode: standalone)').matches;
    var dismissed = false;
    try { dismissed = localStorage.getItem('ssq_tip') === '1'; } catch (e) {}
    if (!standalone && !dismissed) $('#installTip').hidden = false;
  }

  function registerSW() {
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
        reg.update();
        reg.addEventListener('updatefound', function () {
          var nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', function () {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              location.reload();
            }
          });
        });
      }).catch(function () {});
    }
  }

  /* Node 端（tools/gen_advice.js）调用：注入指定期以前的数据并计算推荐 */
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      recommend: function (g, draws) {
        store[g] = { meta: {}, draws: draws };
        statsCache[g] = null;
        state.game = g;
        state.year = 'all';
        state.q = '';
        state.adviceMode = 'stat';
        state.advice = null;
        computeAdvice();
        return state.advice;
      }
    };
  }

  boot();
})();
