import { globalScene } from "#app/global-scene";
import { Phase } from "#app/phase";
import { UiMode } from "#enums/ui-mode";
import { PLAYER_DEFEAT_SCRIPT } from "#trainers/player-defeat-script";
import Phaser from "phaser";

/** 立绘加载的最长等待时间，超时就只出文字 */
const SPRITE_LOAD_TIMEOUT = 3000;

/**
 * 战败剧情：队伍全灭后、回主菜单之前播一段。
 *
 * 和 `PlayerIntroPhase` 用同一套表现 —— 玩家高清立绘 + 底部对话框 +
 * 说话人高亮，背景换成结局 CG。
 *
 * 台词走 `src/data/trainers/player-defeat-script.ts`。
 *
 * 改动这里必须守住三条，否则会黑屏或残影：
 *   1. 开头必须 `ui.fadeIn()` —— GameOverPhase 用 `fadeOut` 把画面淡黑并把
 *      `overlayActive` 置为 true，不收回来的话既黑屏又吞掉所有按键。
 *   2. 任何异步加载都要有超时兜底，卡住就降级，绝不能挡住 `end()`。
 *   3. 结束时要隐藏说话人名字框，否则回主菜单后画面上还留着那个框。
 */
export class PlayerDefeatPhase extends Phase {
  public readonly phaseName = "PlayerDefeatPhase";

  start() {
    super.start();
    void this.playDefeat().finally(() => this.end());
  }

  /**
   * 确保玩家高清立绘可用。
   *
   * 平时由开场剧情加载，但用 `?wave=` 跳层测试时会跳过开场，
   * 这里补一次。加载失败或超时都返回 false，调用方降级成纯文字。
   */
  private ensurePlayerSprite(): Promise<boolean> {
    if (globalScene.textures.exists("player_hd")) {
      return Promise.resolve(true);
    }
    return new Promise<boolean>(resolve => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        resolve(ok);
      };
      const timer = setTimeout(() => finish(globalScene.textures.exists("player_hd")), SPRITE_LOAD_TIMEOUT);
      try {
        globalScene.loadAtlas("player_hd", "trainer");
        globalScene.load.once(Phaser.Loader.Events.COMPLETE, () =>
          finish(globalScene.textures.exists("player_hd")),
        );
        if (!globalScene.load.isLoading()) {
          globalScene.load.start();
        }
      } catch {
        finish(false);
      }
    });
  }

  private async playDefeat(): Promise<void> {
    console.error("[Defeat] playDefeat 开始，台词数 =", PLAYER_DEFEAT_SCRIPT.length);
    if (PLAYER_DEFEAT_SCRIPT.length === 0) {
      console.error("[Defeat] 没有台词，直接跳过");
      return;
    }

    const messageHandler = globalScene.ui.getMessageHandler();
    /* 战败背景用纯黑，不再铺结局 CG —— CG 是通关时用的，战败混用会让人分不清。 */
    let backdrop: Phaser.GameObjects.Rectangle | null = null;

    try {
      /* 最关键的一步：GameOverPhase 用 ui.fadeOut 把画面淡到全黑，
         它自己从不 fadeIn —— 正常战败流程里是 PostGameOverPhase 直接 reset 重建。
         我们插在中间，不把黑幕收掉就一直是黑屏。
         而且 fadeOut 会把 ui.overlayActive 置为 true，ui.processInput 第一行就
         `if (this.overlayActive) return false`，所有按键（z/x/esc）全被吞掉。
         这一句同时解决黑屏和按键无反应。 */
      await globalScene.ui.fadeIn(600);

      /* 战败时 ui.mode 可能还停在 COMMAND 之类的地方，切到 MESSAGE 让按键走对话逻辑。
         setMode 是异步的，必须 await，否则对话框起来时按键还归旧的 handler 管。 */
      globalScene.ui.resetModeChain();
      await globalScene.ui.setMode(UiMode.MESSAGE);
      globalScene.disableMenu = true;

      /* 把战斗场地藏起来。GameOverPhase 只隐藏了场上的宝可梦，
         背景图（arenaBg / arenaBgTransition）还立在那儿。 */
      globalScene.arenaBg?.setVisible(false);
      globalScene.arenaBgTransition?.setVisible(false);

      /* 结局 CG 铺背景。照 EndCardPhase 的做法：原图是 2 倍尺寸所以缩放 0.5。
         必须 bringToTop —— 放 field 容器后又 sendToBack 的话会被场地背景盖住。 */
      /* 纯黑背景铺满，盖掉残留的战斗场地。
         scaledCanvas 是 320x180，放大一倍画足够覆盖。
         必须 bringToTop，否则会被场地背景盖住。 */
      backdrop = globalScene.add
        .rectangle(0, 0, globalScene.scaledCanvas.width * 2, globalScene.scaledCanvas.height * 2, 0x000000)
        .setOrigin(0)
        .setAlpha(0);
      globalScene.field.add(backdrop);
      globalScene.field.bringToTop(backdrop);
      await new Promise<void>(resolve => {
        globalScene.tweens.add({
          targets: backdrop,
          alpha: 1,
          duration: 500,
          ease: "Sine.easeOut",
          onComplete: () => resolve(),
        });
      });

      /* 压暗背景，让立绘和文字更清楚 */
      await globalScene.showFieldOverlay(300);

      const hasSprite = await this.ensurePlayerSprite();
      console.error("[Defeat] 立绘可用 =", hasSprite);
      if (hasSprite) {
        await globalScene.playerCharSprite.showCharacter("player");
      }

      for (const [speaker, text] of PLAYER_DEFEAT_SCRIPT) {
        const isPlayer = speaker === "我";
        /* 说话人高亮，其他人或旁白压暗 */
        if (hasSprite) {
          globalScene.playerCharSprite.setLit(isPlayer);
        }

        const displayName = isPlayer ? "我" : "";
        console.error("[Defeat] 显示台词:", text.slice(0, 16));
        await new Promise<void>(resolve => {
          globalScene.ui.showDialogue(text, displayName, null, () => {
            console.error("[Defeat] 台词已推进");
            resolve();
          });
        });
      }

      if (hasSprite) {
        await globalScene.playerCharSprite.hide();
      }
      await globalScene.hideFieldOverlay(250);

      if (backdrop) {
        const dying = backdrop;
        await new Promise<void>(resolve => {
          globalScene.tweens.add({
            targets: dying,
            alpha: 0,
            duration: 400,
            ease: "Sine.easeIn",
            onComplete: () => {
              dying.destroy();
              backdrop = null;
              resolve();
            },
          });
        });
      }
    } finally {
      /* 收尾必须做干净，否则会带着残影回到主菜单 */
      if (backdrop) {
        backdrop.destroy();
      }
      messageHandler.hideNameText();
      globalScene.ui.clearText();
      globalScene.arenaBg?.setVisible(true);
      globalScene.arenaBgTransition?.setVisible(true);
      globalScene.disableMenu = false;
      console.error("[Defeat] 收尾完成，即将 end()");
    }
  }
}
