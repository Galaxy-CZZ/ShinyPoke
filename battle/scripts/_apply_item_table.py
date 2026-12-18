"""把《道具对照表_new.xlsx》里改过的中文名 / 描述 / 图标应用回游戏。

用法（在 workspace 根目录）:
    python battle\\scripts\\_apply_item_table.py            # 预览，不改任何文件
    python battle\\scripts\\_apply_item_table.py --write    # 真正写入

表里认这几列（列名不完全一致也能匹配，见 COLUMN_ALIASES）:
    道具ID        必填，用来定位是哪个道具
    中文名        改了就覆盖 locale 里的 name
    效果描述      非空就覆盖 locale 里的 description
    图标文件名    填 pixel_icon 里的文件名（可带可不带 _pixel 后缀）
                  会复制到 assets/images/items/<图标名>

改名只动 locales/zh-Hans/modifier-type.json，不影响存档（存档存的是道具 ID）。
"""

import io
import os
import re
import sys
import json
import shutil

BATTLE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROJ = os.path.join(os.path.dirname(BATTLE), "pokerogue-src")
LOC = os.path.join(PROJ, "locales", "zh-Hans", "modifier-type.json")
ICON_SRC = os.path.join(BATTLE, "item_icon", "pixel_icon")
ICON_DST = os.path.join(PROJ, "assets", "images", "items")

TABLES = [
    os.path.join(BATTLE, "scripts", "道具对照表.xlsx"),
    os.path.join(BATTLE, "scripts", "道具对照表_new.xlsx"),
]

COLUMN_ALIASES = {
    "id": ["道具ID", "ID", "id"],
    "name": ["中文名", "新中文名", "名称"],
    # 表里的「效果描述」直接写进 locale。
    # 注意：对伤药这类共用模板的道具，写进去的会是代入参数后的成品，
    # 之后改源码里的数值（比如伤药从 20 改成 30）不会自动反映到文案上，
    # 需要重跑 _gen_item_list.py 再 _apply_item_table.py 刷新一次。
    "desc": ["效果描述", "新效果描述", "描述"],
    # 图标由 _apply_item_icons.py 处理，这里不读
    "icon": [],
}


def find_table():
    for p in TABLES:
        if os.path.exists(p):
            try:
                with open(p, "rb"):
                    pass
                return p
            except PermissionError:
                print("[!] %s 被占用，尝试下一个" % os.path.basename(p))
    return None


def pick_col(header, keys):
    for k in keys:
        if k in header:
            return header.index(k)
    return -1


def read_rows(path):
    try:
        import openpyxl
    except ImportError:
        sys.exit("需要 openpyxl")
    wb = openpyxl.load_workbook(path, data_only=True)
    out = []
    for ws in wb.worksheets:
        if ws.title in ("说明",):
            continue
        rows = list(ws.iter_rows(values_only=True))
        if not rows:
            continue
        header = [("" if c is None else str(c).strip()) for c in rows[0]]
        ci = pick_col(header, COLUMN_ALIASES["id"])
        cn = pick_col(header, COLUMN_ALIASES["name"])
        cd = pick_col(header, COLUMN_ALIASES["desc"])
        cc = pick_col(header, COLUMN_ALIASES["icon"])
        if ci < 0:
            continue
        for r in rows[1:]:
            vals = [("" if c is None else str(c).strip()) for c in r]
            rid = vals[ci] if ci < len(vals) else ""
            if not rid or not re.fullmatch(r"[A-Z][A-Z0-9_]*", rid):
                continue
            out.append({
                "sheet": ws.title,
                "id": rid,
                "name": vals[cn] if 0 <= cn < len(vals) else "",
                "desc": vals[cd] if 0 <= cd < len(vals) else "",
                "icon": vals[cc] if 0 <= cc < len(vals) else "",
            })
    return out


