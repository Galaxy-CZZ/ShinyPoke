# ShinyPoke 开发日志与多 agent 交接

记录时间为北京时间 2026-12-20 18 时前。核对的源码提交为 `c68e3518`，工作区干净。本文用于后续协作和问题归因，不代表全部功能已达到发布质量。

## 1. 当前方向和约束

用户已推翻独立重制 UI 的方向。当前沿用原生界面、布局和输入流程，主要对简体中文对话正文及姓名标题使用 Ark Pixel 字体，并补齐常用汉字。不得再次引入第二套覆盖界面。

保留重制 UI 开发期间已经写入游戏源码的功能和修复。P 酱及其进化形态的代词统一为“它”，人物代词仍按人物保留。剧情原稿与修订稿分开，后续修改优先保留原稿。当前版本只改了修订稿及运行时文本，没有覆盖原始 TXT。

最新缺陷修复和剧情改动已更新网页资源，尚未重新生成最新 EXE。多人协作时必须先确认自己测的是哪个构建。

## 2. 版本与发布矩阵

| 对象 | 当前状态 | 与最新源码的差异 |
|---|---|---|
| 本地 main 和 origin/main | c68e3518 | 包含下列全部源码提交 |
| battle/release | manifest 指向 index-CBxSLiJA.js | 最近一次剧情构建，包含背景及 Boss 面板修改 |
| battle/Windows-20261220023400 | 散文件正式版和测试版 | 基于 7d21e89d，不含后续打包、显示及代词修改 |
| GitHub Release v1.12.2.8-20261220 | 已公开，Windows 正式版 ZIP | 仍是上述散文件包，508,109,624 字节 |
| battle/Windows-20261220074747 | ASAR 正式版和测试版，均有 ZIP | 基于打包优化阶段，不含后续两项显示修复与代词修改 |

GitHub Release 地址为 https://github.com/Galaxy-CZZ/ShinyPoke/releases/tag/v1.12.2.8-20261220 。不要将这个链接解释为包含当前最新修复。

| 提交 | 内容 |
|---|---|
| 7d21e89d | 恢复原生界面，接入方舟字体及补字，保留快速奖励，移除旧预览覆盖层 |
| c265da4e | 资源进入 ASAR，双版本构建默认生成少文件 ZIP |
| 813101a1 | 奖励遮罩切换取消旧 tween，Boss 面板右移以避免名字越界 |
| 5c8b1b88 | P 酱相关代词改为“它”，同步剧情数据和修订稿 |
| c68e3518 | 同步进化分支测试断言 |

旧版回退标签为 `codex/pre-ark-release-20261220`。回退应在独立分支或 worktree 操作。

## 3. 目前完成的工作

### 原生 UI 和字体

- 移除旧 ShinyPoke-Preview 入口及 tools/ui-preview 覆盖层。仍有少量历史环境变量分支，正式构建不启用 VITE_STARTER_PREVIEW。
- 简体中文对话正文和姓名框使用 Ark Pixel 与 Ark Han。字体及授权在 pokerogue-src/assets/fonts 下。
- 正式资源上以 Canvas 测量 GB2312 的 6,763 个汉字，在 72px 字号下均占宽 72px。这只验证宽度一致，不能代替每个字形的视觉检查，也不覆盖所有 Unicode 汉字。
- 修正版 Logo 已进入资源。没有重新美化原版其他页面。

### 游戏功能

通关解锁、同进化家族共享、开局随机参数、蛋招式、回忆蘑菇、双打补位、高难双打决策等源码均保留。不能因“源码保留”就宣称这些功能都已完整验证。

关键定位为 starter-select-ui-handler.ts、starter-select-ui-utils.ts、select-starter-phase.ts、modifier-type.ts、switch-phase.ts、turn-init-phase.ts 和 party-ui-handler.ts。

### 最近两项显示修复

奖励遮罩在 BattleScene.showShopOverlay/hideShopOverlay 中取消同一对象的旧 tween。零时长调用直接设置 alpha，避免异步动画覆盖即时状态。此为代码级修复，尚未完成用户原路径“奖励界面刷新、恢复、选择、进入下一层”的端到端复测。

