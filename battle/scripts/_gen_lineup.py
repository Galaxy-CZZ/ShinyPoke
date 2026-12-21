"""把《偶像战编排表.xlsx》转成 pokerogue 的阵容配置。

用法（在 workspace 根目录）:
    python battle\\scripts\\_gen_lineup.py

填表规则见 xlsx 的「说明」页。这里额外支持两列（如果表里有）:
    太晶属性1 / 太晶属性2   填属性中文名，如「飞行」
    携带道具1 / 携带道具2   填道具中文名，如「吃剩的东西」

精灵列支持形态前缀:
    极巨化喷火龙   -> 喷火龙 + GIGANTAMAX 形态
    超级喷火龙     -> 喷火龙 + MEGA 形态
    直接写物种名   -> 默认形态
"""

import io
import os
import re
import json
import sys

BATTLE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROJ = os.path.join(os.path.dirname(BATTLE), "pokerogue-src")
LOC = os.path.join(PROJ, "locales", "zh-Hans")
XLSX = os.path.join(BATTLE, "scripts", "偶像战编排表.xlsx")
OUT = os.path.join(PROJ, "src", "data", "trainers", "idol-battle-lineup.ts")
VARIANT_OUT = os.path.join(PROJ, "src", "data", "trainers", "idol-battle-variant-lineups.ts")


def load_json(name):
    return json.loads(io.open(os.path.join(LOC, name), encoding="utf-8").read())


# ── 中文 → id ────────────────────────────────────────────
poke = load_json("pokemon.json")
SPECIES_BY_CN = {}
# 短 key 优先：ponyta 要盖过 galarPonyta，否则「小火马」会被映射成地区形态
for _en, _cn in sorted(poke.items(), key=lambda kv: (len(kv[0]), kv[0])):
    if isinstance(_cn, str) and _cn:
        _sid = re.sub(r"([a-z0-9])([A-Z])", r"\1_\2", _en).replace("-", "_").replace(" ", "_").upper()
        SPECIES_BY_CN.setdefault(_cn, _sid)
        SPECIES_BY_CN.setdefault(_cn.replace(" ", ""), _sid)

# 地区形态是独立的 SpeciesId（ALOLA_NINETALES / HISUI_ZOROARK / GALAR_PONYTA …），
# 但它们的中文名跟本家一样，上面的短名优先会把它们盖掉，所以单独记一份。
REGION_SPECIES = {}
for _en, _cn in poke.items():
    if not isinstance(_cn, str) or not _cn:
        continue
    for _reg in ("alola", "hisui", "galar", "paldea"):
        if _en.lower().startswith(_reg):
            _sid = re.sub(r"([a-z0-9])([A-Z])", r"\1_\2", _en).replace("-", "_").replace(" ", "_").upper()
            REGION_SPECIES[(_reg, _cn)] = _sid

# 括号里写明地区时用的关键词
REGION_KEYWORDS = {
    "阿罗拉": "alola",
    "洗翠": "hisui",
    "伽勒尔": "galar",
    "加勒尔": "galar",
    "帕底亚": "paldea",
}

# 括号里写明形态时用的关键词 -> formKey
FORM_KEYWORDS = {
    "黑马": "shadow",
    "雄性": "male",
    "雌性": "female",
    "黑夜": "midnight",
    "白昼": "midday",
    "黄昏": "dusk",
    "础石": "cornerstone-mask",
    "井户": "wellspring-mask",
    "灶火": "hearthflame-mask",
    "碧草": "teal-mask",
}

def camel_to_snake(s):
    """poisonSting -> POISON_STING, gust -> GUST"""
    s = s.replace("-", "_")
    return re.sub(r"(?<!^)(?=[A-Z])", "_", s).upper()


moves = load_json("move.json")
MOVE_BY_CN = {}
for key, val in moves.items():
    if isinstance(val, dict):
        n = val.get("name")
        if isinstance(n, str) and n:
            MOVE_BY_CN[n] = camel_to_snake(key)

mt = load_json("modifier-type.json").get("ModifierType", {})
ITEM_BY_CN = {}
for key, val in mt.items():
    if isinstance(val, dict):
        n = val.get("name")
        if isinstance(n, str) and n and "{{" not in n:
            ITEM_BY_CN[n] = key

