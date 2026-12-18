import { globalScene } from "#app/global-scene";
import { MissingTextureKey } from "#utils/common";
import Phaser from "phaser";

/** 偶像对话立绘缩放（400x500 -> 96x120，约占画布 2/3 高） */
const IDOL_CHAR_SCALE = 0.24;

export class CharSprite extends Phaser.GameObjects.Container {
  private sprite: Phaser.GameObjects.Sprite;
  private transitionSprite: Phaser.GameObjects.Sprite;

  public key: string;
  public variant: string;
  public shown: boolean;

  constructor() {
    super(globalScene, globalScene.scaledCanvas.width + 32, -42);
  }

  setup(): this {
    this.sprite = globalScene.add //
      .sprite(0, 0, "", "")
      .setOrigin(0.5, 1);
    this.transitionSprite = globalScene.add //
      .sprite(0, 0, "", "")
      .setOrigin(0.5, 1)
      .setVisible(false);
    this.add([this.sprite, this.transitionSprite]);

    this.setVisible(false);
    this.shown = false;
    return this;
  }

  showCharacter(key: string, variant: string): Promise<void> {
    return new Promise(resolve => {
      if (!key.startsWith("c_") && !key.startsWith("idol_")) {
        key = `c_${key}`;
      }
      /* 偶像的对话立绘是单独的 _hd 资源（400x500 带底部渐隐） */
      if (key.startsWith("idol_") && !key.endsWith("_hd")) {
        key = key + "_hd";
      }
      // 结局 4 也会保留第 99 层的战斗对象，结局仍用自己的立绘。
      if (
        key === "idol_hiori_hd"
        && globalScene.currentBattle?.waveIndex === 99
        && globalScene.phaseManager.getCurrentPhase()?.phaseName !== "IdolEndingPhase"
        && globalScene.textures.exists("idol_hiori_99_hd")
      ) {
        key = "idol_hiori_99_hd";
      }
      if (this.shown) {
        if (key === this.key && variant === this.variant) {
          return resolve();
        }
        if (key !== this.key) {
          return this.hide().then(() => this.showCharacter(key, variant));
        }
        this.setVariant(variant).then(() => resolve());
        return;
      }

      this.sprite.setTexture(key, variant);
      /* 偶像半身立绘原始 400x500；缩到 0.24 后约 96x120 */
      this.sprite.setScale(key.startsWith("idol_") ? IDOL_CHAR_SCALE : 1);
      /* 显式复位 alpha / 混合模式，避免上一张图残留的半透明状态带过来 */
      this.sprite.setAlpha(1);
      this.sprite.clearTint();
      this.sprite.setBlendMode(Phaser.BlendModes.NORMAL);

      globalScene.fieldUI.bringToTop(this);

      globalScene.tweens.add({
        targets: this,
        x: globalScene.scaledCanvas.width - 80,
        duration: 750,
        ease: "Cubic.easeOut",
        onComplete: () => {
          resolve();
        },
      });

      this.setVisible(globalScene.textures.get(key).key !== MissingTextureKey);
      this.shown = true;

      this.key = key;
      this.variant = variant;
    });
  }

  setVariant(variant: string): Promise<void> {
    return new Promise(resolve => {
      globalScene.fieldUI.bringToTop(this);

      this.transitionSprite.setTexture(this.key, variant);
      this.transitionSprite.setAlpha(0);
      this.transitionSprite.setVisible(true);
      globalScene.tweens.add({
        targets: this.transitionSprite,
        alpha: 1,
        duration: 250,
        ease: "Sine.easeIn",
        onComplete: () => {
          this.sprite.setTexture(this.key, variant);
          this.transitionSprite.setVisible(false);
          resolve();
        },
      });
      this.variant = variant;
    });
  }

  /** 轮到谁说话就点亮谁，另一方压暗 */
  setLit(active: boolean): void {
    if (!this.shown) {
      return;
    }
    this.sprite.setTint(active ? 0xffffff : 0x6b6b6b);
  }

  hide(): Promise<void> {
    return new Promise(resolve => {
      if (!this.shown) {
        return resolve();
      }

      globalScene.tweens.add({
        targets: this,
        x: globalScene.scaledCanvas.width + 32,
        duration: 750,
        ease: "Cubic.easeIn",
        onComplete: () => {
          if (!this.shown) {
            this.setVisible(false);
          }
          resolve();
        },
      });

      this.shown = false;
    });
  }
}
