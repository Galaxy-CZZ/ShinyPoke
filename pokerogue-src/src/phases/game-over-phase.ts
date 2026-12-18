import { pokerogueApi } from "#api/api";
import { clientSessionId } from "#app/account";
import { audioManager } from "#app/global-audio-manager";
import { globalScene } from "#app/global-scene";
import { settings } from "#app/global-settings-manager";
import { speciesDataRegistry } from "#app/global-species-data-registry";
import { bypassLogin } from "#constants/app-constants";
import { modifierTypes } from "#data/data-lists";
import { getCharVariantFromDialogue } from "#data/dialogue";
import type { PokemonSpecies } from "#data/pokemon-species";
import { BattleType } from "#enums/battle-type";
import { ChallengeType } from "#enums/challenge-type";
import { PlayerGender } from "#enums/player-gender";
import { TrainerType } from "#enums/trainer-type";
import { UiMode } from "#enums/ui-mode";
import { Unlockables } from "#enums/unlockables";
import type { Pokemon } from "#field/pokemon";
import { BattlePhase } from "#phases/battle-phase";
import type { EndCardPhase } from "#phases/end-card-phase";
import { achvs, ChallengeAchv } from "#system/achv";
import { ArenaData } from "#system/arena-data";
import { ChallengeData } from "#system/challenge-data";
import { ModifierData as PersistentModifierData } from "#system/modifier-data";
import { PokemonData } from "#system/pokemon-data";
import type { RibbonFlag } from "#system/ribbon-data";
import { awardRibbonsToSpeciesLine } from "#system/ribbon-methods";
import { TrainerData } from "#system/trainer-data";
import { trainerConfigs } from "#trainers/trainer-config";
import type { SessionSaveData } from "#types/save-data";
import type { ConfirmModeConfig } from "#types/ui-types";
import { applyChallenges, getRibbonsToAward } from "#utils/challenge-utils";
import { fixedInt, isLocalServerConnected } from "#utils/common";
import { ValueHolder } from "#utils/value-holder";
import i18next from "i18next";
import { IDOL_ENDINGS } from "#data/idol-endings";
import { resolveIdolEnding } from "#system/idol-run-flags";
import { AbilityAttr } from "#enums/ability-attr";
import { DexAttr } from "#enums/dex-attr";
import { speciesEggMoves } from "#balance/egg-moves";

export class GameOverPhase extends BattlePhase {
  public readonly phaseName = "GameOverPhase";

  private isVictory: boolean;
  private readonly firstRibbons: PokemonSpecies[] = [];
  constructor(isVictory = false) {
    super();

    this.isVictory = isVictory;
  }

  public override start(): void {
    super.start();

    globalScene.phaseManager.hideAbilityBar();

    // Failsafe if players somehow skip floor 200 in classic mode
    if (globalScene.gameMode.isClassic && globalScene.currentBattle.waveIndex > 200) {
      this.isVictory = true;
    }

    // Handle Mystery Encounter special Game Over cases
    // Situations such as when player lost a battle, but it isn't treated as full Game Over
    if (
      !this.isVictory
      && globalScene.currentBattle.mysteryEncounter?.onGameOver
      && !globalScene.currentBattle.mysteryEncounter.onGameOver()
    ) {
      // Do not end the game
      this.end();
      return;
    }
    // Otherwise, continue standard Game Over logic

    if (this.isVictory && globalScene.gameMode.isEndless) {
      const genderIndex = settings.general.playerGender;
      const genderStr = PlayerGender[genderIndex].toLowerCase();
      globalScene.ui.showDialogue(
        i18next.t("miscDialogue:endingEndless", { context: genderStr }),
        i18next.t("miscDialogue:endingName"),
        0,
        () => this.handleGameOver(),
        0,
        fixedInt(3000),
      );
      return;
    }

    if (this.isVictory || !settings.general.enableRetries) {
      this.handleGameOver();
      return;
    }

    const retryOptions: ConfirmModeConfig = {
      yesHandler: () => {
        globalScene.ui
          .fadeOut(1250)
          .then(() => {
            globalScene.reset();
            globalScene.phaseManager.clearPhaseQueue();
            return globalScene.gameData.loadSession(globalScene.sessionSlotId);
          })
          .then(() => {
            globalScene.phaseManager.pushNew("EncounterPhase", true);

            const availablePartyMembers = globalScene.getPokemonAllowedInBattle().length;

            globalScene.phaseManager.pushNew("SummonPhase", 0, true, true);
            if (globalScene.currentBattle.double && availablePartyMembers > 1) {
              globalScene.phaseManager.pushNew("SummonPhase", 1, true, true);
            }
            if (
              globalScene.currentBattle.waveIndex > 1
              && globalScene.currentBattle.battleType !== BattleType.TRAINER
            ) {
              globalScene.phaseManager.pushNew("CheckSwitchPhase", 0, globalScene.currentBattle.double);
              if (globalScene.currentBattle.double && availablePartyMembers > 1) {
                globalScene.phaseManager.pushNew("CheckSwitchPhase", 1, globalScene.currentBattle.double);
              }
            }

            globalScene.ui.fadeIn(1250);
            this.end();
          });
      },
      noHandler: () => this.handleGameOver(),
      inputDelay: 1000,
    };

    globalScene.ui.showText(i18next.t("battle:retryBattle"), null, () => {
      globalScene.ui.setMode(UiMode.CONFIRM, retryOptions);
    });
  }

