import { audioManager } from "#app/global-audio-manager";
import { globalScene } from "#app/global-scene";
import { settings } from "#app/global-settings-manager";
import { TextStyle } from "#enums/text-style";
import { TrainerType } from "#enums/trainer-type";
import { trainerConfigs } from "#trainers/trainer-config";
import { AwaitableUiHandler } from "#ui/awaitable-ui-handler";
import { addTextObject } from "#ui/text";
import { hasSpecialWrapSpace, wrapTextAtSpaces } from "#ui/utils/text-wrap";
import { getFrameMs } from "#utils/common";
import i18next from "i18next";
import type BBCodeText from "phaser4-rex-plugins/plugins/bbcodetext";

/** 含中日韩字符的文本需要按字符断行 */
const CJK_PATTERN = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/;

const ENDING_SPEAKERS: Readonly<Partial<Record<string, TrainerType>>> = {
  真乃: TrainerType.IDOL_MANO,
  灯织: TrainerType.IDOL_HIORI,
  叶月: TrainerType.IDOL_HAZUKI,
  甜花: TrainerType.IDOL_TENKA,
  夏叶: TrainerType.IDOL_NATSUHA,
};

export abstract class MessageUiHandler extends AwaitableUiHandler {
  protected textTimer: Phaser.Time.TimerEvent | null;
  protected textCallbackTimer: Phaser.Time.TimerEvent | null;
  public pendingPrompt = false;

  public message: Phaser.GameObjects.Text;
  public prompt: Phaser.GameObjects.Sprite;
  /**
   * The container for the name box
   * @remarks This will be undefined unless `this.initNameBox()` was called
   */
  public nameBoxContainer?: Phaser.GameObjects.Container;
  private nameBox: Phaser.GameObjects.NineSlice;
  private nameIcon: Phaser.GameObjects.Sprite;
  private nameText: Phaser.GameObjects.Text;

  public readonly wordWrapWidth: number = 1780;

  /**
   * Add the name box shown by {@linkcode showDialogue} to the given message container.
   * @param container - The container holding the message text
   * @param x - The x position of the name box
   * @param y - The y position of the name box
   * @remarks
   * If this method is not called, the name box will not be displayed.
   */
  public initNameBox(container: Phaser.GameObjects.Container, x = 0, y = -16): void {
    this.nameBoxContainer = globalScene.add.container(x, y);
    this.nameBoxContainer.setVisible(false);

    this.nameBox = globalScene.add.nineslice(0, 0, "namebox", settings.display.uiWindowStyle, 72, 16, 8, 8, 5, 5);
    this.nameBox.setOrigin(0, 0);

    this.nameIcon = globalScene.add.sprite(8, 0, "items", "");
    this.nameIcon.setOrigin(0, 0);
    this.nameIcon.setVisible(false);

    /* y 从 0 挪到 1：14px 的字在 16px 的框里居中 */
    /* 名字是纯文本，不需要 BBCode 的富文本能力。
       BBCodeText 的 setStroke 只改 defaultStyle，字符渲染时没有显式
       stroke 属性就把 strokeThickness 归零，描边怎么设都看不出来。
       换成普通 Text 之后 stroke 直接写在样式里就能生效。 */
    this.nameText = addTextObject(8, 1, "Rival", TextStyle.MESSAGE, { maxLines: 1 });
    if (i18next.language.startsWith("zh-Hans")) {
      const family = '"Ark Pixel", "Ark Han", "Microsoft YaHei", sans-serif';
      for (const label of [this.message, this.nameText]) {
        label.setFontFamily(family).setFontSize(72);
      }
    }

    this.nameBoxContainer.add(this.nameBox);
    this.nameBoxContainer.add(this.nameIcon);
    this.nameBoxContainer.add(this.nameText);
    container.add(this.nameBoxContainer);
  }

  /**
   * Add the sprite to be displayed at the end of messages with prompts
   * @param container the container to add the sprite to
   */
  public initPromptSprite(container: Phaser.GameObjects.Container) {
    if (!this.prompt) {
      const promptSprite = globalScene.add.sprite(0, 0, "prompt");
      promptSprite.setVisible(false);
      promptSprite.setOrigin(0, 0);
      this.prompt = promptSprite;
    }

    if (container) {
      container.add(this.prompt);
    }
  }

  showText(
    text: string,
    delay?: number | null,
    callback?: (() => void) | null,
    callbackDelay?: number | null,
    prompt?: boolean | null,
    promptDelay?: number | null,
  ) {
    this.hideNameText();
    /* 每次显示文字先回到默认白色，避免上一句的应援色残留 */
    this.resetTextColor();
    this.showTextInternal(text, delay, callback, callbackDelay, prompt, promptDelay);
  }

