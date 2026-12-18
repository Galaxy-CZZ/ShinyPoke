# 02 剧情系统（完整）

> **2026-12-16 更新**　下文保留原交接记录。75、99 层未接入及 98 层旧变体的说明已过时。当前用 battle/_gen_story_all.py 生成 25/75 选择、98 正式稿、99 共通段与四分支、结局 4《千万可能》。修改后需重建、增量打包并同步 JSON。99 层胜利时若 25 错、75 对且持有豆豆鸽系，则锁定结局 4，跳过普通战后对话和 100 层。其余结局仍沿用原文。已移除图鉴买蛋入口、相关筛选提示和万圣节劲敌预加载。回归测试见 pokerogue-src/test/tests/idol/story-routing.test.ts。


剧情 = `battle/scripts/` 下的 txt（**唯一源**）→ 生成脚本 → TS 剧本表 + 运行时 JSON → 游戏内播放。

---

## 1. 目录与命名

`battle/scripts/`（交接包内）：
- `轮次NN_*.txt` —— 各层偶像战文本（NN 是波次，不补零也可以，00 是开场）
- `_*.py` —— 剧本/阵容/道具生成器（在 `battle/scripts` 下，见第 6 节）
- `偶像战编排表.xlsx` + `偶像战编排表.md` —— 阵容/BGM/关卡配置总表
- `剧本大纲.docx` / `剧本大纲_修订讨论稿01.docx` —— 剧情设计大纲
- `idol-portraits.json` —— `rinze -> {enza:"1930120010", cat:"stand"}` 这张偶像名→立绘编号的表
- 其它 xlsx（道具对照表等）

### 1.1 文件后缀 → 语义

`_gen_story_all.py` 的 `SPECIAL` 表（当前）：
```python
SPECIAL = {
    "战后_选项前": "outro",
    "战前_无虫系": "intro_nobug",
    "战前_有虫系": "intro",
    # 54 层路加：队伍里有没有豆豆鸽系，战前和战后都不一样
    "战前_有豆豆鸽": "intro",
    "战前_无豆豆鸽": "intro_notrinity",
    "战后_有豆豆鸽": "outro",
    "战后_无豆豆鸽": "outro_notrinity",
}
```
其它规则：
- `轮次NN_战前.txt` / `轮次NN_战后.txt` → 该层默认 `intro` / `outro`
- `轮次NN_战后_选项前.txt` → `outro`（优先级高于 `轮次NN_战后.txt`）
- 文件名里带 **「修订稿」** 的**任何文件**一律跳过（`if "修订稿" in suffix or "修订稿" in name: skip`）——用户的历史版本，不要导入
- **空文件**（0 字节）跳过
- `轮次00.txt` → 开场（不走 `_gen_story_all.py`，用 `_gen_intro_script.py`）
- `轮次999_战败.txt` → 战败（用 `_gen_defeat_script.py`）
- `轮次999` 若被 `_gen_story_all.py` 扫到（当前扫描列表里会出现 999，但两段都是 0 行），不会写进 `IDOL_BATTLE_SCRIPTS`。

**当前扫描到的波次（26 个，2026-12-16 交接时状态）**：
`5, 8, 15, 20, 25, 30, 35, 40, 43, 47, 50, 54, 60, 62, 65, 68, 70, 75, 82, 84, 86, 88, 93, 98, 99, 999`

其中：
- 75 层只有 `战后` 21 行可用；战前文件是 `轮次75_战前_选项前.txt` 以及 `轮次75_战前_选项后_正确.txt` / `_错误.txt` —— **当前生成脚本不认识这些后缀**（见 TODO）
- 99 层 `战前` 是 0 行；99 的文本被拆成 `轮次99_战前_共通部分.txt`、`轮次99_战前_双选项对.txt`、`轮次99_战前_双选项错.txt`、`轮次99_战前_选项一对选项二错.txt`、`轮次99_战前_选项一错选项二对.txt` —— **也没被生成脚本识别**（见 TODO）
- 98 层正常（战前/战后）

