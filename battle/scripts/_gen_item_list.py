"""导出道具对照表到 battle/scripts/道具对照表.xlsx。

分类按真实继承链判断，而不是靠猜构造类名：

  可装备   X extends (间接) PokemonHeldItemModifier
  消耗品   X extends ConsumableModifier / ConsumablePokemonModifier / ConsumablePokemonMoveModifier
  全局     X extends PersistentModifier / LapsingPersistentModifier

数据来源:
  - 定义:   src/modifier/modifier-type.ts  (modifierTypeInitObj)
  - 继承:   src/modifier/modifier.ts       (class X extends Y)
  - 中文名: locales/zh-Hans/modifier-type.json
  - 图标:   assets/images/items/ICON.png

用户已有的改名 / 改描述 / 填图标，会被保留下来（从旧表读回）。
"""

import io
import os
import re
import sys
import json

BATTLE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROJ = os.path.join(os.path.dirname(BATTLE), "pokerogue-src")
LOC = os.path.join(PROJ, "locales", "zh-Hans")
SRC = os.path.join(PROJ, "src", "modifier", "modifier-type.ts")
MOD = os.path.join(PROJ, "src", "modifier", "modifier.ts")
ICON_DIR = os.path.join(PROJ, "assets", "images", "items")
PIXEL_DIR = os.path.join(BATTLE, "item_icon", "pixel_icon")
RAW_DIR = os.path.join(BATTLE, "item_icon", "raw_icon")
OUT = os.path.join(BATTLE, "scripts", "道具对照表.xlsx")

# 模板占位符对应的构造参数顺序（按 modifier-type.ts 里 new XxxType(...) 的位置）
PARAM_NAMES = {
    "ContactHeldItemTransferChanceModifierType": ["chancePercent"],
    "EnemyEndureChanceModifierType": ["chancePercent"],
    "EnemyAttackStatusEffectChanceModifierType": ["chancePercent", "statusEffect"],
    "ExpBoosterModifierType": ["boostPercent"],
    "PokemonExpBoosterModifierType": ["boostPercent"],
    "DoubleBattleChanceBoosterModifierType": ["battleCount"],
    "PokemonMoveAccuracyBoosterModifierType": ["accuracyAmount"],
    "PokemonLevelIncrementModifierType": ["levels"],
    "AllPokemonLevelIncrementModifierType": ["levels"],
    "PokemonBaseStatTotalModifierType": ["statValue"],
}

# 已知的父类模板（locale 里挂在父类名下的描述）
TEMPLATE_CTORS = (
    "PokemonHpRestoreModifierType",
    "PokemonReviveModifierType",
    "PokemonStatusHealModifierType",
    "PokemonPpRestoreModifierType",
    "PokemonAllMovePpRestoreModifierType",
    "AllPokemonFullReviveModifierType",
    "ExpBoosterModifierType",
    "MoneyRewardModifierType",
    "PokemonExpBoosterModifierType",
    "DoubleBattleChanceBoosterModifierType",
    "PokemonLevelIncrementModifierType",
    "AllPokemonLevelIncrementModifierType",
    "PokemonPpUpModifierType",
    "HealingBoosterModifierType",
    "ExpShareModifierType",
    "ExpBalanceModifierType",
    "PokemonFriendshipBoosterModifierType",
    "PokemonMoveAccuracyBoosterModifierType",
    "PokemonMultiHitModifierType",
    "ContactHeldItemTransferChanceModifierType",
    "TurnHeldItemTransferModifierType",
    "MoneyInterestModifierType",
    "MoneyMultiplierModifierType",
    "PokemonBaseStatTotalModifierType",
    "PokemonBaseStatFlatModifierType",
)


def load_json(name):
    return json.loads(io.open(os.path.join(LOC, name), encoding="utf-8").read())


def load_class_tree():
    """解析 modifier.ts / modifier-type.ts 里所有 class X extends Y"""
    tree = {}
    for path in (MOD, SRC):
        try:
            s = io.open(path, encoding="utf-8").read()
        except OSError:
            continue
        for m in re.finditer(r"class\s+(\w+)\s+extends\s+(\w+)", s):
            tree.setdefault(m.group(1), m.group(2))
    return tree


def base_chain(tree, cls):
    """
    收集 cls 的所有祖先 / 关联类名。

    不能只沿着 extends 一路往上走：XxxModifierType 的继承链是
    `XxxModifierType extends ModifierType`，到 ModifierType 就断了，
    而真正记录「这东西是消耗品还是携带道具」的继承关系在 XxxModifier 身上。
    所以同时沿两条路走：extends 关系 + Type/Modifier 同名对应。
    """
    chain = []
    seen = set()
    queue = [cls]
    while queue:
        c = queue.pop()
        if c in seen or not c:
            continue
        seen.add(c)
        chain.append(c)

        if c in tree:
            queue.append(tree[c])
        if c.endswith("TypeGenerator"):
            queue.append(c[: -len("TypeGenerator")])
        if c.endswith("Generator"):
            queue.append(c[: -len("Generator")])
        if c.endswith("Type"):
            queue.append(c[:-4])
    return chain