types = load_json("pokemon-info.json").get("type", {})
TYPE_BY_CN = {}

for en, cn in types.items():
    if isinstance(cn, str) and cn and en != "unknown":
        TYPE_BY_CN[cn] = en.upper()

abilities = load_json("ability.json")
ABILITY_BY_CN = {}
for key, val in abilities.items():
    if isinstance(val, dict):
        n = val.get("name")
        if isinstance(n, str) and n:
            # ability.json 的键是 camelCase，AbilityId 是 UPPER_SNAKE
            ABILITY_BY_CN[n] = camel_to_snake(key)

print("映射表: 物种 %d / 招式 %d / 道具 %d / 属性 %d"
      % (len(SPECIES_BY_CN), len(MOVE_BY_CN), len(ITEM_BY_CN), len(TYPE_BY_CN)))
print("          特性 %d" % len(ABILITY_BY_CN))

# ── 形态前缀 ─────────────────────────────────────────────
FORM_PREFIXES = [
    # 洛托姆的形态：formKey 是普通字符串
    ("\u6e05\u6d17", "wash"),        # 清洗洛托姆
    ("\u52a0\u70ed", "heat"),        # 加热洛托姆
    ("\u7ed3\u51b0", "frost"),       # 结冰洛托姆
    ("\u65cb\u8f6c", "fan"),         # 旋转洛托姆
    ("\u5207\u5272", "mow"),         # 切割洛托姆
    # 极巨化：SpeciesFormKey.GIGANTAMAX = "gigantamax"
    ("\u8d85\u7ea7\u5de8\u5316", "gigantamax"),
    ("\u8d85\u6781\u5de8\u5316", "gigantamax"),
    ("\u8d85\u7ea7\u5de8", "gigantamax"),
    ("\u8d85\u6781\u5de8", "gigantamax"),
    ("\u6781\u5de8\u5316", "gigantamax"),
    ("\u6781\u5de8", "gigantamax"),
    # 超级进化：SpeciesFormKey.MEGA = "mega"
    ("\u8d85\u7ea7", "mega"),
    ("MEGA", "mega"),
]




def strip_parens(text):
    """去掉中文/英文括号及其内容：小火马（加勒尔的样子） -> 小火马"""
    return re.sub(r"[（(][^）)]*[）)]", "", text).strip()


def parse_species(raw):
    s = (raw or "").strip()
    if not s:
        return None, None
    # 去掉「偶像名：」这类前缀（双打时用来标明归属）
    if "：" in s:
        s = s.split("：", 1)[1].strip()
    elif ":" in s:
        s = s.split(":", 1)[1].strip()

    raw_clean = s

    # 括号里的内容先解析：地区形态是独立物种，其它形态走 formKey
    paren = re.search(r"[（(]([^）)]*)[）)]", s)
    interior = paren.group(1) if paren else ""
    base_name = strip_parens(s)

    if interior:
        for cn_kw, reg in REGION_KEYWORDS.items():
            if cn_kw in interior:
                sid = REGION_SPECIES.get((reg, base_name))
                if sid:
                    return sid, None
        for cn_kw, form_key in FORM_KEYWORDS.items():
            if cn_kw in interior:
                sid = SPECIES_BY_CN.get(base_name) or SPECIES_BY_CN.get(base_name.replace(" ", ""))
                if sid:
                    return sid, form_key

    s = base_name

    for prefix, form in FORM_PREFIXES:
        if s.startswith(prefix):
            base = strip_parens(s[len(prefix):].strip())
            sid = SPECIES_BY_CN.get(base) or SPECIES_BY_CN.get(base.replace(" ", ""))
            return sid, (form if sid else None)

    sid = SPECIES_BY_CN.get(s) or SPECIES_BY_CN.get(s.replace(" ", ""))
    if sid is None:
        # 精确名没命中时，再退回原始名（含括号）试一次
        sid = SPECIES_BY_CN.get(raw_clean)
    return sid, None


def strip_label(text):
    """去掉「XXX：」前缀，比如「莫鲁贝可：饱了又饿」-> 「饱了又饿」"""
    t = (text or "").strip()
    for sep in ("：", ":"):
        if sep in t:
            return t.split(sep, 1)[1].strip()
    return t