### 1.2 txt 格式

一行一句，**第一个**全角 `：` 或半角 `:` 之前是说话人，之后是台词：

```
：（一阵天旋地转，我从空中摔到了草地上）     ← 冒号前为空 = 旁白
我：疼疼疼……我这是在哪？                      ← 说话人「我」= 玩家发言
灯织：……                                    ← 偶像名 = 对话时用她的应援色
```

- 没有冒号的行 → 整行当旁白（`speaker=""`）
- `speaker` 的匹配：在 `message-ui-handler.matchSpeaker()` 里用 `speaker === name || speaker.includes(name) || name.includes(speaker)` 比对当前对手/搭档的 `config.name`；命中就套 `dialogueColor`
- 玩家 `"我"` 与旁白 `""` 都走白色、无描边分支
- 立绘演出指令直接写在台词行里（同一行，会被 `split_stage_marks` 从台词里剥掉）：
  - `【登场：A、B】` → 这句播放前让 A、B 出现（滑入）
  - `【退场：A】` → 这句播放完后让 A 消失（滑出）
  - 多个名字用 `、` 或 `,` 分隔；`登场`/`退场` 后跟全角或半角冒号都行
- 生成到 TS 时一行变成：
  ```ts
  ["灯织", "台词", { show: ["灯织"], hide: ["日花"] }],
  ```
  （没有 stage 指令就没有第三项）
- 台词里的双引号 `"` 会被脚本转义成 `\"`。

---

## 2. 生成脚本

### 2.1 `battle/_gen_story_all.py`

流程（打印的 ①②③④ 对应）：
1. `scan_waves()` 扫 `battle/scripts`，按规则收集每个波次的文件 → dict
2. `parse_txt()` 每行 → `(speaker, text, stage?)`
3. ① 写 `pokerogue-src/src/data/trainers/idol-battle-scripts.ts`：`IDOL_BATTLE_SCRIPTS: Record<number, {intro, outro}>`
4. ② 在 `idol-battle-variants.ts` 里**原地替换** 35 层无虫系分支的 `intro` 数组（定位 `when: () => !partyHasBugType(),` 之后的第一个 `intro: [`）
5. ②b 在 `idol-battle-variants.ts` 里原地替换 54 层无豆豆鸽分支的 `intro` 与 `outro`（定位 `when: () => !hasTrinityInParty(`）
6. ③ 写 `pokerogue-src/public/data/idol-scripts.json`：`{ "<wave>": { "intro": [...], "outro": [...] } }`（字段格式同 TS，JSON 里 stage 是对象 `{show:[...],hide:[...]}`）。**不含** 35/54 等变体（变体是编译期逻辑）
7. ④ 读 `轮次25_战后_选项后_正确.txt` 与 `轮次25_战后_选项后_错误.txt`，替换 `idol-choice-scripts.ts` 里 `IDOL_CHOICES[25]` 两个选项的 `followUp` 数组

用法（在 `battle/` 下）：
```powershell
python _gen_story_all.py
```
基路径已改成相对 `__file__`（`BASE = dirname(dirname(script))`）：脚本在 `ShinyPoke_handoff/battle/` 下时，输出到 `ShinyPoke_handoff/pokerogue-src/...`；原工作区同理。

### 2.2 `battle/_gen_intro_script.py`
`轮次00.txt` → `pokerogue-src/src/data/trainers/player-intro-script.ts`（导出 `PLAYER_INTRO_SCRIPT`，`[speaker, text]` 数组；旁白/「我」）。
- 只认 `轮次00.txt`（带修订稿的不算）；空文件会报错退出
- 会备份旧文件到 `battle/_backup_intro/`（若目录不存在会自动建）

### 2.3 `battle/_gen_defeat_script.py`
`轮次999_战败.txt` → `pokerogue-src/src/data/trainers/player-defeat-script.ts`（`PLAYER_DEFEAT_SCRIPT`）。
- 备份到 `battle/_backup_defeat/`
- 当前是 7 行（交接前新加的）

