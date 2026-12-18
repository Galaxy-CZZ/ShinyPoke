# 04 构建 / 测试 / 打包

> 约定：命令在交接包根 `ShinyPoke_handoff` 或 `pokerogue-src` 下执行（各节会标明 cwd）。
> 工具链路径见 `README.md` 第 1 节。

---

## 1. 构建（常规）

```powershell
cd pokerogue-src

# 类型检查（可选但建议；正常应 exit 0）
node node_modules\typescript\bin\tsc --noEmit -p tsconfig.json

# 生产构建 → dist/（约 45–80 秒；末尾会打印 “built in …”）
node <pnpm.cjs> build

# dist → ../battle/release（约 10–25 秒）
python scripts\pack-release.py --incremental --no-zip

# 运行时剧本 JSON 必须手动同步（build 只把它从 public 复制到 dist/data）
copy public\data\idol-scripts.json ..\battle\release\data\idol-scripts.json
```

### 1.1 构建产物与资源

- `pnpm build`（`vite build`）→ `dist/`；`vite.config.ts` 里 `publicDir` 在生产模式下是 `false`，但 `plugins/vite/vite-minify-json-plugin.ts` 会在 `generateBundle` 阶段把 `assets/` 与 `locales/` 整体拷进 `dist/`（JSON 会被压缩；其它原样拷贝）。
- `scripts/pack-release.py` 把 `dist/` 拷进 `../battle/release/`，并按档位裁剪；详见它的 `--help`：
  - 默认：全量重建 + 保守精简 + 打 zip
  - `--incremental`：只同步 dist 里变化的文件（只扫 `dist/assets/` 和 dist 根文件；不清空、不裁剪、不重写 manifest）——**调试用**
  - `--full`：完整包不做裁剪
  - `--aggressive`：连 `battle-anims/`、`audio/battle_anims/`、`audio/bgm/bw/` 一起砍
  - `--zip-only`：只压缩现有 release
  - `--no-zip`：只生成目录
  - 保守裁剪（`SAFE_TRIM`）：`locales`（只留 `zh-Hans` 和 `en`，单独处理）、`images/events`、`audio/bgm/events`、`test`
- `pack-release.py` 路径全部基于 `__file__`，不写死盘符。
- 发布目录就是 `ShinyPoke_handoff/battle/release`。根目录里有 `index.html`、`asset-manifest.json`、`manifest.json`、`service-worker.js`、`start-game.vbs`/`serve.ps1`/`clear-cache.html` 等（来自打包流程）。

### 1.2 清理过期 chunk（每次构建后可选、建议）

`--incremental` 不会删除 `battle/release/assets` 中旧的带 hash chunk。发现 `release/assets` 与 `dist/assets` 文件数不一致时清一下（只删 release 里多出来的；`assets` 目录之外的其它目录不动）：

```powershell
python - <<'PY'
import os
BASE = r"<handoff>"
dist = os.path.join(BASE, "pokerogue-src", "dist", "assets")
rel  = os.path.join(BASE, "battle", "release", "assets")
extra = set(os.listdir(rel)) - set(os.listdir(dist))
n = 0
for f in sorted(extra):
    p = os.path.join(rel, f)
    if os.path.isfile(p):
        os.remove(p); n += 1
print("removed", n)
PY
```
（PowerShell 不支持 heredoc，请把这段存成 `.py` 用 `python file.py` 运行，或直接手写等价 PowerShell。）

**验证新代码是否进包**：`release/assets` 里有 `battle-scene-<hash>.js` / `loading-scene-<hash>.js`；看控制台里加载的名字是否变了（hash 变了说明是新构建）。搜代码特征时注意生产压缩后变量名会变，搜中文注释（不会被删）最稳。

### 1.3 常踩的构建坑