def split_list(raw):
    """按中文逗号 / 英文逗号 / 顿号 / 竖线分隔"""
    if not raw:
        return []
    return [x.strip() for x in re.split(r"[，,、|｜]", raw) if x.strip()]
def read_rows():
    try:
        import openpyxl
    except ImportError:
        sys.exit("需要 openpyxl: pip install openpyxl")

    wb = openpyxl.load_workbook(XLSX, data_only=True)
    ws = wb["编排表"]
    rows = list(ws.iter_rows(values_only=True))
    if not rows:
        return []
    header = [("" if c is None else str(c).strip()) for c in rows[0]]
    out = []
    for r in rows[1:]:
        vals = [("" if c is None else str(c).strip()) for c in r]
        if not any(vals):
            continue
        out.append(dict(zip(header, vals)))
    return out


def build():
    rows = read_rows()
    print("读到 %d 行数据" % len(rows))
    errors = []
    blocks = []
    # 同一轮次填了多行时，第一套当默认，其余按 "轮次-序号" 生成到变体表
    variant_blocks = []
    wave_counter = {}

    variants = {}

    for cfg in rows:
        wave_raw = cfg.get("轮次", "")
        m = re.search(r"\d+", wave_raw)
        if not m:
            continue
        wave = int(m.group(0))

        # 对战形式：留空时按偶像数量推断（两个偶像 = 双打，一个 = 单打）
        form_raw = str(cfg.get("对战形式", "") or "").strip()
        if form_raw in ("双打", "double", "D", "doubles"):
            variants[wave] = "double"

        elif form_raw in ("单打", "single", "S", "singles"):
            variants[wave] = "single"
        else:
            variants[wave] = "double" if str(cfg.get("偶像2", "") or "").strip() else "single"

        def spec(n):
            sp_raw = cfg.get("王牌精灵%d" % n, "")
            if not sp_raw:
                return None
            # 「（异色）」是额外标记，先摘掉再解析物种
            clean_raw = re.sub(r"[（(](?:异色|闪光)[）)]", "", str(sp_raw)).strip()
            sid, form = parse_species(clean_raw)
            if not sid:
                errors.append("轮次%d 王牌精灵%d: 找不到『%s』" % (wave, n, sp_raw))
                return None

            parts = ["species: SpeciesId.%s" % sid]
            if form:
                parts.append('formKey: "%s"' % form)
            # 「（异色）」/「（闪光）」这类标记不参与物种解析，单独转成 shiny
            if "异色" in str(sp_raw) or "闪光" in str(sp_raw):
                parts.append("shiny: true")

            mv = []
            for name in split_list(cfg.get("王牌配招%d" % n, "")):
                mid = MOVE_BY_CN.get(name) or (name.upper() if re.fullmatch(r"[A-Z][A-Z0-9_]*", name) else None)
                if mid:
                    mv.append("MoveId.%s" % mid)
                else:
                    errors.append("轮次%d 王牌配招%d: 找不到招式『%s』" % (wave, n, name))
            if mv:
                parts.append("moves: [%s]" % ", ".join(mv))

            item_raw = cfg.get("携带道具%d" % n, "") or cfg.get("王牌道具%d" % n, "")
            if item_raw and item_raw not in ("无", "—", "-"):
                iid = ITEM_BY_CN.get(item_raw)
                if iid:
                    parts.append('heldItem: "%s"' % iid)
                else:
                    errors.append("轮次%d 携带道具%d: 找不到『%s』" % (wave, n, item_raw))

            ab_raw = cfg.get("王牌特性%d" % n, "") or cfg.get("特性%d" % n, "")
            if ab_raw and ab_raw not in ("无", "—", "-"):
                abid = ABILITY_BY_CN.get(ab_raw) or (ab_raw.upper() if re.fullmatch(r"[A-Z][A-Z0-9_]*", ab_raw) else None)
                if abid:
                    parts.append("ability: AbilityId.%s" % abid)
                else:
                    errors.append("轮次%d 王牌特性%d: 找不到『%s』" % (wave, n, ab_raw))

            tera_raw = cfg.get("太晶属性%d" % n, "") or cfg.get("王牌太晶%d" % n, "")
            if tera_raw and tera_raw not in ("无", "—", "-"):
                tid = TYPE_BY_CN.get(tera_raw)
                if tid:
                    parts.append("teraType: PokemonType.%s" % tid)
                else:
                    errors.append("轮次%d 太晶属性%d: 找不到『%s』" % (wave, n, tera_raw))

            return "    ace%d: {\n      %s,\n    }," % (n, ",\n      ".join(parts))

        a1 = spec(1)
        a2 = spec(2)
        if not a1 and not a2:
            continue

        # ── 其他固定精灵（王牌之外的写死成员） ──
        extra_specs = []
        extra_raw = cfg.get("其他固定精灵", "")
        if extra_raw and extra_raw not in ("无", "—", "-"):
            extra_names = split_list(extra_raw)
            extra_moves_raw = cfg.get("其他固定精灵配招", "")
            extra_ab_raw = cfg.get("其他固定精灵特性", "")
            # 配招和特性都按 | / 逗号分组，每组可以写成「物种：内容」标明归属
            move_groups = [strip_label(x) for x in split_list(extra_moves_raw)] if extra_moves_raw else []
            # 原始分组（保留「（异色）」这类标记，strip_label 会把它当标签前缀丢掉）
            ab_groups_raw = split_list(extra_ab_raw) if extra_ab_raw else []
            ab_groups = [strip_label(x) for x in ab_groups_raw]
            # 若写了「物种：特性」，优先按物种名匹配，避免顺序不同时错配（如 35 层脱壳忍者/铁面忍者）
            ab_by_name = {}
            for _raw in ab_groups_raw:
                _m = re.match(r"^\s*([^：:]+?)\s*[：:]\s*(.+?)\s*$", str(_raw))
                if _m:
                    _label = re.sub(r"[（(](?:异色|闪光)[）)]", "", _m.group(1)).strip()
                    ab_by_name[_label] = (_raw, _m.group(2).strip())

            for idx, name in enumerate(extra_names):
                # 「（异色）」是额外标记，摘掉再解析物种，解析完单独加 shiny
                is_shiny = "异色" in str(name) or "闪光" in str(name)
                clean_name = re.sub(r"[（(](?:异色|闪光)[）)]", "", str(name)).strip()
                sid, form = parse_species(clean_name)
                if wave == 99 and sid == "CALYREX" and not form:
                    form = "shadow"
                if not sid:
                    errors.append("轮次%d 其他固定精灵: 找不到『%s』" % (wave, name))
                    continue
                parts = ["species: SpeciesId.%s" % sid]
                if form:
                    parts.append('formKey: "%s"' % form)
                if is_shiny:
                    parts.append("shiny: true")

                mg = move_groups[idx] if idx < len(move_groups) else ""
                mv = []
                for mname in split_list(mg):
                    mid = MOVE_BY_CN.get(mname) or (mname.upper() if re.fullmatch(r"[A-Z][A-Z0-9_]*", mname) else None)
                    if mid:
                        mv.append("MoveId.%s" % mid)
                    else:
                        errors.append("轮次%d 其他固定精灵配招: 找不到『%s』" % (wave, mname))
                if mv:
                    parts.append("moves: [%s]" % ", ".join(mv))

                # 「（异色）沙奈朵：复制」这种写法里，异色标记写在特性列，
                # 从原始串里捞出来，strip_label 之后就拿不到了
                if clean_name in ab_by_name:
                    raw_ab, ag = ab_by_name[clean_name]
                else:
                    raw_ab = ab_groups_raw[idx] if idx < len(ab_groups_raw) else ""
                    ag = ab_groups[idx].strip() if idx < len(ab_groups) else ""
                if "异色" in raw_ab or "闪光" in raw_ab:
                    if "shiny: true" not in parts:
                        parts.append("shiny: true")

                if ag:
                    abid = ABILITY_BY_CN.get(ag) or (ag.upper() if re.fullmatch(r"[A-Z][A-Z0-9_]*", ag) else None)
                    if abid:
                        parts.append("ability: AbilityId.%s" % abid)
                    else:
                        errors.append("轮次%d 其他固定精灵特性: 找不到『%s』" % (wave, ag))

                extra_specs.append("      {\n        %s,\n      }," % ",\n        ".join(parts))

        # ── 太晶：填哪只精灵太晶 + 太晶属性 ──
        # 先收集本场写死的物种（王牌 + 固定精灵），太晶只能落在这几只身上；
        # 模板随机补位的队员名字不确定，填了也匹配不上。
        tera_targets = set()
        for key in ("王牌精灵1", "王牌精灵2"):
            raw = cfg.get(key, "")
            if raw:
                _sid, _f = parse_species(raw)
                if _sid:
                    tera_targets.add(_sid)
        for _name in split_list(cfg.get("其他固定精灵", "")):
            _sid, _f = parse_species(_name)
            if _sid:
                tera_targets.add(_sid)

        tera_lines = []
        tera_name_raw = str(cfg.get("太晶精灵名", "") or "").strip()
        if tera_name_raw and tera_name_raw not in ("无", "-", "—"):
            tsid, _tform = parse_species(tera_name_raw)
            if not tsid:
                errors.append("轮次%d 太晶精灵名: 找不到『%s』" % (wave, tera_name_raw))
            elif tsid not in tera_targets:
                errors.append(
                    "轮次%d 太晶精灵名: 『%s』不在本场的固定阵容里，"
                    "只能指定王牌精灵或固定精灵；模板随机的队员匹配不上" % (wave, tera_name_raw)
                )
            else:
                tera_lines.append("    teraSpecies: SpeciesId.%s," % tsid)

        tera_type_raw = str(cfg.get("太晶属性", "") or "").strip()
        if tera_type_raw and tera_type_raw not in ("无", "-", "—"):
            ttid = TYPE_BY_CN.get(tera_type_raw) or TYPE_BY_CN.get(tera_type_raw.replace("系", ""))
            if ttid:
                tera_lines.append("    teraType: PokemonType.%s," % ttid)
            else:
                errors.append("轮次%d 太晶属性: 找不到『%s』" % (wave, tera_type_raw))

        tera_slot_line = "\n".join(tera_lines) if tera_lines else None

        # 补位随机成员的属性要求（「火系」「龙系或水系」这类）
        filler_raw = str(cfg.get("补位随机精灵要求", "") or "").strip()
        filler_line = None
        if filler_raw and filler_raw not in ("无", "-", "—"):
            filler_ids = []
            for part in re.split(r"[或/、]", filler_raw.replace("系", "")):
                part = part.strip()
                # 表里可能写简称（「超能」对应正式名「超能力」），两种都试
                tid = TYPE_BY_CN.get(part) or TYPE_BY_CN.get(part + "力")
                if tid:
                    filler_ids.append(tid)
            if filler_ids:
                filler_line = "    fillerTypes: [%s]," % ", ".join("PokemonType.%s" % t for t in filler_ids)
            else:
                errors.append("轮次%d 补位随机精灵要求: 找不到『%s』" % (wave, filler_raw))

        block = ["  /* ── 第 %d 波 ── */" % wave, "  %d: {" % wave]
        if tera_slot_line:
            block.append(tera_slot_line)
        if filler_line:
            block.append(filler_line)
        if a1:
            block.append(a1)
        if a2:
            block.append(a2)
        if extra_specs:
            block.append("    extra: [")
            block.extend(extra_specs)
            block.append("    ],")
        block.append("  },")
        body = "\n".join(block)
        wave_counter[wave] = wave_counter.get(wave, 0) + 1
        if wave_counter[wave] == 1:
            blocks.append(body)
        else:
            # 变体：把 "  35: {" 换成 '  "35-1": {'
            key = '"%d-%d"' % (wave, wave_counter[wave] - 1)
            variant_blocks.append(body.replace("  %d: {" % wave, "  %s: {" % key, 1))

    return blocks, variants, variant_blocks, errors


