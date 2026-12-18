"""把道具图标重建进图集，并把整个图集升级到 48x48 网格。

为什么重建而不是贴图：
  原图集是紧凑排布的，每帧尺寸不同（12x17 到 25x24 不等），
  直接把某个帧换成更大的内容会和相邻帧重叠。所以只能整张重排。

策略：
  - 网格统一 48x48
  - 用户换过图标的道具：用 pixel_icon 里的 48x48 成品
  - 其余图标：从旧图集抠出原尺寸，等比放大放进 48x48 格子（居中）
  - json 全部改成 trimmed=false / sourceSize=48x48，坐标按新网格算

用法:
    python battle\\scripts\\_rebuild_item_atlas.py           # 预览
    python battle\\scripts\\_rebuild_item_atlas.py --write   # 落地
"""

import io
import os
import re
import sys
import json
import math

try:
    from PIL import Image
except ImportError:
    sys.exit("需要 Pillow")

BATTLE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROJ = os.path.join(os.path.dirname(BATTLE), "pokerogue-src")
ATLAS_DIR = os.path.join(PROJ, "assets", "images")
ATLAS_PNG = os.path.join(ATLAS_DIR, "items.png")
ATLAS_JSON = os.path.join(ATLAS_DIR, "items.json")
ITEMS_DIR = os.path.join(ATLAS_DIR, "items")
PIXEL_DIR = os.path.join(BATTLE, "item_icon", "pixel_icon")
TABLE = os.path.join(BATTLE, "scripts", "道具对照表.xlsx")
SRC = os.path.join(PROJ, "src", "modifier", "modifier-type.ts")

CELL = 48
COLS = 24          # 24 * 48 = 1152，行数按帧数自动算


def load_native_icons():
    """道具 ID -> 原版图标名（图集里的 frame filename）"""
    text = io.open(SRC, encoding="utf-8").read()
    start = text.find("const modifierTypeInitObj = Object.freeze({")
    end = text.find("export type ModifierTypes", start)
    body = text[start:end if end > 0 else len(text)]

    pat = re.compile(r"^\s{2}([A-Z][A-Z0-9_]*):\s*\(\)\s*=>\s*new\s+(\w+)\(", re.M)
    matches = list(pat.finditer(body))
    out = {}
    for idx, m in enumerate(matches):
        chunk = body[m.start(): matches[idx + 1].start() if idx + 1 < len(matches) else len(body)]
        icon_m = re.search(r'"[a-z0-9_]+"', chunk)
        if icon_m:
            out[m.group(1)] = icon_m.group(0).strip('"')
    return out


def read_table_icons():
    import openpyxl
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
            rows.append({"id": vals[0], "userIcon": vals[5]})
    return rows


def resolve_pixel(name):
    if not name:
        return ""
    n = name.strip()
    if n.lower().endswith(".png"):
        n = n[:-4]
    for cand in (n + "_pixel.png", n + ".png"):
        if os.path.exists(os.path.join(PIXEL_DIR, cand)):
            return os.path.join(PIXEL_DIR, cand)
    return ""


def fit_into(icon, size):
    """等比缩放后居中放进 size×size 的透明画布"""
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    if icon.width == 0 or icon.height == 0:
        return canvas
    ratio = min(size / icon.width, size / icon.height)
    nw = max(1, int(round(icon.width * ratio)))
    nh = max(1, int(round(icon.height * ratio)))
    if (nw, nh) != icon.size:
        icon = icon.resize((nw, nh), Image.LANCZOS)
    canvas.paste(icon, ((size - nw) // 2, (size - nh) // 2), icon)
    return canvas


def main():
    write = "--write" in sys.argv

    atlas = Image.open(ATLAS_PNG).convert("RGBA")
    meta = json.loads(io.open(ATLAS_JSON, encoding="utf-8").read())
    old_frames = meta["textures"][0]["frames"]

    native = load_native_icons()
    rows = read_table_icons()

    # 用户换过图标的道具 -> 目标帧名
    replaced = {}
    for r in rows:
        if not r["userIcon"]:
            continue
        icon_name = native.get(r["id"])
        if not icon_name:
            continue
        src = resolve_pixel(r["userIcon"])
        if src:
            replaced[icon_name] = src

    print("图集原始帧数: %d" % len(old_frames))
    print("需要替换的图标: %d" % len(replaced))

    # 抠出每一帧的现有内容，再统一放进 48x48 格子
    cells = []
    for fr in old_frames:
        name = fr["filename"]
        f = fr["frame"]
        old = atlas.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"]))

        if name in replaced:
            new_icon = Image.open(replaced[name]).convert("RGBA")
            cell = fit_into(new_icon, CELL)
            tag = "新"
        else:
            cell = fit_into(old, CELL)
            tag = "原"
        cells.append((name, cell, tag))

    rows_n = max(1, math.ceil(len(cells) / COLS))
    new_w = COLS * CELL
    new_h = rows_n * CELL
    print("新图集尺寸: %dx%d (%d 行 x %d 列)" % (new_w, new_h, rows_n, COLS))

    out = Image.new("RGBA", (new_w, new_h), (0, 0, 0, 0))
    new_frames = []
    for i, (name, cell, tag) in enumerate(cells):
        col = i % COLS
        row = i // COLS
        x = col * CELL
        y = row * CELL
        out.paste(cell, (x, y), cell)
        new_frames.append({
            "filename": name,
            "rotated": False,
            "trimmed": False,
            "sourceSize": {"w": CELL, "h": CELL},
            "spriteSourceSize": {"x": 0, "y": 0, "w": CELL, "h": CELL},
            "frame": {"x": x, "y": y, "w": CELL, "h": CELL},
        })

    new_meta = {
        "textures": [{
            "image": "items.png",
            "format": "RGBA8888",
            "size": {"w": new_w, "h": new_h},
            "scale": 1,
            "frames": new_frames,
        }],
        "meta": meta.get("meta", {}),
    }

    report = []
    report.append("旧图集 %s，%d 帧" % (atlas.size, len(old_frames)))
    report.append("新图集 %dx%d，%d 帧，格子 %dx%d" % (new_w, new_h, len(new_frames), CELL, CELL))
    report.append("替换 %d 个：" % len(replaced))
    for name, src in sorted(replaced.items()):
        report.append("  %-24s <- %s" % (name, os.path.basename(src)))
    io.open(os.path.join(BATTLE, "_rebuild_plan.txt"), "w", encoding="utf-8").write("\n".join(report))
    print("\n".join(report[:3]))
    print("明细见 battle/_rebuild_plan.txt")

    if not write:
        print("\n[dry-run] 加 --write 才会重建图集。")
        return

    bak_dir = os.path.join(BATTLE, "item_icon", "_atlas_backup_48")
    os.makedirs(bak_dir, exist_ok=True)
    import shutil
    if os.path.exists(ATLAS_PNG) and not os.path.exists(os.path.join(bak_dir, "items.png")):
        shutil.copy2(ATLAS_PNG, os.path.join(bak_dir, "items.png"))
    if os.path.exists(ATLAS_JSON) and not os.path.exists(os.path.join(bak_dir, "items.json")):
        shutil.copy2(ATLAS_JSON, os.path.join(bak_dir, "items.json"))

    out.save(ATLAS_PNG)
    io.open(ATLAS_JSON, "w", encoding="utf-8").write(json.dumps(new_meta, ensure_ascii=False))
    print("\n已写回:")
    print("  %s" % ATLAS_PNG)
    print("  %s" % ATLAS_JSON)
    print("原图集备份: %s" % bak_dir)
    print("\n重新构建后生效。")


if __name__ == "__main__":
    main()
