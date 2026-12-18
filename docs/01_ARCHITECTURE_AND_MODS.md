# 01 架构与改造点索引

> 路径默认相对 `pokerogue-src/`，以 `battle/` 开头的相对交接包根目录。
> 项目是 PokéRogue v1.12.2.8 的魔改，改动**整体**是「把随机路人训练家换成 29 位闪耀色彩偶像，做 100 层 Roguelike + 25/75 层剧情选择 + 六结局」。
> 改动没有提交；`PATCHES/tracked-changes-vs-fd3066e.patch` 是相对 `fd3066e` 的已跟踪文件 diff（不含新文件），新文件清单见 `PATCHES/new-files-untracked.txt`。

---

## 1. 目录与加载链

- `src/` — 全部 TS 源码（约 670 个文件）
- `assets/` — 图片、音频、动画等运行时资源（原为子模块，本交接包是普通目录；已做裁剪/替换）
- `locales/` — i18n（原为子模块，zh-Hans 改了 4 个文件）
- `electron/` — 桌面壳（`main.cjs`、`preload.cjs`、`resources/icon.*`）
- `scripts/pack-release.py` — 把 `dist/` + `assets/` 合成 `battle/release/`
- `public/data/idol-scripts.json` — 剧情运行时覆盖 JSON（构建时被 Vite 原样复制到 `dist/data/`）
- 测试：`test/tests/idol/`、`test/tests/trainers/idol-routing.test.ts`（见 `04_…`）

启动顺序（关键改动处）：
1. `loading-scene.ts` `preload()`：加载 `data/idol-scripts.json`（`this.load.json("idol-scripts", "data/idol-scripts.json")`）与其它资源。
2. `battle-scene.ts` `create()`：`installRuntimeScripts(this.cache.json.get("idol-scripts"))`（在 try/catch 里，失败回落内置剧本）；`initDesktopSave()`。
3. `title-phase.ts` → 存档槽 → `select-starter-phase.ts` → `player-intro-phase.ts`（开场剧情）→ 第 1 层。
4. `arena.ts`：取消了所有随机路人训练家（`getTrainerChance()` 改为 0；见第 6 节），只剩固定偶像战与每 30 层道馆等固定战。
5. `battle-scene.ts` 的 `newBattle()` / `phases/encounter-phase.ts` 处理固定偶像战的剧情、BGM、阵容。

---

## 2. 偶像训练家（29 个）

`src/enums/trainer-type.ts`：新增 `IDOL_*` 枚举（29 个，`IDOL_MANO` 真乃、`IDOL_HIORI` 灯织、`IDOL_MEGURU` 巡、`IDOL_KOGANE` 恋钟、`IDOL_MAMIMI` 摩美美、`IDOL_SAKUYA` 咲耶、`IDOL_YUIKA` 结华、`IDOL_KIRIKO` 雾子、`IDOL_TORU` 透、`IDOL_MADOKA` 圆香、`IDOL_KOITO` 小糸、`IDOL_HINANA` 雏菜、`IDOL_NICHIKA` 日花、`IDOL_MIKOTO` 美琴、`IDOL_ASAHI` 朝日、`IDOL_FUYUKO` 冬优子、`IDOL_MEI` 爱依、`IDOL_KAHO` 果穗、`IDOL_CHIYOKO` 智代子、`IDOL_JURI` 树里、`IDOL_RINZE` 凛世、`IDOL_NATSUHA` 夏叶、`IDOL_AMANA` 甘奈、`IDOL_TENKA` 甜花、`IDOL_CHIYUKI` 千雪、`IDOL_LUCA` 路加、`IDOL_HANA` 羽那、`IDOL_HARUKI` 阳希、`IDOL_HAZUKI` 叶月 等）。

`src/data/trainers/trainer-config.ts`（相对 `fd3066e` 改动 40 行）：
- 每个 `[TrainerType.IDOL_X]: new TrainerConfig(...)` 块：`setName("中文名")`、`setHasDouble(...)`、`setPartyTemplates(...)`、`setEncounterBgm/setBattleBgm/setVictoryBgm("rival"/...)`、`setMoneyMultiplier(1.2)`、`setDialogueColor("#rrggbb")`、`setHasCharSprite()`、`setEncounterMessages([...])`、`setVictoryMessages([...])`。
- **应援色** = `dialogueColor`，全部 29 个值：
  ```
  真乃 #ffbad6  灯织 #144384  巡 #ffe012  恋钟 #f84cad  摩美美 #a846fb
  咲耶 #006047  结华 #3b91c4  雾子 #d9f2ff  透 #50d0d0  圆香 #be1e3e
  小糸 #7967c3  雏菜 #ffc639  日花 #a6ceb6  美琴 #760f10  朝日 #f30100
  冬优子 #5ce626 爱依 #ff00ff  果穗 #e5461c  智代子 #f93b90  树里 #ffc602
  凛世 #89c3eb 夏叶 #90e667  甘奈 #f54275  甜花 #e75bec  千雪 #fbfafa
  路加 #24130d 羽那 #e0b5d3  阳希 #ead7a4  叶月 #c3d825
  ```