HEADER = '''import { AbilityId } from "#enums/ability-id";
import { MoveId } from "#enums/move-id";
import { PokemonType } from "#enums/pokemon-type";
import { SpeciesId } from "#enums/species-id";

/**
 * 一场偶像战的阵容定义。
 *
 * 王牌（ace）指的是这场里等级最高的那只，按 STRONG 档生成；
 * 其余成员按 AVERAGE 档。
 *
 * 本文件由 `battle/scripts/_gen_lineup.py` 从 `偶像战编排表.xlsx` 生成，
 * 不要手改——改表再跑脚本。
 */
export interface IdolAceSpec {
  /** 王牌物种 */
  readonly species: SpeciesId;
  /** 固定配招；留空则由等级自动生成 */
  readonly moves?: readonly MoveId[];
  /** 携带道具的 modifier id（如 `"LEFTOVERS"`）；留空则随机 */
  readonly heldItem?: string;
  /** 太晶属性；留空则按物种属性随机 */
  readonly teraType?: PokemonType;
  /** 形态键（极巨化 / 超级进化）；留空则用默认形态 */
  /** 形态键；可以是枚举名（mega / gigantamax），也可以是普通字符串（如洛托姆的 "wash"） */
  readonly formKey?: string;
  /** 是否闪光（编排表里写「（异色）」） */
  readonly shiny?: boolean;
  /** 特性；留空则按物种默认特性 */
  readonly ability?: AbilityId;
}

export interface IdolBattleLineup {
  /** 第 1 位偶像的王牌 */
  readonly ace1: IdolAceSpec;
  /** 第 2 位偶像的王牌（只有双打才有） */
  readonly ace2?: IdolAceSpec;
  /** 除两位王牌之外写死的成员 */
  readonly extra?: readonly IdolAceSpec[];
  /** 哪一只使用太晶化（填物种，比如「耿鬼」）；留空则默认王牌 */
  readonly teraSpecies?: SpeciesId;
  /** 补位随机成员的属性要求；留空表示不限 */
  readonly fillerTypes?: readonly PokemonType[];
  /** 太晶属性；留空则用该物种的默认第一属性 */
  readonly teraType?: PokemonType;
  /** 队伍最终规模；留空则用该偶像的原版模板 */
  readonly partySize?: number;
}

/** 按波次索引的阵容表 */
export const IDOL_BATTLE_LINEUPS: Readonly<Record<number, IdolBattleLineup>> = {
'''

