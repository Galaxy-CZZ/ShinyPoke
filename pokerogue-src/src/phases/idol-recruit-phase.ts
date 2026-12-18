import { globalScene } from "#app/global-scene";
import { PLAYER_PARTY_MAX_SIZE } from "#app/constants";
import { PokeballType } from "#enums/pokeball";
import { getCharVariantFromDialogue } from "#data/dialogue";
import { UiMode } from "#enums/ui-mode";
import { BattlePhase } from "#phases/battle-phase";
import type { Pokemon } from "#field/pokemon";
import { randSeedItem } from "#utils/common";
import { IDOL_BATTLE_SCRIPTS } from "#data/trainers/idol-battle-scripts";
import { IDOL_CHOICES, playIdolChoice } from "#data/trainers/idol-choice-scripts";
import { getActiveOutro } from "#data/trainers/idol-battle-variants";
import { trainerConfigs } from "#trainers/trainer-config";
import i18next from "i18next";

/**
 * 打完偶像后，从对方队伍里挑一只加入自己队伍。
 *
 * 界面走自建的 {@linkcode IdolRecruitUiHandler}（2x3 表格 + 选择/概要/图鉴/取消）。
 * 队伍满员时先让你选一只放生，也可以放弃获得。
 */
export class IdolRecruitPhase extends BattlePhase {
  public readonly phaseName = "IdolRecruitPhase";

  private finished = false;

  public start(): void {
    super.start();

    const ui = globalScene.ui;
    const foes = globalScene.getEnemyParty().filter(p => !!p.species);

    if (foes.length === 0) {
      this.finishAndEnd();
      return;
    }

    /* 直接把数据交给 handler，避免 showText 抢走模式导致按键错位 */
    ui.setMode(UiMode.IDOL_RECRUIT, foes, (foe: Pokemon | null) => {
      ui.setMode(UiMode.MESSAGE).then(() => {
        if (!foe) {
          this.finishAndEnd();
          return;
        }
        this.beginRecruit(foe);
      });
    });
  }

  /** 队伍没满直接入队，满了先挑一只放生 */
  private beginRecruit(foe: Pokemon): void {
    const party = globalScene.getPlayerParty();
    if (party.length < PLAYER_PARTY_MAX_SIZE) {
      void this.addFoeToParty(foe);
      return;
    }

    const ui = globalScene.ui;
    const options = party.map((p, i) => ({
      label: `${p.name}　Lv.${p.level}`,
      handler: () => {
        this.releaseAndRecruit(foe, i);
        return true;
      },
    }));

    options.push({
      label: i18next.t("partyUiHandler:cancelButton") ?? "取消",
      handler: () => {
        ui.setMode(UiMode.MESSAGE).then(() => this.finishAndEnd());
        return true;
      },
    });

    /* 延后一帧：finish() 那边的 setMode(MESSAGE) 还在异步里，
       同一帧再切 OPTION_SELECT 会丢 config。 */
    setTimeout(() => {
      ui.setModeWithoutClear(UiMode.OPTION_SELECT, { options, maxOptions: options.length });
    }, 0);
  }

  private releaseAndRecruit(foe: Pokemon, releaseIndex: number): void {
    const party = globalScene.getPlayerParty();
    const released = party[releaseIndex];
    console.error(
      "[idol-recruit] 放生 index=", releaseIndex,
      "species=", released?.species?.getName?.() ?? "?",
      "fieldIndex=", released ? globalScene.field.getIndex(released) : "n/a",
      "isOnField=", released?.isOnField?.(),
      "battleInfoVisible=", (released as any)?.battleInfo?.visible,
    );
    try {
      party.splice(releaseIndex, 1);
    } catch (e) {
      console.warn("[idol-recruit] 放生失败", e);
    }
    /* splice 只动了队伍数组。被放生的那只如果正站在场上，
       HP 框和立绘会一直留在画面上 —— 必须先把它从场地和 UI 里收干净。 */
    if (released) {
      void released.hideInfo(true);
      released.resetSprite();
      globalScene.field.remove(released, false);
      released.destroy();
      console.error("[idol-recruit] 已清理场上残留");
    }
    void this.addFoeToParty(foe);
  }