- 双打：8 层 = `IDOL_AMANA`（`setHasDouble("甘奈 & 甜花")` + `setDoubleTrainerType(IDOL_TENKA)` + `setDoubleOnly()`），20 层 = `IDOL_HAZUKI`（`setHasDouble("叶月 & 日花")` + `setDoubleTrainerType(IDOL_NICHIKA)` + `setDoubleOnly()`）。单/双打仍以 `fixed-battle-configs.ts` 的编排为准。
- `getSpriteKey(female?, isDouble?)`：`getKey()` → 小写 `idol_<name>`；双打搭档按 `trainerTypeDouble` 派生；`getPartnerKey()` 自建（见文件内注释）。
- 名字：`Trainer.getName()` 用 `this.name`；如果 `i18next.exists(classKey)` 不成立则回退到 config 名（之前出现过「叶月&日花叶月 & 日花」的重复拼接 bug，已修）。
- 没有 `setSpriteKey` —— 走默认 `getKey()`，所以纹理名就是 `idol_<英文名>`。

`src/field/trainer.ts`（改动 ~396 行，最大改动之一）：
- `getIdolPartySize(waveIndex)`（文件顶部）：`<=5→1 / <=8→2 / <=15→3 / <=20→4 / <=25→5 / >25→6`。
- 队伍生成：优先使用 `IDOL_BATTLE_LINEUPS[wave]`（`getActiveLineup(wave)`，含变体），固定精灵优先、数量不足时随机补位；王牌按 STRONG 档、其余 AVERAGE 档（见 `idol-battle-lineup.ts` 的 `IdolAceSpec`/`IdolBattleLineup` 类型注释）。
- **太晶**：25 层起王牌（或编排表「太晶精灵名」指定的那只）必太晶化；太晶属性取 `IdolAceSpec.teraType`，留空用物种默认第一属性；MEGA/极巨化形态不能再太晶（`trainer.ts` 约 1160–1190 行）。
- `summon`/`genParty`/`owner`/`slot` 等 `console.error` 调试日志仍在。
- 双打搭档槽位、`owner: "trainer" | "partner"` 分配、`representedSpecies` 等逻辑都在这里（细节以源码注释为准）。

`src/enums/fixed-boss-waves.ts`：新增固定战 wave 枚举（IDOL_15/20/25/35/43/47/54/62/65/68/75/82/84/86/88/93/98/99/100 等，`ClassicFixedBossWaves` 被 `fixed-battle-configs.ts` 引用）。

`src/data/trainers/idol-battle-slots.ts`：`IDOL_BATTLE_SLOTS` / `IDOL_BATTLE_WAVES`（历史遗留的槽位表，目前几乎所有槽位为 `null`，实际以 `idol-battle-lineup.ts` 为准）。

`src/data/trainers/idol-battle-variant-lineups.ts`：编排表同一轮次有多行时的变体阵容（由 `_gen_lineup.py` 生成）。

---

## 3. 固定战与阵容

`src/data/trainers/fixed-battle-configs.ts`：
- `idol(wave, trainerType)` 构造 `FixedBattleConfig`：`setBattleType(TRAINER)` + `.setDouble(isDouble)`（读 `IDOL_BATTLE_VARIANTS[wave] === "double"`）+ `setGetTrainerFunc(() => new Trainer(type, variant))`。
- `classicFixedBattles` 里是完整的固定偶像战表（5/8/15/20/25/30/35/40/43/47/50/54/60/62/65/68/70/75/82/84/86/88/93/98/99/100）。**改波次/偶像就改这里**，同时改 `fixed-boss-waves.ts`（如果新增波次常量）和 `_gen_lineup.py` 的 xlsx 表。
- 文件顶部注释列出了每一层对应的偶像与用途（和 `README` 速查表一致）。

`src/data/trainers/idol-battle-lineup.ts`（生成物）：
- `IdolAceSpec`：`species`、`moves?`、`heldItem?`、`teraType?`、`formKey?`（枚举名或普通字符串，如洛托姆 `"wash"`）、`shiny?`、`ability?`、`owner?`。
- `IdolBattleLineup`：`ace1`、`ace2?`、`others?`（写死的其余成员）、`partySize?` 等（看文件内 interface）。
- 生成源：`battle/scripts/偶像战编排表.xlsx` → `python battle/scripts/_gen_lineup.py`（依赖 `openpyxl`；路径已改成基于 `__file__`，无需写死工作目录）。不要手改生成物。

