# ShinyPoke 交接包（宝可梦 × 闪耀色彩的 Roguelike）

## Git 版本管理

从 2026-12-18 起，以仓库根目录的 `main` 分支为主线，初始快照为 `baseline-20261218`。最初的交接包没有完整 Git 历史。素材和翻译以普通文件跟踪，克隆时无需初始化子模块。已有 EXE、旧补丁、QA 日志和个人存档保留在本地。

在 Windows 上准备 Node.js 24.9 或更新版本、pnpm 10.34.5 和 Python 3。在仓库根目录打开 PowerShell，运行下列命令启动开发版。

```powershell
Set-Location pokerogue-src
pnpm install --frozen-lockfile
pnpm start:dev
```

从项目根目录运行 `python battle/_gen_story_all.py` 可以根据正式稿重新生成剧情。修改正式稿后应将原稿与对应生成文件一起提交。发布流程见 [构建说明](docs/04_BUILD_TEST_PACKAGE.md)。首次生成本地 release 时使用 `python scripts/pack-release.py --incremental --all --no-zip`（工作目录为 pokerogue-src），避免全量清空启动脚本。

下方为历史交接说明，其中 PATCHES 及旧发布包路径仅适用于原工作区。

> **2026-12-17 更新**　网页版已接入六个正式结局和六张专属 CG。运行 `python battle/_gen_story_all.py` 会同步生成 20 层、100 层三条战前剧情和全部结局，忽略文件名带“修订稿”的文本。100 层同时携带豆豆鸽和进化型时优先播放进化型分支，融合副体也计入。结局 2 与真结局以真乃退场后指定角色的登场标记定位现实立绘，保留这些标记。修改后须重新构建，增量发布时另行同步 `public/data/idol-scripts.json`、新增的 CG 和立绘及其图集，更新图片清单。剧情测试位于 `pokerogue-src/test/tests/idol/`。以下为历史交接记录。

> **2026-12-16 更新**　下文保留原交接记录。75、99 层未接入及 98 层旧变体的说明已过时。当前用 battle/_gen_story_all.py 生成 25/75 选择、98 正式稿、99 共通段与四分支、结局 4《千万可能》。修改后需重建、增量打包并同步 JSON。99 层胜利时若 25 错、75 对且持有豆豆鸽系，则锁定结局 4，跳过普通战后对话和 100 层。其余结局仍沿用原文。已移除图鉴买蛋入口、相关筛选提示和万圣节劲敌预加载。回归测试见 pokerogue-src/test/tests/idol/story-routing.test.ts。


> 交接对象：接手开发/维护的 agent。这份文档只求准确、可查、可复现。
> 上游：PokéRogue v1.12.2.8（TypeScript + Phaser 4 + Vite 8）。
> 基准提交：原仓库 `fd3066e`（tag `v-idol-working`，说明文字：基本功能实现版本）。
> 本次交接时，所有改动都还在工作区里、**没有 git 提交**。交接包内**不含 .git**，改动见 `PATCHES/`。

---

## 0. 交接包结构

