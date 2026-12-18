import { globalScene } from "#app/global-scene";
import { settings } from "#app/global-settings-manager";
import { Phase } from "#app/phase";
import { IDOL_ENDINGS } from "#data/idol-endings";
import type { IdolEnding } from "#system/idol-run-flags";
import { UiMode } from "#enums/ui-mode";

export class EndCardPhase extends Phase {
  public readonly phaseName = "EndCardPhase";
  public endCard: Phaser.GameObjects.Image;
  private readonly ending: IdolEnding;

  constructor(ending: IdolEnding) {
    super();
    this.ending = ending;
  }

  start(): void {
    super.start();
    globalScene.hideEndingBattleInfo();

    /* 先把文字框和名字框收掉（不清文本，避免「闪一下」），
       等 CG 淡入之后再把文本清空。 */
    globalScene.ui.getMessageHandler().bg.setVisible(false);
    globalScene.ui.getMessageHandler().nameBoxContainer?.setVisible(false);

    const customKey = `end_${this.ending}`;
    const imageKey = globalScene.textures.exists(customKey)
      ? customKey
      : `end_${settings.isPlayerFemale ? "f" : "m"}`;
    this.endCard = globalScene.add.image(0, 0, imageKey);
    this.endCard.setOrigin(0);
    this.endCard.setScale(0.5);
    globalScene.field.add(this.endCard);

    globalScene.ui.fadeIn(1000).then(async () => {
      const ui = globalScene.ui;
      ui.clearText();
      ui.resetModeChain();
      await ui.setMode(UiMode.MESSAGE);
      const handler = ui.getMessageHandler();
      handler.hideNameText();
      handler.bg.setVisible(true);

      // 使用剧情阶段已经判定的路线，即使本局没有新解锁也等待一次确认。
      const ending = IDOL_ENDINGS[this.ending];
      ui.showDialogue(`结局${ending.number}：${ending.title}`, undefined, null, () => {
        ui.clearText();
        handler.bg.setVisible(false);
        this.end();
      });
    });
  }
}
