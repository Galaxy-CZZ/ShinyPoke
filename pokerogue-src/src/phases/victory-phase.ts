import { timedEventManager } from "#app/global-event-manager";
import { globalScene } from "#app/global-scene";
import { modifierTypes } from "#data/data-lists";
import { BattleType } from "#enums/battle-type";
import type { BattlerIndex } from "#enums/battler-index";
import { ClassicFixedBossWaves } from "#enums/fixed-boss-waves";
import { ModifierTier } from "#enums/modifier-tier";
import { handleMysteryEncounterVictory } from "#mystery-encounters/encounter-phase-utils";
import { PokemonPhase } from "#phases/pokemon-phase";
import { hasTrinityInParty, idolRunFlags } from "#system/idol-run-flags";

export class VictoryPhase extends PokemonPhase {
  public readonly phaseName = "VictoryPhase";

  /** If true, indicates that the phase is intended for EXP purposes only, and not to continue a battle to next phase */
  private readonly isExpOnly: boolean;

  constructor(battlerIndex: BattlerIndex | number, isExpOnly = false) {
    super(battlerIndex);

    this.isExpOnly = isExpOnly;
  }

  /**
   * 是否是「99 层打完就该收场」的假结局 4 分支。
   *
   * 条件是 25 层选 `wrong`、75 层选 `correct`、队伍里有豆豆鸽系 ——
   * 和 `resolveIdolEnding` 判成 `fake4` 的条件一致。
   */
  private isNoManoEnding(waveIndex: number): boolean {
    return (
      waveIndex === 99
      && globalScene.gameMode.isClassic
      && idolRunFlags.techIChoice === "wrong"
      && idolRunFlags.junChoice === "correct"
      && hasTrinityInParty(globalScene.getPlayerParty())
    );
  }

  public override start(): void {
    super.start();

    const isMysteryEncounter = globalScene.currentBattle.isBattleMysteryEncounter();

    // update Pokemon defeated count except for MEs that disable it
    if (!isMysteryEncounter || !globalScene.currentBattle.mysteryEncounter?.preventGameStatsUpdates) {
      globalScene.gameData.gameStats.pokemonDefeated++;
    }

    const expValue = this.getPokemon().getExpValue();
    globalScene.applyPartyExp(expValue, true);

    if (isMysteryEncounter) {
      handleMysteryEncounterVictory(false, this.isExpOnly);
      this.end();
      return;
    }

    // TODO: clean this up a bit - this shouldn't use `.find`; invert conditional and use early return
    if (
      !globalScene
        .getEnemyParty()
        .find(p => (globalScene.currentBattle.battleType === BattleType.WILD ? p.isOnField() : !p?.isFainted()))
      && !globalScene.phaseManager.hasPhaseOfType("TrainerVictoryPhase") // temporary hotfix
    ) {
      globalScene.phaseManager.pushNew("BattleEndPhase", true);
      if (globalScene.currentBattle.battleType === BattleType.TRAINER) {
        globalScene.phaseManager.pushNew("TrainerVictoryPhase");
      }

      const gameMode = globalScene.gameMode;
      const currentWaveIndex = globalScene.currentBattle.waveIndex;

      /* 假结局 4：25 层没听灯织的话时，99 层打完就进结局，不再往下走 100 层。
         这样「100 层没有真乃」这件事用不着单独做一段剧情，也不用判断结局是否已经播过。 */
      const isNoManoEnding = this.isNoManoEnding(currentWaveIndex);
      globalScene.currentBattle.endsAtHiori = isNoManoEnding;

      if (gameMode.isEndless || (!gameMode.isWaveFinal(currentWaveIndex) && !isNoManoEnding)) {
        globalScene.phaseManager.pushNew("EggLapsePhase");
        if (gameMode.isClassic) {
          switch (currentWaveIndex) {
            case ClassicFixedBossWaves.EVIL_BOSS_2:
              // Should get Lock Capsule on 165 before shop phase so it can be used in the rewards shop
              globalScene.phaseManager.pushNew("ModifierRewardPhase", modifierTypes.LOCK_CAPSULE);
              break;
          }

          // Get event modifiers for this wave
          const fixedRewards = timedEventManager.getFixedBattleEventRewards(currentWaveIndex);

          for (const fixedReward of fixedRewards) {
            let reward = fixedReward;
            const existingItem = globalScene.modifiers.find(m => m.type.id === reward);
            if (existingItem && existingItem.getStackCount() + 1 > existingItem.getMaxStackCount()) {
              const tier = existingItem.type.getOrInferTier();
              if (!tier) {
                console.warn(`Modifier ${reward} is at max stacks but has no tier.`);
                break;
              }
              reward = `${ModifierTier[tier]}_BALL` as keyof typeof modifierTypes;
            }
            globalScene.phaseManager.pushNew("ModifierRewardPhase", modifierTypes[reward]);
          }
        }

        if (currentWaveIndex % 10) {
          globalScene.phaseManager.pushNew(
            "SelectModifierPhase",
            undefined,
            undefined,
            gameMode.getFixedBattle(currentWaveIndex)?.customModifierRewardSettings,
          );
        } else if (gameMode.isDaily) {
          globalScene.phaseManager.pushNew("ModifierRewardPhase", modifierTypes.EXP_CHARM);
          if (currentWaveIndex > 10 && !gameMode.isWaveFinal(currentWaveIndex)) {
            globalScene.phaseManager.pushNew("ModifierRewardPhase", modifierTypes.GOLDEN_POKEBALL);
          }
        } else {
          const superExpWave = gameMode.isEndless ? 10 : globalScene.offsetGym ? 0 : 20;
          if (gameMode.isEndless && currentWaveIndex === 10) {
            globalScene.phaseManager.pushNew("ModifierRewardPhase", modifierTypes.EXP_SHARE);
          }
          if (gameMode.isClassic && currentWaveIndex === 10) {
            globalScene.phaseManager.pushNew("ModifierRewardPhase", modifierTypes.EXP_CHARM);
          }
          if (currentWaveIndex <= 750 && (currentWaveIndex <= 500 || currentWaveIndex % 30 === superExpWave)) {
            globalScene.phaseManager.pushNew(
              "ModifierRewardPhase",
              currentWaveIndex % 30 !== superExpWave || currentWaveIndex > 250
                ? modifierTypes.EXP_CHARM
                : modifierTypes.SUPER_EXP_CHARM,
            );
          }
          /* 本项目没有捕获机制，每 50 层的黄金精灵球去掉。
             经典模式每 10 层只发经验护符（见上面那段）。 */
          if (gameMode.isEndless && !(currentWaveIndex % 50)) {
            globalScene.phaseManager.pushNew(
              "ModifierRewardPhase",
              currentWaveIndex % 250 ? modifierTypes.VOUCHER_PLUS : modifierTypes.VOUCHER_PREMIUM,
            );
            globalScene.phaseManager.pushNew("AddEnemyBuffModifierPhase");
          }
        }

        if (gameMode.hasRandomBiomes || globalScene.isNewBiome()) {
          globalScene.phaseManager.pushNew("SelectBiomePhase");
        }

        globalScene.phaseManager.pushNew("NewBattlePhase");
      } else {
        globalScene.currentBattle.battleType = BattleType.CLEAR;
        globalScene.score += gameMode.getClearScoreBonus();
        globalScene.updateScoreText();
        globalScene.phaseManager.pushNew("GameOverPhase", true);
      }
    }

    this.end();
  }
}