```
ShinyPoke_handoff/
├── README.md                          ← 本文件，先读这里
├── docs/
│   ├── 01_ARCHITECTURE_AND_MODS.md    项目结构 + 全部改造点索引（按模块，带源文件位置）
│   ├── 02_STORY_PIPELINE.md           剧情系统：txt 格式、生成脚本、运行时 JSON、分支、选项
│   ├── 03_ASSETS_AND_AUDIO.md         立绘 4 类、音频、资源同步路径
│   ├── 04_BUILD_TEST_PACKAGE.md       构建、打包 release、Electron、测试、缓存
│   ├── 05_KNOWN_ISSUES_AND_TODO.md    已知问题、待办、调试日志、用户偏好/约束
│   └── 06_ROLLBACK_AND_BACKUPS.md     回滚点、备份目录、patch 说明
├── PATCHES/                           相对 fd3066e 的证据材料
│   ├── tracked-changes-vs-fd3066e.patch   （已跟踪文件的完整 diff，不含 assets/locales 子模块）
│   ├── new-files-untracked.txt            （未纳入 git 的新增文件清单）
│   ├── status-short.txt / status         （git status --short）
│   ├── assets-status.txt                  （assets 子模块的改动清单，多为音频删改）
│   ├── locales-vs-HEAD.patch              （locales 子模块 zh-Hans 的改动）
│   └── locales-status.txt
├── pokerogue-src/                     完整工作副本（含 node_modules、dist、assets、locales、electron）
│                                       不含：.git、dist_old、electron-dist、assets/.git、locales/.git
└── battle/
    ├── scripts/                       剧情源文本（轮次NN_*.txt，含修订稿）、编排表 xlsx、生成器 _gen_lineup.py 等
    ├── release/                       可直接运行的网页成品（python -m http.server 8000 起）
    ├── _idols_raw/                    高清剧情立绘源（400×500）
    ├── _idols_pixel/                  像素立绘中间产物（284×352，不参与运行时）
    ├── pokemon-trainer-pixel-sprites(1)/  战斗像素立绘源（120×136）
    ├── _gen_story_all.py / _gen_intro_script.py / _gen_defeat_script.py / _gen_bgm.py
    └── *.json                         元数据（_idol_meta.json、_names.json、_sprite_size.json、_moves.json 等）
```

说明：
- 交接包里**已经生成过一遍**：`battle/scripts` 的全部非修订稿文本已在交接前重新导进 `idol-battle-scripts.ts` 等文件（当前覆盖 5～99 的 25 个剧情层，含 75/82/84/86/88/93/98/99 这些较新的层；扫描列表里另有 999，走 `_gen_defeat_script.py`），`battle/release/data/idol-scripts.json` 同步过，`dist` 也重新 build 过。
- 交接后 `battle/release` 与 `pokerogue-src/dist` 的资产 chunk 是配对的（已清理过期 chunk）。
- 原工作区里存在的 `battle/_audio_orig`、`battle/_backup_*`、`battle/ShinyPoke`、`battle/ShinyPoke-测试版`、`pokerogue-src/electron-dist` 没有复制进来（可重建、或属备份）。见 `06_ROLLBACK_AND_BACKUPS.md`。

---

## 1. 工具链

原机器上使用的运行时（新 agent 可按自己环境替换成 `node` / `pnpm` / `python`）：

| 工具 | 路径 |
|---|---|
| Node | `C:\Users\ASUS\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe` |
| pnpm | `C:\Users\ASUS\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\pnpm\bin\pnpm.cjs`（用 `node pnpm.cjs ...` 调） |
| Python | `C:\Users\ASUS\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe` |

pnpm 的 store 在 `C:\Users\ASUS\AppData\Local\pnpm\store\v11`（约 0.6 GB），本包的 node_modules 已从该 store 重建完毕，可直接用。

**重装依赖注意**（一般不需要，`node_modules/` 已经完整）：
```powershell
cd pokerogue-src
$env:CI = "true"
node <pnpm.cjs> install --offline --frozen-lockfile --ignore-scripts
```
不要省略 `--ignore-scripts`：`package.json` 的 `postinstall` 会调 `lefthook install` 和 `git config ...`，而交接包里没有 `.git`，会以 exit 128 报错（依赖本身其实已经装好）。

---

## 2. 最常用流程（命令）

以下命令默认 `cwd` = `ShinyPoke_handoff` 根目录。

### 2.1 改完剧情 txt 后重新生成

```powershell
cd battle
python _gen_story_all.py        # 5~99 各层战前/战后、35 层虫系分支、54 层豆豆鸽分支、25 层选项 followUp、public/data/idol-scripts.json
python _gen_intro_script.py     # 00 层开场 → player-intro-script.ts
python _gen_defeat_script.py    # 999 层战败 → player-defeat-script.ts
```