def categorize(tree, ctor):
    chain = base_chain(tree, ctor)

    # XxxModifierType 和 XxxModifier 是成对的：前者是「类型描述」，
    # 后者是「实际生效的 modifier」。继承关系记在后者身上，
    # 所以两边都要看。不加这步 PokemonHeldItemModifierType 会被判成全局。
    expanded = set()
    for c in chain:
        expanded.add(c)
        if c.endswith("Type"):
            expanded.add(c[:-4])
        if c.endswith("TypeGenerator"):
            expanded.add(c[: -len("TypeGenerator")])
        if c.endswith("Generator"):
            expanded.add(c[: -len("Generator")])

    if "PokemonHeldItemModifier" in expanded:
        return "held"
    if any(c.startswith("Consumable") for c in expanded):
        return "consumable"
    if "PersistentModifier" in expanded or "LapsingPersistentModifier" in expanded:
        return "global"
    return "global"


def parse_definitions(tree):
    text = io.open(SRC, encoding="utf-8").read()

    start = text.find("const modifierTypeInitObj = Object.freeze({")
    if start < 0:
        sys.exit("找不到 modifierTypeInitObj")
    end = text.find("export type ModifierTypes", start)
    body = text[start:end if end > 0 else len(text)]

    pat = re.compile(r"^\s{2}([A-Z][A-Z0-9_]*):\s*\(\)\s*=>\s*new\s+(\w+)\(", re.M)
    defs = []
    matches = list(pat.finditer(body))
    for idx, m in enumerate(matches):
        key = m.group(1)
        outer = m.group(2)
        chunk = body[m.start(): matches[idx + 1].start() if idx + 1 < len(matches) else len(body)]

        icon_m = re.search(r'"[a-z0-9_]+"', chunk)
        icon = icon_m.group(0).strip('"') if icon_m else ""

        all_m = re.findall(r"new\s+(\w+ModifierType|\w+ModifierTypeGenerator)\(", chunk)
        inner = all_m[-1] if all_m else outer

        # Type 类名和 Modifier 类名差一个 Type，逐个试着落到真实的类
        ctor = inner.replace("ModifierTypeGenerator", "Modifier")
        if ctor not in tree:
            ctor = inner.replace("ModifierType", "Modifier")
        if ctor not in tree:
            ctor = outer.replace("ModifierType", "Modifier")

        defs.append({
            "id": key,
            "icon": icon,
            "inner": inner,
            "ctor": ctor,
            "raw": chunk,
        })
    return defs