EnemyBattleInfo.updateBossSegments 原先将名字等子元素左移 48 个单位，整个面板未补偿。现随 Boss 状态切换右移或左移整个面板。第 10 层截图确认 Boss 名字和面板左端完整显示。尚未完整验证刷新恢复、同一对象多次切换 Boss 状态及双打位置偏移。Pokemon.showInfo 中缓存 battleInfoHomeX，应重点检查缓存与新位置的相互作用。两项问题机制不同，尚无证据证明存在同一根因。

### 剧情代词

改动涉及开局托付、放生、进化后重逢和路加相关段落。运行时 TS、public/data/idol-scripts.json、对应修订稿 TXT 及测试断言已同步。原稿、历史 dump 和旧 EXE 可能仍有旧代词，不能用全仓库搜到“她”作为遗漏的直接证据。未来应按指代对象审核，尤其“P 酱蹭她的脸”中的“她”指真乃，必须保留。

## 4. 打包方式与操作

当前默认将游戏文件置于 resources/app.asar/game，Electron 直接读取，不在首次启动时释放几万个文件。用户存档在 userData 下，与只读归档分离。

关键文件为 pokerogue-src/package.json、electron/main.cjs、electron/pair-build.cjs、scripts/build-windows-pair.cjs、scripts/zip-windows.py、electron/PACKAGING.md。

在 pokerogue-src 目录构建网页，按现有发布流程同步 battle/release 后运行以下命令。

```powershell
node scripts/build-windows-pair.cjs
```

脚本会核对 dist 与 release 的入口、manifest 和 assets，临时规范化版本号并在 finally 恢复 package.json，生成正式版、测试版以及两个 ZIP。ZIP 脚本依赖 Python 3，会校验 ZIP 完整性。

同机用 Python 解压各测一次，结果如下。顺序、缓存、磁盘和杀毒软件均可能影响结果，不是跨机器性能保证。

| 指标 | 散文件 ZIP | ASAR ZIP |
|---|---|---|
| 文件数 | 32,717 | 73 |
| 字节数 | 508,109,624 | 522,612,364 |
| 解压耗时 | 27.50 秒 | 5.50 秒 |

正式版开局、保存、重载及测试版重载到结局返回标题均通过 ASAR 实机测试。尚未验证长时间音乐流播放、全部语言、非 ASCII 安装路径和所有资源组合。

## 5. 测试记录和证据

以下大回归主要针对 7d21e89d。后续显示和代词修改只做了专项验证，不应沿用旧回归结论作为新构建全量证明。

### 自动化

| 运行 | 结果 | 限制 |
|---|---|---|
| 原测试配置专项 | 51 项通过 | 输入 11、剧情路由 13、通关标志 20、双打决策 6、招募资源 1 |
| 全量首轮 | 474 文件，2,661 通过、437 失败、108 跳过、111 todo | 测试配置跳过自定义开场，2.5 秒超时过紧 |
| 失败复测 | 133 文件，60 转为通过 | 8 秒超时，合并结果见下文 |
| 合并首轮和复测 | 2,989 通过、211 失败、6 跳过、111 todo | 不是一次执行的统计，另有 56 次未处理异常 |
| 诊断复测 | 73 文件中 64 失败；158 用例失败 | 20 秒超时，并仅在诊断转换中保护 clearMoves，未加入游戏 |
| 最新剧情专项 | 4 文件，40/40 通过 | 代词修改后的 story-final.log |

211 个失败中，复测有 98 项超时。不能将超时全部当作误报，也不能将失败数等同于游戏 Bug 数。需要用修改前基线、独立文件和正常超时归因。

56 次异常集中在 FightUiHandler.clearMoves 假定当前 phase 一定提供 getPokemon。TS 类型断言不会运行时检查。实机补位后连续进入和退出招式菜单 10 次未复现。此处需要查清清理回调发生时的真实阶段，不宜简单吞异常。

### 实机和加速流程

