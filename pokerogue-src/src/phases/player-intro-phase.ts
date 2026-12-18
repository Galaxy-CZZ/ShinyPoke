import { globalScene } from "#app/global-scene";
import { Phase } from "#app/phase";
import { UiMode } from "#enums/ui-mode";
import Phaser from "phaser";
import { PLAYER_INTRO_SCRIPT } from "#trainers/player-intro-script";

/**
 * 开局剧情：选完初始宝可梦、进入第一层之前播放。
 *
 * 只出玩家立绘，对话框逻辑与偶像战前后一致：
 * 压暗场地 → 立绘淡入 → 逐句对话 → 立绘淡出 → 恢复场地。
 *
 * 台词在 `src/data/trainers/player-intro-script.ts`，
 * 由 `battle/scripts/轮次00.txt` 生成。
 */
export class PlayerIntroPhase extends Phase {
  public readonly phaseName = "PlayerIntroPhase";

  start() {
    super.start();
    void this.playIntro().finally(() => this.end());
  }

  /** 确保 player_hd 纹理已就绪；没加载过就补一次并等它完成 */
  private ensurePlayerSpriteLoaded(): Promise<void> {
    if (globalScene.textures.exists("player_hd")) {
      return Promise.resolve();
    }
    return new Promise<void>(resolve => {
      globalScene.loadAtlas("player_hd", "trainer");
      globalScene.load.once(Phaser.Loader.Events.COMPLETE, () => resolve());
      globalScene.load.start();
    });
  }

  private async playIntro(): Promise<void> {
    /* 玩家高清立绘平时只在偶像战里按需加载，开场这里要自己补一次 */
    await this.ensurePlayerSpriteLoaded();

    /* 切到消息模式，并按顺序处理三件事：
       1. resetModeChain —— 从「加载游戏」退回来再开新局时，栈里可能残留 SAVE_SLOT
       2. await setMode —— STARTER_SELECT 在 transitionModes 里，会走 fadeOut(250) 异步切换，
          不 await 的话对话框已经开始打字，按键却还归 StarterSelectUiHandler 管，z 会变成「确认开局」
       3. disableMenu —— 剧情期间不让 esc 呼出暂停菜单 */
    /* 兜底：如果进到这里时黑幕还没收掉（overlayActive 为 true），
       所有按键都会被 ui.processInput 挡掉。fadeIn 在已经收掉时会立即 resolve。 */
    await globalScene.ui.fadeIn(300);

    globalScene.ui.resetModeChain();
    await globalScene.ui.setMode(UiMode.MESSAGE);
    globalScene.disableMenu = true;

    await globalScene.showFieldOverlay(500);

    /* 立绘纹理可能加载失败（headless 测试环境），失败就只出文字，不阻断剧情 */
    const hasSprite = globalScene.textures.exists("player_hd");
    if (hasSprite) {
      await globalScene.playerCharSprite.showCharacter("player");
    }

    for (const [speaker, text] of PLAYER_INTRO_SCRIPT) {
      const isPlayer = speaker === "我";
      /* 旁白时压暗立绘，只留文字框 */
      globalScene.playerCharSprite.setLit(isPlayer);

      const displayName = isPlayer ? "我" : "";
      await new Promise<void>(resolve => {
        globalScene.ui.showDialogue(text, displayName, null, () => resolve());
      });
    }

    if (hasSprite) {
      await globalScene.playerCharSprite.hide();
    }
    await globalScene.hideFieldOverlay(250);
    globalScene.disableMenu = false;
  }
}
