# -*- coding: utf-8 -*-
"""生成偶像战剧本：自动扫描 battle/scripts 下所有 轮次NN_*.txt。

支持的文件命名：
    轮次NN_战前.txt          → 该波次默认战前台词
    轮次NN_战后.txt          → 该波次战后台词
    轮次NN_战后_选项前.txt   → 有剧情选项时，选项之前那段（优先于 轮次NN_战后.txt）
    轮次NN_战前_无虫系.txt   → 35 层朝日的特殊分支（队伍里没虫系时）
    轮次NN_战前_有虫系.txt   → 同上的另一支，写进默认剧本
    轮次00.txt               → 开场（由 player-intro-script.ts 单独维护，这里跳过）

    轮次75_战前_选项前、选项后_正确/错误 → 巡的战前问答
    轮次99_战前_共通部分、四种选择组合 → 灯织战前
    轮次100_战前_无豆豆鸽 / 有豆豆鸽 / 有豆豆鸽进化型 → 真乃战前三分支
    结局1～5、真结局 → idol-endings.ts

输出默认剧本、变体、选项、结局和运行时 JSON。变体、选项和结局需重新构建。
剧情标记（写在行尾）：
    【登场：A、B】  这句台词播放前让 A、B 出现
    【退场：A】     这句台词播放完让 A 消失
    【画外：A】     战前只听到 A 的声音，不触发自动登场
"""
import io
import json
import os
import re

import os as _os_path
BASE = _os_path.path.dirname(_os_path.path.dirname(_os_path.path.abspath(__file__)))
SCRIPTS = BASE + r"\battle\scripts"
SRC = BASE + r"\pokerogue-src\src\data\trainers"

STAGE_RE = re.compile(r"【\s*(登场|退场|画外)\s*[：:]\s*([^】]*?)\s*】")
NAME_SPLIT = re.compile(r"[、,，]")

# 文件名后缀 → 用途
SPECIAL = {
    "战前_选项前": "intro",
    "战前_共通部分": "intro",
    "战后_选项前": "outro",
    "战前_无虫系": "intro_nobug",
    "战前_有虫系": "intro",
    # 54 层路加：队伍里有没有豆豆鸽系，战前和战后都不一样
    "战前_有豆豆鸽": "intro",
    "战前_无豆豆鸽": "intro_notrinity",
    "战后_有豆豆鸽": "outro",
    "战后_无豆豆鸽": "outro_notrinity",
}


def split_stage_marks(text):
    cues = {"登场": [], "退场": [], "画外": []}

    def take(m):
        kind, names = m.group(1), m.group(2)
        targets = [n.strip() for n in NAME_SPLIT.split(names) if n.strip()]
        cues[kind].extend(targets)
        return ""

    return STAGE_RE.sub(take, text).strip(), cues


def parse_txt(path):
    if not os.path.exists(path):
        return []
    out = []
    for raw in io.open(path, encoding="utf-8-sig").read().split("\n"):
        line = raw.rstrip()
        if not line.strip():
            continue
        idx = -1
        for sep in ("：", ":"):
            p = line.find(sep)
            if p >= 0 and (idx < 0 or p < idx):
                idx = p
        if idx < 0:
            speaker, text = "", line.strip()
        else:
            speaker, text = line[:idx].strip(), line[idx + 1:].strip()

        text, cues = split_stage_marks(text)
        stage = None
        if any(cues.values()):
            parts = [key + ": " + json.dumps(cues[kind], ensure_ascii=False)
                     for kind, key in (("登场", "show"), ("退场", "hide"), ("画外", "offscreen")) if cues[kind]]
            stage = "{ %s }" % ", ".join(parts)
        out.append((speaker, text, stage))
    return out


def to_ts(lines, indent="      "):
    rows = []
    for speaker, text, stage in lines:
        s = speaker.replace('"', '\\"')
        t = text.replace('"', '\\"')
        if stage:
            rows.append('%s["%s", "%s", %s],' % (indent, s, t, stage))
        else:
            rows.append('%s["%s", "%s"],' % (indent, s, t))
    return "\n".join(rows)


