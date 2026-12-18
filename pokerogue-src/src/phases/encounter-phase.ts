import { applyAbAttrs } from "#abilities/apply-ab-attrs";
import type { IdolScriptLine } from "#data/trainers/idol-battle-scripts";
import { PLAYER_PARTY_MAX_SIZE, WEIGHT_INCREMENT_ON_SPAWN_MISS } from "#app/constants";
import { audioManager } from "#app/global-audio-manager";
import { globalScene } from "#app/global-scene";
import { IDOL_BATTLE_LINEUPS } from "#data/trainers/idol-battle-lineup";
import { IDOL_CHOICES, playIdolChoice } from "#data/trainers/idol-choice-scripts";
import { getActiveIntro } from "#data/trainers/idol-battle-variants";
import { hasTrinityInParty, idolRunFlags } from "#system/idol-run-flags";
import type { OptionSelectModeConfig } from "#types/ui-types";
import { trainerConfigs } from "#data/trainers/trainer-config";
import { settings } from "#app/global-settings-manager";
import { getPokemonNameWithAffix } from "#app/messages";
import { activeOverrides } from "#app/overrides";
import { handleTutorial, Tutorial } from "#app/tutorial";
import { initEncounterAnims, loadEncounterAnimAssets } from "#data/battle-anims";
import { getCharVariantFromDialogue } from "#data/dialogue";
import { getNatureName } from "#data/nature";
import { BattleType } from "#enums/battle-type";
import { BattlerIndex } from "#enums/battler-index";
import { BiomeId } from "#enums/biome-id";
import { Challenges } from "#enums/challenges";
import { FieldPosition } from "#enums/field-position";
import { ModifierPoolType } from "#enums/modifier-pool-type";
import { MysteryEncounterMode } from "#enums/mystery-encounter-mode";
import { PlayerGender } from "#enums/player-gender";
import { SpeciesId } from "#enums/species-id";
import { TrainerSlot } from "#enums/trainer-slot";
import { UiMode } from "#enums/ui-mode";
import { EncounterPhaseEvent } from "#events/battle-scene";
import type { Pokemon } from "#field/pokemon";
import {
  BoostBugSpawnModifier,
  IvScannerModifier,
  overrideHeldItems,
  overrideModifiers,
  TurnHeldItemTransferModifier,
} from "#modifiers/modifier";
import { regenerateModifierPoolThresholds } from "#modifiers/modifier-type";
import { getEncounterText } from "#mystery-encounters/encounter-dialogue-utils";
import { doTrainerExclamation } from "#mystery-encounters/encounter-phase-utils";
import { getGoldenBugNetSpecies } from "#mystery-encounters/encounter-pokemon-utils";
import { BattlePhase } from "#phases/battle-phase";
import { achvs } from "#system/achv";
import { randSeedInt, randSeedItem } from "#utils/common";
import i18next from "i18next";
import Phaser from "phaser";

export class EncounterPhase extends BattlePhase {
  // Union type is necessary as this is subclassed, and typescript will otherwise complain
  public readonly phaseName: "EncounterPhase" | "NextEncounterPhase" | "NewBiomeEncounterPhase" = "EncounterPhase";

  private readonly loaded: boolean;

  constructor(loaded = false) {
    super();

    this.loaded = loaded;
  }

