#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""增量更新双色球 / 大乐透开奖数据

用法：
    python3 tools/update_data.py                # 两个彩种一起更新（默认）
    python3 tools/update_data.py --game dlt     # 只更新大乐透
    python3 tools/update_data.py --verbose      # 打印抓取细节

数据源：500.com 历史开奖数据页
（福彩官网 cwl.gov.cn 接口会对境外/机房 IP 返回 403，GitHub Actions 上不可用，
  因此统一改用 500.com，本地和 CI 都能访问。）

说明：只做「增量合并」——从本地最新一期开始向后拉取，合并进 data/*.json，
      不会删除或覆盖已有的历史数据。
"""

import argparse
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

GAMES = {
    "ssq": {
        "path": "ssq", "file": "ssq.json", "name": "双色球",
        "red_cnt": 6, "blue_cnt": 1, "red_max": 33, "blue_max": 16, "has_blue2": True,
    },
    "dlt": {
        "path": "dlt", "file": "dlt.json", "name": "大乐透",
        "red_cnt": 5, "blue_cnt": 2, "red_max": 35, "blue_max": 12,
    },
}

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
                  "(KHTML, like Gecko) Chrome/120.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml",
}

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, "data")

ROW_RE = re.compile(r'<tr class="t_tr1">(.*?)</tr>', re.S)
TD_RE = re.compile(r'<td[^>]*>(.*?)</td>', re.S)
TAG_RE = re.compile(r'<[^>]+>')
COMMENT_RE = re.compile(r'<!--.*?-->', re.S)


def fetch_html(game, start_issue, end_issue="99999", retries=3):
    url = ("https://datachart.500.com/%s/history/newinc/history.php?"
           % game["path"]) + urllib.parse.urlencode({"start": start_issue, "end": end_issue})
    headers = dict(HEADERS)
    headers["Referer"] = "https://datachart.500.com/%s/history/history.shtml" % game["path"]

    last_err = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=30) as resp:
                raw = resp.read()
            for enc in ("utf-8", "gb18030"):
                try:
                    return raw.decode(enc)
                except UnicodeDecodeError:
                    continue
            return raw.decode("utf-8", "ignore")
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            if attempt < retries - 1:
                time.sleep(2 * (attempt + 1))
    raise RuntimeError("拉取 %s 第 %s 期起的数据失败：%s" % (game["name"], start_issue, last_err))


def to_int(value):
    try:
        return int(str(value).replace(",", "").strip() or 0)
    except (TypeError, ValueError):
        return 0


def cell_text(cell):
    return TAG_RE.sub("", cell).replace("\u00a0", " ").strip()


def parse_rows(html, game):
    records = []
    # 列结构：期号 + 前区 + 后区 [+ 快乐星期天] + 奖池 + 一等(注数/金额) + 二等(注数/金额) + 销售额 + 日期
    extra = 1 if game.get("has_blue2") else 0
    need = 1 + game["red_cnt"] + game["blue_cnt"] + extra + 7
    for row in ROW_RE.findall(html):
        row = COMMENT_RE.sub("", row)
        cells = [cell_text(c) for c in TD_RE.findall(row)]
        if len(cells) < need:
            continue
        code = cells[0]
        if not re.fullmatch(r"\d{5}", code):
            continue
        reds = sorted(to_int(cells[i]) for i in range(1, 1 + game["red_cnt"]))
        blues = sorted(to_int(cells[i]) for i in range(1 + game["red_cnt"],
                                                    1 + game["red_cnt"] + game["blue_cnt"]))
        if len(set(reds)) != game["red_cnt"] or not all(1 <= n <= game["red_max"] for n in reds):
            continue
        if len(set(blues)) != game["blue_cnt"] or not all(1 <= n <= game["blue_max"] for n in blues):
            continue
        base = 1 + game["red_cnt"] + game["blue_cnt"] + extra
        records.append({
            "i": code,
            "d": cells[base + 6],
            "r": reds,
            "b": blues,
            "p": to_int(cells[base]),
            "f": [to_int(cells[base + 1]), to_int(cells[base + 2])],
            "t": [to_int(cells[base + 3]), to_int(cells[base + 4])],
            "s": to_int(cells[base + 5]),
        })
    return records


def update_game(key, verbose=False):
    game = GAMES[key]
    path = os.path.join(DATA_DIR, game["file"])
    if not os.path.exists(path):
        print("[%s] 找不到 %s，跳过" % (game["name"], path))
        return False

    with open(path, "r", encoding="utf-8") as fp:
        store = json.load(fp)

    draws = store["draws"]
    known = set(d["i"] for d in draws)
    latest = draws[0]

    html = fetch_html(game, latest["i"])
    fetched = parse_rows(html, game)
    if verbose:
        print("[%s] 从第 %s 期起解析到 %d 条" % (game["name"], latest["i"], len(fetched)))

    new_draws = sorted([r for r in fetched if r["i"] not in known],
                       key=lambda d: d["i"], reverse=True)

    # 最新一期刚开奖时，奖池/奖金可能还没公布（值为 0），这里补全
    refreshed = None
    if fetched:
        by_issue = {r["i"]: r for r in fetched}
        top = draws[0]
        cand = by_issue.get(top["i"])
        if cand and not top.get("p") and cand.get("p"):
            refreshed = cand

    if not new_draws and not refreshed:
        print("[%s] 已是最新：第 20%s 期（%s）" % (game["name"], latest["i"], latest["d"]))
        return False

    if refreshed:
        draws = [refreshed if d["i"] == refreshed["i"] else d for d in draws]

    merged = sorted(draws + new_draws, key=lambda d: d["i"], reverse=True)
    store["draws"] = merged
    store["meta"] = {
        "name": game["name"],
        "source": store["meta"].get("source", ""),
        "count": len(merged),
        "first": merged[-1]["d"],
        "latest": merged[0]["d"],
        "latestIssue": "20" + merged[0]["i"],
        "generatedAt": time.strftime("%Y-%m-%d"),
    }
    with open(path, "w", encoding="utf-8") as fp:
        json.dump(store, fp, ensure_ascii=False, separators=(",", ":"))

    print("[%s] 新增 %d 期%s，最新第 20%s 期（%s %s + %s）" % (
        game["name"], len(new_draws), "（并补全最新一期奖金）" if refreshed else "",
        merged[0]["i"], merged[0]["d"],
        " ".join("%02d" % n for n in merged[0]["r"]),
        " ".join("%02d" % n for n in merged[0]["b"])))
    for rec in new_draws:
        print("  + 20%s  %s  %s + %s" % (
            rec["i"], rec["d"],
            " ".join("%02d" % n for n in rec["r"]),
            " ".join("%02d" % n for n in rec["b"])))
    return True


def main():
    parser = argparse.ArgumentParser(description="增量更新双色球 / 大乐透开奖数据")
    parser.add_argument("--game", choices=["ssq", "dlt", "all"], default="all")
    parser.add_argument("--verbose", action="store_true")
    args = parser.parse_args()

    keys = list(GAMES.keys()) if args.game == "all" else [args.game]
    changed = False
    for key in keys:
        try:
            changed = update_game(key, args.verbose) or changed
        except RuntimeError as exc:
            print("[错误] %s" % exc)
            sys.exit(1)
    sys.exit(0 if changed else 0)


if __name__ == "__main__":
    main()
