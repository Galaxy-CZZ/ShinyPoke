# 05 已知问题 / 待办 / 调试日志

> **2026-12-16 更新**　下文保留原交接记录。75、99 层未接入及 98 层旧变体的说明已过时。当前用 battle/_gen_story_all.py 生成 25/75 选择、98 正式稿、99 共通段与四分支、结局 4《千万可能》。修改后需重建、增量打包并同步 JSON。99 层胜利时若 25 错、75 对且持有豆豆鸽系，则锁定结局 4，跳过普通战后对话和 100 层。其余结局仍沿用原文。已移除图鉴买蛋入口、相关筛选提示和万圣节劲敌预加载。回归测试见 pokerogue-src/test/tests/idol/story-routing.test.ts。


> 这些是当前状态，不是「已经修好」的。按优先级排序：先是**必须接手的未完事项**，再是控制台噪音/已知小 bug，再是清理项。

---

## A. 待办（功能/剧情层面，优先）

### A1. 75 层、99 层的剧情分支还没接进生成脚本
- 75 层：`battle/scripts/轮次75_战前_选项前.txt`、`轮次75_战前_选项后_正确.txt`、`轮次75_战前_选项后_错误.txt` 已写，但 `_gen_story_all.py` 的 `SPECIAL` 只认 `战后_选项前`，不认识 `战前_选项前`/`战前_选项后_*`。因此生成的 `IDOL_BATTLE_SCRIPTS[75].intro` 为空（当前 `75: intro 0 行 / outro 21 行`），而 `IDOL_CHOICES[75]`（`timing: "before"`）的 `followUp` 仍是旧的手写两行，`轮次75_战前_选项后_*` 的文本没进任何地方。
- 99 层：`轮次99_战前_共通部分.txt`、`轮次99_战前_双选项对.txt`、`轮次99_战前_双选项错.txt`、`轮次99_战前_选项一对选项二错.txt`、`轮次99_战前_选项一错选项二对.txt` 已写，但都不匹配当前生成规则，`IDOL_BATTLE_SCRIPTS[99].intro` 为空（`99: intro 0 / outro 28`）；`idol-battle-variants.ts` 里 99 只有 `techIChoice wrong/correct` 两种变体（没有组合 jun 的四种）。
- 98 层正常（`轮次98_战前/战后.txt`，有 jun 对/错手写变体）。
- 需要做的：扩展 `_gen_story_all.py`（`SPECIAL` 支持 `战前_选项前` 等；`轮次99_战前_*` 的 4 组合并入 `idol-battle-variants.ts`，注意「双选项对」= techI 对+jun 对，等等；「选项一对选项二错」按名称推断是 techI 对、jun 错），并把 75 的 followUp 从 txt 注入 `IDOL_CHOICES[75]`。然后在 `pokerogue-src` 里 build/同步验证。
- 相关：`idol-battle-variants.ts` 的 98/99 变体是手写、`_gen_story_all.py` 不碰它们（只覆盖 35/54），改生成器时注意别把 98/99 的 `when` 条件写坏。

### A2. `idol-endings.ts` 的 `realWorldFrom` 还没填
`IdolEndingData.realWorldFrom`（从第几行开始切「现实世界」立绘）机制已做好，但六个结局的值还没按剧本标注填入；结局立绘（`idol_<en>_ending_hd.png`）大多还不存在。结局文本本身已按大纲写好。

### A3. 蛋系统只做到「不孵化」，入口没有全清
- 已做：`egg-lapse-phase.ts` 短路（清空 `gameData.eggs` 并 `end()`），两个送蛋神秘遭遇被注释（`A_TRAINERS_TEST`、`THE_EXPERT_POKEMON_BREEDER`），主菜单 `EGG_GACHA`/`EGG_LIST` 本来就 `excluded: true`。
- 未做：`pokedex-page-ui-handler.ts` 里还有 `EggSourceType.SAME_SPECIES_EGG`（图鉴完成给蛋）；旧存档也可能有蛋。因 `EggLapsePhase` 短路，蛋不会孵化、不会弹孵化流程，但可能仍会生成/累积 egg 对象直到下一次 `EggLapsePhase` 清掉。若要彻底移除，需要继续查 `egg.ts`/`eggs` 相关调用点。

### A4. 临时诊断日志还没清
用户说过「验证完可以删」，但目前仍在源码里（大量 `console.error`，生产包会保留，因为它们不是 log/debug）。清单见下面 C 节。删除时不要误删 `console.warn` 里的真正错误兜底（如 `[select-modifier] 自定义奖励生成失败`、`[desktop-save]` 等保留）。