`src/data/trainers/idol-battle-variant-lineups.ts`：同波次多阵容的变体。

`src/data/trainers/idol-battle-bgm.ts`（生成物）：`IDOL_BGM_BY_WAVE: Record<number, string>`，键是波次、值是 `assets/audio/bgm/idols/…` 下的文件名（不带扩展名）。`trainer.ts` 的三个 BGM getter 优先查这张表。生成脚本 `battle/_gen_bgm.py`（从 xlsx 的「背景音乐名称」列）。

`src/battle.ts`：BGM 相关日志与覆盖逻辑（`resolveWaveBgm` 之类，见文件中的 `[bgm] override/encounter/playBgm` 日志）；`battle.ts` 还包含 `isFixedBattle`/双打判定等。

---

## 4. 剧情、选项、结局

见 `02_STORY_PIPELINE.md`。这里只列文件：
- `src/data/trainers/idol-battle-scripts.ts`（生成物）、`idol-battle-variants.ts`（手写：35/54/98/99 四个波次的条件变体）、`idol-choice-scripts.ts`（25/75 选项 + `playIdolChoice`）
- `src/data/trainers/idol-scripts-runtime.ts`（运行时 JSON 覆盖层）
- `src/data/trainers/idol-battle-scripts.ts` / `player-intro-script.ts` / `player-defeat-script.ts`
- `src/data/idol-endings.ts`（六结局文本；`realWorldFrom` 未填）
- `src/system/idol-run-flags.ts`（`techIChoice`/`junChoice`，被 `game-data.ts` 存档）

关键流程：
- `src/phases/encounter-phase.ts`：战前剧情（`playScriptedIntro`）→ 若 `IDOL_CHOICES[wave]?.timing === "before"` 则 `await playIdolChoice(...)` → 召唤/BGM。战后（`idol-recruit-phase.ts`）播 `playScriptedOutro`，再处理 `timing === "after"` 的选项。
- `encounter-phase.ts` 中 `showDialogue(text, speaker === "我" ? "我" : speaker, null, cb)` 这类调用就是剧情对话；说话人 `""` = 旁白，`"我"` = 玩家，立绘出现/退场由脚本里的 stage 指令控制（`show: [...]` / `hide: [...]`，见 02 文档）。
- `src/phases/idol-ending-phase.ts`：100 层结局流程（用 `resolveIdolEnding` 判定，播对应 `idol-endings.ts` 的文本与立绘）。
- `src/phases/game-over-phase.ts`：战败/通关处理，通关解锁信息的动画与对话（`[game-over] 通关解锁失败` 日志）。
- `src/phases/end-card-phase.ts`：结局卡（`unlockedNames` 构造函数参数、`unlockedText`）。
- `src/phases/title-phase.ts`：标题 → 存档槽 → 开始/继续；取消加载时 `resetModeChain()` + `lastSessionSlot`（防止模式链残留导致按键落错 handler）。
- `src/phases/select-starter-phase.ts` / `src/ui/handlers/starter-select-ui-handler.ts`：初始宝可梦选择；测试模式下 `getMaxStarters() = PLAYER_PARTY_MAX_SIZE`、`filterStarters()` 取 `candidateCount = isTestMode() ? PLAYER_PARTY_MAX_SIZE : 3`（原版 1 / 3）。
- `src/phases/idol-recruit-phase.ts`：战后招募偶像宝可梦入队（可以顶替现有成员）；`releaseAndRecruit()` 之前有过「只 `party.splice` 没清场上贴图/血条」的 bug，现已 `hideInfo(true)` + `resetSprite()` + `field.remove()` + `destroy()`（并有 `[idol-recruit] 放生` 日志）。`IdolRecruitUiHandler` 是选人界面。
- `src/phases/player-intro-phase.ts` / `player-defeat-phase.ts`：开场与战败的独立剧情 Phase（`PlayerIntroPhase` 只出玩家立绘；`PlayerDefeatPhase` 背景为纯黑 Rectangle + 500ms 淡入，`finally` 里 `hideInfo(true)` 清理；这两处代码注释里有「必须守住」的几条约束）。
- `src/phases/attempt-capture-phase.ts`：捕获流程清理（`newPokemon.leaveField(true, true, true)`；`[capture]` 日志）。
- `src/phases/switch-summon-phase.ts`：换人提前返回分支的 cleanup（`hideInfo(true)` + `resetSprite()` + `field.remove()`），以及 `leaveField` 的 `onComplete`。
- `src/phases/battle-end-phase.ts`：每波结束全员回复；**太晶重置也在这里**：`globalScene.arena.playerTerasUsed = 0` + `pokemon.resetTera()`（在回复循环里）。之前放在 doPostBattleCleanup 的 `if (resetArenaState)` 里会漏掉普通战斗，已挪过来。
- `src/field/pokemon.ts`：`isTerastallized` / `updateRenderNodeData()`（shader `teraColor`、`isTerastallized`）；`hideInfo(instant?)`；`resetTera()`；`leaveField(clearEffects, hideInfo, destroy)` 清理顺序；`battleInfoHomeX` + `getBattleInfoOffset()` 绝对定位（解决太晶化后下场再上场 `BattleInfo` 偏出画面一半）。
- `src/phases/summon-phase.ts`、`faint-phase.ts`、`switch-summon-phase.ts`：`[sendOut]`/`[faint]`/`[switchSummon]`/`[summon]` 调试日志；`faint-phase.ts` 有自定义清理/显示逻辑。
- `src/phases/move-charge-phase.ts` / `move-effect-phase.ts`、`src/field/arena.ts`：若干战斗修正（太晶/终结之歌目标等，详见 diff）。
- `src/phases/new-biome-encounter-phase.ts` / `next-encounter-phase.ts`：偶像战 BGM 延迟到战前对话结束后播放（对话期间 `fadeOutBgm(400)`）。

