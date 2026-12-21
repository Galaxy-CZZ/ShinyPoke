import type { Battle, TurnCommand } from "#app/battle";
import { globalScene } from "#app/global-scene";
import { EncoreTag } from "#data/battler-tags";
import { allMoves } from "#data/data-lists";
import { BattlerIndex } from "#enums/battler-index";
import { BattlerTagType } from "#enums/battler-tag-type";
import { Command } from "#enums/command";
import { MoveCategory } from "#enums/move-category";
import { MoveId } from "#enums/move-id";
import { MoveTarget } from "#enums/move-target";
import { MoveUseMode } from "#enums/move-use-mode";
import { Stat } from "#enums/stat";
import { TrainerType } from "#enums/trainer-type";
import type { EnemyPokemon, Pokemon } from "#field/pokemon";
import { getMoveTargets } from "#moves/move-utils";
import type { TurnMove } from "#types/turn-move";

// Enable coordinated doubles AI for late-game idol double battles (waves 82-100).
const profiles = [
  { wave: 82, trainer: TrainerType.IDOL_KOITO, guardWeight: 1, koBonus: 1.1 },
  { wave: 84, trainer: TrainerType.IDOL_MADOKA, guardWeight: 1, koBonus: 1.1 },
  { wave: 86, trainer: TrainerType.IDOL_TORU, guardWeight: 1, koBonus: 1.1 },
  { wave: 88, trainer: TrainerType.IDOL_HINANA, guardWeight: 1, koBonus: 1.1 },
  { wave: 93, trainer: TrainerType.IDOL_KOGANE, guardWeight: 1, koBonus: 1.1 },
  { wave: 98, trainer: TrainerType.IDOL_MEGURU, guardWeight: 1, koBonus: 1.1 },
  { wave: 100, trainer: TrainerType.IDOL_MANO, guardWeight: 1, koBonus: 1.1 },
];

export function profileFor(wave: number, trainer: TrainerType | undefined) {
  return profiles.find(p => p.wave === wave && p.trainer === trainer);
}

// A switch swaps party positions. Reusing the same index would send the first
// outgoing Pokémon straight back into the second slot.
export function availableReserves(scores: [number, number][], partner: TurnCommand | null) {
  return partner?.command === Command.POKEMON ? scores.filter(([slot]) => slot !== partner.cursor) : scores;
}

export interface Choice {
  action: TurnMove;
  hits: number[]; // Fractions of the current HP of each opponent, in field order.
  collateral: number;
  value: number;
  guarding: boolean;
}

export function choosePair(left: Choice[], right: Choice[], koBonus: number) {
  let best: [Choice, Choice] | undefined;
  let high = -Infinity;
  for (const a of left) {
    for (const b of right) {
      if (a.guarding && b.guarding) continue;
      let score = a.value + b.value;
      for (let i = 0; i < a.hits.length; i++) {
        const combined = a.hits[i] + b.hits[i];
        score += Math.min(1, combined) + (combined >= 1 ? koBonus : 0);
      }
      // Avoid hitting an exposed partner, particularly if it would be knocked out.
      if (!b.guarding) score -= a.collateral * 2.5;
      if (!a.guarding) score -= b.collateral * 2.5;
      if (score > high) {
        best = [a, b];
        high = score;
      }
    }
  }
  return best;
}

// Estimate pressure using visible typing, speed and HP. Never inspect player commands or move lists.
function pressure(user: EnemyPokemon, foes: Pokemon[]) {
  let danger = 0;
  for (const foe of foes) {
    const fast = foe.getEffectiveStat(Stat.SPD) >= user.getEffectiveStat(Stat.SPD);
    const multiplier = Math.max(
      ...foe
        .getTypes({ useIllusion: true })
        .map(type => user.getAttackTypeEffectiveness(type, { source: foe, simulated: true })),
    );
    danger += (fast ? 0.28 : 0.14) * Math.min(2, multiplier);
  }
  return Math.min(1.35, danger / Math.max(0.25, user.hp / user.getMaxHp()));
}