def to_json(lines):
    """把 stage 那串 TS 对象字面量转成真正的 dict。"""
    out = []
    for speaker, text, stage in lines:
        row = [speaker, text]
        if stage:
            parsed = {}
            for k in ("show", "hide", "offscreen"):
                m = re.search(k + r"\s*:\s*\[([^\]]*)\]", stage)
                if m:
                    parsed[k] = re.findall(r'"([^"]*)"', m.group(1))
            row.append(parsed)
        out.append(row)
    return out


def scan_waves():
    """扫描出 {波次: {"intro": 文件, "outro": 文件, ...}}"""
    found = {}
    skipped = []
    for name in sorted(os.listdir(SCRIPTS)):
        m = re.match(r"轮次(\d+)(?:_(.+))?\.txt$", name)
        if not m:
            continue
        wave = int(m.group(1))
        if wave == 0:
            continue

        suffix = (m.group(2) or "").strip()

        # 「修订稿」是历史版本，正式稿不带这个后缀
        if "修订稿" in suffix or "修订稿" in name:
            skipped.append(name)
            continue

        # 空文件当作还没写，跳过
        path = os.path.join(SCRIPTS, name)
        if os.path.getsize(path) == 0:
            skipped.append(name + " (空)")
            continue

        entry = found.setdefault(wave, {})

        if not suffix:
            entry["intro"] = name
        elif wave == 100 and suffix == "战前_有豆豆鸽进化型":
            entry["intro_evolved"] = name
        elif suffix in SPECIAL:
            entry[SPECIAL[suffix]] = name
        elif suffix == "战前":
            entry["intro"] = name
        elif suffix == "战后":
            entry.setdefault("outro", name)

    if skipped:
        print("跳过 %d 个：" % len(skipped))
        for n in skipped:
            print("   - " + n)
    return found


