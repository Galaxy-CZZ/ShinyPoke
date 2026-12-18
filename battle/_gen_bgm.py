# -*- coding: utf-8 -*-
"""从编排表的「背景音乐名称」生成 IDOL_BGM_BY_WAVE，并让 Trainer 按波次取用。"""
import io
import os

import openpyxl

import os as _os_path
BASE = _os_path.path.dirname(_os_path.path.dirname(_os_path.path.abspath(__file__)))
XLSX = os.path.join(BASE, "battle", "scripts", "偶像战编排表.xlsx")
OUT = os.path.join(BASE, "pokerogue-src", "src", "data", "trainers", "idol-battle-bgm.ts")

wb = openpyxl.load_workbook(XLSX, data_only=True)
ws = wb["编排表"]
header = [ws.cell(1, c).value for c in range(1, ws.max_column + 1)]
col = {h: i + 1 for i, h in enumerate(header)}

bgm_by_wave = {}
for r in range(2, ws.max_row + 1):
    try:
        wave = int(str(ws.cell(r, col["轮次"]).value))
    except Exception:
        continue
    raw = ws.cell(r, col["背景音乐名称"]).value
    if not raw:
        continue
    name = str(raw).strip()
    if not name or name == "无":
        continue
    bgm_by_wave.setdefault(wave, name)

lines = []
lines.append("/**")
lines.append(" * 每场偶像战的战斗 BGM，由编排表的「背景音乐名称」列生成。")
lines.append(" *")
lines.append(" * 同一个偶像在不同波次可能是不同的曲子（灯织 25 / 99、巡 75 / 98、真乃 5 / 100），")
lines.append(" * 所以按波次索引而不是按训练家。`Trainer.getBattleBgm` 会优先查这张表。")
lines.append(" *")
lines.append(" * 由 `battle/scripts/_gen_lineup.py` 的同级脚本生成，不要手改。")
lines.append(" */")
lines.append("export const IDOL_BGM_BY_WAVE: Readonly<Record<number, string>> = {")
for wave in sorted(bgm_by_wave):
    lines.append('  %d: "idols/%s",' % (wave, bgm_by_wave[wave]))
lines.append("};")
lines.append("")

io.open(OUT, "w", encoding="utf-8").write("\n".join(lines))
print("生成 %d 条 BGM -> %s" % (len(bgm_by_wave), OUT))
for wave in sorted(bgm_by_wave):
    print("  %-4s %s" % (wave, bgm_by_wave[wave]))