- **`console.info` / `console.log` / `console.debug` 不保留**：`vite.config.ts` 的 `manualPureFunctions` 在生产模式下会去掉 `console.debug`/`console.log`，`console.info` 也观察不到。调试日志请用 `console.error`/`console.warn`。
- `battle/release/assets` 旧 chunk 造成「改了没生效」假象——清 chunk + 强刷。
- `battle/release/data/idol-scripts.json` 没手动拷贝，导致新剧情不生效（build 只更新 `dist/data`）。
- `pack-release.py --incremental` 不更新根目录的 `asset-manifest.json`（它说 “不重写 manifest”），而 `index.html` 通过 `asset-manifest.json` 动态引入入口 chunk。**改代码后要用全量（不带 `--incremental`）或至少确认 `asset-manifest.json` 指向新的 `assets/index-*.js`**。验证方法：看 `battle/release/asset-manifest.json` 里的 `"js"` 字段是否等于 `dist/assets/index-<新hash>.js`（或看控制台加载的 index chunk 名）。若不一致，跑一次全量 `python scripts\pack-release.py --no-zip`。（这条是从用户曾遇到的「换了 chunk 但页面还加载旧 index」推出来的，优先检查。）

---

## 2. 本地运行 / 测试

```powershell
cd battle\release
python -m http.server 8000 --bind 127.0.0.1
```
- URL：`http://localhost:8000/`
- 也可以 `node server.js`（release 根自带的静态服务脚本）或 `serve.ps1`/`start-game.vbs`。
- 有些浏览器场景需要清 Service Worker / 硬缓存：先开 `clear-cache.html`（release 根有），或 DevTools → Application → 清 Service Workers、Disable cache。

### 2.1 URL 调试参数（`overrides.ts` / `idol-run-flags.ts`）

| 参数 | 效果 |
|---|---|
| `?test=1` | 测试角色（只影响新开的一局）：`STARTING_LEVEL_OVERRIDE=100`，`LEVEL_CAP_OVERRIDE=145`，`STARTING_MONEY_OVERRIDE=9_999_999`，`IVS_OVERRIDE=[31×6]`，`XP_MULTIPLIER_OVERRIDE=20`，`WAIVE_SHOP_FEES_OVERRIDE`、`WAIVE_ROLL_FEE_OVERRIDE`，`STARTING_MODIFIER_OVERRIDE=[AMULET_COIN]`，`STARTING_HELD_ITEMS_OVERRIDE=[LEFTOVERS×6, EXP_SHARE×6, LUCKY_EGG×6]`。**刻意不发太晶珠 / MEGA 石 / 极巨腕带**（要靠 25/50/68 层固定发放验证）。 |
| `?wave=N` | 新局从第 N 波开始（`STARTING_WAVE_OVERRIDE`）；读档无效。可配合 `?test=1`。 |
| `?boss=1` | 强制下一场是 boss（`overrides.ts` 注释提到） |
| `?techI=correct\|wrong` | 预置 25 层灯织选项结果（`IdolRunFlags`；`resetIdolRunFlags` 会把它当新局初始值） |
| `?jun=correct\|wrong` | 预置 75 层巡选项结果 |
| `?trinity=1` | 开局额外塞一只豆豆鸽进队伍（测 54 层 / 结局用） |

例：`http://localhost:8000/?test=1&wave=100&techI=correct&jun=correct&trinity=1`（直接测结局）。  
`?wave=25&test=1` 直接测 25 层选择与太晶珠发放；`?wave=75&test=1` 测巡的选择；`?wave=54&test=1` 测路加分支。

### 2.2 单测

```powershell
cd pokerogue-src
node <pnpm.cjs> test            # vitest run（全套，时间视环境）
# 或只跑相关：
node node_modules/vitest/vitest.mjs run test/tests/trainers/idol-routing.test.ts
```
- `test/tests/idol/`（新增目录）与 `test/tests/trainers/idol-routing.test.ts` 是偶像相关的测试；改动固定战/阵容后最好跑一下。
- `pnpm typecheck` = `tsc`（不带 --noEmit，会 emit？用上面 README 的 `tsc --noEmit -p tsconfig.json` 更安全）。