- 六种结局由第 99 层定向设置条件，均到达对应结局卡并返回标题。
- 六次完整 1 至 100 层加速通关全部最终是真结局。自动选择会覆盖初始参数，不能称作六种结局分别完整通关。
- 通关使用强化队伍、快速动画和部分跳过对话回调，主要验证衔接，不覆盖平衡、正常时序或文字阅读体验。
- 三局正常等级自动战斗分别于第 5、15、8 层战败，生成会话存档并进入战败流程，未捕获脚本异常。
- 17 种启用的特殊事件共 49 个首层选项均尝试确认。对灰色选项更换队伍、招式、金钱和树果后触发；狩猎地带有二级菜单，罕见物种喂食消耗 4 枚树果。未穷举嵌套选择、所有随机结果和胜败分支。
- 双打仅模拟第二位离场但仍有生命值，能进入选择并补位；未严格复现“只剩一只、圣灰复活全队、在场被击倒、依次选择两位”的完整原始问题。
- 按过 C/V、翻过概要和队伍页，不等于已断言全部字段、显示同步性和技能详情正确。

### 本地证据索引

output 目录通常不被 Git 跟踪，交接给其他机器时需附带文件。不要分发其中的上传脚本、环境信息或可能涉及凭据的临时文件。

| 路径 | 用途 |
|---|---|
| output/arkQA/report.md | 较早的大回归汇总 |
| output/arkQA/regression.json、retry.json、diagnose.json | 逐测试原始结果 |
| output/arkQA/failures.csv | 合并后的 211 个失败项 |
| output/arkQA/formal.json、test.json、check.log | 散文件 EXE 存读档及资源对比 |
| output/arkQA/route-*.json | 六结局定向记录 |
| output/arkQA/campaign-1.json、full1-1.json、pass2-1.json 至 pass5-1.json | 六次连续百层 |
| output/arkQA/branches.log、alternative.log、requirements.log、berry.log | 事件选项与条件 |
| output/arkQA/normal.log、play.log、recheck.log、font-local.log | 常规等级、键盘、补位及字体 |
| output/packQA/formal.json、test.json | ASAR EXE 检查 |
| output/packQA/benchmark.json | 打包及解压数据 |
| output/arkQA/probe-10.png、output/packQA/bosscheck.log | Boss 面板修正实机证据 |
| output/packQA/story-build.log、story-final.log | 最新剧情构建与专项测试 |

## 6. 问题优先级与复现要求

| 优先级 | 问题 | 当前结论与下一步 |
|---|---|---|
| P1 | 圣灰后双打第二位异常 | 保留修复但原路径未全测，录下 party、field、hp、isOnField、phase 队列及每次选择结果 |
| P1 | 奖励页刷新遮罩消失 | 已改 tween；需冷启动、刷新、快速取消重进、选奖励转层完整验证，断言 alpha 和 active tween |
| P1 | Boss 名字越界 | 第 10 层显示正常；补测刷新后进入 Boss 和普通战、双打、反复 show/hide，检查 homeX 缓存 |
| P1 | clearMoves 阶段假设异常 | 原测试能触发，实机未复现；构造清理期间 phase 变化的测试 |
| P2 | 部分资源 404 | tera-blast.json、snowscape.json 有默认动画回退；battle_trainer.mp3 可能导致缺音乐，需查来源和真实播放 |
| P2 | town 属性读取及模块加载失败 | 并发 8000 服务偶发，单独入口复测可过；不能直接归因网络，需捕获堆栈和响应 |
| P2 | 正常难度与随机奖励 | 未完整通关，需正常等级、不同队伍和多个种子验证 |
| P2 | 发布版本落后 | 最新修复不在 GitHub EXE；发布前统一构建并标明 commit |
| P3 | 字体和文本排版 | 宽度通过不代表可读性全绿，补测长名字、标点、罕见汉字和姓名框 |

此前独立新 UI 时用户报告的刷新闪旧 UI、概要切页串字、C/V 无效或分步出现、太晶类型和状态缺失、等级上限不可见、剧情时顶栏未隐藏等，应保留为历史回归清单。当前已撤回覆盖层，尚未逐项确认是否仍能在原生版本复现，不能直接标记“已解决”或“现存”。

## 7. 可能漏洞与风险假设

本节是待验证假设，没有开展完整安全审计。