### A5. 旧注释/死代码与现状不一致（只是注释问题，不影响运行）
- `modifier-type.ts` 的 `GUARANTEED_KEY_ITEMS` 上方注释写「60 层夏叶给 MEGA 石 / 70 层果穗给极巨腕带」，实际代码是 **50 / 68**（`GUARANTEED_KEY_ITEMS` 为准，`modifier-select-ui-handler.ts` 的 25/50/68 拦截也为准）。`overrides.ts` 的 test 模式注释、`fixed-battle-configs.ts` 顶部注释也有旧数字（60/70），可统一但别改逻辑。
- `player-defeat-phase.ts` 注释还写着「背景换成结局 CG」，实际已是纯黑 Rectangle（500ms 淡入）。
- `idol-choice-scripts.ts` 顶部注释写「只有两处：25 层灯织（战后）、75 层巡（战前）」—— 与代码一致，OK。

### A6. 其它较小的待查/待做（用户未要求，但接手方应知道）
- 好友完整跑一局拿到 **0 个 EXP_SHARE**（6 个持有道具时概率约 0.6%，可能只是运气，也可能与稀有度锁有关）—— 未确认。
- `idol-battle-slots.ts`（`IDOL_BATTLE_SLOTS` 大量 `null`、`IDOL_BATTLE_WAVES`）看起来是早期设计遗留；实际阵容都走 `idol-battle-lineup.ts`。改阵容不要看错文件。
- `character`-类旧的素材（`battle/assets/idols`、`battle/imagepack`）在原工作区，没带入交接包。
- `battle/scripts/_gen_scripts.py` 是旧剧情生成器（相对 cwd、不支持后来的分支/JSON），**不要运行它**覆盖现有 `idol-battle-scripts.ts`。

---

## B. 已知问题 / 控制台噪音（多未修）

A. 资源 404 / 警告（用户多次贴过，属已知）：
- `images/events/halloween_rival_m.png`、`.json`、`halloween_rival_f.png`、`.json` 404（release 裁剪了 `images/events`）。
- `audio/bgm/victory_rogue.mp3` 404（缺文件，可能需补 `assets/audio/bgm/` 或改引用）。
- `Texture key already in use: PRAS- Sketch + Lick`、`Texture key already in use: PRAS- Psychic BG`。
- `Texture "PRAS- Confuse Ray" has no frame "1"`、`Texture "PRAS- Mud Shot" has no frame "1"`（技能动画帧问题）。
- `BattlerTag CHARGED / ENDURING / IGNORE_GHOST is missing a score!`（经常出现，来自 `move-effect-phase` 之类；可能是自定义 battler tag 没加 score）。
- `Invalid form dusk for species 744` 刷屏（Rockruff/Dusk 形态相关，744 是岩狗狗? 未查）。
- `Texture "pb" has no frame "undefined_open"`（偶像招募时 `(foe as any).pokeballType` 是 undefined；之前修招募时发现的，可能还在）。
- 网络请求 `:8000/images/events/halloween_rival_*` 404 与上面的 events 裁剪同源。
- `ServiceWorker registration successful`、`Banner not shown: beforeinstallprompt...`、`Chat Integration Content script 已加载` 属于环境/浏览器扩展，不是游戏 bug。
- `Texture "PRAS- Confuse Ray" has no frame "1"` 等技能动画警告没有修。

B. 用户提过/历史上记录、状态未定：
- `REVIVAL_BLESSING` 的 `target=USER`（复活之愿目标类型可能不对）。
- 烈焰溅射（splash）命中了半无敌状态的目标（未修）。
- `halloween_rival_*` 的 JSON/PNG 404 同上（已按噪音处理）。
- `src/data/moves/move.ts` 改过「终焉之歌 `.target(MOVE_TARGET.ALL)`」（已修）；`init-abilities.ts` 的幻觉保持 `.unimplemented()`（注释说明不能半开）——都不是 bug。
- 冰系/太晶相关：`trainer.ts` 里 25 层起王牌必太晶（有注释）。如出现「某 NPC 太晶属性不对」，优先看 `idol-battle-lineup.ts` 的 `teraType`（由 xlsx 生成）而不是逻辑。

