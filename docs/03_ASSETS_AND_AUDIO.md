# 03 立绘 / 图片 / 音频

> 路径相对交接包根。`pokerogue-src/assets/…` 是构建源；`battle/release/images/…` 是运行时实际读取的。
> 改图 = 改同名 PNG（+ 必要时改 atlas json）+ 所有副本同步 + 刷新 mtime。

---

## 1. 偶像立绘的 4 类（互不影响）

| # | 类型 | 文件名 | 尺寸 | 源 |
|---|---|---|---|---|
| ① | **战斗像素立绘** | `idol_<en>.png` | **120×136** | `battle/pokemon-trainer-pixel-sprites(1)/<en>.png` |
| ② | **剧情高清立绘** | `idol_<en>_hd.png`（+ 无前缀副本 `<en>.png`） | **400×500** | `battle/_idols_raw/<en>.png` |
| ③ | 结局立绘 | `idol_<en>_ending_hd.png` | 400×500（多数尚无） | `eidolon-sc/corpus/stand/thumbnails/stand/<enza>.png` / `stand_costume/<enza>.png`（原工作区；未带入交接包） |
| ④ | 像素中间产物 | `_idols_pixel/idol_<en>_pixel.png` | 284×352 | 不参与运行时，仅作中间文件 |

`<en>` = 偶像英文名（见第 5 节）。战斗像素立绘在 `trainer-config.ts` 里没有 `setSpriteKey`，默认走 `getKey()` → 小写 `idol_<en>`，所以文件名必须是 `idol_<en>.png`。

### 1.1 要同步到哪里（重要）

交接包里存在 **3 处**：

| 位置 | 用途 |
|---|---|
| `battle/release/images/trainer/` | 运行目录（浏览器/桌面版读这里） |
| `pokerogue-src/assets/images/trainer/` | 构建源（Vite serve / `pack-release.py` 从这里拷去 release） |
| `pokerogue-src/dist/images/trainer/` | 已构建产物（`pnpm build` 后也会重新生成；注意这只在 build 后存在） |

原工作区还有另外两处（交接包**没有**带过来；接手后如果要打包桌面版需要自己按 04 文档重打）：
- `battle/ShinyPoke/resources/release/images/trainer/`
- `battle/ShinyPoke-测试版/resources/release/images/trainer/`

另外源文件目录本身（`battle/_idols_raw`、`battle/pokemon-trainer-pixel-sprites(1)`）也要同步，否则下次重建/查源时对不上。

**换立绘的标准动作**（同时做）：
1. 覆盖源（`_idols_raw/<en>.png` 或 `pokemon-trainer-pixel-sprites(1)/<en>.png`）
2. 覆盖上述 3 处（`idol_<en>.png` / `idol_<en>_hd.png` / `<en>.png`）
3. 用 `os.utime(p, (now, now))` 刷新 mtime（或 touch）——`python -m http.server` 用 Last-Modified 判断缓存，不刷新时间戳浏览器会以为没变
4. 刷新 mtime 后仍要强刷（F12 Disable cache / Ctrl+Shift+R）

> 历史上踩过的坑：① 之前 `_idols_raw/koito.png` 和发布版 `idol_koito.png` 的 hash 不一致（源和成品不同步）；② `rinze` 的 `idol_rinze_hd.png` 与 `_idols_raw/rinze.png` 虽然像素一样，但 PNG 编码不同（md5 不同、尺寸一样）；③ 换完没变 = 只改了源没改 release，或缓存。
> 2026-12-13 的操作记录：koito 像素换新（6 处 hash 一致 `33db75beb4`）；rinze 高清换新（11 处 `3e5e891e8e`）；rinze 像素换新（6 处 `4fae59b82a`）。当前交接包内的最终状态已包含这些替换（`battle/release`、`assets`、`dist` 三处一致）。

### 1.2 atlas 元数据

同目录的 `idol_<en>.json` / `idol_<en>_hd.json` 是 Phaser 图集描述，**尺寸必须和 PNG 一致**：

```
idol_koito.json      {"textures":[{"image":"idol_koito.png","size":{"w":120,"h":136},"frames":[{"filename":"0001.png",...}]}]}
idol_rinze_hd.json   size {"w":400,"h":500}
```