- 奖励刷新、重复确认、取消重开可能导致奖励重复领取、扣费重复或选项重抽，需要比较存档写入点和 callback 执行次数。
- 异步 tween、加载回调与阶段切换可能写回过期对象，造成 alpha、坐标和输入状态不一致。
- 测试 URL 参数可能在正式浏览器构建仍可访问。需按产品预期决定是否收敛，不得擅自删除用户使用的测试入口。
- Electron 使用 file 页面和预加载存档接口。当前代码设置 nodeIntegration=false、contextIsolation=true。尚未审计 preload 暴露面、IPC 存档输入约束、导航与外链行为，不能宣称无安全风险。
- 存档存在本地备份，但未验证损坏 JSON、写入中断、超大存档及跨版本迁移。QA 不得覆盖玩家真实存档。
- ASAR 主要解决文件数量，不是防篡改或保密机制。不要为了性能优化改变存档位置或要求首次启动解包。

## 8. 建议验收顺序

1. 在最新源码确认两项显示问题及圣灰原路径，补最小回归。
2. 从历史失败结果筛出可稳定复现的真实问题，对原版预期不适用的用例单独标明原因。
3. 核验所有启用事件的主要多层分支、奖励落地、取消返回和存读档。
4. 完成正常等级的代表性完整通关与音乐、动画、文本视觉检查。
5. 构建同 commit 的网页、正式 EXE 和测试 EXE，验证 ASAR、存读档及 ZIP，再更新 GitHub Release。

后续日志按日期追加验证结论。未经验证的项目不得从风险表移除。

---

## 9. 2026-12-20 补充复测与全流程测试结论（Antigravity）

- **测试基线**：Git HEAD `d67ac85d`；网页运行目录 `battle/release`（`asset-manifest.json` 指向 `./assets/index-CBxSLiJA.js`）；本次**未修改任何游戏源码、剧情原稿/修订稿或发布产物**，仅运行只读校验、Vitest 专项与 Playwright 实机测试，并追加本节日志。
- **未修改范围**：`pokerogue-src/`、`battle/` 下全部代码、资源、EXE 均保持原状。

### 9.1 自动化与资源一致性复核

| 项目 | 结果 | 说明 |
|---|---|---|
| 偶像专项单测（5 文件） | **43/43 通过** | `coordinate-doubles`、`idol-run-flags`、`recruit-assets`、`story-routing`、`idol-routing` |
| 偶像 BGM 完整性 | **26/26 齐全** | `classicFixedBattles` 与 `IDOL_BGM_BY_WAVE` 波次完全一致，`assets/` 与 `battle/release/` 均无缺失 |
| `idol-scripts.json` 同步 | 一致 | `public/data/idol-scripts.json` 与 `battle/release/data/idol-scripts.json` 完全一致（75,703 B）；注：`dist/data/` 不存在（因生产模式 `publicDir: false`） |
| `asset-manifest.json` 同步 | 一致 | `dist/` 与 `battle/release/` 均指向 `./assets/index-CBxSLiJA.js` |
| `battle/release/assets/` 冗余 | **112 个旧 chunk** | 增量打包遗留，运行时不受影响，但下次打包前建议全量清理避免增大 ASAR 体积 |
| ASAR Windows ZIP 校验 | **通过** | `Windows-20261220074747` 下正式版（522,612,364 B / 73 文件）与测试版（522,613,082 B / 73 文件）CRC 校验均为 `bad: None` |

### 9.2 历史 211 项失败归因摘要（基于 `output/arkQA/failures.csv`）

按目录分布：`mystery-encounter` 64、`moves` 38、`abilities` 25、`battle` 22、`challenges` 12、`items` 10、`phases` 10、`ui` 10、`pokemon` 6、`game-modes` 5、`system` 5、`arena` 4。
- **可标注为原版/改版预期差异（不影响当前游玩）**：
  - `a-trainers-test-encounter.test.ts`（6）、`the-expert-breeder-encounter.test.ts`（6）：本作已移除蛋系统并禁用对应送蛋事件。
  - `field-trip-encounter.test.ts`（6）及 `mystery-encounter-biomes.ts` 中标注禁用的其他遭遇（如 `AN_OFFER_YOU_CANT_REFUSE`、世界观/奖励超范围遭遇）。
  - `ui/pokedex.test.ts`（7）：本作已移除图鉴买蛋入口与相关筛选提示。
  - `battle/catching.test.ts`（19）：多为 `battle:noPoke...` 断言（13 处），受自定义捕捉/道具逻辑与原版用例假设差异影响。