三个脚本已改成基于 `__file__` 的相对基路径（`BASE = dirname(dirname(script))`），不再写死 `C:\Users\...`。
生成目标固定为：
- `pokerogue-src/src/data/trainers/idol-battle-scripts.ts`
- `pokerogue-src/src/data/trainers/idol-battle-variants.ts`（只改 35 / 54 的分支块，其他手写分支如 98/99 不动）
- `pokerogue-src/src/data/trainers/idol-choice-scripts.ts`（只改 25 层两个选项的 `followUp`）
- `pokerogue-src/public/data/idol-scripts.json`
- `pokerogue-src/src/data/trainers/player-intro-script.ts`
- `pokerogue-src/src/data/trainers/player-defeat-script.ts`

### 2.2 构建 + 同步到可运行目录

```powershell
cd pokerogue-src
node node_modules\typescript\bin\tsc --noEmit -p tsconfig.json    # 类型检查
node <pnpm.cjs> build                                               # vite build → dist/（~1 分钟）
python scripts\pack-release.py --incremental --no-zip               # dist → ../battle/release（~10–25 秒）
copy public\data\idol-scripts.json ..\battle\release\data\idol-scripts.json   # 必须手动同步！
```

- `pack-release.py` 的 `--incremental` **不删旧 chunk**，`battle/release/assets` 会越堆越多。验证完后应删掉 `release/assets` 中不在 `dist/assets` 的文件（见 `04_BUILD_TEST_PACKAGE.md` 的清理脚本）。
- Vite 构建时 `publicDir` 是 `false`，但项目自带的插件 `plugins/vite/vite-minify-json-plugin.ts` 会在 `generateBundle` 阶段把 `assets/` **和** `locales/` 里的内容原样拷进 `dist/`（JSON 会压缩，其它文件直接拷贝）。所以 `pnpm build` 之后的 `dist/` 已经是完整的静态资源；`pack-release.py` 再把 `dist/` 复制/裁剪进 `battle/release/`。
- 改图（PNG）是另一条路：直接改 `pokerogue-src/assets`、`dist`、`battle/release` 三处同名文件即可（见 `03_ASSETS_AND_AUDIO.md`）。

### 2.3 本地起服务测试

```powershell
cd battle\release
python -m http.server 8000 --bind 127.0.0.1
```
- 浏览器：`http://localhost:8000/`
- 测试参数：`http://localhost:8000/?test=1&wave=25`（`test=1` 的详细效果见 `01_…` 第 4 节；`wave=N` 直接跳层，也在 `overrides.ts` 里实现）。
- **强刷**：F12 → Network 勾 Disable cache → `Ctrl+Shift+R`。产物是带 hash 的 chunk，旧缓存会导致「改了但没生效」的假象。

### 2.4 Electron（仅在需要打桌面版时）

见 `04_BUILD_TEST_PACKAGE.md` 第 4 节（含必须的 3 段 semver 临时写法、镜像环境变量、`ELECTRON_RUN_AS_NODE` 的坑）。

---

## 3. 速查（事实表）

### 3.1 波次布局（固定偶像战都在 `pokerogue-src/src/data/trainers/fixed-battle-configs.ts`）

| 波次 | 偶像 | 备注 |
|---|---|---|
| 5 | 真乃 | 序章，托付豆豆鸽 |
| 8 | 甘奈 & 甜花 | 双打教程 |
| 15 | 冬优子 | 幼年形态 |
| 20 | 日花 & 叶月 | 双打 |
| 25 | 灯织 | 给太晶珠，**战后**有剧情选项 |
| 30 | 阳希 | 一般系馆主 |
| 35 | 朝日 | 虫系；**有 / 无虫系**两套战前台词 |
| 40 | 结华 | 水系馆主 |
| 43 | 雾子 | 幽灵系馆主 |
| 47 | 咲耶 | 超能系馆主 |
| 50 | 摩美美 | 给 MEGA 石 |
| 54 | 路加 | **有 / 无豆豆鸽系**两套战前+战后台词 |
| 60 | 夏叶 | 格斗系馆主 |
| 62 | 凛世 | 冰系馆主 |
| 65 | 树里 | 电系馆主 |
| 68 | 智代子 | 妖精系馆主 |
| 70 | 果穗 | 火系馆主 |
| 75 | 巡 | **战前**有剧情选项 |
| 82 / 84 / 86 / 88 | 小糸 / 円香 / 透 / 雏菜 | 四天王 |
| 93 | 恋钟 | 冠军 |
| 98 | 巡 | 最终战（按 junChoice 有变体） |
| 99 | 灯织 | 最终战（按 techIChoice 有变体） |
| 100 | 真乃 | 最终 Boss |