  private async addFoeToParty(foe: Pokemon): Promise<void> {
    const ui = globalScene.ui;
    const pokeball = (foe as any).pokeballType ?? PokeballType.POKEBALL;
    try {
      /* 入队前把血补满：它是在战斗中被打倒的，直接进队会以濒死状态出现。
         注意不要对它调 resetStatus —— 那会触发 ResetStatusPhase，
         而敌方的 sprite 这时已经销毁，playSprite 会抛异常。 */
      foe.hp = foe.getMaxHp();
      foe.status = null;
      for (const move of foe.moveset ?? []) {
        move.ppUsed = 0;
      }
      if (foe.summonData) {
        foe.summonData.statStages = [0, 0, 0, 0, 0, 0, 0];
      }
      foe.resetSummonData();
      foe.updateInfo(true);

      const added = (foe as any).addToParty?.(pokeball);
      if (added) {
        globalScene.updateModifiers(true);
        // 敌方只加载了正面图。新建的队员需要独立加载背面图并启动动画，
        // 否则下一场双打可能仍显示初始化时的替身。
        try {
          await added.loadAssets();
        } catch (error) {
          console.warn("[idol-recruit] 队员已加入，加载战斗资源失败", error);
        }
      }
    } catch (e) {
      console.warn("[idol-recruit] 入队失败", e);
    }
    ui.setMode(UiMode.MESSAGE).then(() => this.finishAndEnd());
  }

  /** 统一收尾：确保 phase 一定结束，避免卡死 */
  private finishAndEnd(): void {
    if (this.finished) {
      return;
    }
    this.finished = true;
    /* 收服完成后播偶像的败北台词（带高清立绘 + 灰色遮罩），播完才结束 */
    void this.playVictoryDialogue().finally(() => {
      /* 收服流程走完，这时才真正销毁敌方（BattleEndPhase 里为这一波特意跳过的） */
      for (const p of globalScene.getEnemyParty()) {
        try {
          p.destroy();
        } catch {
          /* 已经销毁过就忽略 */
        }
      }
      try {
        this.end();
      } catch (e) {
        console.warn("[idol-recruit] end 失败", e);
      }
    });
  }