- 只要不改画布尺寸，json 不用动
- 新图尺寸不同时**不要直接覆盖**：先在外部裁/缩放到 120×136 或 400×500（或同步改 json 的 `size`/`frame`）。拉伸会变形，裁切更稳。
- 剧情立绘的 atlas 有时以无前缀名（`rinze.png` + `rinze.json`?）存在 — 看 `images/trainer` 目录里 `idol_<en>.json`、`idol_<en>_hd.json`、`<en>.png`（无 json 的副本）的实际文件清单为准。

### 1.3 结局立绘（分类 ③）
`idol_<en>_ending_hd.png` 目前大多不存在（`rinze` 就没有）。来源：原工作区 `eidolon-sc/corpus/stand/thumbnails/stand/<enza>.png`（默认装）或 `stand_costume/<enza>.png`（换装）——都没有带进交接包。`idol-endings.ts` 支持每行第三项临时换立绘（如 `["灯织", "…", "idol_hiori_casual"]`，key 不用带 `_hd`，`CharSprite.showCharacter` 会自动补）。

### 1.4 高清立绘素材源（原工作区，如仍在）
```
eidolon-sc/corpus/stand/thumbnails/stand/<enza>.png          （1214 个，平铺）
eidolon-sc/corpus/stand/thumbnails/stand_costume/<enza>.png  （820 个）
eidolon-sc/corpus/stand/source/assets/spine/idols/stand/<enza>/  （Spine 骨骼 data.atlas/data.json/data.png）
eidolon-sc/characters/avatars/<en>.jpg      224x224 头像
eidolon-sc/characters/avatars-scsp/<en>.jpg
eidolon-sc/characters/backgrounds/<en>.jpg  1200x1448 竖版大图
eidolon-sc/characters/signatures/<en>.webp  67x240
```

---

## 2. 其它图片

- `images/trainer/player_hd.png`（玩家高清立绘，400×500）：开场/战败用。`PlayerIntroPhase` 用 `globalScene.loadAtlas("player_hd", "trainer")` 懒加载（纹理没就绪会补加载）；`player-intro-phase.ts` / `player-defeat-phase.ts` 里有超时兜底。
- `images/trainer/` 下的 `idol_<en>.png`（120×136）、`idol_<en>_hd.png`（400×500）、`idol_<en>_ending_hd.png`。
- 物品图标：`images/items/…`（`revive.png` 是黄色叶子/草叶图标，不是"复活草"这个名字；物品文字在 `locales/zh-Hans/modifier-type.json` 与 `ball-ui-handler.ts` 的硬编码表）。历史上一堆 `images/items/*` atlas 修复脚本（`battle/scripts/_repack_item_atlas.py` 等）都在原工作区，没有带进来。
- 符文/背景：`images/arena/…`、`images/battle-backgrounds/…` 等沿用原版/自定义，见 `assets/images`。
- `_idols_pixel/`（284×352）仅中间产物；`battle/imagepack/`、`battle/assets/`、`battle/battle_music/` 等原工作区未被带入（`battle/assets/idols/…` 是另一套头像/立绘副本，未带入交接包）。

---

## 3. 音频

- **规格**：统一 **96 kbps MP3 / 44.1 kHz**。`battle/release/audio/bgm` 共 129 首（约 203 MB）：顶层 95 首原版 PokeRogue 曲（原 128 kbps）+ `idols/` 26 首 Shiny Colors 曲（原 256 kbps，约 242 MB → 压缩）。
- `assets/audio` 与 `battle/release/audio` 是两份（来源与发布）。`pack-release.py` 会用 assets 覆盖 release 的音频。
- 转换工具：`pokerogue-src/node_modules/ffmpeg-static/ffmpeg.exe`（79 MB；pnpm 安装后若缺需手动 `node node_modules/ffmpeg-static/install.js`，并设 `FFMPEG_BINARIES_URL=https://registry.npmmirror.com/-/binary/ffmpeg-static`）。
- 原版原始音频（未压缩）在原工作区 `battle/_audio_orig`（约 464 MB）、样本 `battle/_audio_samples`（约 57 MB）——**没带进交接包**。如需回改原始音频，回去原工作区拿；否则以 `assets/audio` 的 96 kbps 版本为准。
- BGM 覆盖逻辑：`src/data/trainers/idol-battle-bgm.ts`（按波次）+ `src/battle.ts`、`src/audio/audio-manager.ts` 的 `playBgm`；`trainer.ts` 的 3 个 BGM getter 优先查表。偶像战对话期间先 `fadeOutBgm(400)`（`new-biome-encounter-phase.ts` / `next-encounter-phase.ts`），对话结束后再放该层 BGM（`doSummon` / `encounter-phase.ts`）。
- 已知噪音：某些 `audio/bgm` 404（`victory_rogue.mp3`），`audio/battle_anims` 在"测试版"里被有意删掉以省空间；`events/halloween_rival_*` 404 属正常（节日资源被裁）。详见 05。