C. 关于「对话框描边/颜色」（最终状态，供改样式的接手方参考）：
- `text.ts` 的 `TextStyle.MESSAGE` 默认：`fontSize=84`（渲染 14px）、`stroke="#3a3a3a"`、`strokeThickness=2`、`shadowXpos/shadowYpos=0`。
- `message-ui-handler.ts` 运行时覆盖：偶像（全部）→ 应援色 + **白描边 2px**；玩家/旁白 → `#ffffff` + **无描边**（`setStroke("#ffffff", 0)`）。名字条同规则。
- 名字条已经改成普通 `Text`（`addTextObject`），不再是 `BBCodeText`，所以 `setStroke` 生效。不要改回 `addBBCodeTextObject`，否则名字描边会消失（BBCodeText 只在字符带显式 `stroke` 属性时才画边）。
- `matchSpeaker()` 对空 speaker 必须返回 null（否则 `includes("")` 会让旁白套第一个偶像的颜色）。
- 之前试过几种配色（深色白边/亮色黑边/全白边/玩家黑边），最终用户口径：**「偶像全白边 2px；玩家和旁白无边框」**。如果接下来用户再要求调，按这套改。

D. 其它注意点：
- `Tera`：`MAX_TERAS_PER_ARENA = 1`；`canTera()` 在 `command-ui-handler.ts`（用 `preTurnCommands[0]` 防双打双太晶）；`battle-end-phase.ts` 每波 `playerTerasUsed = 0` + `resetTera()`。
- `reward` 跳过：25/50/68 在 `modifier-select-ui-handler.ts` 的 CANCEL 分支早退（不弹 `skipItemQuestion`）。**不要**把它搬到 `select-modifier-phase` 的回调里（会永久清空 `onActionInput` → 卡死；用户已踩过一次）。
- 三选一界面进队伍（`PartyUiMode.CHECK`）的 `RELEASE` 已删；不要把它加回来。加任何东西时确认没有影响 `SWITCH`/`UNSPLICE`/`FORM_CHANGE_ITEM` 及 `PartyUiMode.SELECT`（偶像选择/替换）。
- 双打用道具：`ball-ui-handler.consumeTurn` 标记玩家侧所有槽位 `skip`。
- `BattleInfo`：`pokemon.ts` 的 `battleInfoHomeX` 绝对定位；改动 show/hide 时别退回相对位移。
- `?wave=` 只对新局生效（读档走存档波次）；`?techI/?jun/?trinity` 是 `testFlags`（重置新局时仍生效）。
- 选中测试模式（`?test=1`）会给 100 级、145 级上限、9999999 钱、IV 31、XP×20、免费商店/刷新、AMULET_COIN、LEFTOVERS×6/EXP_SHARE×6/LUCKY_EGG×6；**不发**太晶珠/MEGA 石/极巨腕带。`getMaxStarters()`/`filterStarters()` 在 test mode 下会按 `PLAYER_PARTY_MAX_SIZE` 取候选。

---

## C. 调试日志清单（`console.error`/`console.warn`，交接时仍在）

搜索命令（在 `pokerogue-src` 下）：
```powershell
Get-ChildItem src -Recurse -Filter *.ts | Select-String -Pattern '\[(sendOut|faint|switchSummon|summon|capture|release|bgm|idol-recruit|owner|slot|genParty|lineup|Defeat|Choice|items|select-modifier|desktop-save|game-over|save|load)\]'
```

主要位置：
- `src/data/trainers/idol-choice-scripts.ts`：`[Choice] 弹出选项/已选择/已切回 MESSAGE/选项流程结束`（`console.error`，4 处）
- `src/field/trainer.ts`：`[genParty]`（~L511）、`[lineup]`（~L525）、`[slot]`（~L242）、`[owner]`（~L559）、`[summon]`（~L969/977/989）
- `src/phases/attempt-capture-phase.ts`：`[capture] removePokemon` / `addToParty`
- `src/phases/faint-phase.ts`：`[faint]`
- `src/phases/idol-recruit-phase.ts`：`[idol-recruit] 放生/已清理场上残留/入队失败/end 失败`
- `src/phases/summon-phase.ts`：`[sendOut]`
- `src/phases/switch-summon-phase.ts`：`[switchSummon] 进入/决定派出/没有可派出的成员`
- `src/phases/player-defeat-phase.ts`：`[Defeat] playDefeat 开始/没有台词/立绘可用/显示台词/台词已推进/收尾完成`（`console.error`，6 处）
- `src/ui/handlers/party-ui-handler.ts`：`[release] 放生`
- `src/ui/handlers/ball-ui-handler.ts`：`[items] 使用失败` / `[items] 占用回合失败`（warn）
- `src/battle.ts`：`[bgm] override wave=…`、`[bgm] encounter wave=…`；`src/audio/audio-manager.ts`：`[bgm] playBgm input=…`
- `src/ui/handlers/starter-select-ui-handler.ts`：`[autostart] 失败`、`[starter-select] 图鉴解锁失败`
- `src/battle-scene.ts`：`[idol-scripts] 运行时剧本载入失败`（warn）、`[expose] 失败`、`[desktop-save] 初始化失败`
- `src/system/desktop-save.ts`：`[desktop-save] 载入磁盘存档失败`
- `src/system/game-data.ts`：`[save] 磁盘写入失败…`、`[load] modifier 恢复失败…`
- `src/phases/game-over-phase.ts`：`[game-over] 通关解锁失败`
- `src/phases/select-modifier-phase.ts`：`[select-modifier] 自定义奖励生成失败`