  /**
   * Submethod of {@linkcode handleGameOver} that awards ribbons to Pokémon in the player's party
   * based on the current game mode and challenges.
   */
  private awardRibbons(): void {
    const ribbonFlags = getRibbonsToAward();

    // Award ribbons to all Pokémon in the player's party that are considered valid
    // for the current game mode and challenges (as in, they can be used in battle).
    for (const pokemon of globalScene.getPlayerParty()) {
      const species = pokemon.species;
      const challengeAllowed = new ValueHolder(true);
      applyChallenges(ChallengeType.POKEMON_IN_BATTLE, pokemon, challengeAllowed);
      if (challengeAllowed.value) {
        awardRibbonsToSpeciesLine(species.speciesId, ribbonFlags as RibbonFlag);
      }
    }
  }

  handleGameOver(): void {
    const doGameOver = (newClear: boolean) => {
      globalScene.disableMenu = true;
      globalScene.time.delayedCall(1000, () => {
        let firstClear = false;
        if (this.isVictory) {
          if (globalScene.gameMode.isClassic) {
            firstClear = globalScene.validateAchv(achvs.CLASSIC_VICTORY);
            globalScene.validateAchv(achvs.UNEVOLVED_CLASSIC_VICTORY);
            globalScene.gameData.gameStats.sessionsWon++;
            for (const pokemon of globalScene.getPlayerParty()) {
              this.awardFirstClassicCompletion(pokemon);
              if (pokemon.species.getRootSpeciesId() !== pokemon.species.getRootSpeciesId(true)) {
                this.awardFirstClassicCompletion(pokemon, true);
              }
            }
            this.awardRibbons();
          } else if (globalScene.gameMode.isDaily && newClear) {
            globalScene.gameData.gameStats.dailyRunSessionsWon++;
            globalScene.validateAchv(achvs.DAILY_VICTORY);
          }
        }

        const fadeDuration = this.isVictory ? 10000 : 5000;
        audioManager.fadeOutBgm(fadeDuration);
        const activeBattlers = globalScene.getField().filter(p => p?.isActive(true));
        activeBattlers.map(p => p.hideInfo());
        globalScene.ui.fadeOut(fadeDuration).then(() => {
          activeBattlers.map(a => a.setVisible(false));
          globalScene.setFieldScale(1, true);
          globalScene.phaseManager.clearPhaseQueue();
          globalScene.ui.clearText();

          if (this.isVictory && globalScene.gameMode.isChallenge) {
            globalScene.gameMode.challenges.forEach(c => globalScene.validateAchvs(ChallengeAchv, c));
          }

          const clear = (endCardPhase?: EndCardPhase) => {
            if (this.isVictory && newClear) {
              /* 本项目：通关不弹「解锁无尽模式 / 迷你黑洞 / 进化奇石」，
                 也不发扭蛋券（RIBBON_PLUS / VOUCHER_PREMIUM）。
                 想恢复的话把下面几行注释解开即可。
                 handleUnlocks() 的实现仍然保留在类里。 */
              // this.handleUnlocks();
              //
              // for (const species of this.firstRibbons) {
              //   globalScene.phaseManager.unshiftNew("RibbonModifierRewardPhase", modifierTypes.VOUCHER_PLUS, species);
              // }
              // if (!firstClear) {
              //   globalScene.phaseManager.unshiftNew("GameOverModifierRewardPhase", modifierTypes.VOUCHER_PREMIUM);
              // }
            }
            this.getRunHistoryEntry().then(runHistoryEntry => {
              globalScene.gameData.saveRunHistory(runHistoryEntry, this.isVictory);
              globalScene.phaseManager.pushNew("PostGameOverPhase", globalScene.sessionSlotId, endCardPhase);
              this.end();
            });
          };

          if (this.isVictory && globalScene.gameMode.isClassic) {
            /* 本项目：结局由两处剧情选择和队伍里有没有豆豆鸽系决定。
               顺序必须是 IdolEndingPhase -> EndCardPhase -> PostGameOverPhase，
               所以先建好 EndCardPhase 实例，让 clear() 持有它的引用（收尾时销毁 CG），
               再把它排在结局之后。 */
            const ending = globalScene.currentBattle.endsAtHiori ? "fake4" : (resolveIdolEnding(globalScene.getPlayerParty()) ?? "true");
            const endCardPhase = globalScene.phaseManager.create("EndCardPhase", ending);
            globalScene.phaseManager.pushNew("IdolEndingPhase", ending);
            globalScene.phaseManager.pushPhase(endCardPhase);
            clear(endCardPhase);
          } else if (!this.isVictory) {
            /* 战败：先播一段剧情，剧情走完才轮到 PostGameOverPhase 回主菜单。
               pushNew 是排队，先进先出，所以剧情一定在 clear 里的 PostGameOverPhase 之前。 */
            globalScene.phaseManager.pushNew("PlayerDefeatPhase");
            clear();
          } else {
            clear();
          }
        });
      });
    };

    // If Online, execute apiFetch as intended
    // If Offline, execute offlineNewClear() only for victory, a localStorage implementation of newClear daily run checks
    if (!bypassLogin || isLocalServerConnected) {
      pokerogueApi.savedata.session
        .newclear({
          slot: globalScene.sessionSlotId,
          isVictory: this.isVictory,
          clientSessionId,
        })
        .then(success => doGameOver(!globalScene.gameMode.isDaily || !!success))
        .catch(_err => {
          globalScene.phaseManager.clearPhaseQueue();
          globalScene.phaseManager.unshiftNew("MessagePhase", i18next.t("menu:serverCommunicationFailed"), 2500);
          // force the game to reload after 2 seconds.
          setTimeout(() => {
            window.location.reload();
          }, 2000);
          this.end();
        });
    } else if (this.isVictory) {
      globalScene.gameData.offlineNewClear().then(result => {
        doGameOver(result);
      });
    } else {
      doGameOver(false);
    }
  }