def main():
    waves = scan_waves()
    print("扫描到 %d 个波次: %s" % (len(waves), ", ".join(str(w) for w in sorted(waves))))

    data = {}
    for wave in sorted(waves):
        files = waves[wave]
        intro = parse_txt(os.path.join(SCRIPTS, files["intro"])) if "intro" in files else []
        outro = parse_txt(os.path.join(SCRIPTS, files["outro"])) if "outro" in files else []
        nobug = parse_txt(os.path.join(SCRIPTS, files["intro_nobug"])) if "intro_nobug" in files else []
        notrinity = parse_txt(os.path.join(SCRIPTS, files["intro_notrinity"])) if "intro_notrinity" in files else []
        outro_notrinity = parse_txt(os.path.join(SCRIPTS, files["outro_notrinity"])) if "outro_notrinity" in files else []
        data[wave] = {
            "intro": intro,
            "outro": outro,
            "intro_nobug": nobug,
            "intro_notrinity": notrinity,
            "outro_notrinity": outro_notrinity,
        }
        extra = " / 无虫系分支 %d 行" % len(nobug) if nobug else ""
        print("  %2d 层: 战前 %2d 行 / 战后 %2d 行%s" % (wave, len(intro), len(outro), extra))

    # 正式稿缺失时停止，避免用空数组覆盖已有分支。
    def required(name):
        lines = parse_txt(os.path.join(SCRIPTS, name + ".txt"))
        if not lines:
            raise ValueError(name)
        return lines

    variants = []
    for first, second, suffix in [
        ("correct", "correct", "双选项对"),
        ("correct", "wrong", "选项一对选项二错"),
        ("wrong", "correct", "选项一错选项二对"),
        ("wrong", "wrong", "双选项错"),
    ]:
        branch = required("轮次99_战前_" + suffix)
        variants.append('    {\n      when: () => idolRunFlags.techIChoice === "%s" && idolRunFlags.junChoice === "%s",\n      intro: [\n        ...common99,\n%s\n      ],\n    },' % (first, second, to_ts(branch, "        ")))
    required("轮次99_战前_共通部分")
    required("轮次75_战前_选项前")
    required("轮次100_战前_有豆豆鸽")
    final_intros = [
        ("none", required("轮次100_战前_无豆豆鸽")),
        ("evolved", required("轮次100_战前_有豆豆鸽进化型")),
    ]
    # 现实立绘从对应的登场指令开始，增删此前的对白不会改变切换时机。
    endings = []
    for number, title, real_actor in [
        (6, "真结局", "叶月"), (1, "P酱", None), (2, "笼中鸟", "真乃"),
        (3, "新的老大哥", None), (4, "千万可能", None), (5, "旅行冠军", None),
    ]:
        key = "true" if number == 6 else "fake%d" % number
        lines = required(title if number == 6 else "结局%d-%s" % (number, title))
        block = ['  %s: {' % key, '    number: %d,' % number, '    title: "%s",' % title]
        if real_actor:
            cues = [row[2] if len(row) > 2 else {} for row in to_json(lines)]
            exits = [i for i, cue in enumerate(cues) if "真乃" in cue.get("hide", [])]
            if not exits:
                raise ValueError(title + " 缺少真乃退场指令")
            enter = next((i for i, cue in enumerate(cues)
                          if i > exits[0] and real_actor in cue.get("show", [])), None)
            if enter is None:
                raise ValueError(title + " 缺少现实世界登场指令：" + real_actor)
            block.append("    realWorldFrom: %d," % enter)
        block.extend(["    lines: [", to_ts(lines), "    ],", "  },"])
        endings.append("\n".join(block))
    follow = [required("轮次75_战前_选项后_" + key) for key in ("错误", "正确")]

    # ── ① idol-battle-scripts.ts ──
    p1 = SRC + r"\idol-battle-scripts.ts"
    head = io.open(p1, encoding="utf-8").read()
    head = head[:head.index("export const IDOL_BATTLE_SCRIPTS")]

    blocks = []
    for wave in sorted(data):
        d = data[wave]
        if not d["intro"] and not d["outro"]:
            continue
        parts = ["  %d: {" % wave]
        if d["intro"]:
            parts.append("    /* 战前 */\n    intro: [\n%s\n    ]," % to_ts(d["intro"]))
        if d["outro"]:
            parts.append("    /* 战后 */\n    outro: [\n%s\n    ]," % to_ts(d["outro"]))
        parts.append("  },")
        blocks.append("\n".join(parts))

    io.open(p1, "w", encoding="utf-8").write(
        head + "export const IDOL_BATTLE_SCRIPTS: Readonly<Record<number, IdolBattleScript>> = {\n"
        + "\n\n".join(blocks) + "\n};\n"
    )
    print("\n① 已写入 idol-battle-scripts.ts")

    p2 = os.path.join(SRC, "idol-battle-variants.ts")
    # ── ② 35 层无虫系分支 ──
    if 35 in data and data[35]["intro_nobug"]:
        s2 = io.open(p2, encoding="utf-8").read()
        marker = "when: () => !partyHasBugType(),"
        i = s2.find(marker)
        if i > 0:
            fi = s2.find("intro: [", i)
            fe = s2.find("\n      ],", fi)
            if fi > 0 and fe > 0:
                s2 = s2[:fi] + "intro: [\n%s\n      ]," % to_ts(data[35]["intro_nobug"], indent="        ") + s2[fe + len("\n      ],"):]
                io.open(p2, "w", encoding="utf-8").write(s2)
                print("② 已更新 35 层无虫系分支（%d 行）" % len(data[35]["intro_nobug"]))
            else:
                print("② [!] 35 层 intro 数组定位失败")
        else:
            print("② [!] 未找到 partyHasBugType 分支")

    # ── ②b 54 层无豆豆鸽分支（战前 + 战后）──
    if 54 in data and (data[54]["intro_notrinity"] or data[54]["outro_notrinity"]):
        s2 = io.open(p2, encoding="utf-8").read()
        marker = "when: () => !hasTrinityInParty("
        i = s2.find(marker)
        if i > 0:
            done = []
            if data[54]["intro_notrinity"]:
                fi = s2.find("intro: [", i)
                fe = s2.find("\n      ],", fi)
                if fi > 0 and fe > 0:
                    s2 = (s2[:fi]
                          + "intro: [\n%s\n      ]," % to_ts(data[54]["intro_notrinity"], indent="        ")
                          + s2[fe + len("\n      ],"):])
                    done.append("intro")
            if data[54]["outro_notrinity"]:
                i2 = s2.find(marker)
                fo = s2.find("outro: [", i2)
                eo = s2.find("\n      ],", fo)
                if fo > 0 and eo > 0:
                    s2 = (s2[:fo]
                          + "outro: [\n%s\n      ]," % to_ts(data[54]["outro_notrinity"], indent="        ")
                          + s2[eo + len("\n      ],"):])
                    done.append("outro")
            if done:
                io.open(p2, "w", encoding="utf-8").write(s2)
                print("②b 已更新 54 层无豆豆鸽分支（%s，各 %d/%d 行）"
                      % ("/".join(done), len(data[54]["intro_notrinity"]), len(data[54]["outro_notrinity"])))
            else:
                print("②b [!] 54 层定位失败")
        else:
            print("②b [!] 未找到 hasTrinityInParty 分支")

    with io.open(p2, encoding="utf-8") as f:
        source = f.read()
    start = source.index("  /* 99 层灯织")
    end = source.index("  /**\n   * 54 层", start)
    final_variants = [
        '    {\n      when: () => getTrinityStage(globalScene.getPlayerParty()) === "%s",\n      intro: [\n%s\n      ],\n    },'
        % (stage, to_ts(lines, "        ")) for stage, lines in final_intros
    ]
    with io.open(p2, "w", encoding="utf-8") as f:
        f.write(source[:start] + "  /* 99 层灯织：共通段接两次选择的组合 */\n  99: [\n" + "\n".join(variants)
                + "\n  ],\n\n  /* 100 层真乃：未进化的豆豆鸽使用默认稿 */\n  100: [\n"
                + "\n".join(final_variants) + "\n  ],\n\n" + source[end:])

    path = os.path.join(SRC, "..", "idol-endings.ts")
    with io.open(path, encoding="utf-8") as f:
        source = f.read()
    start = source.index("\n", source.index("export const IDOL_ENDINGS"))
    with io.open(path, "w", encoding="utf-8") as f:
        f.write(source[:start] + "\n" + "\n\n".join(endings) + "\n};\n")

    # ── ③ 运行时 JSON ──
    js = {}
    for wave, d in data.items():
        entry = {}
        if d["intro"]:
            entry["intro"] = to_json(d["intro"])
        if d["outro"]:
            entry["outro"] = to_json(d["outro"])
        if entry:
            js[str(wave)] = entry

    jdir = os.path.join(BASE, "pokerogue-src", "public", "data")
    os.makedirs(jdir, exist_ok=True)
    io.open(os.path.join(jdir, "idol-scripts.json"), "w", encoding="utf-8").write(
        json.dumps(js, ensure_ascii=False, separators=(",", ":"))
    )
    print("③ 已写出运行时 JSON（%d 层）" % len(js))

    # ── ④ 25 层选项后分支 ──
    ok_f = os.path.join(SCRIPTS, "轮次25_战后_选项后_正确.txt")
    ng_f = os.path.join(SCRIPTS, "轮次25_战后_选项后_错误.txt")
    if os.path.exists(ok_f) and os.path.exists(ng_f):
        ok = parse_txt(ok_f)
        ng = parse_txt(ng_f)
        p3 = SRC + r"\idol-choice-scripts.ts"
        s3 = io.open(p3, encoding="utf-8").read()

        def rebuild(text, marker):
            start = text.index(marker)
            fu = text.index("followUp: [", start)
            end = text.index("\n        ],", fu) + len("\n        ],")
            return fu, end

        f_start, f_end = rebuild(s3, "correct: false,")
        s3 = s3[:f_start] + "followUp: [\n%s\n        ]," % to_ts(ng, indent="          ") + s3[f_end:]
        f_start, f_end = rebuild(s3, "correct: true,")
        s3 = s3[:f_start] + "followUp: [\n%s\n        ]," % to_ts(ok, indent="          ") + s3[f_end:]
        for marker, lines in zip(("correct: false,", "correct: true,"), follow):
            offset = s3.index("  75: {")
            a, b = rebuild(s3[offset:], marker)
            s3 = s3[:offset+a] + "followUp: [\n%s\n        ]," % to_ts(lines, "          ") + s3[offset+b:]
        io.open(p3, "w", encoding="utf-8").write(s3)
        print("④ 已更新 25、75、99、100 层分支和六个结局")


if __name__ == "__main__":
    main()
