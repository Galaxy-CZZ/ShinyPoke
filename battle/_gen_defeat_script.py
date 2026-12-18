# -*- coding: utf-8 -*-
import io, os, shutil
import os as _os_path
BASE = _os_path.path.dirname(_os_path.path.dirname(_os_path.path.abspath(__file__)))
P = BASE + r"\pokerogue-src\src\data\trainers\player-defeat-script.ts"
BAK = BASE + r"\battle\_backup_defeat"
os.makedirs(BAK, exist_ok=True)
shutil.copy2(P, os.path.join(BAK, "player-defeat-script.ts.bak"))

# 解析战败 txt
txt = BASE + r"\battle\scripts\轮次999_战败.txt"
import re
rows = []
for raw in io.open(txt, encoding="utf-8-sig").read().split("\n"):
    line = raw.rstrip()
    if not line.strip():
        continue
    idx = -1
    for sep in ("：", ":"):
        p = line.find(sep)
        if p >= 0 and (idx < 0 or p < idx):
            idx = p
    if idx < 0:
        rows.append(("", line.strip()))
    else:
        rows.append((line[:idx].strip(), line[idx+1:].strip()))

print("战败台词 %d 行:" % len(rows))
for sp, tx in rows:
    print("  [%s] %s" % (sp or "旁白", tx[:40]))

body = "\n".join('  ["%s", "%s"],' % (sp, tx.replace('"', '\\"')) for sp, tx in rows)
out = '''/**
 * 战败剧情台词。
 *
 * 格式和 `player-intro-script.ts` 一致：`[说话人, 台词]`。
 * 说话人填 `"我"` 表示玩家在说（立绘高亮），其他值或不填表示旁白（立绘压暗）。
 *
 * 源文件：`battle/scripts/轮次999_战败.txt`
 * 改完跑 `python battle/_gen_story_all.py` 重新生成本文件。
 *
 * 数组为空时战败不播剧情，直接回主菜单。
 */
export const PLAYER_DEFEAT_SCRIPT: readonly (readonly [speaker: string, text: string])[] = [
%s
];
''' % body
io.open(P, "w", encoding="utf-8").write(out)
print("\n已写入 player-defeat-script.ts")