---

## 3. 崩溃 / 卡死类问题的定位习惯（历史经验）

- 首查 **控制台报错** 与 **最后加载的 chunk 名**（是否旧代码）。
- 大改 UI/流程后，`tsc --noEmit` 一定要过；然后至少手动验证：开新局、跳层、战后奖励、选项、招募、结局。
- 历史踩坑：
  - `OptionSelectUiHandler` 的取消键会把光标推到最后一个选项并立刻执行 —— 用 `blockCancelButton: true`（`idol-choice-scripts.ts` 的 `playIdolChoice` 已有）。
  - `modifier-select-ui-handler` 取消分支会先 `this.onActionInput = null` 再调回调；**不要在回调里返回 false 拒绝**（回调拒绝会让 onActionInput 永久为 null → 按键全失灵 / 卡死）。要在 handler 的取消分支、**动 onActionInput 之前**早退（25/50/68 的拦截就是这样）。
  - `PartyUiMode.CHECK` 在 `SelectModifierPhase` 里曾级联出 `RELEASE` 选项（可在奖励界面放生），已删除；`SWITCH/UNSPLICE/FORM_CHANGE_ITEM` 保留。
  - `PlayerIntroPhase` / `PlayerDefeatPhase`：异步加载必须有超时兜底；`PlayerDefeatPhase` 开头必须 `ui.fadeIn()`（GameOverPhase 的 `fadeOut` 把 overlayActive 置 true，不收回会黑屏且吞键）；结束时 `hideInfo(true)` 清名字框。
  - `GameOverPhase` 的 `fadeOut` → 任何后续剧情 Phase 都要先 `fadeIn`。
  - 失败后回主菜单：`title-phase.ts` 的 `lastSessionSlot`/`resetModeChain()` 是修过「取消加载后按键落错 handler」的。
  - 双打用道具占回合：`ball-ui-handler.consumeTurn` 要把玩家侧所有槽位都标记 skip（不只是当前 + 前一个）。
  - `BattleInfo` 面板用 `battleInfoHomeX` 绝对定位（相对位移在换人/太晶化打断 tween 时会累积偏移）。
  - `PokemonReviveModifierType.selectFilter` 必须保留 `if (!pokemon.isFainted()) return NoEffectMessage`（否则对活着的宝可梦可用时 apply 返回 false → 界面卡住）；同时保留 `PREVENT_REVIVE` 挑战判断。
  - `SACRED_ASH` 全队道具在 `ball-ui-handler` 里必须标 `allParty: true` 并直接 `applyTo(def, undefined, charges)`，不走选人（原来被当单体、只能选活着的，完全反了）。

---

## 4. Electron 桌面版（只有打包时才需要）

相关文件：`electron/main.cjs`、`electron/preload.cjs`、`package.json` 的 `build` 字段、`src/system/desktop-save.ts`。
`GAME_ROOT`：打包后 `<安装目录>/resources/release`（`extraResources` 从 `../battle/release` 拷来）；开发环境为 `process.env.POKEROGUE_ROOT` 或 `../../battle/release`（相对 `electron/`）。
`app.setName("ShinyPoke")` 必须在任何 `getPath("userData")` 之前（否则存档目录还是 `pokemon-rogue-battle`）。
`before-input-event`：F5 / Ctrl+R / Ctrl+Shift+R → `win.webContents.reloadIgnoringCache()`；F12 → `toggleDevTools()`。

### 4.1 步骤（原机器上验证过的流程）