- 阵容：`pokerogue-src/src/data/trainers/idol-battle-lineup.ts`（由 `battle/scripts/_gen_lineup.py` 从 `偶像战编排表.xlsx` 生成，**别手改**）。
- 单/双打由编排表生成到 `idol-battle-variants` 相关的映射；`fixed-battle-configs.ts` 的 `idol()` 读 `IDOL_BATTLE_VARIANTS[wave] === "double"`。8 层和 20 层是双打，具体以生成结果为准。
- BGM：`pokerogue-src/src/data/trainers/idol-battle-bgm.ts`（由 `battle/_gen_bgm.py` 从同一张 xlsx 生成，按波次索引）。

### 3.2 敌方人数（`pokerogue-src/src/field/trainer.ts` 的 `getIdolPartySize`）

`<=5 → 1`，`<=8 → 2`，`<=15 → 3`，`<=20 → 4`，`<=25 → 5`，之后 `6`。

### 3.3 固定进化装置（`pokerogue-src/src/modifier/modifier-type.ts` 的 `getCustomRewardTypeOptions`）

```ts
const GUARANTEED_KEY_ITEMS: Readonly<Record<number, string>> = {
  25: "TERA_ORB",
  50: "MEGA_BRACELET",
  68: "DYNAMAX_BAND",
};
```
命中这些波次且尚未持有 → 奖励只出这一项。**以这份代码为准**；源码里还有几处旧注释写着 60/70，是历史遗留，不改逻辑。
测试模式（`?test=1`）**刻意不发**这三件，方便验证固定发放。

### 3.4 结局判定（`pokerogue-src/src/system/idol-run-flags.ts`）

六个结局由 25 层选择（techI）、75 层选择（jun）、队伍里是否有豆豆鸽系共同决定：
- 两对 + 有豆豆鸽系 → `true`
- 两对 + 无 → `fake1`
- 其它 + 无 → `fake2`
- 灯对/巡错 + 有 → `fake3`
- 灯错/巡对 + 有 → `fake4`
- 两错 + 有 → `fake5`

结局文本在 `src/data/idol-endings.ts`；`realWorldFrom` 字段仍未填（见 `05_…` 待办）。

### 3.5 关键入口文件

| 内容 | 文件 |
|---|---|
| 偶像训练家配置（名字、应援色、双打名、BGM） | `src/data/trainers/trainer-config.ts` |
| 固定偶像战安排 | `src/data/trainers/fixed-battle-configs.ts` |
| 固定战阵容 | `src/data/trainers/idol-battle-lineup.ts` |
| 剧情文本（编译进包） | `src/data/trainers/idol-battle-scripts.ts`（生成物）+ `idol-battle-variants.ts`（手写分支：35/54/98/99） |
| 运行时剧情覆盖 | `src/data/trainers/idol-scripts-runtime.ts` + `src/loading-scene.ts` 预载 `data/idol-scripts.json` |
| 开场 / 战败剧情 | `src/phases/player-intro-phase.ts`、`src/phases/player-defeat-phase.ts`、`src/data/trainers/player-intro-script.ts`、`player-defeat-script.ts` |
| 招募偶像入队 | `src/phases/idol-recruit-phase.ts`、`src/ui/handlers/idol-recruit-ui-handler.ts` |
| 结局 | `src/phases/idol-ending-phase.ts`、`src/data/idol-endings.ts`、`src/system/idol-run-flags.ts` |
| 剧情选择 | `src/data/trainers/idol-choice-scripts.ts`（`IDOL_CHOICES` 25/75、`playIdolChoice`） |
| 自定义奖励三选一 | `src/modifier/modifier-type.ts`（`getCustomRewardTypeOptions`、`heldPool`、`GUARANTEED_KEY_ITEMS`） + `src/phases/select-modifier-phase.ts` |
| 战斗道具窗口（伤药/复活/圣灰） | `src/ui/handlers/ball-ui-handler.ts` |
| 对话颜色 / 描边 | `src/ui/text.ts` + `src/ui/handlers/message-ui-handler.ts` |
| 桌面版 | `electron/main.cjs`、`electron/preload.cjs`、`src/system/desktop-save.ts`、`package.json` |