清理建议：保留 `console.warn` 的「失败」兜底类，只删高频刷屏的调试类（`[bgm]`、`[sendOut]`、`[faint]`、`[switchSummon]`、`[summon]`、`[genParty]`、`[lineup]`、`[owner]`、`[slot]`、`[capture]`、`[release]`、`[idol-recruit] 放生`、`[Defeat]`、`[Choice]`）。删之前用 grep 确认没有别处依赖这些字符串。

---

## D. 用户偏好 / 工作约束（重要，接手后请遵守）

1. **一次只改指定的那一处**；不要顺手重构、不要改其他正常功能；改完要说明「动了哪一处、哪些没动」。
2. 不要 `git commit`/`push`，除非用户明确要求。
3. 不要问「要不要授权 / 范围确认」——直接交付；缺细节用占位符并继续。
4. 报告只要完整结果：不写耗时、不写「打包进度」，不要贴半成品进度汇报；不要在回答里加自我怀疑式的提醒/反问。
5. 中文回复；代码/命令/日志保持原样。
6. 用户是「有的话告知我」型：发现配置/剧情/阵容对不上，**报告**不要擅自改。
7. 用户重视「真能找到对的文件」：改图/改资源必须核对实际加载路径与缓存（见 03）。
8. 剧情改动用户通常直接改 `battle/scripts` 的 txt，然后让跑生成脚本；不要手改生成出来的 `idol-battle-scripts.ts`（会被覆盖）。
9. 改完要 `tsc --noEmit` + `pnpm build` + `pack-release.py` + 同步 `idol-scripts.json`，再验证。
10. 之前用户否掉的方案/说法（不要再提）：`?test=1` 不引发直接质疑；不要把立绘做成 alpha 淡入；玩家立绘必须始终在场；结局解锁提示走对话（按 z 逐只）而不是别的；立绘滑入/滑出不是 alpha。

---

## E. 其他需要知道的事实

- 画布 320×180；`defaultFontSize` × `scale 0.1666666667` = 实际像素；`$` 在 locale 字符串里是分页换行。
- 故事里的 `$` 会被 `UI.showDialogue` 拆页（`text.split(/\$/g)`）。
- `ui.setMode` 是异步的（`fadeOut(250)` 等）；`ui.showDialogue` 内部 `prompt` 固定 true。
- `BattleInfo.showInfo()` 在 `pokemon.ts`；`app.setName("ShinyPoke")` 在 `electron/main.cjs` 顶部；`GAME_ROOT` 逻辑见 04。
- `battle-scene.ts` 的 `doPostBattleCleanup` 的 `resetArenaState`：仅 new biome / TRAINER / MYSTERY_ENCOUNTER / classic final boss 为 true；太晶重置在 `BattleEndPhase` 而不是这里（每波都会走到）。
- 蛋的 `EggLapsePhase` 上层调用点：`victory-phase.ts`、`encounter-phase-utils.ts`（仍会 push，空转无副作用）。
- `TrainerSlot`：`NONE=0, TRAINER=1, TRAINER_PARTNER=2`；`getSlotForIndex` 按奇偶分配；`Trainer.getKey(forceFemale?: boolean)` 的 `true` 表示女版不是搭档。
- `SpeciesFormKey` 小写（`mega`、`gigantamax`）；地区形态是独立 `SpeciesId`。
- 平衡/池子数值（`TIER_WEIGHTS`）在 `modifier-type.ts` 里：COMMON 30 / GREAT 30 / ULTRA 22 / ROGUE 10 / MASTER 3 / NONE 5；`heldPool` 53 项（ULTRA 21 / ROGUE 12 / NONE 8 / GREAT 7 / COMMON 4 / MASTER 1）。
- 动态时间：`getTimeOfDay()` 40 波循环；`src/render-nodes/glsl/field-sprite-process.glsl` 着色器带 `ignoreTimeTint`；`arenaBg` 也吃时间染色。
- `day/night` 相关 tint：DAY `[128,128,128]`；DUSK outdoor `[113,88,101]` / indoor `[0,0,0]`；NIGHT outdoor `[48,48,98]` / indoor `[64,64,64]`。