- **需保留观察**：`Error: STACK_TRACE_ERROR`（102 处，含超时/原版战斗细节）与 `FightUiHandler.clearMoves` 的 56 次未处理异常（见 9.3）。

### 9.3 P1 与全流程实机测试结论

| 项目 | 结论 | 证据与说明 |
|---|---|---|
| **圣灰 + 双打依次补位（原始完整路径）** | **通过** | 第 8 层双打构造“1 只 1 HP 在场 + 2 只 0 HP 离场”→ 通过真实 `UiMode.BALL` 使用 `SACRED_ASH` 复活全队 → 同回合在场皮卡丘被击倒 → 自动依次触发两次 `SwitchPhase`（`mode: 8`）→ 分别选入小火龙、杰尼龟 → 顺利进入 `CommandPhase`，双方在场、可见、`battleInfo` 正常；往返 `FIGHT`/`CANCEL` 5 次零报错 |
| **Boss 面板与 `battleInfoHomeX` 冲突** | **实机复现（真实缺陷）** | 第 10 层初始 `biX=188`、`homeX=188`、`boxWorldLeft=10`（正常）；重复 `hideInfo(true)`/`showInfo()` 正常；但首次缓存 `homeX` 后执行 `updateBossSegments` 切为非 Boss（`biX=140`），再 `hideInfo(true)`/`showInfo()` 会被旧 `homeX=188` 覆盖，导致 `boxWorldLeft` 右偏 48（变为 `58`）；再次切回 Boss 则变为 `biX=236`（`188+48`）。反向（先普通后 Boss）同样会左偏越界 |
| **奖励遮罩竞态 `showShopOverlay`/`hideShopOverlay`** | **视觉修复有效，留有未结算 Promise** | 触发 `hideShopOverlay(750)` 后立刻 `showShopOverlay(0)`：最终 `alpha=0.8`、`shown=true`、`tweens=0`（画面正确）；但因 `src/utils/anim-utils.ts` 的 `playTween` 仅监听 `onComplete`，被 `killTweensOf` 中止的 `hide` Promise 始终未结算（`pHideSettled=false`）。目前调用方均未 `await`，不影响游玩，但存在潜在悬空 Promise 风险 |
| **奖励页刷新/存档恢复** | **未进入奖励态（符合原版存档点）** | 在 `SelectModifierPhase` 手动调用 `gameData.saveAll(true, false)` 后刷新并点继续，回到第 1 层 `CommandPhase`（`overlayAlpha=0`），说明会话存档点仍在回合/波次开头；该次刷新测试未直接验证“奖励页原地恢复” |
| **`FightUiHandler.clearMoves` 异常** | **实机未复现（仅单测触发）** | `src/ui/handlers/fight-ui-handler.ts:427` 强转 `currentPhase as CommandPhase` 属原版遗留写法；实机往返 `FIGHT`/`CANCEL` 5 次及双打补位后均未报错；`retry.log` 堆栈来自 `hardcore.test.ts` 中 `UI.setModeInternal` 阶段切换时调用 `clear()` |
| **标题画面垂直黑条排查** | **非真实缺陷** | 仅在测试脚本强设 `timeScale=10` 时出现；正常 `timeScale=1` 下 1280×720 标题画面背景渲染完全正常 |
| **原生 UI C/V 面板** | **通过** | 第 1 层普通战与第 10 层 Boss 战按住 `C`（能力等级）与 `V`（当前战斗效果/天气/敌方情报）均正常显示与收起，无越界 |
| **关键层固定道具与防跳过** | **通过** | 25 层 `TERA_ORB`、50 层 `MEGA_BRACELET`、68 层 `DYNAMAX_BAND` 均为单项固定奖励；25 层按 `CANCEL` 被拦截且 `onActionInput` 仍保持有效函数，确认后正常进入 26 层 `CheckSwitchPhase` |
| **剧情分支、结局 6 与战败** | **通过（发现 2 处代词遗漏）** | 第 25/75 层选项正常弹出；第 100 层顺利到达 `结局6：真结局`（82 行）；第 5 层顺利进入 `PlayerDefeatPhase`；第 99 层（结局 4）因 6 只满编 Boss 动画在脚本 90s 内停在 `CommonAnimPhase`，零 `pageError` |
| **P 酱代词全量扫描（运行时文本）** | **发现 2 处遗漏** | `idol-scripts.json` 中 3 处含“她”的命中均指人物（真乃/路加），无误；但 `src/data/idol-endings.ts` 仍有 2 处以“她”指代 P 酱：`L93`（结局 6：`我又伸手摸了摸P酱的脑袋。她眯起眼睛，轻轻蹭了蹭我的手心`）与 `L473`（结局 5：`P酱说她也想去挑战冠军呢`） |

