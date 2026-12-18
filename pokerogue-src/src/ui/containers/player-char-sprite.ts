import { globalScene } from "#app/global-scene";
import { MissingTextureKey } from "#utils/common";
import Phaser from "phaser";

/** 玩家立绘缩放：原图 1265x1244，缩到 0.0724 后高度约 90（比偶像立绘小一圈） */
const PLAYER_CHAR_SCALE = 0.0724;

/** 没轮到说话时的亮度（RPG 里常见的压暗处理） */
const DIM_TINT = 0x6b6b6b;
const NORMAL_TINT = 0xffffff;

/**
 * 玩家侧的高清立绘。
 *
 * 和偶像用的 {@linkcode CharSprite} 是同一套交互：滑入 / 滑出 / 切换，
 * 只是位置在画面左侧、并且能和偶像立绘同时在场，用于「你一句我一句」的对话。
 */
export class PlayerCharSprite extends Phaser.GameObjects.Container {
  private sprite: Phaser.GameObjects.Sprite;

  public key: string | null = null;
  public shown: boolean;

  constructor() {
    super(globalScene, -160, -42);
  }

  setup(): this {
    this.sprite = globalScene.add.sprite(0, 0, "", "").setOrigin(0.5, 1);
    this.add(this.sprite);

    this.setVisible(false);
    this.shown = false;
    return this;
  }

  showCharacter(key: string): Promise<void> {
    return new Promise(resolve => {
      if (!key.endsWith("_hd")) {
        key = `${key}_hd`;
      }

      if (this.shown && key === this.key) {
        return resolve();
      }

      this.sprite.setTexture(key, "0001.png");
      this.sprite.setScale(PLAYER_CHAR_SCALE);
      this.sprite.setAlpha(1);
      this.sprite.clearTint();
      this.sprite.setBlendMode(Phaser.BlendModes.NORMAL);

      globalScene.fieldUI.bringToTop(this);

      globalScene.tweens.add({
        targets: this,
        x: 80,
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
        x: -160,
        duration: 500,
        ease: "Cubic.easeIn",
        onComplete: () => {
          this.setVisible(false);
          this.shown = false;
          this.key = null;
          resolve();
        },
      });
    });
  }

  /** 轮到谁说话就点亮谁，另一方压暗 */
  setLit(active: boolean): void {
    if (!this.shown) {
      return;
    }
    this.sprite.setTint(active ? NORMAL_TINT : DIM_TINT);
  }
}