---

## 5. 奖励与道具

- `src/modifier/modifier-type.ts`（+321 行）：
  - `getCustomRewardTypeOptions(party, waveIndex, lockedHeldTier?)`：自定义「三选一」奖励生成器，**改奖励必须改这里**（`SelectModifierPhase.getModifierTypeOptions` 会先调用它；只改 UI 展示数据会出现「看到新的、拿到旧的」）。
  - `GUARANTEED_KEY_ITEMS = {25:"TERA_ORB", 50:"MEGA_BRACELET", 68:"DYNAMAX_BAND"}`（固定进化装置；已持有则跳过）。命中时直接 `return [fixed]`（只出一项）。
  - `heldPool`：53 项可装备/全局道具，`pickWeightedFromPool`；`EXP_SHARE` 在池里；`TIER_OVERRIDES = { EXP_BALANCE: "ULTRA", GOLDEN_EXP_CHARM: "ROGUE" }`，`tierOfId()` 先查它。
  - `tierWeights`：COMMON 30 / GREAT 30 / ULTRA 22 / ROGUE 10 / MASTER 3 / NONE 5。
  - 消耗道具池：`POTION`/`SUPER_POTION`/`HYPER_POTION`/`MAX_POTION`/`REVIVE`/`MAX_REVIVE`/`FULL_HEAL`/`FULL_RESTORE`/`SACRED_ASH`/`PP_UP`/`PP_MAX`/`MEMORY_MUSHROOM`/`DIRE_HIT`（每波回满 HP/PP，所以没有更早的 PP 补给）。
  - 技能（TM）档位：`<35 → COMMON`，`<75 → GREAT`，否则 `ULTRA`。
  - 进化解锁道具按波次/队伍：太晶珠 `wave>=25` 且未持有；MEGA 石 `wave>=50` 且队里有人能 mega；极巨腕带 `wave>=68` 且队里有人能 gmax。
  - `PokemonReviveModifierType`（`revive` 类消耗品）：`selectFilter` 合并两条件——挑战规则 `PREVENT_REVIVE` 或 `!pokemon.isFainted()` 返回 `PartyUiHandler.NoEffectMessage`。**（之前只允许濒死的？现在只有濒死的可选；复活对活着的宝可梦是 NoEffect 提示，不会卡死。）** `apply` 返回 false 时上层会卡住，所以过滤一定要在 selectFilter 挡住。
- `src/modifier/init-modifier-pools.ts`（-96 行）：原版池子的裁剪（去掉大量道具；仅保留自定义池里用到的）。`getCustomRewardTypeOptions` 才是玩家实际三选一的来源。
- `src/phases/select-modifier-phase.ts`：
  - `getModifierTypeOptions()` 先看 `this.customModifierSettings?.guaranteedModifierTypeOptions`（`copy()` 时把上一组奖励带上，避免取消后重抽），否则 `getCustomRewardTypeOptions(...)`，失败回退原版 `getPlayerModifierTypeOptions`。
  - `modifierSelectCallback(rowCursor, cursor)`：`rowCursor < 0 || cursor < 0` = 取消/跳过 → 弹 `battle:skipItemQuestion` 确认框（选「是」`super.end()` 丢掉奖励）。**25/50/68 层不允许跳过**，但拦截在 `modifier-select-ui-handler.ts` 里做（见下）。
  - 已去掉锁定胶囊（`LOCK_CAPSULE`）相关；旧存档残留 `lockModifierTiers` 会被重置。
  - `end()` 里 `gameData.saveAll(true, false)`（奖励领完后统一落盘）。
  - 道具转移/形态改变/融合（`openModifierTransferScreen` 等）走 `UiMode.PARTY` 的 `MODIFIER_TRANSFER`/`SPLICE`/`EVOLUTION_ITEM_MODIFIER` 等，正常。
