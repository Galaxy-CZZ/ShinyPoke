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
- **挑战 100 层。** 旅途中既有单打也有双打，每层之间全队都会恢复。喜欢研究双打配合的玩家可以在设置中打开「开启高难对战」。这项功能默认关闭，目前只影响最终双打。
- **寻找 6 个结局。** 一路上的选择和同行的宝可梦都会影响剧情走向，每个结局都有专属像素 CG。再次出发时可以开启「跳过已读对话」，遇到选项仍由你亲自决定。

## 开始游戏

**Windows 64 位**　发布后，请从 [Releases](https://github.com/Galaxy-CZZ/ShinyPoke/releases) 下载游戏压缩包，完整解压后运行 `ShinyPoke.exe`。请保留同目录下的其他文件。GitHub 的「Download ZIP」下载的是源码。

| 默认键位 | 操作 |
| --- | --- |
| 方向键 | 移动光标 |
| 空格 / Z | 确认、推进对话 |
| Backspace / X | 取消、返回 |
| Esc / M | 打开菜单 |

**存档提示**　网页版进度保存在当前浏览器的本地站点数据中。继续游戏时请使用同一浏览器、地址和端口。清除站点数据可能导致进度丢失。网页版与 Windows 版的存档相互独立。

## 反馈与建议

欢迎通过 [我的哔哩哔哩主页](http://space.bilibili.com/175368700?) 私信反馈，也可以在 [GitHub Issues](https://github.com/Galaxy-CZZ/ShinyPoke/issues) 提交问题。

如果遇到异常，请尽量告诉我**游戏版本、所在层数、出问题前的操作和实际发生的情况**。有截图或短视频就更好了。涉及剧情分支或结局时，请在公开内容开头标明剧透，避免在标题里写出结局。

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