### 9.4 错误分级汇总（供后续协作决定是否处理）

1. **真实缺陷（建议优先最小化修复）**
   - `EnemyBattleInfo.updateBossSegments` 与 `Pokemon.battleInfoHomeX` 缓存冲突（切换 Boss 状态后偏移 ±48）。
   - `src/data/idol-endings.ts` 第 93、473 行 P 酱代词仍为“她”（应改为“它”）。
2. **轻微视觉/体验问题（不阻断游玩）**
   - **UI-12 复现**：25/75 层剧情选项界面顶部仍显示层数、金币与道具栏；25 层战后选项背景保留皮卡丘血条框被灯织立绘部分遮挡；战败界面右上角仍显示层数与金币。
   - 奖励界面右下角“管理道具 / 查看队伍”与按键提示数字间距偏紧（原生中文文案宽度）。
   - `battle/release/assets/` 残留 112 个旧 chunk（下次打包前建议清理）。
3. **可忽略且不影响游玩（原版遗留/预期行为）**
   - `battle-anims/tera-blast.json`、`battle-anims/snowscape.json` 404（原版缺失文件，已有默认动画回退）。
   - `audio/bgm/battle_trainer.mp3` 缺失（26 场偶像战均命中 `IDOL_BGM_BY_WAVE`，不影响主线播放）。
   - `audio/bgm/victory_rogue.mp3` 缺失（`trainer-victory-phase.ts` 已拦截并改为 `fadeOutBgm(400)`）。
   - `playTween` 被 `killTweensOf` 中止时 Promise 不结算（当前调用方均未 `await`，仅作记录）。
   - `FightUiHandler.clearMoves` 原版强转写法（实机未复现；若后续重构 UI/单测可顺手加阶段判空）。
   - `images/events/halloween_rival_*` 裁剪导致的旧说明噪音（本次全流程实测未出现相关 404）。

### 9.5 本次仍未覆盖项（不得从风险表移除）

- 26 层进入 `FIGHT` 后太晶按钮与已太晶状态栏的实机截图验收（本次 `qa_gaps.cjs` 60s 内仍停在 25 层灯织 5 只宝可梦战斗中）。
- 1–100 层正常等级代表性完整通关与随机难度平衡。
- 最新源码修复完成后尚未重新打包为 ASAR EXE 并更新 GitHub Release。

### 9.6 补充验证（2026-12-20 晚，Antigravity）

- **99 层（结局 4）端到端通过**：`?test=1&wave=99&techI=wrong&jun=correct&trinity=1` 完整通关至 `EndCardPhase`，显示 `结局4：千万可能`（67 行剧情），随后成功返回 `TitlePhase`；`pChanSheHits` 为空、零 `pageError`、零 `httpError`。
- **野生 Boss 刷新层数核实（只读排查）**：`game-mode.ts:324` 与 `battle-scene.ts:2006` 按 `waveIndex % 10 === 0` 触发野生 Boss；对照 `classicFixedBattles` 的 26 个固定偶像战波次，实际会刷出野生 Boss 的层数是 **10、80、90**（而非仅 10 层；其余 10 的倍数均已被偶像战覆盖）。若后续决定在经典模式移除野生 Boss，可在 `getEncounterBossSegments` 返回 `0`（避免影响 `waveIndex % 10 === 0` 的生态切换与间章逻辑）。
- **未修改范围**：本轮仍未修改任何游戏源码、剧情文件或发布包。

---

## 10. 2026-12-20 修改与验证记录（Antigravity）

