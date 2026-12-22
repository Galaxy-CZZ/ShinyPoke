<p align="center">
  <img src="pokerogue-src/assets/images/logo.png" width="430" alt="ShinyPoke">
</p>

<p align="center">
  <strong>《偶像大师 闪耀色彩》×《宝可梦》中文同人游戏</strong><br>
  <a href="#怎么玩">玩法</a> · <a href="https://github.com/Galaxy-CZZ/ShinyPoke/releases">版本下载</a> · <a href="http://space.bilibili.com/175368700?">在 B 站反馈</a> · <a href="#从源码运行">从源码运行</a>
</p>

## 制作人先生，昨晚没有睡好吗？

你明明只是在事务所的沙发上打了个盹。

再睁开眼，自己正从半空中往下掉。好不容易从草地上爬起来，手里还攥着一颗精灵球。迎面走来的真乃倒是一眼就认出了你。可她这一身打扮是怎么回事？

<p align="center">
  <img src="pokerogue-src/assets/images/trainer/idol_hiori.png" alt="风野灯织">
  <img src="pokerogue-src/assets/images/trainer/idol_mano.png" alt="樱木真乃">
  <img src="pokerogue-src/assets/images/trainer/idol_meguru.png" alt="八宫巡">
</p>

**ShinyPoke** 是一款基于 [PokéRogue](https://github.com/pagefaultgames/pokerogue) 开发的剧情向 Roguelike 游戏。你将扮演制作人，在 283 大陆上与熟悉的偶像们重逢。这一次，她们也会带着自己的宝可梦向你发起挑战。

## 怎么玩

- **从一只宝可梦出发。** 在三个随机候选中选一位搭档。战胜偶像后，通常可以邀请她队里的一只宝可梦加入。队伍满员时，你可以替换成员，也可以放弃招募。
- **挑战 100 层。** 旅途中既有单打也有双打，每层之间全队都会恢复。想打得更刺激一点的话，可以在设置里打开「开启高难对战」（默认关闭，开启后会影响 82–100 层的偶像双打配合）。
- **寻找 6 个结局。** 一路上的选择和同行的宝可梦都会影响剧情走向，每个结局都有专属像素 CG。多周目重开时可以开启「跳过已读对话」，不过遇到关键选项还是得你自己选。

## 开始游戏

**Windows 64 位（推荐日常游玩）**　去 [Releases](https://github.com/Galaxy-CZZ/ShinyPoke/releases) 下 `ShinyPoke-Windows-x64.zip`，完整解压后双击 `ShinyPoke.exe` 就能玩。记得别单独把 exe 拖出来，要保留同目录的其他文件。点右上角绿色的「Download ZIP」下到的只是源码。

**本地网页版（Windows / macOS，方便使用测试模式）**　同一 Release 下也提供 `ShinyPoke-Web.zip`，解压后按系统双击对应脚本（需要电脑已装 Python 3）：Windows 用 `启动网页版(Windows).bat` / `启动网页版-测试模式(Windows).bat`；macOS 用 `启动网页版(Mac).command` / `启动网页版-测试模式(Mac).command`（首次运行若提示无权限，按包内 `测试模式说明.txt` 执行一次 `chmod +x` 即可）。会自动在浏览器打开 `http://127.0.0.1:8000/`。

| 默认键位 | 操作 |
| --- | --- |
| 方向键 | 移动光标 |
| 空格 / Z | 确认、推进对话 |
| Backspace / X | 取消、返回 |
| Esc / M | 打开菜单 |

**存档提示**　网页版进度存在当前浏览器的本地数据里，下次继续请用同一个浏览器、地址和端口打开，清缓存可能会丢档。Windows EXE 版会额外把存档落盘到 `userData/saves/saves.json`（并留一份 `.bak` 备份）。**两者的存档相互独立、不互通。**

<details>
<summary>测试模式说明（网页版 URL 参数，含轻微剧透）</summary>

本地网页版打开后，可以在地址栏后面加上以下参数（多个参数用 `&` 连接）：

- `?test=1`：开启测试模式（默认自动开启一击必杀，且敌人等级不会被玩家等级拉高）
- `?wave=层数`：从指定层数开局，例如 `http://127.0.0.1:8000/?test=1&wave=100`
- `?oneshot=0` / `?oneshot=1`：单独关闭或开启「玩家打敌人一击必杀」（敌人打玩家仍为正常伤害，满血「结实」仍会触发）
- `?techI=correct` 或 `wrong`：预设第 25 层灯织的关键选项
- `?jun=correct` 或 `wrong`：预设第 75 层巡的关键选项
- `?trinity=1`：开局额外塞一只豆豆鸽进队伍

示例：直接去 100 层验证某条分支，可以访问：
`http://127.0.0.1:8000/?test=1&wave=100&techI=correct&jun=correct`

</details>

## 反馈与建议

游戏还在不断打磨中，遇到 bug 或有想法都欢迎来 [我的 B 站主页（milimil米莉米）](http://space.bilibili.com/175368700?) 私信我，或者直接提 [GitHub Issues](https://github.com/Galaxy-CZZ/ShinyPoke/issues)。

报 bug 时如果能顺手带一下**版本、层数、出问题前点了什么、以及截图/录屏**，我排查起来会快很多。另外如果在公开地方聊剧情分支或结局，麻烦开头标注下剧透，别把结局直接写在标题里。

## 从源码运行

需要 Node.js 24.9.0 或更高版本，以及 pnpm 10.34.5。仓库已包含游戏素材和本地化文件，首次克隆可能需要一些时间。

```sh
git clone https://github.com/Galaxy-CZZ/ShinyPoke.git
cd ShinyPoke/pokerogue-src
pnpm install --frozen-lockfile
pnpm start:dev
```

在浏览器打开终端显示的本地地址，默认是 [http://localhost:8000/](http://localhost:8000/)。在 `pokerogue-src` 目录下运行 `pnpm exec vitest run test/tests/idol` 可执行偶像相关测试。

<details>
<summary>修改剧情（含剧透）</summary>

剧情原稿位于 [battle/scripts](battle/scripts)。修改 TXT 后，需要在 Windows 下回到仓库根目录，使用 Python 3 运行以下命令，重新生成游戏读取的剧情数据。

```powershell
python battle/_gen_story_all.py
```

</details>

## 致谢与许可

感谢 [PokéRogue 开发者和贡献者](pokerogue-src/CREDITS.md) 提供游戏基础，也感谢提供美术、音乐素材的各公司。特别感谢ChatGPT和Gemini。

本项目为非官方同人作品，与《偶像大师 闪耀色彩》《宝可梦》的官方团队及 PokéRogue 开发团队无隶属关系。相关角色、商标和素材的权利归各自权利人所有。

使用或再分发项目前，请分别查阅 [游戏源码许可（AGPL-3.0）](pokerogue-src/LICENSE)、[素材来源与许可说明](pokerogue-src/assets/README.md) 和 [本地化许可](pokerogue-src/locales/LICENSE)。源码许可不代表所有第三方素材均可自由使用。
