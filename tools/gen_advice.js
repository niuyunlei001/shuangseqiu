#!/usr/bin/env node
/*
 * 预生成「模型推荐战绩」账本。
 *
 * 对最近 N 期，逐期做一次"事前预测"：只用该期开奖之前的数据跑一遍推荐算法，
 * 得到模型当时会给出的号码，再与真实开奖比对命中数，写入 data/advice_log.json。
 *
 * 与页面上的「回测」区别：这里的结果由 CI 在开奖后自动生成并提交，
 * 是可追溯的历史记录，不会随着算法改动而悄悄变化。
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DATA = path.join(ROOT, 'data');
const OUT = path.join(DATA, 'advice_log.json');
const WINDOW = 10;
const GAMES = ['ssq', 'dlt'];

/* ---------- 最小 DOM 桩，供 app.js 在 Node 中运行 ---------- */
const els = new Map();
function makeEl(sel) {
  if (els.has(sel)) return els.get(sel);
  const listeners = {};
  const el = {
    innerHTML: '', textContent: '', value: '', hidden: true, disabled: false,
    style: {}, dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener(t, fn) { (listeners[t] = listeners[t] || []).push(fn); },
    removeEventListener() {}, appendChild() {}, select() {}, focus() {},
    setAttribute() {}, getAttribute() { return null; }, hasAttribute() { return false; },
    closest() { return null; },
    querySelector(s) { return makeEl(sel + '>>' + s); },
    querySelectorAll() { return []; }
  };
  els.set(sel, el);
  return el;
}

global.document = {
  querySelector: (s) => makeEl(s),
  querySelectorAll: () => [],
  addEventListener() {},
  body: makeEl('body'),
  createElement: () => makeEl('ce' + Math.random())
};
if (!global.navigator) global.navigator = {};
global.location = { protocol: 'file:', href: 'file:///app/' };
global.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
global.window = {
  scrollTo() {},
  matchMedia: () => ({ matches: false }),
  navigator: global.navigator,
  location: global.location,
  addEventListener() {}
};
global.fetch = (url) => {
  const file = /dlt/.test(String(url)) ? 'dlt.json' : 'ssq.json';
  const raw = fs.readFileSync(path.join(DATA, file), 'utf8');
  return Promise.resolve({ json: () => Promise.resolve(JSON.parse(raw)) });
};

const app = require(path.join(ROOT, 'assets', 'app.js'));

function loadRaw(game) {
  return JSON.parse(fs.readFileSync(path.join(DATA, game + '.json'), 'utf8'));
}

/* 固定种子的伪随机数：让每一期的"预测"可重复，避免 CI 每次重算都改写账本 */
function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedFor(game, issueNo) {
  let h = game === 'ssq' ? 17 : 29;
  for (let i = 0; i < issueNo.length; i++) h = (h * 31 + issueNo.charCodeAt(i)) | 0;
  return Math.abs(h);
}

function buildLog(game) {
  const draws = loadRaw(game).draws;   // 倒序：draws[0] 为最新一期
  const items = [];
  let sumR = 0, sumB = 0;

  for (let k = 0; k < WINDOW && k + 1 < draws.length; k++) {
    const target = draws[k];
    // 预测下一期时只能用「目标期之前」的数据，即从 k+1 开始（draws 为倒序）
    const past = draws.slice(k + 1);
    let adv;
    const origRandom = Math.random;
    Math.random = mulberry32(seedFor(game, target.i));
    try {
      adv = app.recommend(game, past);
    } catch (e) {
      console.error('[%s] 第 %s 期计算失败：%s', game, target.i, e.message);
      continue;
    } finally {
      Math.random = origRandom;
    }
    if (!adv || !adv.tickets || !adv.tickets.length) continue;
    const t = adv.tickets[0];
    const hr = t.r.filter((n) => target.r.indexOf(n) > -1).length;
    const hb = t.b.filter((n) => target.b.indexOf(n) > -1).length;
    sumR += hr;
    sumB += hb;
    items.push({ i: target.i, d: target.d, r: t.r, b: t.b, hr, hb });
  }

  return {
    window: items.length,
    avgR: items.length ? +(sumR / items.length).toFixed(2) : 0,
    avgB: items.length ? +(sumB / items.length).toFixed(2) : 0,
    items: items
  };
}

const out = {
  updated: new Date().toISOString().slice(0, 10),
  rndExpect: { ssq: 1.09, dlt: 0.71 },
  games: {}
};
GAMES.forEach((g) => {
  out.games[g] = buildLog(g);
  console.log('[%s] 近 %d 期平均命中：%d 红 %d 蓝',
    g, out.games[g].window, out.games[g].avgR, out.games[g].avgB);
});

fs.writeFileSync(OUT, JSON.stringify(out, null, 0) + '\n');
console.log('已写入 %s（%d 字节）', path.relative(ROOT, OUT), fs.statSync(OUT).size);
