/**
 * 同一波次的额外阵容变体。
 *
 * 编排表里同一个轮次填了多行时，第一行进 `IDOL_BATTLE_LINEUPS`，
 * 其余按 "轮次-序号" 排在这里（35-1 就是 35 层的第二套）。
 * 由 `battle/scripts/_gen_lineup.py` 生成，不要手改。
 */
import { AbilityId } from "#enums/ability-id";
import { MoveId } from "#enums/move-id";
import { PokemonType } from "#enums/pokemon-type";
import { SpeciesId } from "#enums/species-id";
import type { IdolBattleLineup } from "#data/trainers/idol-battle-lineup";

export const IDOL_VARIANT_LINEUPS: Readonly<Record<string, IdolBattleLineup>> = {
  /* ── 第 35 波 ── */
  "35-1": {
    teraSpecies: SpeciesId.SHEDINJA,
    teraType: PokemonType.ELECTRIC,
    fillerTypes: [PokemonType.BUG],
    ace1: {
      species: SpeciesId.SHEDINJA,
      ability: AbilityId.WONDER_GUARD,
    },
    extra: [
      {
        species: SpeciesId.VIKAVOLT,
        ability: AbilityId.LEVITATE,
      },
      {
        species: SpeciesId.NINJASK,
        ability: AbilityId.SPEED_BOOST,
      },
    ],
  },
};