def normalize_icon(raw):
    """把表里填的图标名规整成 pixel_icon 里的实际文件名"""
    if not raw:
        return ""
    name = os.path.basename(raw.strip())
    if not name:
        return ""
    if not name.lower().endswith(".png"):
        name += ".png"
    if os.path.exists(os.path.join(ICON_SRC, name)):
        return name
    # 没写 _pixel 的话补上试试
    if "_pixel" not in name:
        alt = name[:-4] + "_pixel.png"
        if os.path.exists(os.path.join(ICON_SRC, alt)):
            return alt
    return ""


def main():
    write = "--write" in sys.argv

    table = find_table()
    if not table:
        sys.exit("找不到可读的道具对照表")
    print("读取: %s" % os.path.basename(table))

    rows = read_rows(table)
    print("读到 %d 行道具" % len(rows))

    locale = json.loads(io.open(LOC, encoding="utf-8").read())
    mt = locale.get("ModifierType", {})

    name_changes = []
    desc_changes = []
    icon_changes = []
    unknown = []

    for r in rows:
        rid = r["id"]
        entry = mt.get(rid)
        if entry is None:
            # 球类 / 生成器类的名字不在 ModifierType 里，跳过
            unknown.append(rid)
            continue
        if not isinstance(entry, dict):
            entry = {"name": str(entry)}
            mt[rid] = entry

        old = entry.get("name", "")
        new = r["name"]
        if new and new != old:
            name_changes.append((rid, old, new))
            entry["name"] = new

        oldd = entry.get("description", "")
        newd = r["desc"]
        if newd and newd != oldd:
            desc_changes.append((rid, newd[:30]))
            entry["description"] = newd

        icon = normalize_icon(r["icon"])
        if icon:
            icon_changes.append((rid, icon))

    # ── 报告（写文件，避开终端 GBK 编码）──
    report = []
    report.append("读取: %s" % os.path.basename(table))
    report.append("改名 %d 项:" % len(name_changes))
    for rid, o, n in name_changes:
        report.append("  %-28s %s -> %s" % (rid, o or "(空)", n))
    io.open(os.path.join(BATTLE, "_apply_report.txt"), "w", encoding="utf-8").write("\n".join(report))
    print("改名 %d 项（明细见 battle/_apply_report.txt）" % len(name_changes))

    if desc_changes:
        with io.open(os.path.join(BATTLE, "_apply_report.txt"), "a", encoding="utf-8") as fh:
            fh.write("\n改描述 %d 项:\n" % len(desc_changes))
            for rid, d in desc_changes:
                fh.write("  %-28s %s...\n" % (rid, d))
        print("改描述 %d 项" % len(desc_changes))

    if icon_changes:
        with io.open(os.path.join(BATTLE, "_apply_report.txt"), "a", encoding="utf-8") as fh:
            fh.write("\n换图标 %d 项:\n" % len(icon_changes))
            for rid, ic in icon_changes:
                fh.write("  %-28s -> %s\n" % (rid, ic))
        print("换图标 %d 项" % len(icon_changes))

    if unknown:
        with io.open(os.path.join(BATTLE, "_apply_report.txt"), "a", encoding="utf-8") as fh:
            fh.write("\n不在 ModifierType 下的 ID:\n")
            for u in unknown:
                fh.write("  " + u + "\n")
        print("有 %d 个 ID 不在 ModifierType 下" % len(unknown))

    if not (name_changes or desc_changes or icon_changes):
        print("\n没有需要应用的改动。")
        return

    if not write:
        print("\n[dry-run] 加 --write 才会真正写入。")
        return

    # ── 写入 ──
    io.open(LOC, "w", encoding="utf-8").write(
        json.dumps(locale, ensure_ascii=False, indent=2) + "\n"
    )
    print("\n已更新: %s" % LOC)

    # 图标不在这里处理：它要换成「原版图标名」而不是「用户填的名字」，
    # 而且游戏读的是图集不是单文件。统一交给 _apply_item_icons.py
    # 和 _repack_item_atlas.py。
    if icon_changes:
        print("图标请另外跑 _apply_item_icons.py --write 和 _repack_item_atlas.py --write")

    print("\n完成。重新构建后生效：pnpm build && python scripts\\pack-release.py --no-zip")


if __name__ == "__main__":
    main()
