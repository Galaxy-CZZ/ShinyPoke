import { globalScene } from "#app/global-scene";
import { MissingTextureKey } from "#utils/common";
import Phaser from "phaser";

const PARTNER_CHAR_SCALE = 0.24;
const DIM_TINT = 0x6b6b6b;
const NORMAL_TINT = 0xffffff;

/**
 * 双打偶像战里第二位训练家的高清立绘。
 *
 * 和 {@linkcode CharSprite} 是同一套交互，只是落点更靠右、
 * 并且可以和主立绘同时在场，用于「甘奈说一句 / 甜花说一句」的对话。
 */
export class PartnerCharSprite extends Phaser.GameObjects.Container {
  private sprite: Phaser.GameObjects.Sprite;

  public key: string | null = null;
  public shown: boolean;

  constructor() {
    super(globalScene, globalScene.scaledCanvas.width + 32, -42);
  }

  setup(): this {
    this.sprite = globalScene.add.sprite(0, 0, "", "").setOrigin(0.5, 1);
    this.add(this.sprite);

    this.setVisible(false);
    this.shown = false;
    return this;
  }

  showCharacter(key: string, variant = "0001.png"): Promise<void> {
    return new Promise(resolve => {
      if (!key.endsWith("_hd")) {
        key = `${key}_hd`;
      }

      if (this.shown && key === this.key) {
        return resolve();
      }

      this.sprite.setTexture(key, variant);
      this.sprite.setScale(PARTNER_CHAR_SCALE);
      this.sprite.setAlpha(1);
      this.sprite.clearTint();
      this.sprite.setBlendMode(Phaser.BlendModes.NORMAL);

      globalScene.fieldUI.bringToTop(this);

      /* 双打时主立绘在 210，副立绘在 272，两者错开不重叠 */
      globalScene.tweens.add({
        targets: this,
        x: globalScene.scaledCanvas.width - 48,
        duration: 750,
        ease: "Cubic.easeOut",
        onComplete: () => resolve(),
      });

      this.setVisible(globalScene.textures.get(key).key !== MissingTextureKey);
      this.shown = true;
      this.key = key;
    });
  }

  hide(): Promise<void> {
    return new Promise(resolve => {
      if (!this.shown) {
        return resolve();
      }
      globalScene.tweens.add({
        targets: this,
        x: globalScene.scaledCanvas.width + 32,
        duration: 500,
        ease: "Cubic.easeIn",
        onComplete: () => {
          this.setVisible(false);
          this.shown = false;
          this.key = null;
          resolve();
        },
      });
      this.shown = false;
    });
  }

  setLit(active: boolean): void {
    if (!this.shown) {
      return;
    }
    this.sprite.setTint(active ? NORMAL_TINT : DIM_TINT);
  }
}