```powershell
cd pokerogue-src

# 1) 先保证 battle/release 是最新的（见上面 1 节）

# 2) electron-builder 要求 3 段 semver；package.json 平时是 1.12.2.8，需临时改成 1.12.2
#    (改完记得恢复)

# 3) 环境变量：
$env:ELECTRON_MIRROR = "https://npmmirror.com/mirrors/electron/"
$env:ELECTRON_BUILDER_BINARIES_MIRROR = "https://npmmirror.com/mirrors/electron-builder-binaries/"
Remove-Item Env:\ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
# ↑ 如果 ELECTRON_RUN_AS_NODE=1 存在，electron 进程会被当普通 node 跑，出现 “ipcMain is not defined” 之类的错

# 4) 打免安装目录（不是安装包）：
node node_modules\electron-builder\cli.js --win --x64 --dir
# （或 pnpm electron:build = electron-builder --win --x64，但 --dir 只出 win-unpacked，速度更快）
# 产物：electron-dist\win-unpacked\

# 5) 分发到原工作区的两个目录（交接包内没有这两个目录，可自行复制）：
#    battle\ShinyPoke\             完整版
#    battle\ShinyPoke-测试版\       测试版（不含 resources\release\audio\battle_anims）

# 6) 恢复 package.json 的 version 为 1.12.2.8
```

### 4.2 注意

- `electronbuilder` 结果目录 `electron-dist/win-unpacked` 在交接包里没有（未带入）；重打即可。
- `app.asar` 曾因把整个 node_modules 打进去而 277 MB；现在 `build.files: ["electron/**/*", "package.json", "!node_modules/**/*", "!**/*.map"]` 把它压到约 0.2 MB。**不要改这个 files 配置**，否则包会爆。
- 用户不要求预先把目录压缩成 zip（以前试过 `tar -a -c -f` 产出损坏 zip；要压缩用 `Compress-Archive -CompressionLevel Fastest`）。
- 桌面版改立绘/资源：`resources/release/` 是物理目录（不是 asar 内），直接改同名文件即可生效；改 `electron/main.cjs` 等则必须重新打包。
- 开发调试可直接 `node <pnpm.cjs> electron`（= `electron electron/main.cjs`），但同样要保证没有 `ELECTRON_RUN_AS_NODE=1`。

---

## 5. 常见缓存/刷新症状速查

| 现象 | 处理 |
|---|---|
| 改了代码，控制台 chunk 名没变 | 强刷（F12 → Disable cache → Ctrl+Shift+R）；查 `release/assets` 是否被 `pack-release --incremental` 滞后；`dist/assets` 与 `release/assets` 对比 |
| 改了剧情 txt，游戏里没变 | 是否跑了 `_gen_story_all.py`；是否拷了 `public/data/idol-scripts.json` → `release/data/`；是否强刷；35/54/98/99 变体优先于运行时 JSON |
| 改了 PNG，图没变 | 是否三处都改了（release / assets / dist）；`os.utime(now)` 刷新 mtime；清缓存 |
| 页面加载旧入口 index chunk | `release/asset-manifest.json` 是否被全量 `pack-release.py` 更新（`--incremental` 不重写 manifest） |
| 浏览器仍拿到旧 Service Worker | `clear-cache.html` 或 DevTools 清 Service Workers |
| 桌面版没变 | 改的是 `resources/release` 吗（不是 asar）；或需要重打包 |

---

## 6. 与原工作区的差异（交接包没有的）

- `pokerogue-src/.git`、`assets/.git`、`locales/.git`（531 MB 历史；改动证据在 `PATCHES/`）
- `pokerogue-src/dist_old`、`electron-dist`、`battle/ShinyPoke*`、`battle/_audio_orig`、`battle/_audio_samples`、`battle/_backup_*`、`battle/_chrome_*`
- `eidolon-sc/`（4.9 GB，立绘/素材库；结局立绘源等）
- 其它实验目录（`research/`、`sim/`、`luca-wechat-bot/`、`wechat-project-backup-*` 等）与顶层散落脚本，与游戏无关

需要时回原工作区 `C:\Users\ASUS\Documents\deepseek-harness\default-workspace` 取。