- `src/ui/handlers/modifier-select-ui-handler.ts`：`Button.CANCEL` 分支最前面：
  ```ts
  if (this.player && (wave === 25 || wave === 50 || wave === 68)) {
    ui.playError();
    return false;   // 在动 this.onActionInput 之前早退
  }
  ```
  不要在 `select-modifier-phase` 的回调里拒绝：取消分支会先把 `this.onActionInput = null` 再调用回调，原流程靠确认框的「否」分支恢复；从回调里直接 return false 会把 `onActionInput` 永久置空，整个奖励界面按键失灵（曾经踩过）。
- `src/ui/handlers/party-ui-handler.ts`：
  - `updateOptions()` 的 `PartyUiMode.CHECK` 分支：`SelectModifierPhase` 时原本会 `push(PartyOption.RELEASE)`，**已删**（奖励界面进队伍不能再放生）；`SWITCH`/`UNSPLICE`/`FORM_CHANGE_ITEM` 都保留。`updateOptionsHardcore()` 的 CHECK 分支同样删了 `RELEASE`。
  - `doRelease`（约 L1860 起）: `console.error("[release] 放生", ...)`；释放后清理场上贴图/HP 框。
  - `PartyUiMode.RELEASE`（专门的放生模式）与 `PartyUiMode.SELECT`（偶像替换/选择）**没动**。
- `src/ui/handlers/ball-ui-handler.ts`（战斗中的道具窗口，`UiMode.BALL`）：
  - `BATTLE_ITEMS`（自绘 3 列道具列表）：`POTION / SUPER_POTION / HYPER_POTION / MAX_POTION / REVIVE / MAX_REVIVE / FULL_HEAL / FULL_RESTORE / SACRED_ASH`。
  - 名字是**硬编码中文**（「活力碎片」「活力块」已改正；此前 `REVIVE` 写成「复活草」就是这里）。
  - `isRevive = !!def.revive`：单体复活只能选濒死的；`usable = isRevive ? fainted : !fainted`。
  - `SACRED_ASH` 有 `allParty: true`：`useItem()` 开头 `if (def.allParty) { this.applyTo(def, undefined, charges); return true; }`，不走选人（其 modifier 的 pokemonId=-1 表示全队）。
  - 不可用目标的 `handler` 现在 `ui.playError(); return false;`（之前 disabled 只变灰但确认键照样进 handler，`return true` 会把界面关掉卡死）。
  - `consumeTurn()`：道具用掉后占整回合；**双打要把玩家侧所有槽位都标 `skip`**（`for (let i = 0; i < globalScene.getPlayerField().length; i++) turnCommands[i] = { command: 0, skip: true }`）。之前只标当前+前一个，第一只（fieldIndex 0）用道具后 `CommandPhase` 会推进到 1，第二只还能选技能。
  - `exitToCommand()`、`clear()`。
- `src/modifier/init-modifier-pools.ts` 等其它池子：见 diff。

---

## 6. 训练家/遭遇的「只剩偶像」改造

- `src/field/arena.ts`：`getTrainerChance()` 直接 `return 0`（随机路人训练家全部取消；每 30 层道馆规则在 `isWaveTrainer` 里直接 true，不受影响）。`randomSpecies` 的早期传说概率 `EARLY_LEGEND_PERMILLE = 3`（千分之三，10 次重试约 3%）。
- `src/data/mystery-encounters/mystery-encounter-biomes.ts`：注释掉了两个送蛋事件（`A_TRAINERS_TEST` 训练家的考验、`THE_EXPERT_POKEMON_BREEDER` 培育家）。见第 8 节。
- `src/data/trainers/fixed-battle-configs.ts`：见第 3 节。
- `src/game-mode.ts`、`src/battle-scene.ts`、`src/battle.ts`：经典模式波次上限/终局判定按 `IDOL_BATTLE_LINEUPS` 判断（`isWaveFinal` 等），`gameMode.isClassic` 相关；细节见 diff。
- `src/data/mystery-encounters/…` 其它事件：有少量自定义改动（`clowning-around`、`fiery-fallout`、`shady-vitamin-dealer`、`slumbering-snorlax`、`the-strong-stuff`、`training-session`、`trash-to-treasure`、`weird-dream`、`encounter-phase-utils.ts`、`encounter-pokemon-utils.ts`、`mystery-encounter.ts` 等），主要是适配自定义奖励/道具池与去除不适用道具，改前先看这些文件里的「本项目」注释。

