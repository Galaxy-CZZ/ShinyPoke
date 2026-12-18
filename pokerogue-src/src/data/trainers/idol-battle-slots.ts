import type { PartyMemberStrength } from "#enums/party-member-strength";
import { TrainerType } from "#enums/trainer-type";

/**
 * 一个偶像固定战的槽位。
 *
 * 全部字段都可留空 —— 留空表示「随机偶像 + 默认队伍」。
 * 等具体设计定下来，逐项填即可，不需要改任何逻辑代码。
 *
 * @example
 * ```ts
 * { idol: TrainerType.IDOL_MANO, partySize: 2, strength: PartyMemberStrength.AVERAGE }
 * ```
 */
export interface IdolBattleSlot {
  /** 指定哪位偶像；不填则该位置随机 */
  idol?: TrainerType;
  /** 对方队伍只数；不填用 3 */
  partySize?: number;
  /** 队伍强度档位；不填用 AVERAGE */
  strength?: PartyMemberStrength;
  /** 是否强制双打 */
  double?: boolean;
}

/**
 * 30 个特殊固定战的槽位表。
 *
 * 下标即「第几个固定战」（0 起），顺序与 {@link IDOL_BATTLE_WAVES} 一一对应。
 * 目前全部为 `null`，即所有固定战都用随机偶像 + 默认配置。
 */
export const IDOL_BATTLE_SLOTS: (IdolBattleSlot | null)[] = [
  // 01
  null,
  // 02
  null,
  // 03
  null,
  // 04
  null,
  // 05
  null,
  // 06
  null,
  // 07
  null,
  // 08
  null,
  // 09
  null,
  // 10
  null,
  // 11
  null,
  // 12
  null,
  // 13
  null,
  // 14
  null,
  // 15
  null,
  // 16
  null,
  // 17
  null,
  // 18
  null,
  // 19
  null,
  // 20
  null,
  // 21
  null,
  // 22
  null,
  // 23
  null,
  // 24
  null,
  // 25
  null,
  // 26
  null,
  // 27
  null,
  // 28
  null,
  // 29
  null,
  // 30
  null,
];

/** 30 个偶像固定战所在波次（原版 21 个 + 新增 9 个） */
export const IDOL_BATTLE_WAVES: readonly number[] = [
  5, 8, 10, 15, 20, 25, 30, 35, 40, 45,
  50, 55, 60, 62, 64, 66, 70, 95, 112, 114,
  115, 145, 164, 165, 182, 184, 186, 188, 190, 195,
];

/** 由波次反查槽位下标；不在表里返回 -1 */
export function getIdolSlotIndex(waveIndex: number): number {
  return IDOL_BATTLE_WAVES.indexOf(waveIndex);
}

/** 按波次取槽位配置；没有配置返回 null */
export function getIdolBattleSlot(waveIndex: number): IdolBattleSlot | null {
  const idx = getIdolSlotIndex(waveIndex);
  if (idx < 0) {
    return null;
  }
  return IDOL_BATTLE_SLOTS[idx] ?? null;
}