  /**
   * 战后对话。
   * 优先用该波次的剧本（IDOL_BATTLE_SCRIPTS[w].outro），没有就退回原来的三段式。
   * 剧本里每行自带说话人，逐行点亮对应立绘。
   */
  private async playVictoryDialogue(): Promise<void> {
    const battle: any = globalScene.currentBattle;
    const trainer: any = battle?.trainer;
    const waveIndex: number = battle?.waveIndex ?? 0;
    if (battle?.endsAtHiori) return;
    const script = getActiveOutro(waveIndex);

    if (!script || script.length === 0) {
      const legacyChoice = IDOL_CHOICES[waveIndex];
      await this.playLegacyOutro(trainer, async () => {
        if (legacyChoice?.timing === "after") {
          await playIdolChoice(legacyChoice);
        }
      });
      return;
    }

    const manoGuest = waveIndex === 99 && script.some(([speaker]) => speaker === "真乃");
    const hasPartner = manoGuest || !!trainer?.isDouble?.() && !!trainer?.config?.trainerTypeDouble;
    const partnerType = trainer?.config?.trainerTypeDouble;
    const partnerName: string = manoGuest ? "真乃" : (partnerType != null ? trainerConfigs?.[partnerType]?.name : "") ?? "";
    const mainName: string = trainer?.getName?.(1, true) ?? "";
    const mainKey: string = trainer?.getKey?.() ?? "";
    const partnerKey: string = manoGuest ? "idol_mano" : trainer?.getKey?.(true) ?? "";

    await globalScene.showFieldOverlay(500);

    /* 玩家是主视角，整段剧情一直在场 */
    await globalScene.playerCharSprite.showCharacter("player");
    globalScene.playerCharSprite.setVisible(true);

    /* 偶像立绘预先加载但先藏起来 —— 什么时候登场由台词决定。
       showCharacter 开头就会把自己设成可见再播滑入动画，
       所以拿到 Promise 立刻隐藏，动画结束后再兜一次，避免闪一下。 */
/* 记录每个立绘的「在场位置」，双打时主训练家会被挪到 width - 140，不能写死 */
    /* 记录目标显示状态，给重复调用短路 */
    const slideState = new Map<Phaser.GameObjects.Container, boolean>();

    const homeX = new Map<Phaser.GameObjects.Container, number>();

    const mainReady = globalScene.charSprite.showCharacter(mainKey, "0001.png");
    globalScene.charSprite.setVisible(false);
    await mainReady;
    globalScene.charSprite.setVisible(false);
    /* showCharacter 自带一段滑入补间，那只是加载素材的副产物。
       不掐掉的话，剧情里第一次登场会出现两次滑入（先预加载那次，再真正那次）。 */
    globalScene.tweens.killTweensOf(globalScene.charSprite);
    globalScene.charSprite.x = globalScene.scaledCanvas.width - 80;
    homeX.set(globalScene.charSprite, globalScene.charSprite.x);
    slideState.set(globalScene.charSprite, false);

    if (hasPartner) {
      const partnerReady = globalScene.partnerCharSprite.showCharacter(partnerKey, "0001.png");
      globalScene.partnerCharSprite.setVisible(false);
      await partnerReady;
      globalScene.partnerCharSprite.setVisible(false);
      globalScene.tweens.killTweensOf(globalScene.partnerCharSprite);
      /* 双打时主训练家让到左边，副立绘留在右边，两者错开不重叠。
         这个位置必须同步写回 homeX，否则 slideSprite 会按单打的 -80 把它拉回去，
         结果两个立绘叠在同一个位置。 */
      globalScene.charSprite.x = globalScene.scaledCanvas.width - 140;
      homeX.set(globalScene.charSprite, globalScene.charSprite.x);
      homeX.set(globalScene.partnerCharSprite, globalScene.partnerCharSprite.x);
      slideState.set(globalScene.partnerCharSprite, false);
    }


/** 立绘淡入淡出，替代瞬间的 setVisible 切换 */
const slideSprite = (sprite: Phaser.GameObjects.Container, shown: boolean): Promise<void> =>
  new Promise<void>(resolve => {
    const offX = globalScene.scaledCanvas.width + 32;
    const home = homeX.get(sprite) ?? globalScene.scaledCanvas.width - 80;
    /* 用目标状态短路：动画进行中 x 还没到终点，按坐标判断会漏掉，导致重复滑入 */
    if (slideState.get(sprite) === shown) {
      resolve();
      return;
    }
    slideState.set(sprite, shown);

    if (shown) {
      sprite.setVisible(true);
      sprite.x = offX;
      globalScene.tweens.add({
        targets: sprite,
        x: home,
        duration: 750,
        ease: "Cubic.easeOut",
        onComplete: () => resolve(),
      });
    } else {
      if (!sprite.visible) {
        resolve();
        return;
      }
      globalScene.tweens.add({
        targets: sprite,
        x: offX,
        duration: 750,
        ease: "Cubic.easeIn",
        onComplete: () => {
          sprite.setVisible(false);
          /* 复位到在场位置，下次滑入才会从屏幕外开始 */
          sprite.x = home;
          resolve();
        },
      });
    }
  });
    /** 把演出指令里的角色名映射到具体立绘（玩家不参与登场/退场） */
    const resolveIdolSprite = (who: string): "main" | "partner" | null => {
      const w = who.trim();
      if (!w || w === "我" || w === "player") {
        return null;
      }
      if (hasPartner && (w === "partner" || w === partnerName)) {
        return "partner";
      }
      if (w === "idol" || w === mainName || (mainName !== "" && mainName.includes(w))) {
        return "main";
      }
      return null;
    };

    const setIdolShown = (which: "main" | "partner", shown: boolean): Promise<void> =>
      slideSprite(which === "main" ? globalScene.charSprite : globalScene.partnerCharSprite, shown);

    for (const [speaker, text, stage] of script) {
      /* ① 先算好这一行谁亮谁暗 */
      const tokens = speaker.split("&").map(t => t.trim()).filter(Boolean);
      const isPlayer = tokens.includes("我");
      const isMain =
        tokens.some(t => t !== "我" && (t === mainName || (mainName !== "" && mainName.includes(t))));
      const isPartner = tokens.some(t => hasPartner && t !== "我" && t === partnerName);

      /* ② 先定明暗，再登场 —— 反过来的话会先看到一个暗的立绘淡入，然后才变亮 */
      globalScene.charSprite.setLit(isMain);
      globalScene.playerCharSprite.setLit(isPlayer);
      if (hasPartner) {
        globalScene.partnerCharSprite.setLit(isPartner);
      }

      /* ③ 台词前登场（【登场：X】） */
      for (const who of stage?.show ?? []) {
        const target = resolveIdolSprite(who);
        if (target) {
          await setIdolShown(target, true);
        }
      }

      /* ④ 说话人自动可见；`我&日花` 这类多人同说时偶像那边也亮。
         已经显示过的不会重复淡入（fadeSprite 内部有短路）。 */
      if (isMain) {
        await setIdolShown("main", true);
      }
      if (isPartner) {
        await setIdolShown("partner", true);
      }

      const displayName = speaker === "我" ? "我" : speaker;
      await new Promise<void>(r => globalScene.ui.showDialogue(text, displayName, null, () => r()));

      /* ④ 台词后离场（玩家不会退场） */
      for (const who of stage?.hide ?? []) {
        const target = resolveIdolSprite(who);
        if (target) {
          await setIdolShown(target, false);
        }
      }
    }

    /* 剧情选项和后续台词在立绘收回之前走完，玩家选完才收场 */
    const choiceScript = IDOL_CHOICES[waveIndex];
    if (choiceScript?.timing === "after") {
      await playIdolChoice(choiceScript);
    }

    if (hasPartner) {
      await globalScene.partnerCharSprite.hide();
    }
    await globalScene.playerCharSprite.hide();
    await globalScene.charSprite.hide();
    await globalScene.hideFieldOverlay(250);
  }