---

## 7. 剧情相关 UI 细节

- `src/ui/text.ts`（`getTextStyleOptions`，`TextStyle.MESSAGE` 分支）：
  ```ts
  case TextStyle.MESSAGE:
    styleOptions.fontSize = defaultFontSize;   // 84（渲染后 14px，原来是 96→16px）
    styleOptions.stroke = "#3a3a3a";
    styleOptions.strokeThickness = 2;
    shadowXpos = 0;
    shadowYpos = 0;
    break;
  ```
  这是对话文字样式的地方（颜色/字号也在这里改）。注意：这是**默认值**，运行时 `applyDialogueColor` 覆盖。
- `src/ui/handlers/message-ui-handler.ts`：
  - `showDialogue(text,name,delay,callback,callbackDelay,prompt,promptDelay)`：`showText(...)` → 若有 name `showNameText(name)` → **无论有没有名字都调 `applyDialogueColor(name ?? "")`**（旁白也要去掉投影）。
  - `applyDialogueColor(speaker)`：
    - `matchSpeaker(trainer, speaker) ?? "#ffffff"`（无颜色时白色）
    - 旁白/玩家（`!color`）：`setColor("#ffffff"); setStroke("#ffffff", 0);`（**无描边**）+ 名字同款；`return`。
    - 偶像（所有 29 个，不分深浅）：`setColor(color); setStroke("#ffffff", 2);` + 名字同款。
  - `matchSpeaker()`：**开头 `if (!speaker) return null;`**（空 speaker 时 `"路加".includes("")` 为 true 会把旁白套成偶像色，已修）。
  - `nameText` 从 `addBBCodeTextObject` 换成了 `addTextObject`（普通 `Phaser.GameObjects.Text`）——`BBCodeText` 的 `setStroke` 只改 defaultStyle，逐字符渲染时 `GetStyle` 会把没有显式 `stroke` 属性的字符的 `strokeThickness` 归零，所以名字条描边永远不生效；改成普通 Text 后 `setStroke` 才生效。`initNameBox()` 在文件约 L41-59。
  - 同一文件还有 CJK 换行（`wrapCjkParagraphs`，用 `this.message.context.measureText`）与 `showTextInternal` 等；`wrapTextAtSpaces` 在 `src/ui/utils/text-wrap.ts`（老代码的 `wrapCjkParagraphs` 已部分迁移，两处都在）。
  - `hideNameText()` 只隐藏 nameBoxContainer；`showText()` 每次先 `hideNameText()` + `resetTextColor()`。
- `src/field/pokemon.ts` 的 `showInfo()` / `hideInfo(instant=false)` 与 `battleInfoHomeX`（见第 4 节，BattleInfo 面板）。
- `src/ui/battle-info/battle-info.ts`：`setOffset`（`this.x += 10 * ...` 幂等保护）、`this.baseLvContainerX` 等，与 BattleInfo 动画配合。
- `src/ui/containers/player-char-sprite.ts`、`char-sprite.ts`、`partner-char-sprite.ts`：立绘滑入/滑出（`x: width - 80` / `width - 48` / 滑到 `width + 32`），玩家立绘常驻。
- `src/field/pokemon.ts` 的 `BattleInfo` 显示/隐藏。

---

## 8. 蛋系统移除

- `src/phases/egg-lapse-phase.ts` `start()` 开头：
  ```ts
  if (globalScene.gameData?.eggs?.length) {
    globalScene.gameData.eggs = [];
  }
  this.end();
  return;
  ```
  （之后的原逻辑保留但不可达）。`victory-phase.ts` / 神秘遭遇仍会 push 这个 Phase，空转一次即可。
- `src/data/mystery-encounters/mystery-encounter-biomes.ts`：`allMysteryEncounters[MysteryEncounterType.A_TRAINERS_TEST]` 与 `…THE_EXPERT_POKEMON_BREEDER` 两行被注释（文件内 `/* 本项目移除蛋系统：… */` 标记）。
- 菜单的 `EGG_GACHA`/`EGG_LIST` 在 `menu-ui-handler.ts` 里本来就是 `excluded: true`。
- 注意：`pokedex-page-ui-handler.ts` 仍保留 `EggSourceType.SAME_SPECIES_EGG`（图鉴完成给蛋）— 但 `EggLapsePhase` 已短路，不再孵化；蛋来源入口没有全部删（用户只要求可见行为消失）。如要彻底移除需要再查（见 05 已知问题）。

