import type { InfoToggle } from "#app/battle-scene";
import { globalScene } from "#app/global-scene";
import { settings } from "#app/global-settings-manager";
import { TextStyle } from "#enums/text-style";
import { addTextObject } from "#ui/text";
import { addWindow } from "#ui/ui-theme";
import { fixedInt } from "#utils/common";
import { addMask } from "#utils/mask-utils";
import Phaser from "phaser";

export interface PokedexInfoOverlaySettings {
  delayVisibility?: boolean; // if true, showing the overlay will only set it to active and populate the fields and the handler using this field has to manually call setVisible later.
  //location and width of the component; unaffected by scaling
  x?: number;
  y?: number;
  /** Default is always half the screen, regardless of scale */
  width?: number;
  /** Determines whether to display the small secondary box */
  hideEffectBox?: boolean;
  hideBg?: boolean;
}

const DESC_HEIGHT = 48;
const BORDER = 8;
const GLOBAL_SCALE = 6;

export class PokedexInfoOverlay extends Phaser.GameObjects.Container implements InfoToggle {
  public active = false;

  private readonly desc: Phaser.GameObjects.Text;
  private descScroll: Phaser.Tweens.Tween | null = null;

  private readonly descBg: Phaser.GameObjects.NineSlice;

  private readonly options: PokedexInfoOverlaySettings;

  private readonly textMaskRect: Phaser.GameObjects.Graphics;

  private readonly maskPointOriginX: number;
  private readonly maskPointOriginY: number;
  public width: number;

  constructor(options?: PokedexInfoOverlaySettings) {
    super(globalScene, options?.x, options?.y);
    this.setScale(1);
    this.options = options || {};

    // prepare the description box
    this.width = options?.width || PokedexInfoOverlay.getWidth(); // we always want this to be half a window wide
    this.descBg = addWindow(0, 0, this.width, DESC_HEIGHT);
    this.descBg.setOrigin(0, 0);
    this.add(this.descBg);

    // set up the description; wordWrap uses true pixels, unaffected by any scaling, while other values are affected
    this.desc = addTextObject(BORDER, BORDER - 2, "", TextStyle.BATTLE_INFO, {
      wordWrap: { width: (this.width - (BORDER - 2) * 2) * GLOBAL_SCALE },
    });

    // limit the text rendering, required for scrolling later on
    this.maskPointOriginX = options?.x || 0;
    this.maskPointOriginY = options?.y || 0;

    if (this.maskPointOriginX < 0) {
      this.maskPointOriginX += globalScene.scaledCanvas.width;
    }
    if (this.maskPointOriginY < 0) {
      this.maskPointOriginY += globalScene.scaledCanvas.height;
    }

    this.textMaskRect = globalScene.make.graphics();
    this.textMaskRect.fillStyle(0xff0000);
    this.textMaskRect.fillRect(
      this.maskPointOriginX + BORDER,
      this.maskPointOriginY + (BORDER - 2),
      this.width - BORDER * 2,
      DESC_HEIGHT - (BORDER - 2) * 2,
    );
    this.textMaskRect.setScale(6);

    this.add(this.desc);
    addMask(this.desc, this.textMaskRect);
    // Destroy this once the desc is destroyed to prevent memory leaks
    this.desc.once(Phaser.GameObjects.Events.DESTROY, () => this.textMaskRect.destroy());

    if (options?.hideBg) {
      this.descBg.setVisible(false);
    }

    // hide this component for now
    this.setVisible(false);
  }

  /** 含中日韩字符的文本按实际渲染宽度断行；纯西文原样返回交给 wordWrap */
  private wrapCjk(text: string): string {
    if (!/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/.test(text)) {
      return text;
    }
    const maxWidth = this.desc.style.wordWrapWidth ?? 0;
    if (!maxWidth) {
      return text;
    }
    const ctx = this.desc.context;
    const out: string[] = [];
    for (const para of text.split("\n")) {
      let line = "";
      for (const ch of para) {
        const test = line + ch;
        if (line.length > 0 && ctx.measureText(test).width > maxWidth) {
          out.push(line);
          line = ch;
        } else {
          line = test;
        }
      }
      out.push(line);
    }
    return out.join("\n");
  }

  // show this component with infos for the specific move
  show(text: string): boolean {
    if (!settings.display.enableMoveInfo) {
      return false;
    }

    /* 中日韩文本没有空格，Phaser 的 wordWrap 不会断行，
       会让整段挤成一行、被遮罩裁掉。这里先按实际像素宽度手动断行。 */
    this.desc.setText(this.wrapCjk(text ?? ""));

    // stop previous scrolling effects and reset y position
    if (this.descScroll) {
      this.descScroll.remove();
      this.descScroll = null;
      this.desc.y = BORDER - 2;
    }

    /*
     * 框高固定用满 DESC_HEIGHT。
     *
     * 原版按行数缩框（1 行 24 / 2 行 36 / 3 行以上 48），这套公式是按英文
     * 行高算的。中文行高更大，2 行中文需要约 32px，而 newHeight=36 时
     * 扣掉上下边距只剩 24px，第二行就被切掉了。
     *
     * 中文字数本来就不多，直接给满高度最稳；滚动仍按实际行数走。
     */
    const textLines = this.desc.text.split("\n").length;
    const lineCount = Math.max(1, textLines);
    const newHeight = DESC_HEIGHT;
    // Updating textMask here automatically re-renders; no need to re-add the mask here.
    this.textMaskRect
      .clear()
      .fillStyle(0xff0000)
      .fillRect(
        this.maskPointOriginX + BORDER,
        this.maskPointOriginY + (BORDER - 2) + (48 - newHeight),
        this.width - BORDER * 2,
        newHeight - (BORDER - 2) * 2,
      );

    this.descBg.setSize(this.descBg.width, newHeight);
    this.descBg.setY(48 - newHeight);
    this.desc.setY(BORDER - 2 + (48 - newHeight));

    if (lineCount > 3) {
      /* 实际行高 = 文本总高 / 行数，用它算需要滚多少 */
      const realLineHeight = this.desc.height / lineCount;
      const scrollLines = lineCount - 3;
      this.descScroll = globalScene.tweens.add({
        targets: this.desc,
        delay: fixedInt(2000),
        loop: -1,
        hold: fixedInt(2000),
        duration: fixedInt(scrollLines * 2000),
        y: `-=${realLineHeight * scrollLines}`,
      });
    }

    if (!this.options.delayVisibility) {
      this.setVisible(true);
    }
    this.active = true;
    return true;
  }

  clear() {
    this.setVisible(false);
    this.active = false;
  }

  toggleInfo(visible: boolean): void {
    if (visible) {
      this.setVisible(true);
    }
    globalScene.tweens.add({
      targets: this.desc,
      duration: fixedInt(125),
      ease: "Sine.easeInOut",
      alpha: visible ? 1 : 0,
    });
    if (!visible) {
      this.setVisible(false);
    }
  }

  isActive(): boolean {
    return this.active;
  }

  // width of this element
  static getWidth(): number {
    return globalScene.scaledCanvas.width / 2;
  }

  // height of this element
  static getHeight(): number {
    return DESC_HEIGHT;
  }
}
