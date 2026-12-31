/* 双色球 · 开奖记录 / 选号 / 推荐 / 统计 */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var state = {
    data: null,
    view: 'records',
    year: 'all',
    q: '',
    page: 1,
    pageSize: 30,
    pickHistory: [],
    advice: null,
    seg: 'red',
    backtest: null
  };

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

  /* ---------------- 号码球 ---------------- */
  function ballHTML(n, color, size) {
    return '<span class="ball ' + color + ' ' + (size || 'sm') + '">' + pad2(n) + '</span>';
  }
  function ticketHTML(reds, blue, size) {
    var h = '';
    for (var i = 0; i < reds.length; i++) h += ballHTML(reds[i], 'red', size);
    return h + '<span class="plus">+</span>' + ballHTML(blue, 'blue', size);
  }

  /* ---------------- 数据加载 ---------------- */
  function load() {
    $('#drawList').innerHTML = Array(6).join('<div class="skeleton" style="height:74px"></div>');
    fetch('data/ssq.json')
      .then(function (r) { return r.json(); })
      .then(function (d) {
        state.data = d;
        init();
      })
      .catch(function () {
        $('#drawList').innerHTML = '<div class="empty">数据加载失败，请检查网络后重新打开</div>';
      });
  }

  function init() {
    var meta = state.data.meta;
    $('#headerMeta').innerHTML = '<span class="pulse"></span>最新 ' + meta.latestIssue;
    renderLatest();
    buildYearChips();
    renderRecords(true);
    bindEvents();
    renderPick();
    registerSW();
    checkInstallTip();
  }

  /* ---------------- 记录页 ---------------- */
  function renderLatest() {
    var d = state.data.draws[0];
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

    var updated = state.data.meta.generatedAt || d.d;
    $('#dataStamp').innerHTML =
      '数据截至 <b>' + d.d + '</b> 第 ' + issue(d.i) + ' 期 · 更新于 <b>' + updated + '</b>';
  }

  function years() {
    var set = {}, arr = [];
    state.data.draws.forEach(function (d) {
      var y = '20' + d.i.slice(0, 2);
      if (!set[y]) { set[y] = 1; arr.push(y); }
    });
    return arr; // 已是倒序（数据为最新在前）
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
    return state.data.draws.filter(function (d) {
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
    $('#listHint').textContent = state.year === 'all' ? '2003 年至今' : state.year + ' 年';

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
            (d.i === state.data.draws[0].i ? '<span class="badge badge--gray">最新</span>' : '') +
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
    var draws = state.data.draws;
    var idx = draws.findIndex(function (d) { return d.i === code; });
    if (idx < 0) return;
    var d = draws[idx];
    var prev = draws[idx + 1];
    var sum = d.r.reduce(function (a, b) { return a + b; }, 0);
    var odd = d.r.filter(function (n) { return n % 2; }).length;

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
        '<div class="detail__date">' + d.d + ' ' + weekday(d.d) + '</div></div>' +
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
        cell('和值', String(sum), '号码总和') +
        cell('奇偶比', odd + ':' + (6 - odd), '奇数:偶数') +
      '</div>' +
      '<div class="detail__note">' + repeat + '<br>数据来源：中国福利彩票官方开奖公告</div>';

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
    var pool = [];
    for (var i = 1; i <= 33; i++) pool.push(i);
    for (var j = pool.length - 1; j > 0; j--) {
      var k = Math.floor(Math.random() * (j + 1));
      var tmp = pool[j]; pool[j] = pool[k]; pool[k] = tmp;
    }
    var reds = pool.slice(0, 6).sort(function (a, b) { return a - b; });
    return { reds: reds, blue: 1 + Math.floor(Math.random() * 16) };
  }

  function renderPick() {
    if (!state.pickHistory.length) state.pickHistory.push(randomTicket());
    var t = state.pickHistory[0];
    $('#pickBalls').innerHTML = ticketHTML(t.reds, t.blue, 'xl');
    var sum = t.reds.reduce(function (a, b) { return a + b; }, 0);
    var odd = t.reds.filter(function (n) { return n % 2; }).length;
    $('#pickMeta').innerHTML = '红球 33 选 6 · 蓝球 16 选 1 · 单注 2 元<br>和值 ' + sum + ' · 奇偶 ' + odd + ':' + (6 - odd);
    renderPickHistory();
  }

  function renderPickHistory() {
    var list = state.pickHistory.slice(0, 8);
    $('#pickHistoryHint').textContent = list.length ? '（本次会话）' : '';
    $('#pickHistory').innerHTML = list.map(function (t, i) {
      return '<div class="ticket-item">' +
        '<div class="ball-row">' + ticketHTML(t.reds, t.blue, 'sm') + '</div>' +
        '<button class="ticket-item__copy" data-copy="' + i + '">复制</button>' +
      '</div>';
    }).join('');
  }

  /* ---------------- 推荐算法 ---------------- */
  function buildModel(draws, win) {
    win = win || 100;
    var redFreq = new Array(34).fill(0);
    var redAll = new Array(34).fill(0);
    var redMiss = new Array(34).fill(draws.length);
    var blueFreq = new Array(17).fill(0);
    var blueAll = new Array(17).fill(0);
    var blueMiss = new Array(17).fill(draws.length);

    for (var i = 0; i < draws.length; i++) {
      var d = draws[i];
      for (var j = 0; j < d.r.length; j++) {
        var n = d.r[j];
        redAll[n]++;
        if (i < win) redFreq[n]++;
        if (redMiss[n] === draws.length) redMiss[n] = i;
      }
      blueAll[d.b]++;
      if (i < win) blueFreq[d.b]++;
      if (blueMiss[d.b] === draws.length) blueMiss[d.b] = i;
    }

    function norm(arr, len) {
      var max = 0, o = new Array(len).fill(0);
      for (var i = 1; i < arr.length; i++) if (arr[i] > max) max = arr[i];
      if (!max) max = 1;
      for (var k = 1; k < arr.length; k++) o[k] = arr[k] / max;
      return o;
    }
    var rf = norm(redFreq), rm = norm(redMiss), ra = norm(redAll);
    var bf = norm(blueFreq), bm = norm(blueMiss), ba = norm(blueAll);

    var redW = new Array(34).fill(0);
    var blueW = new Array(17).fill(0);
    for (var x = 1; x <= 33; x++) redW[x] = 0.5 * rf[x] + 0.35 * rm[x] + 0.15 * ra[x];
    for (var y = 1; y <= 16; y++) blueW[y] = 0.5 * bf[y] + 0.35 * bm[y] + 0.15 * ba[y];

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

  function zone(n) { return n <= 11 ? 0 : (n <= 22 ? 1 : 2); }

  function structureOk(reds, lastReds) {
    var sum = 0, odd = 0, z = [0, 0, 0], consec = 0;
    for (var i = 0; i < 6; i++) {
      sum += reds[i];
      if (reds[i] % 2) odd++;
      z[zone(reds[i])]++;
      if (i && reds[i] - reds[i - 1] === 1) consec++;
    }
    if (sum < 75 || sum > 130) return false;
    if (odd < 2 || odd > 4) return false;
    if (z[0] < 1 || z[1] < 1 || z[2] < 1) return false;
    if (z[0] > 3 || z[1] > 3 || z[2] > 3) return false;
    if (consec > 1) return false;
    if (lastReds && lastReds.length) {
      var dup = reds.filter(function (n) { return lastReds.indexOf(n) > -1; }).length;
      if (dup > 2) return false;
    }
    return true;
  }

  function scoreTicket(reds, model, lastReds) {
    var s = 0, sum = 0, odd = 0;
    for (var i = 0; i < reds.length; i++) {
      s += model.redW[reds[i]];
      sum += reds[i];
      if (reds[i] % 2) odd++;
    }
    if (sum >= 85 && sum <= 110) s += 1.1;
    else if (sum >= 80 && sum <= 120) s += 0.5;
    if (odd === 3) s += 0.35;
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
    var model = buildModel(draws, win || 100);
    var lastReds = draws.length ? draws[0].r : null;
    var pool = [];
    var seen = {};

    for (var c = 0; c < candidates; c++) {
      var used = {}, reds = [];
      for (var k = 0; k < 6; k++) {
        var n = weightedPick(model.redW, used, 33);
        used[n] = 1;
        reds.push(n);
      }
      reds.sort(function (a, b) { return a - b; });
      if (!structureOk(reds, lastReds)) continue;
      var key = reds.join(',');
      if (seen[key]) continue;
      seen[key] = 1;
      pool.push({ reds: reds, score: scoreTicket(reds, model, lastReds) });
    }

    pool.sort(function (a, b) { return b.score - a.score; });

    // 极端兜底：若约束过严没有候选，则退化为纯随机组合
    if (!pool.length) {
      for (var p = 0; p < count; p++) {
        var fb = {}, fr = [];
        while (fr.length < 6) {
          var m = 1 + Math.floor(Math.random() * 33);
          if (!fb[m]) { fb[m] = 1; fr.push(m); }
        }
        pool.push({ reds: fr.sort(function (a, b) { return a - b; }), score: 0 });
      }
    }

    // 蓝球排序
    var blueRank = [];
    for (var b = 1; b <= 16; b++) blueRank.push(b);
    blueRank.sort(function (a, b) { return model.blueW[b] - model.blueW[a]; });

    var result = [];
    for (var i = 0; i < count; i++) {
      if (!pool.length) break;
      result.push({ reds: pool[i].reds, blue: blueRank[i % blueRank.length], score: pool[i].score });
    }
    return { tickets: result, model: model, blueRank: blueRank, lastReds: lastReds };
  }

  function topN(arr, n) {
    var idx = [];
    for (var i = 1; i < arr.length; i++) idx.push(i);
    idx.sort(function (a, b) { return arr[b] - arr[a]; });
    return idx.slice(0, n);
  }

  function computeAdvice() {
    var draws = state.data.draws;
    var res = generate(draws, 5, 2600, 100);
    var t = res.tickets[0];
    var model = res.model;

    var hot = topN(model.redFreq, 3).map(function (n) { return { n: n, c: model.redFreq[n] }; });
    var cold = topN(model.redMiss, 3).map(function (n) { return { n: n, c: model.redMiss[n] }; });
    var sum = t.reds.reduce(function (a, b) { return a + b; }, 0);
    var odd = t.reds.filter(function (n) { return n % 2; }).length;
    var z = [0, 0, 0];
    t.reds.forEach(function (n) { z[zone(n)]++; });
    var dup = res.lastReds ? t.reds.filter(function (n) { return res.lastReds.indexOf(n) > -1; }).length : 0;
    var share = sumRangeShare(draws, 100, 85, 110);

    state.advice = {
      tickets: res.tickets,
      factors: {
        hot: hot, cold: cold, sum: sum, odd: odd, zone: z, dup: dup, share: share,
        blue: t.blue, blueFreq: model.blueFreq[t.blue], blueMiss: model.blueMiss[t.blue],
        win: model.win, total: draws.length,
        lastIssue: issue(draws[0].i)
      }
    };
    renderAdvice();
  }

  function renderAdvice() {
    var a = state.advice;
    if (!a) return;
    var main = a.tickets[0], f = a.factors;

    $('#adviceIssue').textContent = '下一期 · 尚未开奖';
    $('#adviceMain').innerHTML = ticketHTML(main.reds, main.blue, 'xl');
    $('#adviceSub').innerHTML = '和值 <b style="color:var(--text)">' + f.sum + '</b> · 奇偶 ' + f.odd + ':' + (6 - f.odd) +
      ' · 三区 ' + f.zone.join(':') + ' · 与上期重号 ' + f.dup + ' 个';

    var alts = a.tickets.slice(1);
    $('#adviceAlts').innerHTML = alts.length ? alts.map(function (t, i) {
      return '<div class="ticket-item ticket-item--alt">' +
        '<span style="font-size:11px;color:var(--text-3);width:26px">备' + (i + 1) + '</span>' +
        '<div class="ball-row">' + ticketHTML(t.reds, t.blue, 'sm') + '</div>' +
        '<button class="ticket-item__copy" data-copy-adv="' + (i + 1) + '">复制</button>' +
      '</div>';
    }).join('') : '<div class="muted">暂无备选</div>';

    var hotTxt = f.hot.map(function (h) { return pad2(h.n) + ' · ' + h.c + '次'; }).join('　');
    var coldTxt = f.cold.map(function (h) { return pad2(h.n) + ' · ' + h.c + '期'; }).join('　');

    $('#adviceFactors').innerHTML =
      factor('分析样本', '近 ' + f.win + ' 期', '全量 ' + fmtNum(f.total) + ' 期历史数据', 'wide') +
      factor('热号（出现最多）', hotTxt, '近' + f.win + '期统计') +
      factor('冷号（遗漏最久）', coldTxt, '距上次开出') +
      factor('和值', String(f.sum), '近' + f.win + '期有 ' + f.share + '% 的和值落在 85–110') +
      factor('奇偶 / 三区', f.odd + ':' + (6 - f.odd), '三区 ' + f.zone.join(':')) +
      factor('蓝球 ' + pad2(f.blue),
        '近' + f.win + '期 ' + f.blueFreq + ' 次',
        '已连续 ' + f.blueMiss + ' 期未出', 'wide');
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
    var draws = state.data.draws;
    periods = Math.min(periods || 30, draws.length - 120);
    var redTotal = 0, blueHit = 0, best = 0, four = 0;
    for (var i = 0; i < periods; i++) {
      var hist = draws.slice(i + 1);
      var res = generate(hist, 1, 600, 100);
      if (!res.tickets.length) continue;
      var t = res.tickets[0];
      var actual = draws[i];
      var hit = t.reds.filter(function (n) { return actual.r.indexOf(n) > -1; }).length;
      redTotal += hit;
      if (hit >= 4) four++;
      if (hit > best) best = hit;
      if (t.blue === actual.b) blueHit++;
    }
    return {
      periods: periods,
      avgRed: (redTotal / periods).toFixed(2),
      redTotal: redTotal,
      blueHit: blueHit,
      four: four,
      best: best
    };
  }

  function renderBacktest(bt) {
    var expectRed = (6 * 6 / 33).toFixed(2);
    var expectBlue = (bt.periods / 16).toFixed(1);
    $('#backtestResult').innerHTML =
      '<div class="bt-row"><span>回测期数</span><b>' + bt.periods + ' 期</b></div>' +
      '<div class="bt-row"><span>红球平均命中</span><b>' + bt.avgRed + ' 个/期</b></div>' +
      '<div class="bt-row"><span>红球命中 4 个以上</span><b>' + bt.four + ' 期</b></div>' +
      '<div class="bt-row"><span>单期最多命中红球</span><b>' + bt.best + ' 个</b></div>' +
      '<div class="bt-row"><span>蓝球命中</span><b>' + bt.blueHit + ' 期</b></div>' +
      '<p class="muted" style="margin:10px 0 0">纯随机机选的红球期望命中约 ' + expectRed +
      ' 个/期，蓝球约 ' + expectBlue + ' 期命中一次。回测结果若接近或低于该值，说明任何统计方法都无法突破随机性。</p>';
    $('#backtestResult').hidden = false;
  }

  /* ---------------- 统计页 ---------------- */
  function computeStats() {
    var draws = state.data.draws;
    var red = new Array(34).fill(0), blue = new Array(17).fill(0);
    var redMiss = new Array(34).fill(draws.length), blueMiss = new Array(17).fill(draws.length);
    for (var i = 0; i < draws.length; i++) {
      var d = draws[i];
      for (var j = 0; j < d.r.length; j++) {
        var n = d.r[j];
        red[n]++;
        if (redMiss[n] === draws.length) redMiss[n] = i;
      }
      blue[d.b]++;
      if (blueMiss[d.b] === draws.length) blueMiss[d.b] = i;
    }
    // 和值分布（按 10 分桶）
    var buckets = {};
    draws.forEach(function (d) {
      var s = d.r.reduce(function (a, b) { return a + b; }, 0);
      var k = Math.floor(s / 10) * 10;
      buckets[k] = (buckets[k] || 0) + 1;
    });
    return { red: red, blue: blue, redMiss: redMiss, blueMiss: blueMiss, buckets: buckets, total: draws.length };
  }

  var statsCache = null;

  function renderStats() {
    if (!statsCache) statsCache = computeStats();
    var s = statsCache;
    var html = '';

    if (state.seg === 'red') {
      var order = [];
      for (var i = 1; i <= 33; i++) order.push(i);
      order.sort(function (a, b) { return s.red[b] - s.red[a]; });
      var mn = s.red[order[32]], mx = s.red[order[0]];
      html = '<div class="bar-list">' + order.map(function (n) {
        return barRow(pad2(n), ratio(s.red[n], mn, mx), 'red', s.red[n] + ' 次');
      }).join('') + '</div>';
      $('#statsNote').textContent = '统计范围：全部 ' + fmtNum(s.total) + ' 期。理论平均每个红球出现 ' +
        Math.round(s.total * 6 / 33) + ' 次，最高与最低仅差 ' + (mx - mn) + ' 次。';
    } else if (state.seg === 'blue') {
      var order2 = [];
      for (var j = 1; j <= 16; j++) order2.push(j);
      order2.sort(function (a, b) { return s.blue[b] - s.blue[a]; });
      var mn2 = s.blue[order2[15]], mx2 = s.blue[order2[0]];
      html = '<div class="bar-list">' + order2.map(function (n) {
        return barRow(pad2(n), ratio(s.blue[n], mn2, mx2), 'blue', s.blue[n] + ' 次');
      }).join('') + '</div>';
      $('#statsNote').textContent = '每期开出 1 个蓝球，理论平均每个蓝球出现 ' +
        Math.round(s.total / 16) + ' 次（共 ' + fmtNum(s.total) + ' 期）。';
    } else if (state.seg === 'miss') {
      var order3 = [];
      for (var k = 1; k <= 33; k++) order3.push(k);
      order3.sort(function (a, b) { return s.redMiss[b] - s.redMiss[a]; });
      var mn3 = s.redMiss[order3[32]], mx3 = s.redMiss[order3[0]];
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
      $('#statsNote').textContent = '和值 = 6 个红球之和。理论常见区间为 80–120。';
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

  /* ---------------- 交互绑定 ---------------- */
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
  }

  function bindEvents() {
    $('#tabbar').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-view]');
      if (b) switchView(b.dataset.view);
    });

    // 搜索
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

    // 年份
    $('#yearChips').addEventListener('click', function (e) {
      var b = e.target.closest('.chip');
      if (!b) return;
      state.year = b.dataset.year;
      buildYearChips();
      renderRecords(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    // 列表点击
    $('#drawList').addEventListener('click', function (e) {
      var b = e.target.closest('.draw-item');
      if (b) openDetail(b.dataset.issue);
    });

    $('#loadMore').addEventListener('click', function () {
      state.page++;
      renderRecords(false);
    });

    // 详情关闭
    $('#modal').addEventListener('click', function (e) {
      if (e.target.hasAttribute('data-close') || e.target.closest('[data-close]')) closeSheet();
    });

    // 选号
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
      var b = e.target.closest('[data-copy]');
      if (!b) return;
      var t = state.pickHistory[+b.dataset.copy];
      copyText(t.reds.map(pad2).join(' ') + ' + ' + pad2(t.blue));
    });

    // 推荐
    $('#adviceRefresh').addEventListener('click', function () {
      computeAdvice();
      toast('已重新计算');
    });
    $('#adviceCopy').addEventListener('click', function () {
      var t = state.advice.tickets[0];
      copyText(t.reds.map(pad2).join(' ') + ' + ' + pad2(t.blue));
    });
    $('#adviceAlts').addEventListener('click', function (e) {
      var b = e.target.closest('[data-copy-adv]');
      if (!b) return;
      var t = state.advice.tickets[+b.dataset.copyAdv];
      copyText(t.reds.map(pad2).join(' ') + ' + ' + pad2(t.blue));
    });
    $('#backtestBtn').addEventListener('click', function () {
      var btn = $('#backtestBtn');
      btn.disabled = true;
      btn.textContent = '计算中…';
      setTimeout(function () {
        var bt = runBacktest(30);
        renderBacktest(bt);
        btn.hidden = true;
      }, 30);
    });

    // 统计分段
    $('#statsSeg').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-seg]');
      if (!b) return;
      state.seg = b.dataset.seg;
      $$('#statsSeg button').forEach(function (x) { x.classList.toggle('is-active', x === b); });
      renderStats();
    });

    // 安装提示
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

  load();
})();