---

## 4. 其它素材相关（不在交接包）

原工作区 `battle` 里还有：`battle_music/`（83 MB，原曲）、`imagepack/`（5 MB）、`item_icon/`、`assets/`、`_audio_orig/`、`_audio_samples/`、`_chrome_headless/`、`_chrome_profile/` 等；以及 `battle/ShinyPoke/`、`battle/ShinyPoke-测试版/`（桌面打包产物）、`battle/_backup_*`（改动备份）。都在原工作区，接手后如需要可回去取。

`battle/scripts`（已带入）：`inventories` 相关的 `_gen_item_list.py`、`_apply_item_table.py`、`_rebuild_item_atlas.py` 等脚本也会生成/修补道具表；改道具列表前先看这些脚本与 `battle/scripts/道具对照表.xlsx`。

---

## 5. 偶像英文名 / enza 编号表（来自 `battle/scripts/idol-portraits.json`，参考）

| en | 中（`_names.json`） | enza |
|---|---|---|
| mano | 真乃 | 1930010010 |
| hiori | 灯织 | 1930020010 |
| meguru | 巡 | 1930030010 |
| kogane | 恋钟 | 1930040010 |
| mamimi | 摩美美 | 1930050010 |
| sakuya | 咲耶 | 1930060010 |
| yuika | 结华 | 1930070010 |
| kiriko | 雾子 | 1930080010 |
| kaho | 果穗 | 1930090010 |
| chiyoko | 智代子 | 1930100010 |
| juri | 树里 | 1930110010 |
| rinze | 凛世 | 1930120010 |
| natsuha | 夏叶 | 1930130010 |
| amana | 甘奈 | 1930140010 |
| tenka | 甜花 | 1930150010 |
| chiyuki | 千雪 | 1930160010 |
| asahi | 朝日 | 1930170010 |
| fuyuko | 冬优子 | 1930180010 |
| mei | 爱依 | 1930190010 |
| toru | 透 | 1930200010 |
| madoka | 圆香 | 1930210010 |
| koito | 小糸 | 1930220010 |
| hinana | 雏菜 | 1930230010 |
| nichika | 日花 | 1930240010 |
| mikoto | 美琴 | 1930250010 |
| luca | 露卡 / 路加注 | 1930260010 |
| hana | 羽那 | 1930270010 |
| haruki | 春希 | 1930280010 |
| hazuki | 叶月 | 2040910010 |

注：以上中文名取自 `_names.json`（元数据）；游戏内正式显示名以 `trainer-config.ts` 的 `setName()` 为准（例如 luca 在对话/剧情里写作「路加」）。`_names.json` 只用于生成/说明。

同名文件在每个偶像的 ①②③ 立绘类别、`battle/pokemon-trainer-pixel-sprites(1)/<en>.png`、`battle/_idols_raw/<en>.png`、`battle/_idols_pixel/idol_<en>_pixel.png` 中以英文名 `<en>` 命名；运行时文件名为 `idol_<en>*.png`。

---

## 6. 缓存/刷新速查

- 改完 PNG：同步到 3 处（交接包内）→ `os.utime(now)` → F12 Disable cache → Ctrl+Shift+R
- 改完代码/json：`pnpm build` → `pack-release.py --incremental --no-zip` → 拷 `public/data/idol-scripts.json` 到 `battle/release/data/` → 强刷（chunk 带 hash，看控制台里加载的 chunk 名是否变了）
- 改完 `battle/release/assets` 的 chunk：`dist/assets` 与 `release/assets` 差集要删（见 04 第 5 节）
- 桌面版：`resources/release` 是真实目录（`extraResources` 拷出来的），直接改文件就生效；改完 `app.asar` 里的代码（`electron/`）需要重打包
