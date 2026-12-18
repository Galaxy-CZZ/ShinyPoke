"""把道具对照表里填的图标，真正替换进游戏资源。

流程:
  1. 读 道具对照表.xlsx 的「图标」列（用户填的 raw_icon 文件名）
  2. 从 item_icon/pixel_icon 里找对应的 <名字>_pixel.png
  3. 复制到 assets/images/items/<原版图标名>.png
     —— 原版图标名来自 modifier-type.ts 里 modifierTypeInitObj 的第二个参数，
        游戏就是按这个名字加载的，覆盖同名文件即可，不用改代码。

用法:
    python battle\\scripts\\_apply_item_icons.py           # 预览
    python battle\\scripts\\_apply_item_icons.py --write   # 落地
"""

import io
import os
import re
import sys
import json
import shutil

BATTLE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROJ = os.path.join(os.path.dirname(BATTLE), "pokerogue-src")
SRC = os.path.join(PROJ, "src", "modifier", "modifier-type.ts")
ICON_DST = os.path.join(PROJ, "assets", "images", "items")
PIXEL_DIR = os.path.join(BATTLE, "item_icon", "pixel_icon")
TABLE = os.path.join(BATTLE, "scripts", "道具对照表.xlsx")
LOC = os.path.join(PROJ, "locales", "zh-Hans", "modifier-type.json")


def load_native_icons():
    """从 modifierTypeInitObj 里取出 每个道具 ID -> 原版图标名"""
    text = io.open(SRC, encoding="utf-8").read()
    start = text.find("const modifierTypeInitObj = Object.freeze({")
    if start < 0:
        sys.exit("找不到 modifierTypeInitObj")
    end = text.find("export type ModifierTypes", start)
    body = text[start:end if end > 0 else len(text)]

    pat = re.compile(r"^\s{2}([A-Z][A-Z0-9_]*):\s*\(\)\s*=>\s*new\s+(\w+)\(", re.M)
    matches = list(pat.finditer(body))
    out = {}
    for idx, m in enumerate(matches):
        key = m.group(1)
        chunk = body[m.start(): matches[idx + 1].start() if idx + 1 < len(matches) else len(body)]
        icon_m = re.search(r'"[a-z0-9_]+"', chunk)
        if icon_m:
            out[key] = icon_m.group(0).strip('"')
    return out


def read_table():
    try:
        import openpyxl
    except ImportError:
        sys.exit("需要 openpyxl")

    wb = openpyxl.load_workbook(TABLE, data_only=True)
    rows = []
    for ws in wb.worksheets:
        if ws.title == "说明":
            continue
        for i, row in enumerate(ws.iter_rows(values_only=True)):
            if i == 0:
                continue
            vals = ["" if c is None else str(c).strip() for c in row]
            if len(vals) < 6:
                continue
            rid = vals[0]
            if not re.fullmatch(r"[A-Z][A-Z0-9_]*", rid):
                continue
            rows.append({
                "id": rid,
                "cn": vals[1],
                "userIcon": vals[5],
            })
    return rows


def resolve_pixel(name):
    if not name:
        return ""
    n = name.strip()
    if n.lower().endswith(".png"):
        n = n[:-4]
    cand = n + "_pixel.png"
    if os.path.exists(os.path.join(PIXEL_DIR, cand)):
        return cand
    if os.path.exists(os.path.join(PIXEL_DIR, n + ".png")):
        return n + ".png"
    return ""


def main():
    write = "--write" in sys.argv

    native = load_native_icons()
    rows = read_table()
    print("表里 %d 行，其中 %d 行填了图标" % (len(rows), sum(1 for r in rows if r["userIcon"])))

    plan = []
    missing = []
    no_native = []

    for r in rows:
        if not r["userIcon"]:
            continue
        native_icon = native.get(r["id"])
        if not native_icon:
            no_native.append(r["id"])
            continue
        pix = resolve_pixel(r["userIcon"])
        if not pix:
            missing.append((r["id"], r["userIcon"]))
            continue
        plan.append((r["id"], r["cn"], pix, native_icon + ".png"))

    report = []
    report.append("=== 将替换 %d 个图标 ===" % len(plan))
    for rid, cn, pix, dst in plan:
        report.append("  %-30s %-42s -> items/%s" % (rid, pix, dst))
    io.open(os.path.join(BATTLE, "_icon_plan.txt"), "w", encoding="utf-8").write("\n".join(report))
    print("=== 将替换 %d 个图标（明细见 battle/_icon_plan.txt）===" % len(plan))

    if missing:
        print("\npixel_icon 里缺 %d 个:" % len(missing))
        for rid, ic in missing:
            print("  %-30s %s" % (rid, ic.encode("ascii", "replace").decode()))

    if no_native:
        print("\n这些 ID 在源码里找不到图标名（跳过）:")
        for rid in no_native:
            print("  " + rid)

    if not plan:
        print("\n没有可替换的图标。")
        return

    if not write:
        print("\n[dry-run] 加 --write 才会真正复制文件。")
        return

    # 备份原图标
    backup_dir = os.path.join(BATTLE, "item_icon", "_orig_backup")
    os.makedirs(backup_dir, exist_ok=True)

    copied = 0
    for rid, cn, pix, dst in plan:
        src = os.path.join(PIXEL_DIR, pix)
        target = os.path.join(ICON_DST, dst)

        # 第一次替换前先备份原文件
        bak = os.path.join(backup_dir, dst)
        if os.path.exists(target) and not os.path.exists(bak):
            shutil.copy2(target, bak)

        shutil.copy2(src, target)
        copied += 1

    print("\n已替换 %d 个图标 -> %s" % (copied, ICON_DST))
    print("原图标备份在 %s" % backup_dir)
    print("\n重新构建后生效:")
    print("  cd pokerogue-src && pnpm build && python scripts\\pack-release.py --no-zip")


if __name__ == "__main__":
    main()