### 2.4 `battle/_gen_bgm.py`
`battle/scripts/偶像战编排表.xlsx` 的「背景音乐名称」列 → `pokerogue-src/src/data/trainers/idol-battle-bgm.ts`（`IDOL_BGM_BY_WAVE`）。依赖 `openpyxl`。

### 2.5 `battle/scripts/_gen_lineup.py`
`偶像战编排表.xlsx` → `pokerogue-src/src/data/trainers/idol-battle-lineup.ts` + `idol-battle-variant-lineups.ts`。
- 支持精灵列的前缀：`极巨化喷火龙` / `超级喷火龙`（形态）
- 支持列：太晶属性、携带道具、对战形式（单打/双打）、太晶精灵名/太晶属性（详见 xlsx 的「说明」页和脚本 docstring）
- `_gen_story_all.py` 修改的是 `idol-battle-variants.ts`（手写文件），而 `_gen_lineup.py` 写的是 `idol-battle-lineup.ts` 和 `idol-battle-variant-lineups.ts`（同目录）；别混淆
- `battle/scripts/_gen_scripts.py` 是老版本剧情生成器（相对 cwd 的路径，且不支持后来的分支/运行时 JSON），只保留作参考，**不要用**它覆盖 `idol-battle-scripts.ts`；现在的正路是 `_gen_story_all.py`

---

## 3. TS 数据结构与运行时优先级

### 3.1 `idol-battle-scripts.ts`
```ts
export interface IdolScriptStage { show?: readonly string[]; hide?: readonly string[]; }
export type IdolScriptLine = readonly [speaker: string, text: string, stage?: IdolScriptStage];
export const IDOL_BATTLE_SCRIPTS: Readonly<Record<number, IdolBattleScript>> = { ... };
```

### 3.2 `idol-battle-variants.ts`（手写，不被整体覆盖）
```ts
export interface IdolBattleVariant { when: () => boolean; intro?: ...; outro?: ...; lineup?: IdolBattleLineup; }
export const IDOL_BATTLE_VARIANTS = {
  35: [{ when: () => !partyHasBugType(), intro: [...] }],
  99: [{ when: () => idolRunFlags.techIChoice === "wrong", ... }, { when: ... === "correct", ... }],
  98: [{ when: () => idolRunFlags.junChoice === "wrong", ... }, ... "correct" ...],
  54: [{ when: () => !hasTrinityInParty(globalScene.getPlayerParty()), intro: [...], outro: [...] }],
};
export function getActiveVariant(wave) { return IDOL_BATTLE_VARIANTS[wave]?.find(v => v.when()); }
export function getActiveLineup(wave) { return getActiveVariant(wave)?.lineup ?? IDOL_BATTLE_LINEUPS[wave]; }
export function getActiveIntro(wave) {
  return getActiveVariant(wave)?.intro ?? getRuntimeScript(wave)?.intro ?? IDOL_BATTLE_SCRIPTS[wave]?.intro;
}
export function getActiveOutro(wave) { ...outro 同理... }
```
**优先级（intro/outro 都一样）**：`变体（when 为真的那个）` → `运行时 JSON` → `内置 TS`。
`partyHasType(type)`、`partyHasBugType()`、`hasTrinityInParty(party)`（豆豆鸽系：Pidove 系）在文件顶部。

**注意**：`_gen_story_all.py` 只会覆盖 35 和 54 两个波次的变体内容。98/99 的变体（按选择结果的 4 种组合，其中 99 目前只写了 techI 对/错两支；98 只写了 jun 对/错两支）是手写的，不在生成脚本里。99 的新 txt 分支（`双选项对/双选项错/选项一对选项二错/选项一错选项二对` + `共通部分`）**还没有**对应的 4 组合变体结构，是 TODO。见 05。

