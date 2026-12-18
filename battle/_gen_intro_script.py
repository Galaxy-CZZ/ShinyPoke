# -*- coding: utf-8 -*-
"""把 battle/scripts/轮次00.txt 生成为 player-intro-script.ts。

只认正式稿：带「修订稿」后缀的一律不用；空文件直接报错退出，
避免把开场剧情清空。
"""
import io
import os
import re
import shutil

import os as _os_path
BASE = _os_path.path.dirname(_os_path.path.dirname(_os_path.path.abspath(__file__)))
SCRIPTS = os.path.join(BASE, "battle", "scripts")
OUT = os.path.join(BASE, "pokerogue-src", "src", "data", "trainers", "player-intro-script.ts")
BAK = os.path.join(BASE, "battle", "_backup_intro")

STAGE_RE = re.compile(r"【\s*(登场|退场)\s*[：:]\s*([^】]*?)\s*】")

TEMPLATE = """/**
 * 开场剧情：选完初始宝可梦后、进入第一层之前播放。
 *
 * 每条台词形如 `[说话人, 台词]`：
 * - 写 `"我"` -> 点亮玩家立绘
 * - 写 `""` -> 不点亮立绘，只出文字框（旁白）
 *
 * 源文件在 battle/scripts/轮次00.txt，改完文本后跑
 * `python battle/_gen_intro_script.py` 重新生成本文件。
 */
export type PlayerIntroLine = readonly [speaker: string, text: string];

export const PLAYER_INTRO_SCRIPT: readonly PlayerIntroLine[] = [
{body}
];
"""


def pick_source():
    exact = os.path.join(SCRIPTS, "轮次00.txt")
    if os.path.exists(exact) and os.path.getsize(exact) > 0:
        return exact
    raise SystemExit("找不到非空的 轮次00.txt（带「修订稿」的不算）")


def parse(path):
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

        text = STAGE_RE.sub("", text).strip()
        out.append((speaker, text))
    return out


def main():
    src = pick_source()
    lines = parse(src)
    if not lines:
        raise SystemExit("轮次00.txt 解析出 0 行，中止")

    os.makedirs(BAK, exist_ok=True)
    if os.path.exists(OUT):
        shutil.copy2(OUT, os.path.join(BAK, "player-intro-script.ts.bak"))

    body = "\n".join(
        '  ["%s", "%s"],' % (sp, tx.replace('"', '\\"')) for sp, tx in lines
    )
    io.open(OUT, "w", encoding="utf-8").write(TEMPLATE.format(body=body))

    print("已写入 player-intro-script.ts（%d 行）" % len(lines))
    for sp, tx in lines:
        print("  [%s] %s" % (sp or "旁白", tx[:44]))


if __name__ == "__main__":
    main()