function candidates(
  user: EnemyPokemon,
  partner: EnemyPokemon,
  foes: Pokemon[],
  original: TurnMove,
  guardWeight: number,
) {
  const options: Choice[] = [];
  const previous = user.getLastXMoves(1)[0]?.move;
  const potential = pressure(user, foes);
  for (const slot of user.getMoveset()) {
    if (!slot?.isUsable(user, false, true)[0]) continue;
    const move = slot.getMove();
    const id = slot.moveId;
    if (move.isUnimplemented) continue;
    const base = { hits: foes.map(() => 0), collateral: 0, guarding: false };
    if (id === MoveId.PROTECT) {
      if (
        previous
        && (allMoves[previous].hasAttr("ProtectAttr")
          || previous === MoveId.WIDE_GUARD
          || previous === MoveId.QUICK_GUARD)
      )
        continue;
      options.push({
        ...base,
        guarding: true,
        value: guardWeight * (potential - 0.45),
        action: { move: id, targets: [user.getBattlerIndex()], useMode: MoveUseMode.NORMAL },
      });
      continue;
    }
    // Leave utility targeting, special moves and their conditions to the original AI.
    if (
      move.category === MoveCategory.STATUS
      || move.power <= 0
      || ![
        MoveTarget.OTHER,
        MoveTarget.NEAR_OTHER,
        MoveTarget.NEAR_ENEMY,
        MoveTarget.ALL_NEAR_ENEMIES,
        MoveTarget.ALL_ENEMIES,
        MoveTarget.ALL_NEAR_OTHERS,
        MoveTarget.ALL_OTHERS,
      ].includes(move.moveTarget)
    ) {
      if (original.move === id) options.push({ ...base, action: original, value: 0.85 });
      continue;
    }
    const { targets, multiple } = getMoveTargets(user, id);
    if (!targets.length || globalScene.arena.isMoveWeatherCancelled(user, move)) continue;
    const damage = (target: Pokemon) => {
      const amount = target.getAttackDamage({
        source: user,
        move,
        simulated: true,
        ignoreAbility: target.isPlayer() && !target.waveData.abilityRevealed,
        ignoreAllyAbility: target.isPlayer() && !target.getAlly()?.waveData.abilityRevealed,
      }).damage;
      return Math.min(1, Math.max(0, amount / target.hp));
    };
    for (const group of multiple ? [targets] : targets.map(index => [index])) {
      const active = foes.filter(p => group.includes(p.getBattlerIndex()));
      if (
        !active.length
        || globalScene.arena.isMoveTerrainCancelled(user, group, move)
        || !active.some(p => move.applyConditions(user, p, -1))
      )
        continue;
      const hits = foes.map(p => (active.includes(p) ? damage(p) : 0));
      if (!hits.some(Boolean)) continue;
      const collateral = group.includes(partner.getBattlerIndex()) ? damage(partner) : 0;
      const accuracy = move.accuracy <= 0 ? 1 : Math.min(1, move.accuracy / 100);
      const value =
        (id === original.move ? 0.06 : 0)
        + (move.priority > 0 ? 0.12 : 0)
        - (1 - accuracy) * 1.4
        + (move.priority > 0 && potential > 1 ? 0.2 : 0);
      options.push({
        action: { move: id, targets: group, useMode: MoveUseMode.NORMAL },
        hits,
        value,
        collateral,
        guarding: false,
      });
    }
  }
  return options;
}

export function coordinateDoubles(battle: Battle): void {
  const profile = profileFor(battle.waveIndex, battle.trainer?.config.trainerType);
  if (!profile || !battle.double) return;
  const left = battle.turnCommands[BattlerIndex.ENEMY];
  const right = battle.turnCommands[BattlerIndex.ENEMY_2];
  if (
    !left?.move
    || !right?.move
    || [left, right].some(
      c =>
        c.skip
        || c.command !== Command.FIGHT
        || c.move?.useMode !== MoveUseMode.NORMAL
        || c.move.move === MoveId.STRUGGLE,
    )
  )
    return;
  const [a, b] = globalScene.getEnemyField();
  const foes = globalScene.getPlayerField().filter(p => p?.isActive(true));
  if (
    !foes.length
    || [a, b].some(
      p => !p?.isActive(true) || p.getMoveQueue().length || p.getTag(EncoreTag) || p.getTag(BattlerTagType.RECHARGING),
    )
  )
    return;
  const plan = choosePair(
    candidates(a, b, foes, left.move, profile.guardWeight),
    candidates(b, a, foes, right.move, profile.guardWeight),
    profile.koBonus,
  );
  if (!plan) return;
  left.move = plan[0].action;
  right.move = plan[1].action;
}
