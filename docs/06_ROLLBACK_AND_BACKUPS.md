# 06 回滚与备份

> 交接包**不含 .git**。当前状态就是「最终状态」：没有 git 提交，也没有在包内保留逐次改动备份。
> 原工作区（`C:\Users\ASUS\Documents\deepseek-harness\default-workspace`）里还留着 `battle/_backup_*` 系列「改之前」备份和源仓库的 `.git`（基准 `fd3066e` / tag `v-idol-working`），需要回滚历史时可回原工作区取。

---

## 1. 证据材料（本包内）

- `PATCHES/tracked-changes-vs-fd3066e.patch`
  - 来源：`git -C pokerogue-src diff fd3066e -- . ':(exclude)assets' ':(exclude)locales'`
  - 内容：所有**已跟踪**文件的改动（64+ 个 src 文件 + `index.html`、`package.json`、`pnpm-lock.yaml`、`.env.production`、`test/`），
  - **不含**未跟踪的新文件（新增的 `idol-*.ts`、`electron/`、`public/`、`scripts/` 等）。那些文件以交接包内的最终内容为准；清单见下。
- `PATCHES/new-files-untracked.txt`（`git status --short --untracked-files=normal` 的 `??` 列表，含 `dist_old/`、`electron-dist/` 等原工作区条目）
- `PATCHES/status-short.txt`（`git status --short` 快照）
- `PATCHES/assets-status.txt`（assets 子模块改动清单：大量 `audio/bgm/*.mp3` 的删除/修改 + 新增 `audio/bgm/idols/*` 等，225+ 行；这是音频裁剪的索引）
- `PATCHES/locales-vs-HEAD.patch`、`PATCHES/locales-status.txt`（locales 子模块 4 个 zh-Hans 文件的改动：`command-ui-handler.json`、`menu.json`、`splash-texts.json`、`tutorial.json`）

> 想回滚某文件：在原工作区 `git -C pokerogue-src checkout fd3066e -- <path>`（会丢弃当前该文件改动）；或从交接包复制当前文件回去。
> 想「看以前是什么样」：在原工作区 `.git` 里 `git show fd3066e:<path>`；未跟踪的新文件没有历史（它们从创建起就是交接包里的版本）。

---

## 2. 与交接包「已知不同」的地方

1. 交接包在生成时**重新导入过剧情**：用 `battle/scripts`（当前 26 波次，含 75/82/84/86/88/93/98/99）重新生成了 `idol-battle-scripts.ts` / `idol-battle-variants.ts` / `idol-choice-scripts.ts` / `player-intro-script.ts` / `player-defeat-script.ts` / `public/data/idol-scripts.json`，并 build 过 `dist` → `pack-release.py` → 更新了 `battle/release`。
   - 原工作区当时还是上一次导入的 17 个波次（到 70 层），所以交接包比原工作区「新」。
   - 如果需要在原工作区复现：在原工作区跑 `battle\_gen_story_all.py` 等三个脚本（已改成相对路径），再 build + pack + 拷 JSON。
2. 交接包的 `battle/release/assets` 已清理掉不在 `dist/assets` 的 4 个过期 chunk。
3. 交接包 `pokerogue-src/node_modules` 是用 `node <pnpm> install --offline --frozen-lockfile` + `CI=true` 重建的（因为最初用 robocopy `/XJ` 拷丢了 junction 顶层链接；之后 `pnpm` 重装了）。pnpm 安装最后 `postinstall`（lefthook/git config）因为无 `.git` 报 exit 128，但依赖已装好；tsc/build 都通过。
4. 交接包 `battle/` 里只保留了：`scripts/`、`release/`、`_idols_raw/`、`_idols_pixel/`、`pokemon-trainer-pixel-sprites(1)/`、`_gen_story_all.py`、`_gen_intro_script.py`、`_gen_defeat_script.py`、`_gen_bgm.py`、以及一些元数据 json（`battle_data.json`、`_idol_meta.json`、`_names.json`、`_patch_list.json`、`_sprite_size.json`、`move_meta_cache.json`、`_moves.json`、`_move_audit.json`）。
5. 所有 `_gen_*.py` 的绝对路径已改成 `__file__` 相对基路径（原工作区和交接包**两处都改了**）。

---

## 3. 原工作区 `battle/_backup_*` 目录含义（可回滚点）

（都在原工作区，**未带入交接包**）