FOOTER = "\n};\n"


def main():
    blocks, variants, variant_blocks, errors = build()
    if errors:
        print("\n=== 无法解析的字段 ===")
        for e in errors:
            print("  " + e)

    variant_lines = []
    for wave in sorted(variants):
        variant_lines.append('  %d: "%s",' % (wave, variants[wave]))
    variant_block = (
        "/**\n"
        " * 每场偶像战的对战形式，由编排表的「对战形式」列生成。\n"
        " *\n"
        " * 留空时按偶像数量推断：两个偶像 = 双打，一个 = 单打。\n"
        " * 单偶像也可能双打，所以在表里显式填「双打」即可覆盖。\n"
        " */\n"
        'export const IDOL_BATTLE_VARIANTS: Readonly<Record<number, "single" | "double">> = {\n'
        + "\n".join(variant_lines) + "\n};\n"
    )

    io.open(OUT, "w", encoding="utf-8").write(
        HEADER + "\n\n".join(blocks) + FOOTER + variant_block
    )

    # 同一轮次多行时，第 2 套及以后写到独立文件
    if variant_blocks:
        variant_out = (
            '/**\n'
            ' * 同一波次的额外阵容变体。\n'
            ' *\n'
            ' * 编排表里同一个轮次填了多行时，第一行进 `IDOL_BATTLE_LINEUPS`，\n'
            ' * 其余按 "轮次-序号" 排在这里（35-1 就是 35 层的第二套）。\n'
            ' * 由 `battle/scripts/_gen_lineup.py` 生成，不要手改。\n'
            ' */\n'
            'import { AbilityId } from "#enums/ability-id";\n'
            'import { MoveId } from "#enums/move-id";\n'
            'import { PokemonType } from "#enums/pokemon-type";\n'
            'import { SpeciesId } from "#enums/species-id";\n'
            'import type { IdolBattleLineup } from "#data/trainers/idol-battle-lineup";\n\n'
            'export const IDOL_VARIANT_LINEUPS: Readonly<Record<string, IdolBattleLineup>> = {\n'
            + "\n\n".join(variant_blocks) + "\n};\n"
        )
        io.open(VARIANT_OUT, "w", encoding="utf-8").write(variant_out)
        print("\n生成 %d 套变体阵容 -> %s" % (len(variant_blocks), VARIANT_OUT))

    print("\n生成 %d 场战斗 -> %s" % (len(blocks), OUT))
    dbl = [w for w in sorted(variants) if variants[w] == "double"]
    print("双打波次: %s" % dbl)


if __name__ == "__main__":
    main()
