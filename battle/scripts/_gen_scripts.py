import io, os, glob, re

src_dir = "battle/scripts"
out_path = "pokerogue-src/src/data/trainers/idol-battle-scripts.ts"

def parse(path):
    """一行一句：说话人：台词；冒号前为空表示旁白"""
    lines = []
    if not os.path.exists(path):
        return None
    for raw in io.open(path, encoding="utf-8").read().split("\n"):
        line = raw.strip()
        if not line:
            continue
        # 用第一个全角或半角冒号切分
        m = re.match(r"^([^：:]*)[：:](.*)$", line)
        if not m:
            # 没有冒号，整行当旁白
            lines.append(("", line))
        else:
            speaker = m.group(1).strip()
            text = m.group(2).strip()
            if text:
                lines.append((speaker, text))
    return lines

waves = {}
for f in sorted(glob.glob(os.path.join(src_dir, "轮次*_战前.txt"))):
    m = re.search(r"轮次(\d+)_战前", f)
    if m:
        w = int(m.group(1))
        waves.setdefault(w, {})["intro"] = parse(f)

for f in sorted(glob.glob(os.path.join(src_dir, "轮次*_战后.txt"))):
    m = re.search(r"轮次(\d+)_战后", f)
    if m:
        w = int(m.group(1))
        waves.setdefault(w, {})["outro"] = parse(f)

def ts_lines(lines, indent):
    out = []
    for speaker, text in lines:
        s = speaker.replace('"', '\\"')
        t = text.replace('"', '\\"')
        out.append('%s["%s", "%s"],' % (indent, s, t))
    return "\n".join(out)

blocks = []
for w in sorted(waves):
    d = waves[w]
    parts = []
    for key, label in (("intro", "战前"), ("outro", "战后")):
        if d.get(key):
            parts.append("    /* %s */\n    %s: [\n%s\n    ]," % (label, key, ts_lines(d[key], "      ")))
    if parts:
        blocks.append("  %d: {\n%s\n  }," % (w, "\n".join(parts)))

content = '''/**
 * 偶像战的分句剧本。
 *
 * 每条台词形如 `[说话人, 台词]`：
 * - 说话人写偶像的名字 → 点亮该偶像的立绘，其他立绘压暗
 * - 写 `"我"` → 点亮玩家立绘
 * - 写 `""` → 不点亮任何立绘，只出文字框（旁白）
 *
 * 行序就是实际播放顺序，由 encounter-phase / idol-recruit-phase 逐条播。
 *
 * 源文件在 battle/scripts/轮次NN_战前.txt / 轮次NN_战后.txt，
 * 改完文本后重新生成本文件即可。
 */
export type IdolScriptLine = readonly [speaker: string, text: string];

export interface IdolBattleScript {
  /** 战前对话 */
  readonly intro?: readonly IdolScriptLine[];
  /** 战后对话 */
  readonly outro?: readonly IdolScriptLine[];
}

/** 按波次索引的剧本表 */
export const IDOL_BATTLE_SCRIPTS: Readonly<Record<number, IdolBattleScript>> = {
%s
};
''' % ("\n\n".join(blocks))

io.open(out_path, "w", encoding="utf-8").write(content)
print("已生成:", out_path)
for w in sorted(waves):
    d = waves[w]
    print("  轮次 %2d: 战前 %d 句, 战后 %d 句" % (w, len(d.get("intro") or []), len(d.get("outro") or [])))

# ── 开场剧情（轮次00.txt）──────────────────────────────
intro_src = os.path.join(src_dir, "轮次00.txt")
intro_out = "pokerogue-src/src/data/trainers/player-intro-script.ts"
intro_lines = parse(intro_src)

if intro_lines is None:
    print("没有 轮次00.txt，跳过开场剧情")
else:
    intro_content = '''/**
 * 开场剧情：选完初始宝可梦后、进入第一层之前播放。
 *
 * 每条台词形如 `[说话人, 台词]`：
 * - 写 `"我"` → 点亮玩家立绘
 * - 写 `""` → 不点亮立绘，只出文字框（旁白）
 *
 * 源文件在 battle/scripts/轮次00.txt，改完文本后重新生成即可。
 */
export type PlayerIntroLine = readonly [speaker: string, text: string];

export const PLAYER_INTRO_SCRIPT: readonly PlayerIntroLine[] = [
%s
];
''' % ts_lines(intro_lines, "  ")

    io.open(intro_out, "w", encoding="utf-8").write(intro_content)
    print("已生成:", intro_out, "(%d 句)" % len(intro_lines))