  handleUnlocks(): void {
    if (this.isVictory && globalScene.gameMode.isClassic) {
      if (!globalScene.gameData.unlocks[Unlockables.ENDLESS_MODE]) {
        globalScene.phaseManager.unshiftNew("UnlockPhase", Unlockables.ENDLESS_MODE);
      }
      if (
        globalScene.getPlayerParty().filter(p => p.fusionSpecies).length > 0
        && !globalScene.gameData.unlocks[Unlockables.SPLICED_ENDLESS_MODE]
      ) {
        globalScene.phaseManager.unshiftNew("UnlockPhase", Unlockables.SPLICED_ENDLESS_MODE);
      }
      if (!globalScene.gameData.unlocks[Unlockables.MINI_BLACK_HOLE]) {
        globalScene.phaseManager.unshiftNew("UnlockPhase", Unlockables.MINI_BLACK_HOLE);
      }
      if (
        !globalScene.gameData.unlocks[Unlockables.EVIOLITE]
        && globalScene.getPlayerParty().some(p => speciesDataRegistry.hasEvolutions(p.getSpeciesForm(true).speciesId))
      ) {
        globalScene.phaseManager.unshiftNew("UnlockPhase", Unlockables.EVIOLITE);
      }
    }
  }


  awardFirstClassicCompletion(pokemon: Pokemon, forStarter = false): void {
    const speciesId = speciesDataRegistry.getSpecies(pokemon.species.speciesId);
    const starterId = forStarter ? speciesId.speciesId : speciesId.getRootSpeciesId();

    /* 本项目：用某只宝可梦通关，就把它的「可培养内容」全部解锁 ——
       所有性格、三个特性槽位（含隐藏特性）、全部蛋招式、官方基础异色形态。
       原版是靠缎带 / 反复通关慢慢攒的，这里一次给满。 */
    try {
      const sd = globalScene.gameData.starterData[starterId];
      if (sd) {
        /* 全部性格：natureAttr 是 1 << (nature + 1)，25 种性格占 bit 1..25 */
        sd.abilityAttr = AbilityAttr.ABILITY_1 | AbilityAttr.ABILITY_2 | AbilityAttr.ABILITY_HIDDEN;

        /* 全部蛋招式：speciesEggMoves 里该物种有几个就开几位 */
        const eggMoveTable = speciesEggMoves[starterId];
        if (eggMoveTable && eggMoveTable.length > 0) {
          sd.eggMoves = (1 << eggMoveTable.length) - 1;
        }
        console.info(
          "[game-over] 解锁", starterId, "特性位=", sd.abilityAttr,
          "蛋招式位=", sd.eggMoves, "蛋招式数=", eggMoveTable?.length ?? 0,
        );
      }

      /* 性格和异色记在 dexData 上。性格按 bit 1..25 全开 */
      const dexEntry = globalScene.gameData.dexData[starterId];
      if (dexEntry) {
        dexEntry.natureAttr |= (1 << 26) - 2;
      }

      /* 闪光 / 性别解锁必须写在 starterId 的图鉴条目上 ——
         初始选择界面走 getStarterData(starterId).dexEntry.caughtAttr 判断，
         写到 speciesId.speciesId（当前形态）会读不到。
         官方基础异色只开 NON_SHINY / SHINY / DEFAULT_VARIANT，
         不开 PokéRogue 自创的 VARIANT_2 / VARIANT_3。
         caughtAttr 是 BigInt，这里统一转一次，避免旧存档存成 number 时
         `|` 抛 TypeError 被外层 catch 吞掉。
         回滚：battle/_backup_game_over_unlock/game-over-phase.ts.bak */
      const shinyDex = globalScene.gameData.dexData[starterId];
      if (shinyDex) {
        const addAttrs =
          DexAttr.NON_SHINY
          | DexAttr.SHINY
          | DexAttr.DEFAULT_VARIANT
          | DexAttr.DEFAULT_FORM
          | DexAttr.MALE
          | DexAttr.FEMALE;
        shinyDex.caughtAttr = BigInt(shinyDex.caughtAttr ?? 0) | addAttrs;
      }

      /* 当前形态那份也顺手补上，图鉴页会按形态分开显示 */
      const formDex = globalScene.gameData.dexData[speciesId.speciesId];
      if (formDex && speciesId.speciesId !== starterId) {
        const addAttrs =
          DexAttr.NON_SHINY | DexAttr.SHINY | DexAttr.DEFAULT_VARIANT | DexAttr.DEFAULT_FORM;
        formDex.caughtAttr = BigInt(formDex.caughtAttr ?? 0) | addAttrs;
      }
    } catch (e) {
      console.warn("[game-over] 通关解锁失败", e);
    }

    const speciesRibbonCount = globalScene.gameData.incrementRibbonCount(speciesId, forStarter);
    // first time classic win, award voucher
    if (speciesRibbonCount === 1) {
      this.firstRibbons.push(speciesDataRegistry.getSpecies(pokemon.species.getRootSpeciesId(forStarter)));
    }
  }

