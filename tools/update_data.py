#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""增量更新双色球开奖数据 data/ssq.json

用法：
    python3 tools/update_data.py          # 增量更新（推荐，日常用这个）
    python3 tools/update_data.py --pages 5 --verbose

数据来源：中国福利彩票官方网站开奖公告接口。
注意：官网接口只提供 2013 年以后的记录，所以本脚本只做「增量合并」，
      不会删除或覆盖 data/ssq.json 里更早（2003 年起）的历史数据。
"""

import argparse
import json
import os
import sys
import time
import urllib.request
import urllib.parse

BASE = "https://www.cwl.gov.cn/cwl_admin/front/cwlkj/search/kjxx/findDrawNotice"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
                  "(KHTML, like Gecko) Chrome/120.0 Safari/537.36",
    "Referer": "https://www.cwl.gov.cn/ygkj/wqkjgg/",
    "Accept": "application/json, text/plain, */*",
}

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_FILE = os.path.join(ROOT, "data", "ssq.json")


def fetch_page(page_no, page_size=30, retries=3):
    url = BASE + "?" + urllib.parse.urlencode({
        "name": "ssq",
        "issueCount": "",
        "pageNo": page_no,
        "pageSize": page_size,
        "systemType": "PC",
    })
    last_err = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=20) as resp:
                payload = json.loads(resp.read().decode("utf-8"))
            if payload.get("state") != 0:
                raise RuntimeError("接口返回异常: %s" % payload.get("message"))
            return payload
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            if attempt < retries - 1:
                time.sleep(1.5 * (attempt + 1))
    raise RuntimeError("拉取第 %d 页失败: %s" % (page_no, last_err))


def to_int(value):
    try:
        return int(str(value).replace(",", "").strip() or 0)
    except (TypeError, ValueError):
        return 0


def normalize(item):
    """把官网接口的一条记录转成本地紧凑格式。"""
    code = str(item.get("code", "")).strip()
    if len(code) != 7 or not code.isdigit():
        return None
    reds = sorted(int(x) for x in str(item.get("red", "")).split(",") if x.strip().isdigit())
    blue = to_int(item.get("blue"))
    if len(reds) != 6 or not (1 <= blue <= 16):
        return None

    first = [0, 0]
    second = [0, 0]
    for grade in item.get("prizegrades") or []:
        gtype = to_int(grade.get("type"))
        if gtype == 1:
            first = [to_int(grade.get("typenum")), to_int(grade.get("typemoney"))]
        elif gtype == 2:
            second = [to_int(grade.get("typenum")), to_int(grade.get("typemoney"))]

    return {
        "i": code[-5:],                       # 本地统一用 5 位期号（26xxx / 03xxx）
        "d": str(item.get("date", ""))[:10],
        "r": reds,
        "b": blue,
        "p": to_int(item.get("poolmoney")),
        "f": first,
        "t": second,
        "s": to_int(item.get("sales")),
    }


def main():
    parser = argparse.ArgumentParser(description="增量更新双色球开奖数据")
    parser.add_argument("--pages", type=int, default=3, help="最多向官网追溯多少页（每页 30 期），默认 3")
    parser.add_argument("--verbose", action="store_true", help="打印每一页的抓取情况")
    args = parser.parse_args()

    if not os.path.exists(DATA_FILE):
        sys.exit("找不到 %s，请先放回原始数据文件" % DATA_FILE)

    with open(DATA_FILE, "r", encoding="utf-8") as fp:
        store = json.load(fp)

    draws = store["draws"]
    known = set(d["i"] for d in draws)
    latest_issue = draws[0]["i"]

    fetched = {}
    reached_known = False
    for page_no in range(1, args.pages + 1):
        payload = fetch_page(page_no)
        rows = payload.get("result") or []
        if args.verbose:
            print("  第 %d 页：%d 条，total=%s" % (page_no, len(rows), payload.get("total")))
        if not rows:
            break
        for item in rows:
            rec = normalize(item)
            if not rec:
                continue
            if rec["i"] in known:
                reached_known = True
                continue
            fetched[rec["i"]] = rec
        # 已经碰到本地已有的期号，说明增量部分抓完了
        if reached_known:
            break
        time.sleep(0.6)  # 轻微限速，避免给官网接口压力

    new_draws = [fetched[k] for k in sorted(fetched.keys(), reverse=True)]
    if not new_draws:
        print("已是最新：第 20%s 期（%s），无需更新。" % (latest_issue, draws[0]["d"]))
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