---

## 4. 工作约定（用户明确要求过的）

1. **一次只改指定的一处**，不要顺手重构/统一其他正常功能。改完说明「动了哪一处、哪些没动」。
2. 不要 `git commit` / `git push`（用户没有要求过）。
3. 「有的话告知我」：发现阵容/配置/剧情对不上等，**直接报告**，不要擅自修正。
4. 汇报不写耗时、不写打包状态（除非被问）；给完整结果，不给中间进度。
5. 用户改剧情的方式：直接改 `battle/scripts/轮次NN_*.txt`，然后让跑生成脚本。**只认不带「修订稿」后缀的正式稿**；空文件跳过（`_gen_story_all.py` 已处理）。
6. 不要再写一次性补丁脚本后又忘删；本交接包里只保留了生成脚本（`_gen_*.py`）。历史上一堆 `_fix_*.py` 留在原工作区，**没有**带来。
7. 改 UI 时用户偏好：立绘用滑入/滑出（不是 alpha 淡入），玩家永远是主视角、要在画面里。
8. 类型/文案里的弯引号等：保持代码里现有写法，别做全局替换。

---

## 5. 现在最需要注意的事

- **`battle/scripts` 的 75 层新分支还没被生成脚本支持**：文件 `轮次75_战前_选项前.txt`、`轮次75_战前_选项后_正确.txt`、`轮次75_战前_选项后_错误.txt` 已写好，但 `_gen_story_all.py` 目前只认识 `战后_选项前` 和 25 层的 ` postwar选项后` 分支，`IDOL_CHOICES[75]` 的 followUp 仍是之前手写的两行。详见 `05_…` 的 TODO。
- 剧情/选项/奖励的修改历史里有几处**已知坑**（刷新缓存、displayed scene、`onActionInput` 置空导致卡死等），见 `05_…`「踩过的坑」。
- 原工作区里有很多调试用 `console.error` 日志（`[Choice]`、`[Defeat]`、`[genParty]`、`[lineup]`、`[owner]`、`[slot]`、`[sendOut]`、`[faint]`、`[switchSummon]`、`[summon]`、`[capture]`、`[release]`、`[items]`、`[bgm]`、`[idol-recruit]` 等）。用户说过验证完后可以清理，但**目前仍在源码里**，不要当成报错。清单在 `05_…`。

---

## 6. 文档索引

- **01_ARCHITECTURE_AND_MODS.md** — 系统怎么改的、每个文件负责什么
- **02_STORY_PIPELINE.md** — 剧情文件命名、解析规则、生成命令、运行时覆盖、分支/选项的完整说明
- **03_ASSETS_AND_AUDIO.md** — 立绘（4 类）源→目标表、音频规格、替换与缓存
- **04_BUILD_TEST_PACKAGE.md** — 构建 / pack-release / Electron / 缓存与 chunk 清理 / 测试
- **05_KNOWN_ISSUES_AND_TODO.md** — 已知 bug、控制台噪音、待办、调试日志、用户偏好
- **06_ROLLBACK_AND_BACKUPS.md** — 备份目录、如何回滚、patch 文件说明