  /**
   * 没有剧本时的兜底：三段式偶像是 → 玩家 → 偶像
   *
   * @param onBeforeHide - 在收起立绘之前调用，用来插入剧情选项和后续台词。
   *   放在这个位置是为了让「选项」也发生在立绘还立着的时候。
   */
  private async playLegacyOutro(
    trainer: any,
    onBeforeHide?: () => Promise<void>,
  ): Promise<void> {
    const battle: any = globalScene.currentBattle;
    const isDouble = !!trainer?.isDouble?.() && !!trainer?.config?.trainerTypeDouble;
    const mainLines: string[] = trainer?.getVictoryMessages?.() ?? trainer?.config?.victoryMessages ?? [];
    const partnerLines: string[] = this.getPartnerVictoryMessages(trainer);
    if (mainLines.length === 0) {
      return;
    }

    const mainName: string = trainer?.getName?.(1, true) ?? "";
    const mainKey: string = trainer?.getKey?.() ?? "";
    const partnerType = trainer?.config?.trainerTypeDouble;
    const partnerName: string = (partnerType != null ? trainerConfigs?.[partnerType]?.name : "") ?? "";
    const partnerKey: string = trainer?.getKey?.(true) ?? "";

    let mainLine = mainLines[0];
    globalScene.executeWithSeedOffset(() => {
      mainLine = randSeedItem(mainLines);
    }, battle?.waveIndex ?? 0);
    const partnerLine = partnerLines.length > 0 ? randSeedItem(partnerLines) : "……";

    await globalScene.showFieldOverlay(500);
    await globalScene.charSprite.showCharacter(mainKey, getCharVariantFromDialogue(mainLines[0]));
    if (isDouble) {
      globalScene.charSprite.x = globalScene.scaledCanvas.width - 140;
      await globalScene.partnerCharSprite.showCharacter(partnerKey, "0001.png");
    }
    await globalScene.playerCharSprite.showCharacter("player");

    const light = async (who: "main" | "partner" | "player") => {
      globalScene.charSprite.setLit(who === "main");
      globalScene.playerCharSprite.setLit(who === "player");
      if (isDouble) {
        globalScene.partnerCharSprite.setLit(who === "partner");
      }
    };

    await light("main");
    await this.say(mainLine, mainName);

    await light("player");
    await this.say("……我记住了。", "我");

    if (isDouble) {
      await light("partner");
      await this.say(partnerLine, partnerName);
      await light("player");
      await this.say("下次再来。", "我");
    }

    await light("main");
    await this.say("下次可不会这么简单了！", mainName);

    /* 剧情选项和后续台词在立绘收回之前走完 */
    if (onBeforeHide) {
      await onBeforeHide();
    }

    if (isDouble) {
      await globalScene.partnerCharSprite.hide();
    }
    await globalScene.playerCharSprite.hide();
    await globalScene.charSprite.hide();
    await globalScene.hideFieldOverlay(250);
  }

  /** 取搭档训练家的败北台词 */
  private getPartnerVictoryMessages(trainer: any): string[] {
    try {
      const partnerType = trainer?.config?.trainerTypeDouble;
      if (partnerType == null) {
        return [];
      }
      const lines = trainerConfigs?.[partnerType]?.victoryMessages ?? [];
      return Array.isArray(lines) ? lines : [];
    } catch {
      return [];
    }
  }

  /** 播一句台词，并等玩家按确认 */
  private say(text: string, speaker: string): Promise<void> {
    return new Promise<void>(resolve => {
      globalScene.ui.showDialogue(text, speaker, null, () => resolve());
    });
  }
}
