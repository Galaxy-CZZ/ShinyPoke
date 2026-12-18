import { globalScene } from "#app/global-scene";
import { TextStyle } from "#enums/text-style";
import { UiMode } from "#enums/ui-mode";
import type { ConfirmModeConfig, OptionSelectModeConfig } from "#types/ui-types";
import { OptionSelectUiHandler } from "#ui/option-select-ui-handler";
import { addTextObject } from "#ui/text";
import i18next from "i18next";
import type Phaser from "phaser";

/** Handler that displays a simple Yes/No menu. */
export class ConfirmUiHandler extends OptionSelectUiHandler {
  /** 选项上方的说明文字，只在 config.prompt 有值时创建 */
  private promptText: Phaser.GameObjects.Text | null = null;

  constructor() {
    super(UiMode.CONFIRM);
  }

  public override show(args: any[]): boolean {
    const config: ConfirmModeConfig | undefined = args[0];

    if (!config?.yesHandler || !config.noHandler) {
      console.warn("Missing `ConfirmModeConfig` argument for `UiMode.CONFIRM`");
      return false;
    }

    const fullConfig: OptionSelectModeConfig = {
      ...config,
      yOffset: config.yOffset ?? 48,
      options: [
        {
          label: i18next.t("menu:yes"),
          handler: () => {
            config.yesHandler();
            return true;
          },
        },
        {
          label: i18next.t("menu:no"),
          handler: () => {
            config.noHandler();
            return true;
          },
        },
      ],
    };

    const ok = super.show([fullConfig]);

    /* 有 prompt 就在屏幕中上部画一行说明。
       原版确认框只有两个按钮，玩家不知道在确认什么。 */
    if (ok && config.prompt) {
      this.promptText?.destroy();
      const canvasWidth = globalScene.scaledCanvas.width;
      /* 浅粉字 + 深紫描边：既贴合主题色，又能在深色背景上读清楚。
         纯白太素，纯粉（#ff69af）在深背景上对比度只有 5:1 左右，偏糊。 */
      this.promptText = addTextObject(canvasWidth / 2, -150, config.prompt, TextStyle.WINDOW, {
        align: "center",
        wordWrap: { width: (canvasWidth - 48) * 6 },
        color: "#ffd6e8",
        stroke: "#3a1a2a",
        strokeThickness: 10,
      })
        .setOrigin(0.5, 0.5)
        .setName("confirm-prompt");
      globalScene.ui.add(this.promptText);
    }

    return ok;
  }

  public override clear(): void {
    this.promptText?.destroy();
    this.promptText = null;
    super.clear();
  }
}
