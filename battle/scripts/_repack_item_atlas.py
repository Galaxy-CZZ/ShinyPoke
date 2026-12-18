"""把替换过的道具图标重新贴进图集 assets/images/items.png。

游戏加载的是图集，不是单独 png。`assets/images/items/*.png` 那份只是源文件，
真正被画面用到的是 items.png + items.json 这一对。

每个图标在图集里的尺寸不一定是 32x32：图集做过 trim，很多是 15x15、15x22 这种。
所以流程是：读 items.json 拿到目标帧的 x/y/w/h，把新图标缩放到 w×h 贴进去。

用法:
    python battle\\scripts\\_repack_item_atlas.py           # 预览
    python battle\\scripts\\_repack_item_atlas.py --write   # 落地
"""

import io
import os
import sys
import json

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
TABLE = os.path.join(BATTLE, "scripts", "道具对照表.xlsx")
SRC = os.path.join(PROJ, "src", "modifier", "modifier-type.ts")


def load_native_icons():
    """道具 ID -> 原版图标名（也就是图集里的 frame filename）"""
    text = io.open(SRC, encoding="utf-8").read()
    start = text.find("const modifierTypeInitObj = Object.freeze({")
    end = text.find("export type ModifierTypes", start)
    body = text[start:end if end > 0 else len(text)]

    import re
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


def main():
    write = "--write" in sys.argv

    native = load_native_icons()
    rows = read_table_icons()

    atlas = Image.open(ATLAS_PNG).convert("RGBA")
    meta = json.loads(io.open(ATLAS_JSON, encoding="utf-8").read())
    frames = meta["textures"][0]["frames"]
    by_name = {f["filename"]: f for f in frames}

    plan = []
    missing_frame = []
    missing_src = []

    for r in rows:
        if not r["userIcon"]:
            continue
        icon_name = native.get(r["id"])
        if not icon_name:
            continue
        fr = by_name.get(icon_name)
        if not fr:
            missing_frame.append((r["id"], icon_name))
            continue
        src_path = os.path.join(ITEMS_DIR, icon_name + ".png")
        if not os.path.exists(src_path):
            missing_src.append((r["id"], icon_name))
            continue
        f = fr["frame"]
        plan.append((r["id"], icon_name, src_path, f["x"], f["y"], f["w"], f["h"]))

    report = []
    report.append("图集: %s  %s" % (os.path.basename(ATLAS_PNG), atlas.size))
    report.append("将贴入 %d 个图标" % len(plan))
    for rid, name, _src, x, y, w, h in plan:
        report.append("  %-30s %-22s @(%3d,%3d) %dx%d" % (rid, name, x, y, w, h))

    if missing_frame:
        report.append("")
        report.append("图集里找不到帧名:")
        for rid, n in missing_frame:
            report.append("  %-30s %s" % (rid, n))

    if missing_src:
        report.append("")
        report.append("源图缺失:")
        for rid, n in missing_src:
            report.append("  %-30s %s" % (rid, n))

    io.open(os.path.join(BATTLE, "_atlas_plan.txt"), "w", encoding="utf-8").write("\n".join(report))
    print("\n".join(report[:3]))
    print("明细见 battle/_atlas_plan.txt")

    if not plan:
        return

    if not write:
        print("\n[dry-run] 加 --write 才会改图集。")
        return

    # 备份原图集
    import shutil
    bak_dir = os.path.join(BATTLE, "item_icon", "_atlas_backup")
    os.makedirs(bak_dir, exist_ok=True)
    bak_png = os.path.join(bak_dir, "items.png")
    bak_json = os.path.join(bak_dir, "items.json")
    if not os.path.exists(bak_png):
        shutil.copy2(ATLAS_PNG, bak_png)
    if not os.path.exists(bak_json):
        shutil.copy2(ATLAS_JSON, bak_json)

    for rid, name, src_path, x, y, w, h in plan:
        icon = Image.open(src_path).convert("RGBA")

        # 目标帧多半不是正方形（15x22、17x31 这种），直接拉伸会变形。
        # 按比例塞进 w×h 再居中，宁可留透明边。
        ratio = min(w / icon.width, h / icon.height)
        nw = max(1, int(round(icon.width * ratio)))
        nh = max(1, int(round(icon.height * ratio)))
        if (nw, nh) != icon.size:
            icon = icon.resize((nw, nh), Image.LANCZOS)

        ox = x + (w - nw) // 2
        oy = y + (h - nh) // 2

        atlas.paste((0, 0, 0, 0), (x, y, x + w, y + h))
        atlas.paste(icon, (ox, oy), icon)

    atlas.convert("RGBA").save(ATLAS_PNG)
    print("\n已写回图集: %s" % ATLAS_PNG)
    print("原图集备份: %s / %s" % (bak_png, bak_json))
    print("\n重新构建后生效。")


if __name__ == "__main__":
    main()