  // TODO: Make function use existing getSessionSaveData() function and then modify the values from there.
  /**
   * Slightly modified version of {@linkcode GameData.getSessionSaveData}.
   * @returns A promise containing the {@linkcode SessionSaveData}
   */
  private async getRunHistoryEntry(): Promise<SessionSaveData> {
    const preWaveSessionData = await globalScene.gameData.getSession(globalScene.sessionSlotId);
    return {
      seed: globalScene.seed,
      playTime: globalScene.sessionPlayTime,
      gameMode: globalScene.gameMode.modeId,
      party: globalScene.getPlayerParty().map(p => new PokemonData(p)),
      enemyParty: globalScene.getEnemyParty().map(p => new PokemonData(p)),
      modifiers: preWaveSessionData
        ? preWaveSessionData.modifiers
        : globalScene.findModifiers(() => true).map(m => new PersistentModifierData(m, true)),
      enemyModifiers: preWaveSessionData
        ? preWaveSessionData.enemyModifiers
        : globalScene.findModifiers(() => true, false).map(m => new PersistentModifierData(m, false)),
      arena: new ArenaData(globalScene.arena),
      pokeballCounts: globalScene.pokeballCounts,
      money: Math.floor(globalScene.money),
      score: globalScene.score,
      waveIndex: globalScene.currentBattle.waveIndex,
      battleType: globalScene.currentBattle.battleType,
      trainer: globalScene.currentBattle.trainer ? new TrainerData(globalScene.currentBattle.trainer) : null,
      gameVersion: globalScene.game.config.gameVersion,
      timestamp: Date.now(),
      challenges: globalScene.gameMode.challenges.map(c => new ChallengeData(c)),
      mysteryEncounterType: globalScene.currentBattle.mysteryEncounter?.encounterType ?? -1,
      mysteryEncounterSaveData: globalScene.mysteryEncounterSaveData,
      playerFaints: globalScene.arena.playerFaints,
    } as SessionSaveData;
  }
}