  start() {
    super.start();

    globalScene.updateGameInfo();

    globalScene.initSession();

    globalScene.eventTarget.dispatchEvent(new EncounterPhaseEvent());

    // Failsafe if players somehow skip floor 200 in classic mode
    if (globalScene.gameMode.isClassic && globalScene.currentBattle.waveIndex > 200) {
      globalScene.phaseManager.unshiftNew("GameOverPhase");
    }

    const loadEnemyAssets: Promise<void>[] = [];

    const battle = globalScene.currentBattle;

    // Generate and Init Mystery Encounter
    if (battle.isBattleMysteryEncounter() && !battle.mysteryEncounter) {
      globalScene.executeWithSeedOffset(() => {
        const currentSessionEncounterType = battle.mysteryEncounterType;
        battle.mysteryEncounter = globalScene.getMysteryEncounter(currentSessionEncounterType);
      }, battle.waveIndex * 16);
    }
    const mysteryEncounter = battle.mysteryEncounter;
    if (mysteryEncounter) {
      // If ME has an onInit() function, call it
      // Usually used for calculating rand data before initializing anything visual
      // Also prepopulates any dialogue tokens from encounter/option requirements
      globalScene.executeWithSeedOffset(() => {
        if (mysteryEncounter.onInit) {
          mysteryEncounter.onInit();
        }
        mysteryEncounter.populateDialogueTokensFromRequirements();
      }, battle.waveIndex);

      // Add any special encounter animations to load
      if (mysteryEncounter.encounterAnimations && mysteryEncounter.encounterAnimations.length > 0) {
        loadEnemyAssets.push(
          initEncounterAnims(mysteryEncounter.encounterAnimations).then(() => loadEncounterAnimAssets(true)),
        );
      }

      // Add intro visuals for mystery encounter
      mysteryEncounter.initIntroVisuals();
      globalScene.field.add(mysteryEncounter.introVisuals!);
    }

    let totalBst = 0;

    battle.enemyLevels?.every((level, e) => {
      if (battle.isBattleMysteryEncounter()) {
        // Skip enemy loading for MEs, those are loaded elsewhere
        return false;
      }
      if (!this.loaded) {
        if (battle.battleType === BattleType.TRAINER) {
          battle.enemyParty[e] = battle.trainer?.genPartyMember(e)!; // TODO:: is the bang correct here?
        } else {
          let enemySpecies = globalScene.randomSpecies(battle.waveIndex, level, true);
          // If player has golden bug net, rolls 10% chance to replace non-boss wave wild species from the golden bug net bug pool
          if (
            globalScene.findModifier(m => m instanceof BoostBugSpawnModifier)
            && !globalScene.gameMode.isBoss(battle.waveIndex)
            && globalScene.arena.biomeId !== BiomeId.END
            && randSeedInt(10) === 0
          ) {
            enemySpecies = getGoldenBugNetSpecies(level);
          }
          battle.enemyParty[e] = globalScene.addEnemyPokemon(
            enemySpecies,
            level,
            TrainerSlot.NONE,
            !!globalScene.getEncounterBossSegments(battle.waveIndex, level, enemySpecies),
            this.isEncounterShinyLocked(),
          );
          if (globalScene.currentBattle.isClassicFinalBoss) {
            battle.enemyParty[e].ivs.fill(31);
          }
          globalScene
            .getPlayerParty()
            .slice(0, battle.double ? 2 : 1)
            .reverse()
            .forEach(playerPokemon => {
              applyAbAttrs("SyncEncounterNatureAbAttr", { pokemon: playerPokemon, target: battle.enemyParty[e] });
            });
        }
      }
      const enemyPokemon = globalScene.getEnemyParty()[e];
      if (e < (battle.double ? 2 : 1)) {
        enemyPokemon.setX(-66 + enemyPokemon.getFieldPositionOffset()[0]);
        enemyPokemon.fieldSetup(true);
      }

      if (!this.loaded) {
        globalScene.gameData.setPokemonSeen(
          enemyPokemon,
          true,
          battle.battleType === BattleType.TRAINER
            || battle?.mysteryEncounter?.encounterMode === MysteryEncounterMode.TRAINER_BATTLE,
        );
      }

      if (enemyPokemon.species.speciesId === SpeciesId.ETERNATUS) {
        if (battle.isClassicFinalBoss) {
          enemyPokemon.setBoss();
        } else if (!(battle.waveIndex % 1000)) {
          enemyPokemon.formIndex = 1;
          enemyPokemon.updateScale();
        }
      }

      totalBst += enemyPokemon.getSpeciesForm().baseTotal;

      loadEnemyAssets.push(enemyPokemon.loadAssets());

      const stats: string[] = [
        `HP: ${enemyPokemon.stats[0]} (${enemyPokemon.ivs[0]})`,
        ` Atk: ${enemyPokemon.stats[1]} (${enemyPokemon.ivs[1]})`,
        ` Def: ${enemyPokemon.stats[2]} (${enemyPokemon.ivs[2]})`,
        ` Spatk: ${enemyPokemon.stats[3]} (${enemyPokemon.ivs[3]})`,
        ` Spdef: ${enemyPokemon.stats[4]} (${enemyPokemon.ivs[4]})`,
        ` Spd: ${enemyPokemon.stats[5]} (${enemyPokemon.ivs[5]})`,
      ];
      const moveset: string[] = [];
      for (const move of enemyPokemon.getMoveset()) {
        moveset.push(move.getName());
      }

      console.log(
        `Pokemon: ${getPokemonNameWithAffix(enemyPokemon)}`,
        `| Species ID: ${enemyPokemon.species.speciesId}`,
        `| Level: ${enemyPokemon.level}`,
        `| Nature: ${getNatureName(enemyPokemon.nature, true, true, true)}`,
      );
      console.log(`Stats (IVs): ${stats}`);
      console.log(
        `Ability: ${enemyPokemon.getAbility().name}`,
        `| Passive Ability${enemyPokemon.hasPassive() ? "" : " (inactive)"}: ${enemyPokemon.getPassiveAbility().name}`,
        `${enemyPokemon.isBoss() ? `| Boss Bars: ${enemyPokemon.bossSegments}` : ""}`,
      );
      console.log("Moveset:", moveset);
      return true;
    });

    if (globalScene.getPlayerParty().filter(p => p.isShiny()).length === PLAYER_PARTY_MAX_SIZE) {
      globalScene.validateAchv(achvs.SHINY_PARTY);
    }

    if (battle.battleType === BattleType.TRAINER) {
      loadEnemyAssets.push(battle.trainer?.loadAssets().then(() => battle.trainer?.initSprite())!); // TODO: is this bang correct?
    } else if (battle.isBattleMysteryEncounter()) {
      if (battle.mysteryEncounter?.introVisuals) {
        loadEnemyAssets.push(
          battle.mysteryEncounter.introVisuals
            .loadAssets()
            .then(() => battle.mysteryEncounter!.introVisuals!.initSprite()),
        );
      }
      if (battle.mysteryEncounter?.loadAssets && battle.mysteryEncounter.loadAssets.length > 0) {
        loadEnemyAssets.push(...battle.mysteryEncounter.loadAssets);
      }
      // Load Mystery Encounter Exclamation bubble and sfx
      loadEnemyAssets.push(
        new Promise<void>(resolve => {
          globalScene
            .loadSe("GEN8- Exclaim", "battle_anims", "GEN8- Exclaim.wav")
            .loadImage("encounter_exclaim", "mystery-encounters");
          globalScene.load.once(Phaser.Loader.Events.COMPLETE, () => resolve());
          if (!globalScene.load.isLoading()) {
            globalScene.load.start();
          }
        }),
      );
    } else {
      const overridedBossSegments = activeOverrides.ENEMY_HEALTH_SEGMENTS_OVERRIDE > 1;
      // for double battles, reduce the health segments for boss Pokemon unless there is an override
      if (!overridedBossSegments && battle.enemyParty.filter(p => p.isBoss()).length > 1) {
        for (const enemyPokemon of battle.enemyParty) {
          // If the enemy pokemon is a boss and wasn't populated from data source, then update the number of segments
          if (enemyPokemon.isBoss() && !enemyPokemon.isPopulatedFromDataSource) {
            enemyPokemon.setBoss(
              true,
              Math.ceil(enemyPokemon.bossSegments * (enemyPokemon.getSpeciesForm().baseTotal / totalBst)),
            );
            enemyPokemon.initBattleInfo();
          }
        }
      }
    }

    Promise.all(loadEnemyAssets).then(() => {
      battle.enemyParty.every((enemyPokemon, e) => {
        if (battle.isBattleMysteryEncounter()) {
          return false;
        }
        if (e < (battle.double ? 2 : 1)) {
          if (battle.battleType === BattleType.WILD) {
            for (const pokemon of globalScene.getField()) {
              applyAbAttrs("PreSummonAbAttr", { pokemon });
            }
            globalScene.field.add(enemyPokemon);
            battle.seenEnemyPartyMemberIds.add(enemyPokemon.id);
            const playerPokemon = globalScene.getPlayerPokemon();
            if (playerPokemon?.isOnField()) {
              globalScene.field.moveBelow(enemyPokemon as Pokemon, playerPokemon);
            }
            enemyPokemon.tint(0, 0.5);
          } else if (battle.battleType === BattleType.TRAINER) {
            enemyPokemon.setVisible(false);
            globalScene.currentBattle.trainer?.tint(0, 0.5);
          }
          if (battle.double) {
            enemyPokemon.setFieldPosition(e ? FieldPosition.RIGHT : FieldPosition.LEFT);
          }
        }
        return true;
      });

      if (!this.loaded && battle.battleType !== BattleType.MYSTERY_ENCOUNTER) {
        // generate modifiers for MEs, overriding prior ones as applicable
        regenerateModifierPoolThresholds(
          globalScene.getEnemyField(),
          battle.battleType === BattleType.TRAINER ? ModifierPoolType.TRAINER : ModifierPoolType.WILD,
        );
        globalScene.generateEnemyModifiers();
        overrideModifiers(false);

        for (const enemy of globalScene.getEnemyField()) {
          overrideHeldItems(enemy, false);
        }
      }

      if (battle.battleType === BattleType.TRAINER && globalScene.currentBattle.trainer) {
        globalScene.currentBattle.trainer.genAI(globalScene.getEnemyParty());
      }

      globalScene.ui.setMode(UiMode.MESSAGE).then(() => {
        if (this.loaded) {
          this.doEncounter();
          globalScene.resetSeed();
        } else {
          // Set weather and terrain before session gets saved
          this.trySetWeatherIfNewBiome();
          this.trySetTerrainIfNewBiome();
          // Game syncs to server on waves X1 and X6 (As of 1.2.0)
          globalScene.gameData
            .saveAll(true, battle.waveIndex % 5 === 1 || (globalScene.lastSavePlayTime ?? 0) >= 300)
            .then(success => {
              globalScene.disableMenu = false;
              if (!success) {
                return globalScene.reset(true);
              }
              this.doEncounter();
              globalScene.resetSeed();
            });
        }
      });
    });
  }

