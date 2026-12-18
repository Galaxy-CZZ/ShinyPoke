import { applyAbAttrs } from "#abilities/apply-ab-attrs";
import { globalScene } from "#app/global-scene";
import { BattleType } from "#enums/battle-type";
import { LapsingPersistentModifier, LapsingPokemonHeldItemModifier } from "#modifiers/modifier";
import { BattlePhase } from "#phases/battle-phase";
import { IDOL_BATTLE_LINEUPS } from "#data/trainers/idol-battle-lineup";
import { randSeedInt } from "#utils/common";

function isIdolTrainerWave(waveIndex: number): boolean {
  return IDOL_BATTLE_LINEUPS[waveIndex] !== undefined;
}

export class BattleEndPhase extends BattlePhase {
  public readonly phaseName = "BattleEndPhase";

  /** Whether the player is considered to have won the battle. */
  public isVictory: boolean;

  constructor(isVictory: boolean) {
    super();

    this.isVictory = isVictory;
  }

  public override start(): void {
    super.start();

    const { currentBattle, gameData, gameMode, phaseManager } = globalScene;
    const { enemyFaints, successfulRun, trainer, waveIndex } = currentBattle;
    const { gameStats } = gameData;
    const { isEndless } = gameMode;

    // cull any extra `BattleEnd` phases from the queue.
    this.isVictory ||= phaseManager.hasPhaseOfType("BattleEndPhase", (phase: BattleEndPhase) => phase.isVictory);
    phaseManager.removeAllPhasesOfType("BattleEndPhase");

    gameStats.battles++;
    if (isEndless && waveIndex + 1 > gameStats.highestEndlessWave) {
      gameStats.highestEndlessWave = waveIndex + 1;
    }

    if (this.isVictory) {
      currentBattle.addBattleScore();

      if (trainer) {
        gameStats.trainersDefeated++;
      }

      /* 本项目：打完偶像 → 不走三选一，改成从对方队伍里挑一只。
         收服界面由 TrainerVictoryPhase 的 end 触发（见 trainer-victory-phase.ts），
         以保证「你击败了XX！」→ 选宝可梦 → 台词 的顺序。 */

      /* 本项目：每一波结束都把全队回满 —— HP / PP / 异常状态 / 能力变化 / 太晶化，
         包括这一波里倒下的。先顶层清掉倒地状态再补 HP，避免 UI 还按濒死渲染。

         太晶化额度也从「每区域 1 次」改成「每场战斗 1 次」，所以这里一起归零；
         `resetTera()` 清掉 `isTerastallized` 并触发外观恢复，保证上一场太晶过的
         宝可梦这一场不带太晶状态，不会出现「上一次那只还亮着 + 这次又太晶另一只」。 */
      globalScene.arena.playerTerasUsed = 0;
      for (const pokemon of globalScene.getPlayerParty()) {
        const wasFainted = pokemon.isFainted();
        pokemon.hp = pokemon.getMaxHp();
        pokemon.resetStatus(true, false, false, true);
        pokemon.resetTera();
        for (const move of pokemon.moveset) {
          move.ppUsed = 0;
        }
        if (pokemon.summonData) {
          pokemon.summonData.statStages = [0, 0, 0, 0, 0, 0, 0];
          if (wasFainted) {
            /* 倒在场上过的宝可梦要清掉残留的召唤数据，不然图标还是灰的 */
            pokemon.resetSummonData();
          }
        }
        pokemon.updateInfo(true);
      }
    }

    // Endless graceful end
    if (isEndless && waveIndex >= 5850) {
      phaseManager.clearPhaseQueue();
      phaseManager.unshiftNew("GameOverPhase", true);
    }

    /*
    Required for Pickup to function correctly due to `BattleScene#canTransferHeldItemModifier`,
    because that method returns `false` if all of the following is true:
    - the last item in a stack would be taken
    - the item has a pokemon source
    - the item no longer exists in the list of items attached to `BattleScene`

    By setting the `pokemonId` field to `-1`, the id won't resolve to a pokemon,
    making the item no longer have a pokemon source, allowing `canTransferHeldItemModifier` to return `true`.
    */
    // TODO: this probably isn't relevant post-item rework, double check after merging
    for (const item of currentBattle.postBattleLoot) {
      item.pokemonId = -1;
    }

    for (const pokemon of globalScene.getPokemonAllowedInBattle()) {
      applyAbAttrs("PostBattleAbAttr", { pokemon, victory: this.isVictory });
    }

    if (currentBattle.moneyScattered) {
      currentBattle.pickUpScatteredMoney();
    }

    globalScene.clearEnemyHeldItemModifiers();

    /* 本项目：偶像战的收服界面要用敌方队伍，那时它们在 TrainerVictoryPhase 之后
       还没被消费，所以这里先留着，等 IdolRecruitPhase 结束后再统一清理。 */
    // 终战不进入招募，敌方队伍在此按普通战斗的方式清理。
    const keepEnemyPartyForRecruit =
      this.isVictory && currentBattle.battleType !== BattleType.CLEAR && isIdolTrainerWave(currentBattle.waveIndex);

    if (!keepEnemyPartyForRecruit) {
      for (const p of globalScene.getEnemyParty()) {
        try {
          p.destroy();
        } catch {
          console.warn("Unable to destroy stale pokemon object in BattleEndPhase:", p);
        }
      }
    }

    const lapsingModifiers = globalScene.findModifiers(
      m => m instanceof LapsingPersistentModifier || m instanceof LapsingPokemonHeldItemModifier,
    ) as (LapsingPersistentModifier | LapsingPokemonHeldItemModifier)[];
    for (const m of lapsingModifiers) {
      const args: any[] = [];
      if (m instanceof LapsingPokemonHeldItemModifier) {
        args.push(globalScene.getPokemonById(m.pokemonId));
      }
      if (!m.lapse(...args)) {
        globalScene.removeModifier(m);
      }
    }

    globalScene.updateModifiers();
    if (!this.isVictory && !phaseManager.hasPhaseOfType("SelectModifierPhase") && !successfulRun) {
      if (enemyFaints > 0) {
        phaseManager.unshiftNew("SelectModifierPhase");
      } else {
        phaseManager.unshiftNew("SelectModifierPhase", 0, undefined, { fillRemaining: false, rerollMultiplier: -1 });
      }
    }
    this.end();
  }
}