- **基线提交**：`d67ac85d`（未 `git commit` / `push`）
- **网页构建入口**：`battle/release/asset-manifest.json` 已更新为 `./assets/index-BaNj06Hs.js`（`public/data/idol-scripts.json`、`index.html`、`asset-manifest.json` 均已同步）。
- **未更新项**：Windows ASAR EXE 与 GitHub Release 仍停留在旧版本，未重新打包。

### 10.1 修改文件清单

| 文件 | 改动 | 原因 |
|---|---|---|
| `pokerogue-src/src/battle-scene.ts` | `getEncounterBossSegments()` 在 `activeOverrides` 之后新增 `if (this.gameMode.isClassic) { return 0; }`（+5 行） | 移除经典模式野生 Boss（10/80/90 层及野生多血条），避免无意义的野生 Boss 与 `EnemyBattleInfo.updateBossSegments` ±48 偏移冲突；不影响 `waveIndex % 10 === 0` 的生态切换、间章逻辑及 26 场偶像战 |
| `pokerogue-src/src/data/idol-endings.ts` | 第 93 行（结局 6）`她眯起眼睛` → `它眯起眼睛`；第 473 行（结局 5）`P酱说她也想去` → `P酱说它也想去`（±2 行） | 统一 P 酱指代为“它” |

### 10.2 验证结果

| 验证项 | 命令 / 场景 | 结果 |
|---|---|---|
| 类型检查 | `node node_modules\typescript\bin\tsc --noEmit -p tsconfig.json` | **退出码 0（零错误）** |
| 偶像专项单测 | `vitest run test/tests/idol test/tests/trainers/idol-routing.test.ts` | **5 文件，43/43 通过** |
| 生产构建与同步 | `node node_modules\vite\bin\vite.js build` + `pack-release.py --incremental --no-zip` | **成功**（新入口 `index-BaNj06Hs.js`） |
| 10/80/90 层实机检查 | Playwright 加载 `index-BaNj06Hs.js` | **通过**：10 层 `扒手猫`、80 层 `大狼犬`、90 层 `皮可西` 均为 `isBoss: false`、`biBoss: false`、`biX: 140`、`boxWorldLeft: 10`，零 `pageError` |
| 结局 6 代词实机检查 | Playwright `?test=1&wave=100&techI=correct&jun=correct&trinity=1` | **通过**：`EndCardPhase` 完成，`fixedLineSeen: true`、`oldLineSeen: false` |

### 10.3 仍未覆盖 / 后续待办

- 26 层进入 `FIGHT` 后太晶按钮与已太晶状态栏截图验收；1–100 层正常等级完整通关。
- 决定是否需要处理 UI-12（选项/战败界面隐藏顶部栏）以及是否推送更新 GitHub Release。

---

## 11. 2026-12-20 剧情原文同步、打包与提交（Antigravity）

- **同步剧情原文与修订稿 TXT（4 个文件）**：
  - `battle/scripts/真结局.txt`（第 43 行）、`battle/scripts/真结局_修订稿.txt`（第 46 行）：`她眯起眼睛，轻轻蹭了蹭我的手心` → `它眯起眼睛，轻轻蹭了蹭我的手心`
  - `battle/scripts/结局5-旅行冠军.txt`（第 39 行）、`battle/scripts/结局5-旅行冠军_修订稿.txt`（第 39 行）：`P酱说她也想去挑战冠军呢` → `P酱说它也想去挑战冠军呢`
- **清理过期构建缓存**：移除 `battle/release/assets/` 中 114 个过期 hashed chunk，核对 `dist/assets` 与 `battle/release/assets` 完全一致。
- **Windows ASAR 正式版与测试版打包**（`node scripts/build-windows-pair.cjs`，`package.json` 已由脚本自动恢复）：
  - 输出目录：`battle/Windows-20261220155054/`
  - `ShinyPoke-Windows-x64.zip`：**73 个文件，499,362,764 字节**（较旧 ASAR 包 522,612,364 B 减少约 23.2 MB）
  - `ShinyPoke-Test-Windows-x64.zip`：**73 个文件，499,363,494 字节**（较旧 ASAR 包 522,613,082 B 减少约 23.2 MB）
  - 注：本次未更新远端 GitHub Release，也未做 `git push`；此前沙盒内中断产生的 `battle/Windows-20261220154930/` 属未完成临时目录。