  /**
   * @returns `true` if the current encounter should be shiny locked, `false` otherwise
   */
  private isEncounterShinyLocked(): boolean {
    const endAndIllegalMode =
      globalScene.arena.biomeId === BiomeId.END
      && (globalScene.gameMode.isEndless || globalScene.gameMode.hasChallenge(Challenges.FRESH_START));
    return endAndIllegalMode;
  }

  private incrementMysteryEncounterChance(): void {
    const { battleType, waveIndex } = globalScene.currentBattle;
    if (
      globalScene.isMysteryEncounterValidForWave(battleType, waveIndex)
      && !globalScene.currentBattle.isBattleMysteryEncounter()
    ) {
      // Increment ME spawn chance if an ME could have spawned but did not
      // Only do this AFTER session has been saved to avoid duplicating increments
      globalScene.mysteryEncounterSaveData.encounterSpawnChance += WEIGHT_INCREMENT_ON_SPAWN_MISS;
    }
  }

  protected doEncounter(): void {
    /* 偶像战：BGM 推迟到战前对话结束后再放（由 doSummon 负责），
       否则对话还没开始音乐就先响了。 */
    const isIdolWave = IDOL_BATTLE_LINEUPS[globalScene.currentBattle?.waveIndex ?? 0] !== undefined;
    if (isIdolWave) {
      /* 对话期间静音：上一波的 BGM 也要淡出 */
      audioManager.fadeOutBgm(400);
    } else {
      audioManager.playBgm(undefined, true);
    }
    globalScene.updateModifiers(false);
    globalScene.setFieldScale(1);

    for (const pokemon of globalScene.getPlayerParty()) {
      // Currently, a new wave is not considered a new battle if there is no arena reset
      // Therefore, we only reset wave data here
      if (pokemon) {
        pokemon.resetWaveData();
      }
    }

    const enemyField = globalScene.getEnemyField();
    globalScene.tweens.add({
      targets: [
        globalScene.arenaEnemy,
        globalScene.currentBattle.trainer,
        enemyField,
        globalScene.arenaPlayer,
        globalScene.trainer,
      ].flat(),
      x: (_target, _key, value, fieldIndex: number) => (fieldIndex < 2 + enemyField.length ? value + 300 : value - 300),
      duration: 2000,
      onComplete: () => {
        if (globalScene.currentBattle.isClassicFinalBoss) {
          this.displayFinalBossDialogue();
        } else {
          this.doEncounterCommon();
        }
      },
    });

    const encounterIntroVisuals = globalScene.currentBattle?.mysteryEncounter?.introVisuals;
    if (encounterIntroVisuals) {
      const enterFromRight = encounterIntroVisuals.enterFromRight;
      if (enterFromRight) {
        encounterIntroVisuals.x += 500;
      }
      globalScene.tweens.add({
        targets: encounterIntroVisuals,
        x: enterFromRight ? "-=200" : "+=300",
        duration: 2000,
      });
    }
  }