def main():
    tree = load_class_tree()
    defs = parse_definitions(tree)
    print("解析到 %d 个道具定义" % len(defs))

    names = load_json("modifier-type.json").get("ModifierType", {})

    # 收集 locale 里所有父类模板的描述，不要只挑白名单 ——
    # 漏一个模板那类道具的描述就整列空白。
    templates = {}
    for k, v in names.items():
        if isinstance(v, dict) and v.get("description"):
            templates[k] = v["description"]

    icons = set(os.listdir(ICON_DIR)) if os.path.isdir(ICON_DIR) else set()

    # 这几个没有统一模板，直接给一句功能说明
    FALLBACK_DESC = {
        "BERRY": "一颗树果。携带后在满足条件时自动使用，回复ＨＰ或解除异常状态。",
        "SPECIES_STAT_BOOSTER": "某个物种专属的强化道具，只有对应物种携带才生效。",
        "RARE_SPECIES_STAT_BOOSTER": "稀有物种专属强化道具，只有对应物种携带才生效。",
        "MYSTERY_ENCOUNTER_SHUCKLE_JUICE": "增加持有者的所有基础个体值。",
        "SILVER_POKEBALL": "提高稀有宝可梦的出现概率。",
    }

    def describe(d):
        direct = names.get(d["id"], {})
        if isinstance(direct, dict):
            desc = direct.get("description")
            if desc:
                return desc.replace("\\n", " ")

        candidates = [d["inner"], d["inner"].replace("Generator", ""), d["ctor"] + "Type"]
        for cls in candidates:
            tpl = templates.get(cls)
            if not tpl:
                continue

            args = []
            m = re.search(r"new\s+" + re.escape(d["inner"]) + r"\(([^)]*)\)", d["raw"])
            if m:
                for a in m.group(1).split(","):
                    a = a.strip()
                    if re.fullmatch(r"-?\d+", a):
                        args.append(int(a))

            txt = tpl
            pnames = PARAM_NAMES.get(cls, [])
            for idx, pname in enumerate(pnames):
                if idx < len(args):
                    txt = txt.replace("{{" + pname + "}}", str(args[idx]))

            if "{{restorePoints}}" in txt or "{{restorePercent}}" in txt:
                if len(args) >= 2:
                    txt = txt.replace("{{restorePoints}}", str(args[0]))
                    txt = txt.replace("{{restorePercent}}", str(args[1]))
                elif len(args) == 1:
                    if "{{restorePoints}}" in txt:
                        txt = txt.replace("{{restorePoints}}", str(args[0]))
                    else:
                        txt = txt.replace("{{restorePercent}}", str(args[0]))

            return txt.replace("\\n", " ")

        fb = FALLBACK_DESC.get(d["id"])
        if fb:
            return fb
        return ""
    rows = {"held": [], "global": [], "consumable": []}
    missing_icon = []

    for d in defs:
        cat = categorize(tree, d["ctor"])
        info = names.get(d["id"], {})
        cn = info.get("name", "") if isinstance(info, dict) else ""

        icon_file = "%s.png" % d["icon"] if d["icon"] else ""
        has_icon = icon_file in icons if icon_file else False
        if icon_file and not has_icon:
            missing_icon.append((d["id"], icon_file))

        is_gen = d["inner"].endswith("ModifierTypeGenerator")
        note = ""
        if is_gen:
            note = "动态生成，表里不能直接填中文名"
        if not cn:
            note = (note + "；" if note else "") + "源码里无固定中文名"

        rows[cat].append({
            "id": d["id"],
            "cn": cn,
            "desc": describe(d),
            "icon": d["icon"],        # 原版图标名，来自 modifierTypeInitObj 第二个参数
            "userIcon": "",           # 用户填的闪耀色彩素材名
            "ctor": d["ctor"],
            "note": note,
        })

    # ── 读回用户已有的编辑 ──
    user_edits = {}
    for cand in (os.path.join(BATTLE, "scripts", "道具对照表_new.xlsx"), OUT):
        if not os.path.exists(cand):
            continue
        try:
            import openpyxl
            wb = openpyxl.load_workbook(cand, data_only=True)
        except Exception:
            continue
        for ws in wb.worksheets:
            if ws.title == "说明":
                continue
            for i, row in enumerate(ws.iter_rows(values_only=True)):
                if i == 0:
                    continue
                vals = ["" if c is None else str(c).strip() for c in row]
                if len(vals) < 7:
                    continue
                rid = vals[0]
                if not re.fullmatch(r"[A-Z][A-Z0-9_]*", rid):
                    continue
                # 列序：0=ID 1=中文名 2=效果描述 3=图标文件名 4=图标路径 5=图标 6=构造类 7=备注
                # 老表的「图标」列在索引 5，第 6 列是构造类，别取错
                icon_col = vals[5] if len(vals) > 5 else ""
                if icon_col and not re.fullmatch(r"[\w.]+(?:ModifierType|Generator)", icon_col):
                    pass
                user_edits[rid] = {
                    "cn": vals[1],
                    "desc": vals[2],
                    "icon": icon_col,
                }
        break

    print("读回用户编辑 %d 条" % len(user_edits))

    for cat in rows:
        for r in rows[cat]:
            e = user_edits.get(r["id"])
            if not e:
                continue
            if e["cn"]:
                r["cn"] = e["cn"]
            if e["desc"]:
                r["desc"] = e["desc"]
            if e["icon"]:
                r["userIcon"] = e["icon"]

    # ── 检查重复 ──
    dup_icon = {}
    for cat in rows:
        for r in rows[cat]:
            if r["userIcon"]:
                dup_icon.setdefault(r["userIcon"].lower(), []).append(r["id"])
    dups = {k: v for k, v in dup_icon.items() if len(v) > 1}

    pixel_files = set(os.listdir(PIXEL_DIR)) if os.path.isdir(PIXEL_DIR) else set()

    def resolve_pixel(name):
        if not name:
            return ""
        n = name.strip()
        if not n.lower().endswith(".png"):
            n += ".png"
        if n in pixel_files:
            return n
        alt = n[:-4] + "_pixel.png"
        if alt in pixel_files:
            return alt
        return ""

    print()
    print("分类结果: 可装备 %d / 全局 %d / 消耗品 %d" % (
        len(rows["held"]), len(rows["global"]), len(rows["consumable"])))

    if missing_icon:
        print("\n原版图标缺失 %d 个（前 5）:" % len(missing_icon))
        for i, f in missing_icon[:5]:
            print("   %s -> %s" % (i, f))

    if dups:
        print("\n图标重复 %d 组:" % len(dups))
        for k, v in sorted(dups.items()):
            print("  %-42s %s" % (k, ", ".join(v)))

    no_pixel = []
    for cat in rows:
        for r in rows[cat]:
            if r["userIcon"] and not resolve_pixel(r["userIcon"]):
                no_pixel.append((r["id"], r["userIcon"]))
    if no_pixel:
        print("\npixel_icon 里找不到 %d 个:" % len(no_pixel))
        for rid, ic in no_pixel:
            print("  %-38s %s" % (rid, ic))

    # ── 写 xlsx ──
    try:
        import openpyxl
        from openpyxl.styles import Font, PatternFill, Alignment
        from openpyxl.utils import get_column_letter
    except ImportError:
        sys.exit("需要 openpyxl")

    wb = openpyxl.Workbook()
    wb.remove(wb.active)

    HEADERS = ["道具ID", "中文名", "效果描述", "图标文件名", "图标路径", "图标（填 raw_icon 里的名字）", "构造类", "备注"]
    WIDTHS = [30, 22, 62, 26, 34, 34, 34, 30]

    SHEETS = [
        ("可装备道具", "held"),
        ("全局道具", "global"),
        ("消耗品道具", "consumable"),
    ]

    for title, key in SHEETS:
        ws = wb.create_sheet(title)
        ws.append(HEADERS)
        for i, w in enumerate(WIDTHS, 1):
            ws.column_dimensions[get_column_letter(i)].width = w

        for c in ws[1]:
            c.font = Font(bold=True, color="FFFFFF")
            c.fill = PatternFill("solid", fgColor="C0504D")
            c.alignment = Alignment(horizontal="center", vertical="center")

        for r in sorted(rows[key], key=lambda x: x["id"]):
            icon_name = r["icon"]
            if icon_name and not icon_name.lower().endswith(".png"):
                icon_name += ".png"
            ws.append([
                r["id"],
                r["cn"],
                r["desc"],
                icon_name,          # 原版图标
                "images/items/%s" % icon_name if icon_name else "",
                r["userIcon"],      # 用户填的素材名
                r["ctor"],
                r["note"],
            ])

        for row in ws.iter_rows(min_row=2, min_col=3, max_col=3):
            for c in row:
                c.alignment = Alignment(wrap_text=True, vertical="top")

        ws.freeze_panes = "A2"

    ws = wb.create_sheet("说明", 0)
    ws.column_dimensions["A"].width = 110
    lines = [
        "道具对照表 — 说明",
        "",
        "本表由 battle/scripts/_gen_item_list.py 从源码生成。",
        "你在「中文名 / 效果描述 / 图标」列改的内容会保留，重新生成时会读回来。",
        "",
        "数据来源:",
        "  道具ID  / 构造类 -> src/modifier/modifier-type.ts 的 modifierTypeInitObj",
        "  中文名           -> locales/zh-Hans/modifier-type.json",
        "  分类             -> src/modifier/modifier.ts 的 class 继承链",
        "  图标             -> assets/images/items/ICON.png",
        "",
        "【三个分页的判定标准】",
        "  可装备道具   继承 PokemonHeldItemModifier —— 能挂在某只宝可梦身上",
        "  全局道具     继承 PersistentModifier —— 作用于整局或整支队伍",
        "  消耗品道具   继承 ConsumableModifier —— 用一次就没了",
        "",
        "【图标列怎么填】",
        "  填 battle/item_icon/raw_icon 里的文件名，不带 _pixel 后缀，也不带 .png。",
        "  例：填 Dear_Charm，脚本会去找 raw_icon/Dear_Charm.png，",
        "      并用 pixel_icon/Dear_Charm_pixel.png 作为游戏里的实际图标。",
        "  留空表示沿用原版图标。",
        "",
        "【自创道具】",
        "  1. src/modifier/modifier-type.ts 的 modifierTypeInitObj 里加一条",
        "  2. locales/zh-Hans/modifier-type.json 的 ModifierType 下加中文名和描述",
        "  3. 图标放进 assets/images/items/，文件名写进 modifierTypeInitObj 的第二个参数",
        "  4. 重跑本脚本",
    ]
    for i, t in enumerate(lines, 1):
        ws.cell(row=i, column=1, value=t)
    ws.cell(row=1, column=1).font = Font(bold=True, size=14)

    tmp = OUT + ".tmp"
    wb.save(tmp)
    try:
        if os.path.exists(OUT):
            os.remove(OUT)
        os.rename(tmp, OUT)
        print("\n已生成: %s" % OUT)
    except PermissionError:
        print("\n[!] 目标被占用，已写到 %s" % tmp)


if __name__ == "__main__":
    main()