---

## 9. 音频

- `battle/…`（交接包）：`battle/release/audio` 是最终运行音频；`assets/audio` 是构建源。音频统一 96 kbps MP3 / 44.1 kHz（原 PokéRogue 128k、偶像曲原 256k）；`assets/audio/bgm/idols/` 下是 26 首偶像曲。
- `src/audio/audio-manager.ts`：`playBgm` 的自定义日志；`fadeOutBgm` 等用法见 encounter/next/new-biome 三个 phase。
- `src/battle.ts`：`[bgm] override wave=...` / `[bgm] encounter wave=...` 日志（上一波 BGM 的覆盖/混淆 BGM 逻辑）。
- `loading-scene.ts`：`preload()` 里 `this.load.json("idol-scripts", "data/idol-scripts.json")`，以及 BGM/资源预载顺序（9 处改）。
- 转码工具：`node_modules/ffmpeg-static/ffmpeg.exe`（装法见 05 的备忘）。

---

## 10. 存档、设置与桌面版

- `src/system/game-data.ts`：`saveAll` 调用点、`idolRunFlags` 的读写、`[save]`/`[load]` 警告。
- `src/system/desktop-save.ts`（新）：`initDesktopSave()`、`desktopGetItem/SetItem/RemoveItem`，200ms debounce，只处理 `data_*`/`sessionData_*`；`window.desktopSave` 的 IPC 来自 `electron/preload.cjs`。
- `electron/main.cjs`：`app.setName("ShinyPoke")`（必须在任何 `getPath("userData")` 之前）；`GAME_ROOT`（打包后 `process.resourcesPath/release`，开发时 `../../battle/release`）；IPC `save:read`/`save:write`/`save:path`；`readSaveDisk`/`writeSaveDisk`/`saveFile`/`backupFile`；`before-input-event` 里 F5 / Ctrl+R / Ctrl+Shift+R → `reloadIgnoringCache()`，F12 → `toggleDevTools()`。
- `electron/preload.cjs`：`contextBridge` 暴露 `window.desktopSave { read, write, path }`。
- `src/constants.ts`：`SESSION_ID_COOKIE_NAME = "shinypoke_sessionId"`（原版是 pokerogue 的）。
- `index.html`：title/meta 全部 shinypoke；不再提 PokeRogue 引擎。
- `locales/zh-Hans/splash-texts.json`：`宝可梦肉鸽`/`pokerogue.net`/`POKEROGUE.NET` 替换；`pokerogueMorse` 改成 SHINYPOKE 摩斯码。
- `package.json`：`name: "shinypoke"`, `build.productName: "ShinyPoke"`, `build.appId: "com.yg.shinypoke"`, `build.files: ["electron/**/*","package.json","!node_modules/**/*","!**/*.map"]`, `build.extraResources: [{from:"../battle/release", to:"release", filter:["**/*","!**/*.map"]}]`, `win.icon: electron/resources/icon.ico`。`version` 平时保持 `1.12.2.8`；**打包时**要临时改成 `1.12.2`（electron-builder 要求 3 段 semver），打完改回。
- `src/phases/login-phase.ts`、`src/ui/handlers/login-or-register-ui-handler.ts`、`src/@types/save-data.ts`、`src/@types/ui-types.ts`：少量适配。

---

## 11. 输入 / 键位 / 设置

- `src/inputs-controller.ts`、`src/configs/inputs/config-handler.ts`、`src/system/settings/settings-keyboard.ts`、`src/enums/buttons.ts`、`src/enums/ui-mode.ts`、`src/ui-inputs.ts` 等有小改（注释「本项目」）。
- 取消键是 **X**（用户口径；实际以 `settings` 键位为准）。**ESC/B 之类的默认按钮不是取消键**。
- 标题画面：`title-ui-handler.ts`；`title-phase.ts` 的 `lastSessionSlot` 修复（取消加载时 `ui.resetModeChain()`）。
- `src/ui/handlers/confirm-ui-handler.ts`、`summary-ui-handler.ts`、`pokedex-*`、`starter-summary.ts`、`pokedex-info-overlay.ts`、`pokemon-hatch-info-container.ts` 等也有适配改动（见 diff）。

---

## 12. 文件清单（改动概要）

以下为 `git diff --stat fd3066e -- src` 中改过的文件（`+`/`-` 为相对行数变化），按模块看：