  /** 按脚本逐行播放战前对话，说话人决定立绘点亮 */
  private async playScriptedIntro(trainer: any, script: readonly IdolScriptLine[]): Promise<void> {
    const isDouble = !!(trainer?.config as any)?.trainerTypeDouble;
    const partnerType = trainer?.config?.trainerTypeDouble;
    const partnerName: string = (partnerType != null ? (trainerConfigs as any)?.[partnerType]?.name : "") ?? "";
    const mainName: string = trainer?.getName?.(1, true) ?? "";

    /* 玩家是主视角，整段剧情一直在场 */
    globalScene.playerCharSprite.setVisible(true);

/* 记录每个立绘的「在场位置」，双打时主训练家会被挪到 width - 140，不能写死 */
    /* 记录目标显示状态，给重复调用短路 */
    const slideState = new Map<Phaser.GameObjects.Container, boolean>();

    const homeX = new Map<Phaser.GameObjects.Container, number>();

    /* 立绘由本方法负责加载并藏起来，出现的时机交给台词里的演出指令。
       showCharacter 自带 750ms 滑入补间，不掐掉的话剧情里第一次登场会多滑一次。 */
    const mainKey: string = trainer?.getKey?.() ?? "";
    const partnerKey: string = trainer?.getKey?.(true) ?? "";

    const mainReady = globalScene.charSprite.showCharacter(mainKey, "0001.png");
    globalScene.charSprite.setVisible(false);
    await mainReady;
    globalScene.charSprite.setVisible(false);
    globalScene.tweens.killTweensOf(globalScene.charSprite);
    globalScene.charSprite.x = globalScene.scaledCanvas.width - (isDouble ? 140 : 80);
    homeX.set(globalScene.charSprite, globalScene.charSprite.x);
    slideState.set(globalScene.charSprite, false);

    if (isDouble) {
      const partnerReady = globalScene.partnerCharSprite.showCharacter(partnerKey, "0001.png");
      globalScene.partnerCharSprite.setVisible(false);
      await partnerReady;
      globalScene.partnerCharSprite.setVisible(false);
      globalScene.tweens.killTweensOf(globalScene.partnerCharSprite);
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
    const resolveIdolSprite = (who: string): "main" | "partner" | null => {
      const w = who.trim();
      if (!w || w === "我" || w === "player") {
        return null;
      }
      if (isDouble && (w === "partner" || w === partnerName)) {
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
      const tokens = speaker.split("&").map(t => t.trim()).filter(t => t && !stage?.offscreen?.includes(t));
      const isPlayer = tokens.includes("我");
      const isMain =
        tokens.some(t => t !== "我" && (t === mainName || (mainName !== "" && mainName.includes(t))));
      const isPartner = tokens.some(t => isDouble && t !== "我" && t === partnerName);

      /* 先定明暗再登场，避免暗立绘淡入后才变亮 */
      globalScene.charSprite.setLit(isMain);
      globalScene.playerCharSprite.setLit(isPlayer);
      if (isDouble) {
        globalScene.partnerCharSprite.setLit(isPartner);
      }

      for (const who of stage?.show ?? []) {
        const target = resolveIdolSprite(who);
        if (target) {
          await setIdolShown(target, true);
        }
      }

      if (isMain) {
        await setIdolShown("main", true);
      }
      if (isPartner) {
        await setIdolShown("partner", true);
      }

      await new Promise<void>(r =>
        globalScene.ui.showDialogue(text, speaker === "我" ? "我" : speaker, null, () => r()),
      );

      for (const who of stage?.hide ?? []) {
        const target = resolveIdolSprite(who);
        if (target) {
          await setIdolShown(target, false);
        }
      }
    }
  }

  /**
   * 双打偶像战的战前对话：甘奈 → 玩家 → 甜花 → 玩家 → 甘奈。
   * 谁说话谁亮，另外两个压暗。
   */
  private async playIdolDoubleIntro(trainer: any, openingLine: string): Promise<void> {
    const partnerType = trainer?.config?.trainerTypeDouble;
    const partnerCfg = partnerType != null ? (trainerConfigs as any)?.[partnerType] : null;
    const partnerName: string = partnerCfg?.name ?? "";
    const partnerLines: string[] = partnerCfg?.encounterMessages ?? [];
    const partnerLine = partnerLines.length > 0 ? partnerLines[0] : "……";

    const mainName: string = trainer?.getName?.(1, true) ?? "";
    const say = (text: string, speaker: string) =>
      new Promise<void>(r => globalScene.ui.showDialogue(text, speaker, null, () => r()));
    const light = (who: "main" | "partner" | "player") => {
      globalScene.charSprite.setLit(who === "main");
      globalScene.partnerCharSprite.setLit(who === "partner");
      globalScene.playerCharSprite.setLit(who === "player");
    };

    /* 玩家立绘也出场，放在最左 */
    await globalScene.playerCharSprite.showCharacter("player");

    light("main");
    await say(openingLine, mainName);

    light("player");
    await say("……我不会输的。", "我");

    light("partner");
    await say(partnerLine, partnerName);

    light("player");
    await say("来吧。", "我");

    light("main");
    await say("上吧，甜花！", mainName);

    await globalScene.partnerCharSprite.hide();
    await globalScene.playerCharSprite.hide();
  }

  getEncounterMessage(): string {
    const enemyField = globalScene.getEnemyField();

    if (globalScene.currentBattle.isClassicFinalBoss) {
      return i18next.t("battle:bossAppeared", {
        bossName: getPokemonNameWithAffix(enemyField[0]),
      });
    }

    if (globalScene.currentBattle.battleType === BattleType.TRAINER) {
      if (globalScene.currentBattle.double) {
        return i18next.t("battle:trainerAppearedDouble", {
          trainerName: globalScene.currentBattle.trainer?.getName(TrainerSlot.NONE, true),
        });
      }
      return i18next.t("battle:trainerAppeared", {
        trainerName: globalScene.currentBattle.trainer?.getName(TrainerSlot.NONE, true),
      });
    }

    return enemyField.length === 1
      ? i18next.t("battle:singleWildAppeared", {
          pokemonName: enemyField[0].getNameToRender(),
        })
      : i18next.t("battle:multiWildAppeared", {
          pokemonName1: enemyField[0].getNameToRender(),
          pokemonName2: enemyField[1].getNameToRender(),
        });
  }

  doEncounterCommon(showEncounterMessage = true) {
    this.incrementMysteryEncounterChance();

    const enemyField = globalScene.getEnemyField();

    if (globalScene.currentBattle.battleType === BattleType.WILD) {
      for (const enemyPokemon of enemyField) {
        enemyPokemon.untint(100, "Sine.easeOut");
        enemyPokemon.cry();
        enemyPokemon.showInfo();
        if (enemyPokemon.isShiny()) {
          globalScene.validateAchv(achvs.SEE_SHINY);
        }
      }
      globalScene.updateFieldScale();
      if (showEncounterMessage) {
        globalScene.ui.showText(this.getEncounterMessage(), null, () => this.end(), 1500);
      } else {
        this.end();
      }
    } else if (globalScene.currentBattle.battleType === BattleType.TRAINER) {
      const trainer = globalScene.currentBattle.trainer;
      trainer?.untint(100, "Sine.easeOut");
      trainer?.playAnim();

      const doSummon = () => {
        globalScene.currentBattle.started = true;
        audioManager.playBgm(undefined);
        globalScene.pbTray.showPbTray(globalScene.getPlayerParty());
        /* 第一只上场的敌方宝可梦算作「已见过」 */
        const firstFoe: any = globalScene.getEnemyParty().find(p => !p.isFainted());
        if (firstFoe?.battleData) {
          firstFoe.battleData.hasBeenSeen = true;
        }
        globalScene.pbTrayEnemy.showPbTray(globalScene.getEnemyParty());
        const doTrainerSummon = () => {
          this.hideEnemyTrainer();
          const availablePartyMembers = globalScene.getEnemyParty().filter(p => !p.isFainted()).length;
          globalScene.phaseManager.unshiftNew("SummonPhase", 0, false);
          if (globalScene.currentBattle.double && availablePartyMembers > 1) {
            globalScene.phaseManager.unshiftNew("SummonPhase", 1, false);
          }
          this.end();
        };
        if (showEncounterMessage) {
          globalScene.ui.showText(this.getEncounterMessage(), null, doTrainerSummon, 1500, true);
        } else {
          doTrainerSummon();
        }
      };

      const encounterMessages = trainer?.getEncounterMessages() ?? [];

      if (encounterMessages.length === 0) {
        doSummon();
      } else {
        let message = "";
        globalScene.executeWithSeedOffset(
          () => (message = randSeedItem(encounterMessages)),
          globalScene.currentBattle.waveIndex,
        );
        const showDialogueAndSummon = () => {
          globalScene.ui.showDialogue(message, trainer?.getName(TrainerSlot.NONE, true), null, () => {
            globalScene.partnerCharSprite
              .hide()
              .then(() => globalScene.charSprite.hide())
              .then(() => globalScene.hideFieldOverlay(250))
              .then(() => doSummon());
          });
        };
        /* 偶像：对话时把高清半身立绘浮在对话框上方，场地里则用像素版 */
        const isIdolTrainer =
          (trainer?.config as any)?.dialogueColor !== undefined
          && String(trainer?.getKey?.() ?? "").startsWith("idol_");

        if (isIdolTrainer && (IDOL_CHOICES[globalScene.currentBattle.waveIndex]?.timing === "before" || !globalScene.ui.shouldSkipDialogue(message))) {
          const isDoubleIdol = !!(trainer?.config as any)?.trainerTypeDouble;
          const script = getActiveIntro(globalScene.currentBattle.waveIndex);

          const hasScript = !!script && script.length > 0;

          globalScene.showFieldOverlay(500).then(async () => {
            /* 有剧本时立绘的出现时机完全交给 playScriptedIntro（它按台词里的
               演出指令滑入）。这里再 showCharacter 一次会让训练家先滑进来、
               随后被隐藏、再滑一次，看起来就是进了两次。 */
            if (!hasScript) {
              await globalScene.charSprite.showCharacter(trainer!.getKey()!, "0001.png");
              if (isDoubleIdol) {
                globalScene.charSprite.x = globalScene.scaledCanvas.width - 140;
                await globalScene.partnerCharSprite.showCharacter(trainer!.getKey(true)!, "0001.png");
              }
            }
            await globalScene.playerCharSprite.showCharacter("player");

            /* 25 / 75 层的剧情选项配置，其他层没有 */
            const choiceScript = IDOL_CHOICES[globalScene.currentBattle.waveIndex];

            if (hasScript) {
              await this.playScriptedIntro(trainer, script!);
            } else if (isDoubleIdol) {
              await this.playIdolDoubleIntro(trainer, message);
            } else {
              globalScene.charSprite.setLit(true);
              globalScene.playerCharSprite.setLit(false);
              await new Promise<void>(r =>
                globalScene.ui.showDialogue(message, trainer?.getName(TrainerSlot.NONE, true), null, () => r()),
              );
            }

            /* 剧本里已经念过开场白，直接进召唤，别重播 */
            /* 台词播完后弹选项（只有 25 / 75 层有配置） */
            /* 战前选项（巡）：只有 timing === "before" 的才在这里弹 */
            if (choiceScript?.timing === "before") {
              await playIdolChoice(choiceScript);
            }

            globalScene.partnerCharSprite
              .hide()
              .then(() => globalScene.playerCharSprite.hide())
              .then(() => globalScene.charSprite.hide())
              .then(() => globalScene.hideFieldOverlay(250))
              .then(() => doSummon());
          });
        } else if (trainer?.config.hasCharSprite && !globalScene.ui.shouldSkipDialogue(message)) {
          globalScene
            .showFieldOverlay(500)
            .then(() =>
              globalScene.charSprite
                .showCharacter(trainer.getKey()!, getCharVariantFromDialogue(encounterMessages[0]))
                .then(() => showDialogueAndSummon()),
            ); // TODO: is this bang correct?
        } else {
          showDialogueAndSummon();
        }
      }
    } else if (globalScene.currentBattle.isBattleMysteryEncounter() && globalScene.currentBattle.mysteryEncounter) {
      const encounter = globalScene.currentBattle.mysteryEncounter;
      const introVisuals = encounter.introVisuals;
      introVisuals?.playAnim();

      if (encounter.onVisualsStart) {
        encounter.onVisualsStart();
      } else if (encounter.spriteConfigs && introVisuals) {
        // If the encounter doesn't have any special visual intro, show sparkle for shiny Pokemon
        introVisuals.playShinySparkles();
      }

      const doEncounter = () => {
        const doShowEncounterOptions = () => {
          globalScene.ui.clearText();
          globalScene.ui.getMessageHandler().hideNameText();

          globalScene.phaseManager.unshiftNew("MysteryEncounterPhase");
          this.end();
        };

        const introDialogue = encounter.dialogue.intro;
        if (showEncounterMessage && introDialogue) {
          const FIRST_DIALOGUE_PROMPT_DELAY = 750;
          let i = 0;
          const showNextDialogue = () => {
            const nextAction = i === introDialogue.length - 1 ? doShowEncounterOptions : showNextDialogue;
            const dialogue = introDialogue[i];
            const title = getEncounterText(dialogue?.speaker);
            const text = getEncounterText(dialogue.text)!;
            i++;
            if (title) {
              globalScene.ui.showDialogue(text, title, null, nextAction, 0, i === 1 ? FIRST_DIALOGUE_PROMPT_DELAY : 0);
            } else {
              globalScene.ui.showText(text, null, nextAction, i === 1 ? FIRST_DIALOGUE_PROMPT_DELAY : 0, true);
            }
          };

          if (introDialogue.length > 0) {
            showNextDialogue();
          }
        } else {
          doShowEncounterOptions();
        }
      };

      const encounterMessage = i18next.t("battle:mysteryEncounterAppeared");

      if (encounterMessage) {
        doTrainerExclamation();
        globalScene.ui.showDialogue(encounterMessage, "???", null, () => {
          globalScene.charSprite.hide().then(() => globalScene.hideFieldOverlay(250).then(() => doEncounter()));
        });
      } else {
        doEncounter();
      }
    }
  }

  end() {
    const enemyField = globalScene.getEnemyField();

    enemyField.forEach((enemyPokemon, e) => {
      if (enemyPokemon.isShiny(true)) {
        globalScene.phaseManager.unshiftNew("ShinySparklePhase", BattlerIndex.ENEMY + e);
      }
      /** This sets Eternatus' held item to be untransferrable, preventing it from being stolen */
      if (
        enemyPokemon.species.speciesId === SpeciesId.ETERNATUS
        && (globalScene.gameMode.isBattleClassicFinalBoss(globalScene.currentBattle.waveIndex)
          || globalScene.gameMode.isEndlessMajorBoss(globalScene.currentBattle.waveIndex))
      ) {
        const enemyMBH = globalScene.findModifier(
          m => m instanceof TurnHeldItemTransferModifier,
          false,
        ) as TurnHeldItemTransferModifier;
        if (enemyMBH) {
          globalScene.removeModifier(enemyMBH, true);
          enemyMBH.setTransferrableFalse();
          globalScene.addEnemyModifier(enemyMBH);
        }
      }
    });

    if (![BattleType.TRAINER, BattleType.MYSTERY_ENCOUNTER].includes(globalScene.currentBattle.battleType)) {
      const ivScannerModifier = globalScene.findModifier(m => m instanceof IvScannerModifier);
      if (ivScannerModifier) {
        enemyField.map(p => globalScene.phaseManager.pushNew("ScanIvsPhase", p.getBattlerIndex()));
      }
    }

    if (!this.loaded) {
      const availablePartyMembers = globalScene.getPokemonAllowedInBattle();

      if (!availablePartyMembers[0].isOnField()) {
        globalScene.phaseManager.pushNew("SummonPhase", 0);
      }

      if (globalScene.currentBattle.double) {
        if (availablePartyMembers.length > 1) {
          globalScene.phaseManager.pushNew("ToggleDoublePositionPhase", true);
          if (!availablePartyMembers[1].isOnField()) {
            globalScene.phaseManager.pushNew("SummonPhase", 1);
          }
        }
      } else {
        if (availablePartyMembers.length > 1 && availablePartyMembers[1].isOnField()) {
          globalScene.phaseManager.pushNew("ReturnPhase", 1);
        }
        globalScene.phaseManager.pushNew("ToggleDoublePositionPhase", false);
      }

      if (
        globalScene.currentBattle.battleType !== BattleType.TRAINER
        && (globalScene.currentBattle.waveIndex > 1 || !globalScene.gameMode.isDaily)
      ) {
        const minPartySize = globalScene.currentBattle.double ? 2 : 1;
        if (availablePartyMembers.length > minPartySize) {
          globalScene.phaseManager.pushNew("CheckSwitchPhase", 0, globalScene.currentBattle.double);
          if (globalScene.currentBattle.double) {
            globalScene.phaseManager.pushNew("CheckSwitchPhase", 1, globalScene.currentBattle.double);
          }
        }
      }
    }
    handleTutorial(Tutorial.ACCESS_MENU).then(() => super.end());

    globalScene.phaseManager.pushNew("InitEncounterPhase");
  }

  protected displayFinalBossDialogue(): void {
    const { gameData, ui } = globalScene;
    const enemy = globalScene.getEnemyPokemon();

    ui.showText(
      this.getEncounterMessage(),
      null,
      () => {
        const localizationKey = "battleSpecDialogue:encounter";
        if (ui.shouldSkipDialogue(localizationKey)) {
          // Logging mirrors logging found in dialogue-ui-handler
          console.log(`Dialogue ${localizationKey} skipped`);
          this.doEncounterCommon(false);
        } else {
          const count = 5643853 + gameData.gameStats.classicSessionsPlayed;
          // The line below checks if an English ordinal is necessary or not based on whether an entry for encounterLocalizationKey exists in the language or not.
          const ordinalUsed =
            !i18next.exists(localizationKey, { fallbackLng: [] }) || i18next.resolvedLanguage === "en"
              ? i18next.t("battleSpecDialogue:key", {
                  count,
                  ordinal: true,
                })
              : "";
          const cycleCount = count.toLocaleString() + ordinalUsed;
          const cycleCountNoOrdinal = count.toLocaleString();
          const genderIndex = settings.general.playerGender;
          const genderStr = PlayerGender[genderIndex].toLowerCase();
          const encounterDialogue = i18next.t(localizationKey, {
            context: genderStr,
            cycleCount,
            cycleCountNoOrdinal,
          });
          if (!gameData.getSeenDialogues()[localizationKey]) {
            gameData.saveSeenDialogue(localizationKey);
          }
          ui.showDialogue(encounterDialogue, enemy?.species.name, null, () => {
            this.doEncounterCommon(false);
          });
        }
      },
      1500,
      true,
    );
  }

  /**
   * Set biome weather if and only if this encounter is the start of a new biome.
   * @remarks
   * By using function overrides, this should happen if and only if this phase
   * is exactly a `NewBiomeEncounterPhase` or an `EncounterPhase` (to account for
   * Wave 1 of a Daily Run), but NOT `NextEncounterPhase` (which starts the next
   * wave in the same biome).
   */
  protected trySetWeatherIfNewBiome(): void {
    globalScene.arena.setBiomeWeather();
  }

  /**
   * Set biome terrain if and only if this encounter is the start of a new biome.
   * @remarks
   * By using function overrides, this should happen if and only if this phase
   * is exactly a `NewBiomeEncounterPhase` or an `EncounterPhase` (to account for
   * Wave 1 of a Daily Run), but NOT `NextEncounterPhase` (which starts the next
   * wave in the same biome).
   */
  protected trySetTerrainIfNewBiome(): void {
    globalScene.arena.setBiomeTerrain();
  }
}
