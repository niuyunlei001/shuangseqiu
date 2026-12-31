#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""增量更新双色球开奖数据 data/ssq.json

用法：
    python3 tools/update_data.py          # 增量更新（推荐，日常用这个）
    python3 tools/update_data.py --verbose

数据源：500.com 双色球历史数据页
（福彩官网 cwl.gov.cn 的接口会对境外/机房 IP 返回 403，GitHub Actions 上不可用，
  因此改用 500.com，本地和 CI 都能访问。）

说明：只做「增量合并」——从本地最新一期开始向后拉取，合并进 data/ssq.json，
      不会删除或覆盖已有的历史数据。
"""

import argparse
import json
import os
import re
import sys
import time
import urllib.request
import urllib.parse

BASE = "https://datachart.500.com/ssq/history/newinc/history.php"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
                  "(KHTML, like Gecko) Chrome/120.0 Safari/537.36",
    "Referer": "https://datachart.500.com/ssq/history/history.shtml",
    "Accept": "text/html,application/xhtml+xml",
}

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_FILE = os.path.join(ROOT, "data", "ssq.json")

ROW_RE = re.compile(r'<tr class="t_tr1">(.*?)</tr>', re.S)
TD_RE = re.compile(r'<td[^>]*>(.*?)</td>', re.S)
TAG_RE = re.compile(r'<[^>]+>')
COMMENT_RE = re.compile(r'<!--.*?-->', re.S)


def fetch_html(start_issue, end_issue="99999", retries=3):
    url = BASE + "?" + urllib.parse.urlencode({"start": start_issue, "end": end_issue})
    last_err = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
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
    raise RuntimeError("拉取 %s 起的数据失败：%s" % (start_issue, last_err))


def to_int(value):
    try:
        return int(str(value).replace(",", "").strip() or 0)
    except (TypeError, ValueError):
        return 0


def cell_text(cell):
    return TAG_RE.sub("", cell).replace("\u00a0", " ").strip()


def parse_rows(html):
    """解析 500.com 历史数据表格，返回本地紧凑格式的记录列表。"""
    records = []
    for row in ROW_RE.findall(html):
        row = COMMENT_RE.sub("", row)  # 去掉被注释掉的占位单元格
        cells = [cell_text(c) for c in TD_RE.findall(row)]
        if len(cells) < 16:
            continue
        code = cells[0]
        if not re.fullmatch(r"\d{5}", code):
            continue
        reds = sorted(to_int(cells[i]) for i in range(1, 7))
        blue = to_int(cells[7])
        if len(set(reds)) != 6 or not all(1 <= n <= 33 for n in reds) or not (1 <= blue <= 16):
            continue
        records.append({
            "i": code,
            "d": cells[15],
            "r": reds,
            "b": blue,
            "p": to_int(cells[9]),
            "f": [to_int(cells[10]), to_int(cells[11])],
            "t": [to_int(cells[12]), to_int(cells[13])],
            "s": to_int(cells[14]),
        })
    return records


def main():
    parser = argparse.ArgumentParser(description="增量更新双色球开奖数据")
    parser.add_argument("--verbose", action="store_true", help="打印抓取细节")
    args = parser.parse_args()

    if not os.path.exists(DATA_FILE):
        sys.exit("找不到 %s，请先放回原始数据文件" % DATA_FILE)

    with open(DATA_FILE, "r", encoding="utf-8") as fp:
        store = json.load(fp)

    draws = store["draws"]
    known = set(d["i"] for d in draws)
    latest = draws[0]

    html = fetch_html(latest["i"])
    fetched = parse_rows(html)
    if args.verbose:
        print("  从第 %s 期起共解析到 %d 条记录" % (latest["i"], len(fetched)))

    new_draws = [r for r in fetched if r["i"] not in known]
    new_draws.sort(key=lambda d: d["i"], reverse=True)

    if not new_draws:
        print("已是最新：第 20%s 期（%s），无需更新。" % (latest["i"], latest["d"]))
        return

    merged = sorted(draws + new_draws, key=lambda d: d["i"], reverse=True)
    store["draws"] = merged
    store["meta"] = {
        "source": store["meta"].get("source", "中国福利彩票官方开奖公告"),
        "count": len(merged),
        "first": merged[-1]["d"],
        "latest": merged[0]["d"],
        "latestIssue": "20" + merged[0]["i"],
        "generatedAt": time.strftime("%Y-%m-%d"),
    }

    with open(DATA_FILE, "w", encoding="utf-8") as fp:
        json.dump(store, fp, ensure_ascii=False, separators=(",", ":"))

    print("新增 %d 期，最新为第 20%s 期（%s %s + %s）" % (
        len(new_draws),
        merged[0]["i"],
        merged[0]["d"],
        " ".join("%02d" % n for n in merged[0]["r"]),
        "%02d" % merged[0]["b"],
    ))
    for rec in new_draws:
        print("  + 20%s  %s  %s + %02d" % (
            rec["i"], rec["d"],
            " ".join("%02d" % n for n in rec["r"]), rec["b"]))


if __name__ == "__main__":
    main()