**数据/配置**
- `data/abilities/init-abilities.ts` — 幻觉保持 `.unimplemented()`（注释解释为什么不能只开 attr）
- `data/moves/move.ts` — 终焉之歌 `.target(MoveTarget.ALL)`（原版默认 NEAR_OTHER）
- `data/mystery-encounters/mystery-encounter-biomes.ts` — 移除两个送蛋事件
- `data/trainers/fixed-battle-configs.ts` — 固定偶像战表（+ 双打回调）
- `data/trainers/trainer-config.ts` — 29 偶像配置/应援色/双打名/自定义 getName
- `enums/fixed-boss-waves.ts` — 新增偶像战波次枚举
- `modifier/init-modifier-pools.ts` — 池子裁剪
- `modifier/modifier-type.ts` — 自定义奖励 / 固定道具 / 复活修复
- `game-mode.ts`, `overrides.ts`, `constants.ts`, `i18n.ts`, `phase-manager.ts`, `loading-scene.ts`, `battle-scene.ts`, `battle.ts`, `field/arena.ts`, `field/trainer.ts`, `field/pokemon.ts`, `system/game-data.ts`, `utils/pokemon-utils.ts`

**阶段（phases）**
`attempt-capture` / `battle-end` / `command` / `egg-lapse` / `encounter` / `end-card` / `faint` / `game-over` / `idol-recruit` / `move-charge` / `move-effect` / `new-biome-encounter` / `next-encounter` / `post-game-over` / `select-modifier` / `select-starter` / `summon` / `switch-summon` / `title` / `victory`

**UI**
`ui/battle-info/battle-info.ts`, `ui/containers/{player-char-sprite,pokedex-info-overlay,pokemon-hatch-info-container,starter-summary}.ts`, `ui/handlers/{ball,confirm,idol-recruit,login-or-register,message,modifier-select,party,pokedex-page,pokedex,starter-select,summary,title}-ui-handler.ts`, `ui/text.ts`, `ui/utils/{starter-select-ui-utils,text-wrap}.ts`

**新增（未纳入 git）**
- `src/data/idol-endings.ts`
- `src/data/trainers/idol-battle-bgm.ts`, `idol-battle-lineup.ts`, `idol-battle-scripts.ts`, `idol-battle-variant-lineups.ts`, `idol-battle-variants.ts`, `idol-choice-scripts.ts`, `idol-scripts-runtime.ts`, `player-defeat-script.ts`, `player-intro-script.ts`
- `src/phases/idol-ending-phase.ts`, `player-defeat-phase.ts`, `player-intro-phase.ts`
- `src/system/desktop-save.ts`, `src/system/idol-run-flags.ts`
- `test/tests/idol/`
- `electron/`、`public/`、`scripts/`（`pack-release.py`、`launcher/` 等）— 交接包都已包含

（更细的逐文件改动直接看 `PATCHES/tracked-changes-vs-fd3066e.patch`；新文件就是交接包里的最终内容。）

---

## 13. 其他需要注意的改动（踩坑后留下的注释）

- `battle-scene.ts`：`newArena()`、`doPostBattleCleanup()`（`resetArenaState` 仅在 new biome / TRAINER / MYSTERY_ENCOUNTER / classic final boss 为 true）；太晶重置不在这里（见 battle-end-phase）。
- `encounter-phase.ts`：有剧本时的立绘入场时机完全交给 `playScriptedIntro()`（外层 `hasScript` 分支避免立绘滑两次）；BGM 也在对话后。
- `switch-summon-phase.ts` / `summon-phase.ts`：双打/搭档槽位显示与清理。
- `ui/containers/char-sprite.ts`：`showCharacter()` 先 `setVisible(true)` 再 750ms `Cubic.easeOut` 滑到 `width - 80`；`hide()` 滑到 `width + 32`，`PartnerCharSprite` 滑到 `width - 48`；`Trainer.getKey(forceFemale?)` 的 `true` 表示女版立绘而不是搭档。
- `TrainerSlot`：`NONE=0, TRAINER=1, TRAINER_PARTNER=2`；`getSlotForIndex` 按奇偶分配。
- `DexAttr` 全部是 BigInt：`NON_SHINY 1n / SHINY 2n / MALE 4n / FEMALE 8n / DEFAULT_VARIANT 16n / VARIANT_2 32n / VARIANT_3 64n / DEFAULT_FORM 128n`。
- Vite 生产构建会删 `console.log/console.debug`，`console.info` 也不进生产包；**调试日志要用 `console.error`/`warn`**。
- Vite 配置：`manualPureFunctions: mode === "production" ? ["console.debug","console.log"] : []`；`publicDir: command === "serve" ? "assets" : false`。