  /** 正文与名字恢复默认白色 */
  private resetTextColor(): void {
    const body = (this as any).message as Phaser.GameObjects.Text | undefined;
    body?.setColor?.("#ffffff");
    this.nameText?.setColor?.("#ffffff");
  }

  showDialogue(
    text: string,
    name?: string,
    delay?: number | null,
    callback?: (() => void) | null,
    callbackDelay?: number | null,
    prompt?: boolean | null,
    promptDelay?: number | null,
  ) {
    this.showText(text, delay, callback, callbackDelay, prompt, promptDelay);
    if (name) {
      this.showNameText(name);
    }
    /* 本项目：只有偶像本人的发言用应援色，其余一律白色。
       旁白（name 为空）也要走这一步 —— 描边方案下原来的投影会让
       像素字的边缘发糊，不论有没有说话人都得清掉。 */
    this.applyDialogueColor(name ?? "");
  }

  /**
   * 按实际渲染宽度给中日韩文本断行。
   * @param text - 原文，已有的 \n 会被保留为强制换行
   * @param maxWidth - 单行允许的最大像素宽度
   */
  private wrapCjkParagraphs(text: string, maxWidth: number): string {
    const out: string[] = [];
    for (const para of text.split("\n")) {
      let line = "";
      for (const ch of para) {
        const test = line + ch;
        if (line.length > 0 && this.message.context.measureText(test).width > maxWidth) {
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

  /**
   * 相对亮度（WCAG 公式）。
   * 用来判断文字该配深色还是浅色描边。
   */
  private static relativeLuminance(hex: string): number {
    const h = hex.replace("#", "");
    if (h.length !== 6) {
      return 1;
    }
    const [r, g, b] = [0, 2, 4].map(i => {
      const c = Number.parseInt(h.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  /**
   * 只有「说话人就是当前对手偶像（或双打搭档）」时才套应援色。
   *
   * 描边和去投影已经在 `getTextStyleOptions` 的 TextStyle.MESSAGE 里定好，
   * 这里只按应援色的亮度换描边色：
   * 暗色（路加 #24130d 对比度 1.03:1）用白边，亮色用默认黑边。
   */
  private applyDialogueColor(speaker: string): void {
    const body = (this as any).message as Phaser.GameObjects.Text | undefined;
    try {
      const trainer: any = (globalScene as any)?.currentBattle?.trainer;
      const color = this.matchSpeaker(trainer, speaker);

      /* 旁白和玩家发言：纯白、无描边。
         黑底上任何深色描边都会被底色吃掉，加粗也一样;
         亮色描边又会和白色字糊在一起，所以干脆不加。 */
      if (!color) {
        body?.setColor?.("#ffffff");
        body?.setStroke?.("#ffffff", 0);
        this.nameText?.setColor?.("#ffffff");
        this.nameText?.setStroke?.("#ffffff", 0);
        return;
      }

      /* 偶像发言：应援色 + 白边，不分深浅统一 2px */
      body?.setColor?.(color);
      body?.setStroke?.("#ffffff", 2);

      this.nameText?.setColor?.(color);
      this.nameText?.setStroke?.("#ffffff", 2);
    } catch {
      /* 颜色处理失败不影响对话 */
    }
  }

  /** 找出说话者对应的应援色；双打时也会比一次搭档的配置 */
  private matchSpeaker(trainer: any, speaker: string): string | null {
    // 结局的说话人可能已经不是最后一战的对手。
    if (globalScene.phaseManager?.getCurrentPhase()?.phaseName === "IdolEndingPhase") {
      const id = ENDING_SPEAKERS[speaker];
      return id == null ? null : trainerConfigs[id]?.dialogueColor ?? null;
    }
    if (!trainer) {
      return null;
    }
    /* 空 speaker 是旁白：任何字符串的 includes("") 都返回 true，
       下面那行包含匹配会让旁白套上第一个偶像的应援色。
       必须在最前面挡掉。 */
    if (!speaker) {
      return null;
    }

    const tryOne = (cfg: any, name: string): string | null => {
      const color: string | undefined = cfg?.dialogueColor;
      if (!color || !name) {
        return null;
      }
      /* 精确匹配失败时退回包含匹配：getName() 可能带称号或后缀 */
      return speaker === name || speaker.includes(name) || name.includes(speaker) ? color : null;
    };

    /* 必须传 1（TrainerSlot.TRAINER），getName() 无参会拼成「甘奈 & 甜花」，
       那样甜花说话时会被包含匹配吃掉，套上甘奈的颜色 */
    const main = tryOne(trainer.config, trainer.getName?.(1) ?? "");
    if (main) {
      return main;
    }

    // 战后真乃只参加剧情，不改变灯织的单打配置。
    if (globalScene.currentBattle?.waveIndex === 99 && speaker === "真乃") {
      return trainerConfigs[TrainerType.IDOL_MANO].dialogueColor ?? null;
    }
    const partnerType = trainer?.config?.trainerTypeDouble;
    if (partnerType != null) {
      const partnerCfg = trainerConfigs?.[partnerType];
      const partner = tryOne(partnerCfg, partnerCfg?.name ?? "");
      if (partner) {
        return partner;
      }
    }
    return null;
  }

  private showTextInternal(
    text: string,
    delay?: number | null,
    callback?: (() => void) | null,
    callbackDelay?: number | null,
    prompt?: boolean | null,
    promptDelay?: number | null,
  ) {
    if (delay === null || delay === undefined) {
      delay = 20;
    }

    // Pattern matching regex that checks for @c{}, @f{}, @s{}, and @f{} patterns within message text and parses them to their respective behaviors.
    const charVarMap = new Map<number, string>();
    const delayMap = new Map<number, number>();
    const soundMap = new Map<number, string>();
    const fadeMap = new Map<number, number>();
    const actionPattern = /@(c|d|s|f)\{(.*?)\}/;
    let actionMatch: RegExpExecArray | null;
    const pokename: string[] = [];
    const repname = ["#POKEMON1", "#POKEMON2"];
    for (let p = 0; p < globalScene.getPlayerField().length; p++) {
      pokename.push(globalScene.getPlayerField()[p].getNameToRender());
      text = text.split(pokename[p]).join(repname[p]);
    }
    while ((actionMatch = actionPattern.exec(text))) {
      switch (actionMatch[1]) {
        case "c":
          charVarMap.set(actionMatch.index, actionMatch[2]);
          break;
        case "d":
          delayMap.set(actionMatch.index, Number.parseInt(actionMatch[2]));
          break;
        case "s":
          soundMap.set(actionMatch.index, actionMatch[2]);
          break;
        case "f":
          fadeMap.set(actionMatch.index, Number.parseInt(actionMatch[2]));
          break;
      }
      text = text.slice(0, actionMatch.index) + text.slice(actionMatch.index + actionMatch[2].length + 4);
    }

    for (let p = 0; p < globalScene.getPlayerField().length; p++) {
      text = text.split(repname[p]).join(pokename[p]);
    }
    if (text) {
      if (CJK_PATTERN.test(text)) {
        /* 中日韩文本没有空格，上面的 split(" ") 会让整句变成一个「词」而不换行，
           这里按字符逐个测量宽度来断行。 */
        const wordWrapWidth = this.message.style.wordWrapWidth ?? this.wordWrapWidth;
        text = this.wrapCjkParagraphs(text, wordWrapWidth);
      } else if (hasSpecialWrapSpace(text)) {
        const wordWrapWidth = this.message.style.wordWrapWidth ?? this.wordWrapWidth;
        text = wrapTextAtSpaces(text, wordWrapWidth, line => this.message.context.measureText(line).width);
      } else {
        // Predetermine overflow line breaks to avoid words breaking while displaying
        const textWords = text.split(" ");
        let lastLineCount = 1;
        let newText = "";
        for (const textWord of textWords) {
          const nextWordText = newText ? `${newText} ${textWord}` : textWord;

          if (textWord.includes("\n")) {
            newText = nextWordText;
            lastLineCount++;
          } else {
            const lineCount = this.message.runWordWrap(nextWordText).split(/\n/g).length;
            if (lineCount > lastLineCount) {
              lastLineCount = lineCount;
              newText = `${newText}\n${textWord}`;
            } else {
              newText = nextWordText;
            }
          }
        }

        text = newText;
      }
    }

    if (this.textTimer) {
      this.textTimer.remove();
      if (this.textCallbackTimer) {
        this.textCallbackTimer.callback();
      }
    }
    if (prompt) {
      const originalCallback = callback;
      callback = () => {
        const showPrompt = () => this.showPrompt(originalCallback, callbackDelay);
        if (promptDelay) {
          globalScene.time.delayedCall(promptDelay, showPrompt);
        } else {
          showPrompt();
        }
      };
    }
    if (delay) {
      this.clearText();
      if (prompt) {
        this.pendingPrompt = true;
      }
      this.textTimer = globalScene.time.addEvent({
        delay,
        callback: () => {
          const charIndex = text.length - this.textTimer?.repeatCount!; // TODO: is this bang correct?
          const charVar = charVarMap.get(charIndex);
          const charSound = soundMap.get(charIndex);
          const charDelay = delayMap.get(charIndex);
          const charFade = fadeMap.get(charIndex);
          this.message.setText(text.slice(0, charIndex));
          const advance = () => {
            if (charVar) {
              globalScene.charSprite.setVariant(charVar);
            }
            if (charSound) {
              audioManager.playSound(charSound);
            }
            if (callback && !this.textTimer?.repeatCount) {
              if (callbackDelay && !prompt) {
                this.textCallbackTimer = globalScene.time.delayedCall(callbackDelay, () => {
                  if (this.textCallbackTimer) {
                    this.textCallbackTimer.destroy();
                    this.textCallbackTimer = null;
                  }
                  callback();
                });
              } else {
                callback();
              }
            }
          };
          if (charDelay) {
            this.textTimer!.paused = true; // TODO: is the bang correct?
            globalScene.tweens.addCounter({
              duration: getFrameMs(charDelay),
              onComplete: () => {
                this.textTimer!.paused = false; // TODO: is the bang correct?
                advance();
              },
            });
          } else if (charFade) {
            this.textTimer!.paused = true;
            globalScene.time.delayedCall(150, () => {
              globalScene.ui.fadeOut(750).then(() => {
                const delay = getFrameMs(charFade);
                globalScene.time.delayedCall(delay, () => {
                  globalScene.ui.fadeIn(500).then(() => {
                    this.textTimer!.paused = false;
                    advance();
                  });
                });
              });
            });
          } else {
            advance();
          }
        },
        repeat: text.length,
      });
    } else {
      this.message.setText(text);
      if (prompt) {
        this.pendingPrompt = true;
      }
      if (callback) {
        callback();
      }
    }
  }

  showPrompt(callback?: (() => void) | null, callbackDelay?: number | null) {
    const wrappedTextLines = this.message.runWordWrap(this.message.text).split(/\n/g);
    const textLinesCount = wrappedTextLines.length;
    const lastTextLine = wrappedTextLines.at(-1) ?? "";
    const lastLineTest = globalScene.add.text(0, 0, lastTextLine, {
      fontFamily: this.message.style.fontFamily,
      fontSize: this.message.style.fontSize,
      fontStyle: this.message.style.fontStyle,
      strokeThickness: this.message.style.strokeThickness,
    });
    lastLineTest.setScale(this.message.scale);
    const lastLineWidth = lastLineTest.displayWidth;
    lastLineTest.destroy();
    if (this.prompt) {
      this.prompt.setPosition(this.message.x + lastLineWidth + 2, this.message.y + (textLinesCount - 1) * 18 + 2);
      this.prompt.play("prompt");
    }
    this.pendingPrompt = false;
    this.awaitingActionInput = true;
    this.onActionInput = () => {
      if (this.prompt) {
        this.prompt.anims.stop();
        this.prompt.setVisible(false);
      }
      if (callback) {
        if (callbackDelay) {
          this.textCallbackTimer = globalScene.time.delayedCall(callbackDelay, () => {
            if (this.textCallbackTimer) {
              this.textCallbackTimer.destroy();
              this.textCallbackTimer = null;
            }
            callback();
          });
        } else {
          callback();
        }
      }
    };
  }

  /**
   * Show a name above the text.
   * @param name - The name to show
   * @param iconFrame - The frame of the icon to display next to the name
   * @remarks
   * the icon must be from the `items` atlas
   */
  public showNameText(name: string, iconFrame?: string): void {
    if (!this.nameBoxContainer) {
      console.warn("Called `showNameText` without initializing the name box");
      return;
    }
    this.nameBoxContainer.setVisible(true);
    this.nameText.setText(name);

    if (iconFrame) {
      this.nameIcon.setTexture("items", iconFrame);
      this.nameIcon.setVisible(true);
      this.nameIcon.setScale(0.5);
      this.nameText.x = this.nameIcon.x + this.nameIcon.displayWidth + 4;
    } else {
      this.nameIcon.setVisible(false);
      this.nameText.x = 8;
    }

    this.nameBox.width = this.nameText.displayWidth + (this.nameIcon.visible ? this.nameIcon.displayWidth + 4 : 0) + 16;
  }

  public hideNameText(): void {
    this.nameBoxContainer?.setVisible(false);
  }

  isTextAnimationInProgress() {
    if (this.textTimer) {
      return this.textTimer.repeatCount < this.textTimer.repeat;
    }

    return false;
  }

  clearText() {
    this.message.setText("");
    this.pendingPrompt = false;
  }

  clear() {
    super.clear();
  }
}