| 目录 | 保存的「改之前」版本 |
|---|---|
| `_backup_story` | `idol-battle-scripts.ts`、`idol-battle-variants.ts`、`idol-choice-scripts.ts`、`player-intro-script.ts`、`player-defeat-script.ts` 的旧内容（每次重新导入前覆盖） |
| `_backup_dialogue_style` | `message-ui-handler.ts`（.bak ~ .bak11 多个阶段）、`text.ts.bak`（对话描边/颜色/字号各次改动） |
| `_backup_binfo_x` | `pokemon.ts.bak`（BattleInfo 绝对定位之前） |
| `_backup_revive` | `modifier-type.ts.bak` / `.bak2`（复活 selectFilter 修复各阶段）、`ball-ui-handler.ts.bak` ~ `.bak4`（道具名、allParty、双打 consumeTurn） |
| `_backup_egg` | `mystery-encounter-biomes.ts.bak`、`egg-lapse-phase.ts.bak`（蛋系统关闭之前） |
| `_backup_mandatory` | `select-modifier-phase.ts.bak`（25/50/68 禁跳过最初写错位置的那版，已回滚）、`modifier-select-ui-handler.ts.bak`（改早退之前） |
| `_backup_choice` | `idol-choice-scripts.ts.bak`（加 `blockCancelButton` 之前） |
| `_backup_release_party` | `party-ui-handler.ts.bak`（删 CHECK 的 RELEASE 之前） |
| `_backup_koito` | koito 像素立绘旧图（4 份：源像素 / release / assets / dist） |
| `_backup_rinze_hd` | rinze 高清立绘旧图（各副本） |
| `_backup_rinze_pixel` | rinze 像素立绘旧图（6 处） |
| `_backup_intro` | `player-intro-script.ts.bak` |
| `_backup_defeat` | `player-defeat-script.ts.bak` |
| `_backup_select_modifier` | `select-modifier-phase.ts.bak`（自定义奖励/固定三选一的早先版本） |
| `_backup_script_loader` | `idol-scripts-runtime.ts` 等剧本装载相关旧版 |
| `_backup_text_style` | `text.ts` 及其它 UI 文本相关旧版 |
| `_backup_tera` | 太晶相关旧版 |
| `_backup_recruit` | 招募流程旧版（`idol-recruit-phase.ts` 等） |
| `_backup_rename` | trainer 改名相关旧版 |
| `_backup_exp_tier` | 经验道具分级/`TIER_OVERRIDES` 之前 |
| `_backup_starter_cand` / `_backup_starter_moves` | 初始宝可梦选择/技能相关 |
| `_backup_stage` / `_backup_stage_off` / `_backup_stage_v2`…`_v10` | 立绘舞台/演出（char sprite 滑入/玩家立绘/双打立绘）各阶段旧版 |
| `_backup_owner`、`_backup_partner_sprite`、`_backup_summon`、`_backup_swap`、`_backup_tera`（重复）、`_backup_locks…` | 各主题的局部旧版 |
| `_backup_lock_capsule` | 锁定胶囊相关旧版（`select-modifier-phase.ts.bak` 等） |
| `_backup_modifier_type_lock` | `modifier-type.ts` 的锁定/稀有度旧版 |
| `_backup_move_effect_phase`、`_backup_command_phase` | 对应 phase 旧版 |
| `_backup_game_mode`、`_backup_game_over_unlock` | game-mode/解锁相关旧版 |
| `_backup_hideinfo` | `pokemon.ts` 的 `hideInfo` 旧版 |
| `_backup_multi_portrait` | 多头像/双立绘旧版 |
| `_backup_trainer_name` | `trainer.ts` 名字拼接旧版 |
| `_backup_electron` | `electron/main.cjs` 的旧版 + 备份（曾经从它恢复过） |
| `_backup_binfo_x` | 同 `_backup_binfo_x` 上面的说明（BattleInfo x） |
| `_tut_backup` | 教程文本旧版 |
| `battle/scripts` 内的 `_apply_*.py` / `_repack_item_atlas.py` 等 | 道具/图标表生成脚本 |

另外还有若干原工作区里散落的 old 文件：`pokerogue-src/_backup/`、`dist_old/`、`battle/assets/…`（旧素材）等。

---

## 4. 常用回滚动作（原工作区）

```powershell
# 把某个已跟踪文件还原到基准提交（丢弃该文件的工作区改动）
git -C pokerogue-src checkout fd3066e -- src/ui/handlers/message-ui-handler.ts
# 还原一个子模块文件
git -C pokerogue-src/locales checkout -- zh-Hans/menu.json
# 从备份目录复制回某个改动前版本（按需）
copy battle\_backup_dialogue_style\message-ui-handler.ts.bak pokerogue-src\src\ui\handlers\message-ui-handler.ts
copy battle\_backup_story\idol-battle-scripts.ts.bak pokerogue-src\src\data\trainers\idol-battle-scripts.ts
```

> 原工作区 `.git` 的 HEAD 是 `fd3066e`（`backup: 基本功能实现版本…`），后续 `45302d8` 是 upstream 的提交。之后所有改动都未提交；`git status` 会显示一大堆 `M` 和 `??`。
> 交接包里没有 `.git`；在交接包中「回滚」只能靠：① 备份副本（若你另外从原工作区拷了 `_backup_*`）；② `PATCHES/` 里的 diff；③ 用你自己的版本控制。

---

## 5. 如果要在交接包内重新初始化 git（可选）

```powershell
cd ShinyPoke_handoff
git init
# 建议 .gitignore：node_modules/、pokerogue-src/dist/、battle/release/（它们是可再生的大产物；按需要决定）
git add -A
git commit -m "handoff snapshot"
```
（注意：`node_modules` 1.09 GB、`assets` 502 MB、`release` 465 MB，直接 `git add` 会很慢/大；建议先写 `.gitignore`。）

---

## 6. 需要核对的最终一致状态（交接时）

- `pokerogue-src/src/data/trainers/idol-battle-scripts.ts`、`idol-battle-variants.ts`、`idol-choice-scripts.ts`、`player-intro-script.ts`、`player-defeat-script.ts`：与 `battle/scripts`（非修订稿）生成结果一致
- `pokerogue-src/public/data/idol-scripts.json` 与 `battle/release/data/idol-scripts.json` 相同（25 层、67,811 B，含 75/99 的 outro，75/99 的 intro 为空 —— A1 待办）
- `battle/release/assets` 的文件集合 == `pokerogue-src/dist/assets`（27 个 JS + 1 个 CSS，28 个文件；`assets` 目录可能还有其它非 js）
- `tsc --noEmit` exit 0；`pnpm build` 成功（45–80 s）
- 立绘哈希（交接时）：koito 像素 `33db75beb4`（120×136）；rinze 高清 `3e5e891e8e`（400×500）；rinze 像素 `4fae59b82a`（120×136）—— 分别在 release/assets/dist 三处一致（交接包没有桌面版的 ShinyPoke 副本）