### 3.3 运行时覆盖 JSON
- `pokerogue-src/public/data/idol-scripts.json` → 构建时落到 `dist/data/idol-scripts.json`；`battle/release/data/idol-scripts.json` 是运行时真正读的（**每次构建后需要手动拷贝**：`copy public\data\idol-scripts.json ..\battle\release\data\`）
- `loading-scene.ts`：`this.load.json("idol-scripts", "data/idol-scripts.json")`
- `battle-scene.ts` `create()`：`installRuntimeScripts(this.cache.json.get("idol-scripts"))`（try/catch）
- `src/data/trainers/idol-scripts-runtime.ts`：只在初始化时读一次（`initialized` 单例），结构校验（`normalizeLines`：数组里每项至少 `[speaker, text]`；第三项是对象才收）；任何失败 → 空表 → 回落内置
- 通过 JSON 可以**不重新编译**就改剧情，**前提是浏览器拿到的 `data/idol-scripts.json` 是新的**（缓存/强刷）

### 3.4 `idol-choice-scripts.ts`（选项）
- 只有两处：`IDOL_CHOICES[25]`（`target: "techI"`, `timing: "after"`——战后在招募阶段弹）和 `IDOL_CHOICES[75]`（`target: "jun"`, `timing: "before"`——战前弹）
- `IdolChoiceScript { target, timing, prompt, options: [{ label, correct, followUp? }] }`
- 选完写 `idolRunFlags.techIChoice` / `junChoice`（`"correct" | "wrong"`）
- 弹窗实现 `playIdolChoice()`：
  - 用 `ui.setMode(UiMode.OPTION_SELECT, { blockCancelButton: true, options })` —— 不用 overlay（`clear()` 不会回退 overlay 栈，会卡死）；**blockCancelButton** 防止取消键直接确定分支
  - handler 里设 flag → 3 秒兜底计时从点选之后才开始 → `ui.setMode(UiMode.MESSAGE).then(resolve)`
  - 选完后播 `picked.followUp`（支持 `【登场/退场】` 演出指令，滑入滑出）
- 25 层的 `followUp` 由 `_gen_story_all.py` 步骤④从 txt 重写；75 层的 `followUp` 目前是手写在 TS 里的两行，**尚未**接上 75 的新 txt 文件（TODO）
- 结局判定读这两个 flag + 豆豆鸽系（见 `idol-run-flags.ts` 的 `resolveIdolEnding`）。

### 3.5 播放流程（上下文）
- 战前：`encounter-phase.ts` 的 `playScriptedIntro()`（`getActiveIntro(wave)`）→ 若 `IDOL_CHOICES[wave]?.timing === "before"` 则弹选择（75 层）→ 召唤。
- 战后：`idol-recruit-phase.ts` 播 `playScriptedOutro()`（`getActiveOutro(wave)`）→ 若 `timing === "after"` 弹选择（25 层）→ 招募。
- `showDialogue(text, speaker === "我" ? "我" : speaker, null, cb)` 负责台词；说话人 `""`/`"我"`/偶像名分别对应旁白/玩家/偶像（颜色见 01 文档）。
- 战败：`game-over-phase.ts` → `player-defeat-phase.ts`（`PLAYER_DEFEAT_SCRIPT`），黑底（500ms 淡入）+ 玩家立绘 + 台词。
- 开场：`select-starter-phase.ts` 之后 `player-intro-phase.ts`（`PLAYER_INTRO_SCRIPT`，只出玩家立绘）。

---

## 4. 怎么加/改一层剧情（标准流程）

1. 在 `battle/scripts/` 写 `轮次NN_战前.txt` / `轮次NN_战后.txt`（或对应分支后缀），名字别带「修订稿」
2. 确认该层在 `fixed-battle-configs.ts` 的 `classicFixedBattles` 里有固定战、在 `idol-battle-lineup.ts` 里有阵容（否则随机遭遇不会用这些文本）
3. `cd battle && python _gen_story_all.py`，看输出里的「NN 层: 战前 x 行 / 战后 y 行」对不对；检查 `pokerogue-src/src/data/trainers/idol-battle-scripts.ts`
4. `cd ../pokerogue-src && node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json`，然后 build + pack-release，**拷 `public/data/idol-scripts.json` 到 `battle/release/data/`**
5. 运行测试：`/?test=1&wave=NN`（会带跳层/测试角色）
6. 刷新时用强刷，别信普通 F5

若只是修字不影响逻辑，也可以只改 `public/data/idol-scripts.json` 并拷到 `battle/release/data/`（运行时覆盖层优先级高于内置 TS）——但注意变体层优先级最高：35/54/98/99 这些层，变体一旦命中会盖掉运行时覆盖。

---

## 5. 现有文本小抄（截至交接）

- `IDOL_BATTLE_SCRIPTS` 13? → 现在 26 个波次（见上）；`idol-scripts.json` 25 层（跳过 999 和 0）
- 25 层：`轮次25_战前.txt`、`轮次25_战后_选项前.txt`、`轮次25_战后_选项后_正确.txt`、`轮次25_战后_选项后_错误.txt`（另有 `_修订稿` 版本，跳过）
- 54 层：`轮次54_战前_有豆豆鸽.txt` / `_无豆豆鸽`、`轮次54_战后_有豆豆鸽.txt` / `_无豆豆鸽`（注意 `轮次54_战前_有豆豆鸽 _修订稿.txt` 里文件名多了一个空格，但带修订稿，被跳过）
- 35 层：`轮次35_战前_无虫系.txt` / `轮次35_战前_有虫系.txt` / `轮次35_战后.txt`
- 75 层：`轮次75_战前_选项前.txt`、`轮次75_战前_选项后_正确.txt`、`轮次75_战前_选项后_错误.txt`、`轮次75_战后.txt`（**战前三类尚未被脚本接入**）
- 99 层：`轮次99_战前_共通部分.txt`、`轮次99_战前_双选项对.txt`、`轮次99_战前_双选项错.txt`、`轮次99_战前_选项一对选项二错.txt`、`轮次99_战前_选项一错选项二对.txt`、`轮次99_战后.txt`（**战前五类尚未被脚本接入**）
- 98 层：`轮次98_战前.txt` / `轮次98_战后.txt`（有手写变体：junChoice 错/对）
- 00：`轮次00.txt` → `player-intro-script.ts`（交接时 14 行）
- 999：`轮次999_战败.txt` → `player-defeat-script.ts`（交接时 7 行）
- 其余层 5/8/15/20/30/40/43/47/50/60/62/65/68/70/82/84/86/88/93 都是普通 `战前/战后` 文本

> 别怕跑生成脚本：它是幂等的，且**只读非修订稿、非空文件**。每次改完 txt 直接重跑三个脚本就行（`_gen_story_all.py` / `_gen_intro_script.py` / `_gen_defeat_script.py`）。

---

## 6. 生成器一览（battle/ 下）

| 脚本 | 作用 | 输出 |
|---|---|---|
| `_gen_story_all.py` | 5~99 全层 txt → 剧本表 + 运行时 JSON + 35/54 变体 + 25 followUp | `idol-battle-scripts.ts`、`idol-battle-variants.ts`、`idol-choice-scripts.ts`、`public/data/idol-scripts.json` |
| `_gen_intro_script.py` | 00 层 | `player-intro-script.ts` |
| `_gen_defeat_script.py` | 999 层 | `player-defeat-script.ts` |
| `_gen_bgm.py` | 编排表 BGM 列 | `idol-battle-bgm.ts` |
| `scripts/_gen_lineup.py` | 编排表阵列表 | `idol-battle-lineup.ts`、`idol-battle-variant-lineups.ts` |

历史遗留（在原工作区 `battle/` 下有很多 `_fix_*.py` / `_gen_story_15_25.py` / `_gen_variants.py` 等一次性脚本）：**没有带来交接包**，且它们写死了旧绝对路径，不要照抄。原工作区在 `battle/_backup_*` 留有各次改动的备份（见 06 文档），仅供参考。
