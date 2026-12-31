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

  var state = {
    game: 'ssq',
    view: 'records',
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
      '数据截至 <b>' + d.d + '</b> 第 ' + issue(d.i) + ' 期 · 更新于 <b>' + updated + '</b>';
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
        return barRow(pad2(n), ratio(s.redMiss[n], mn3, mx3), 'red', s.redMiss[n] + ' 期');
      }).join('') + '</div>';
      $('#statsNote').textContent = '遗漏 = 从最新一期往前数，该号码已连续多少期未出现；0 表示最新一期刚开出。';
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

  function barRow(label, r, color, val) {
    return '<div class="bar-row">' +
      '<span class="bar-row__num">' + label + '</span>' +
      '<div class="bar-row__track"><div class="bar-row__fill ' + color + '" style="width:' +
      Math.max(2, r * 100) + '%"></div></div>' +
      '<span class="bar-row__val">' + val + '</span>' +
    '</div>';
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
    var g = state.game;
    var draws = data().draws;
    var total = 0, best = 0, bestDraw = null, last = null;
    var money = 0, hits = 0, pending = false;
    for (var i = draws.length - 1; i >= 0; i--) {
      var d = draws[i];
      if (d.d < t.ts) continue;
      total++;
      var rh = 0, bh = 0, k;
      for (k = 0; k < t.r.length; k++) if (d.r.indexOf(t.r[k]) > -1) rh++;
      for (k = 0; k < t.b.length; k++) if (d.b.indexOf(t.b[k]) > -1) bh++;
      var p = prizeOf(rh, bh, g);
      if (p) {
        hits++;
        money += prizeMoney(p, d, g);
        if (p <= 2 && !prizeMoney(p, d, g)) pending = true;
        if (!best || p < best) { best = p; bestDraw = d; }
      }
      last = { d: d, rh: rh, bh: bh };
    }
    return { total: total, best: best, bestDraw: bestDraw, last: last, money: money, hits: hits, pending: pending };
  }

  function addTicket(r, b) {
    var list = ticketsOf(state.game);
    var key = r.join(',') + '|' + b.join(',');
    for (var i = 0; i < list.length; i++) {
      if (list[i].r.join(',') + '|' + list[i].b.join(',') === key) {
        toast('这注已经在守号里了');
        return;
      }
    }
    list.unshift({ r: r.slice(), b: b.slice(), ts: todayKey() });
    saveTickets(state.game, list);
    renderTickets();
    toast('已加入守号');
  }

  function renderTickets() {
    var g = state.game;
    var list = ticketsOf(g);
    $('#ticketEmpty').hidden = list.length > 0;
    $('#ticketList').innerHTML = list.map(function (t, i) {
      var ev = evaluateTicket(t);
      var name = ev.best ? PRIZE_NAMES[g][ev.best] : '';
      var lastTxt = ev.last
        ? ('最近第 ' + issue(ev.last.d.i) + ' 期 · 中 ' + ev.last.rh + '+' + ev.last.bh)
        : '等待开奖';
      var moneyTxt = ev.hits
        ? ' · 中奖 <b>' + (ev.money ? '¥' + fmtNum(ev.money) : '—') + '</b>' + (ev.pending ? '（待公布）' : '')
        : '';
      return '<div class="ticket-card' + (ev.best && ev.best <= 2 ? ' ticket-card--hit' : '') + '">' +
        '<div class="ticket-card__balls"><div class="ball-row">' + ticketHTML(t.r, t.b, 'sm') + '</div></div>' +
        '<div class="ticket-card__foot">' +
          '<div class="ticket-card__stat">已跟 <b>' + ev.total + '</b> 期 · 投入 <b>' + (ev.total * 2) + '</b> 元' +
            moneyTxt + '<br>' + lastTxt + '</div>' +
          '<div class="ticket-card__right">' +
            (name ? '<span class="prize-tag">最佳 ' + name + '</span>' : '<span class="muted">未中奖</span>') +
            '<button class="ticket-del" data-del="' + i + '">删除</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function openPicker() {
    state.picker = { r: [], b: [] };
    renderPicker();
    $('#modal').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function renderPicker() {
    var c = cfg(), p = state.picker;
    var rh = '', bh = '', i;
    for (i = 1; i <= c.red.max; i++) {
      rh += '<button class="pick-num' + (p.r.indexOf(i) > -1 ? ' is-on' : '') +
        '" data-pick="r" data-num="' + i + '">' + pad2(i) + '</button>';
    }
    for (i = 1; i <= c.blue.max; i++) {
      bh += '<button class="pick-num' + (p.b.indexOf(i) > -1 ? ' is-on' : '') +
        '" data-pick="b" data-num="' + i + '">' + pad2(i) + '</button>';
    }
    var ready = p.r.length === c.red.count && p.b.length === c.blue.count;
    $('#sheetBody').innerHTML =
      '<div class="detail__head"><div><div class="detail__issue">添加守号 · ' + c.name + '</div>' +
        '<div class="detail__date">点选 ' + c.red.count + ' 个' + c.redLabel + ' + ' +
        c.blue.count + ' 个' + c.blueLabel + '</div></div>' +
        '<button class="btn btn--ghost btn--sm" data-close>关闭</button></div>' +
      '<div class="pick-label">' + c.redLabel + '<span>' + p.r.length + '/' + c.red.count + '</span></div>' +
      '<div class="pick-grid">' + rh + '</div>' +
      '<div class="pick-label">' + c.blueLabel + '<span>' + p.b.length + '/' + c.blue.count + '</span></div>' +
      '<div class="pick-grid">' + bh + '</div>' +
      '<button class="btn btn--primary btn--block" data-picker-ok' +
        (ready ? '' : ' disabled') + '>保存这注号码</button>';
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
    loadGame(key, function () { renderAll(); window.scrollTo(0, 0); });
  }

  function switchView(view) {
    state.view = view;
    $$('.view').forEach(function (el) { el.hidden = el.dataset.view !== view; });
    $$('#tabbar button').forEach(function (b) {
      b.classList.toggle('is-active', b.dataset.view === view);
    });
    window.scrollTo(0, 0);
    if (view === 'advice' && !state.advice) computeAdvice();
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
        addTicket(tk.r, tk.b);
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
      addTicket(t.r, t.b);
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
      var n = e.target.closest('[data-pick]');
      if (n && state.picker) {
        var c = cfg();
        var kind = n.dataset.pick, num = +n.dataset.num;
        var arr = state.picker[kind];
        var maxCount = kind === 'r' ? c.red.count : c.blue.count;
        var idx = arr.indexOf(num);
        if (idx > -1) arr.splice(idx, 1);
        else if (arr.length >= maxCount) { toast('最多选 ' + maxCount + ' 个'); return; }
        else arr.push(num);
        arr.sort(function (x, y) { return x - y; });
        renderPicker();
        return;
      }
      if (e.target.closest('[data-picker-ok]') && state.picker) {
        var c2 = cfg();
        if (state.picker.r.length !== c2.red.count || state.picker.b.length !== c2.blue.count) return;
        var picked = state.picker;
        state.picker = null;
        closeSheet();
        addTicket(picked.r, picked.b);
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
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
  }

  boot();
})();
