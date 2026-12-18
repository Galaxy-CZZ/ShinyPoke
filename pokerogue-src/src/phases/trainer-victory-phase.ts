import { audioManager } from "#app/global-audio-manager";
import { timedEventManager } from "#app/global-event-manager";
import { globalScene } from "#app/global-scene";
import { modifierTypes } from "#data/data-lists";
import { getCharVariantFromDialogue } from "#data/dialogue";
import { BattleType } from "#enums/battle-type";
import { BiomeId } from "#enums/biome-id";
import { TrainerSlot } from "#enums/trainer-slot";
import { TrainerType } from "#enums/trainer-type";
import { BattlePhase } from "#phases/battle-phase";
import { IDOL_TRAINER_TYPES } from "#trainers/trainer-config";
import { achvs } from "#system/achv";
import { vouchers } from "#system/voucher";
import { randSeedItem } from "#utils/common";
import i18next from "i18next";

export class TrainerVictoryPhase extends BattlePhase {
  public readonly phaseName = "TrainerVictoryPhase";
  start() {
    globalScene.disableMenu = true;

    // 终战已由 VictoryPhase 排好 GameOverPhase。保留队列占位防止双打重复结算，
    // 直接按战斗结束时的队伍判定结局，不再插入领奖、招募或普通战后对白。
    const battle = globalScene.currentBattle;
    if (globalScene.gameMode.isClassic && battle.battleType === BattleType.CLEAR
      && (battle.endsAtHiori || battle.waveIndex === 100)) {
      this.end();
      return;
    }

    const victoryBgm = globalScene.currentBattle.trainer?.config.victoryBgm;
    if (victoryBgm === "victory_rogue") {
      // 改版没有这首胜利曲。角色曲淡出后进入招募与战后剧情。
      audioManager.fadeOutBgm(400);
    } else {
      audioManager.playBgm(victoryBgm);
    }

    globalScene.phaseManager.unshiftNew("MoneyRewardPhase", globalScene.currentBattle.trainer?.config.moneyMultiplier!); // TODO: is this bang correct?

    const modifierRewardFuncs = globalScene.currentBattle.trainer?.config.modifierRewardFuncs!; // TODO: is this bang correct?
    for (const modifierRewardFunc of modifierRewardFuncs) {
      globalScene.phaseManager.unshiftNew("ModifierRewardPhase", modifierRewardFunc);
    }

    const trainerType = globalScene.currentBattle.trainer?.config.trainerType!; // TODO: is this bang correct?
    // Validate Voucher for boss trainers
    if (
      Object.hasOwn(vouchers, TrainerType[trainerType])
      && !globalScene.validateVoucher(vouchers[TrainerType[trainerType]])
      && globalScene.currentBattle.trainer?.config.isBoss
    ) {
      if (timedEventManager.getUpgradeUnlockedVouchers()) {
        globalScene.phaseManager.unshiftNew(
          "ModifierRewardPhase",
          [
            modifierTypes.VOUCHER_PLUS,
            modifierTypes.VOUCHER_PLUS,
            modifierTypes.VOUCHER_PLUS,
            modifierTypes.VOUCHER_PREMIUM,
          ][vouchers[TrainerType[trainerType]].voucherType],
        );
      } else {
        globalScene.phaseManager.unshiftNew(
          "ModifierRewardPhase",
          [modifierTypes.VOUCHER, modifierTypes.VOUCHER, modifierTypes.VOUCHER_PLUS, modifierTypes.VOUCHER_PREMIUM][
            vouchers[TrainerType[trainerType]].voucherType
          ],
        );
      }
    }
    // Breeders in Space achievement
    if (
      globalScene.arena.biomeId === BiomeId.SPACE
      && (trainerType === TrainerType.BREEDER || trainerType === TrainerType.EXPERT_POKEMON_BREEDER)
    ) {
      globalScene.validateAchv(achvs.BREEDERS_IN_SPACE);
    }

    globalScene.ui.showText(
      i18next.t("battle:trainerDefeated", {
        trainerName: globalScene.currentBattle.trainer?.getName(TrainerSlot.NONE, true),
      }),
      null,
      () => {
        /* 本项目：偶像战把败北台词挪到收服之后再播，
           这里只负责把收服界面推进队列 */
        const idolType = globalScene.currentBattle.trainer?.config?.trainerType;
        if (idolType != null && IDOL_TRAINER_TYPES.includes(idolType)) {
          globalScene.phaseManager.unshiftNew("IdolRecruitPhase");
          this.end();
          return;
        }

        const victoryMessages = globalScene.currentBattle.trainer?.getVictoryMessages()!; // TODO: is this bang correct?
        let message: string;
        globalScene.executeWithSeedOffset(
          () => (message = randSeedItem(victoryMessages)),
          globalScene.currentBattle.waveIndex,
        );
        message = message!; // tell TS compiler it's defined now

        const showMessage = () => {
          const originalFunc = showMessageOrEnd;
          showMessageOrEnd = () =>
            globalScene.ui.showDialogue(
              message,
              globalScene.currentBattle.trainer?.getName(TrainerSlot.TRAINER, true),
              null,
              originalFunc,
            );

          showMessageOrEnd();
        };
        let showMessageOrEnd = () => this.end();
        if (victoryMessages?.length > 0) {
          if (globalScene.currentBattle.trainer?.config.hasCharSprite && !globalScene.ui.shouldSkipDialogue(message)) {
            const originalFunc = showMessageOrEnd;
            showMessageOrEnd = () =>
              globalScene.charSprite.hide().then(() => globalScene.hideFieldOverlay(250).then(() => originalFunc()));
            globalScene
              .showFieldOverlay(500)
              .then(() =>
                globalScene.charSprite
                  .showCharacter(
                    globalScene.currentBattle.trainer?.getKey()!,
                    getCharVariantFromDialogue(victoryMessages[0]),
                  )
                  .then(() => showMessage()),
              ); // TODO: is this bang correct?
          } else {
            showMessage();
          }
        } else {
          showMessageOrEnd();
        }
      },
      null,
      true,
    );

    this.showEnemyTrainer();
  }

}
