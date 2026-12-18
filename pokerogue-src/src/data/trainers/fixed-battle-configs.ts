import { FixedBattleConfig } from "#app/battle";
import { IDOL_BATTLE_VARIANTS } from "#data/trainers/idol-battle-lineup";
import { BattleType } from "#enums/battle-type";
import { ClassicFixedBossWaves } from "#enums/fixed-boss-waves";
import { TrainerType } from "#enums/trainer-type";
import { TrainerVariant } from "#enums/trainer-variant";
import { Trainer } from "#field/trainer";

export interface FixedBattleConfigs {
  [key: number]: FixedBattleConfig;
}

/**
 * 建一场偶像战。
 *
 * 单打还是双打由编排表的「对战形式」列决定（生成到 `IDOL_BATTLE_VARIANTS`）：
 * 留空时按偶像数量推断，两个偶像就是双打；单偶像也可能双打，填「双打」即可覆盖。
 */
function idol(wave: number, type: TrainerType): FixedBattleConfig {
  const isDouble = IDOL_BATTLE_VARIANTS[wave] === "double";
  const variant = isDouble ? TrainerVariant.DOUBLE : TrainerVariant.DEFAULT;
  return new FixedBattleConfig()
    .setBattleType(BattleType.TRAINER)
    /* 必须显式 setDouble —— handleFixedBattle 会把它当作 forcedDouble 传给
       checkIsDouble，不设的话偶像战永远按单打开场。 */
    .setDouble(isDouble)
    .setGetTrainerFunc(() => new Trainer(type, variant));
}

/**
 * 固定偶像战波次，按 `battle/scripts/剧本大纲.docx` 重新布局。
 *
 *   5   真乃          序章，托付豆豆鸽
 *   8   甘奈 & 甜花    双打教程
 *   15  冬优子         幼年形态，不认识制作人
 *   20  日花 & 叶月    叶月变狼人，拉人双打
 *   25  灯织          「预言家」，给太晶珠，有剧情选项
 *   30  阳希          一般系馆主，画家
 *   35  朝日          虫系馆主
 *   40  结华          水系馆主
 *   43  雾子          幽灵系馆主
 *   47  咲耶          超能系馆主
 *   50  摩美美        毒系馆主，给 MEGA 石
 *   54  路加          恶系馆主
 *   60  夏叶          格斗系馆主
 *   62  凛世          冰系馆主
 *   65  树里          电系馆主
 *   68  智代子        妖精系馆主
 *   70  果穗          火系馆主，给极巨腕带
 *   75  巡            「美国人」，有剧情选项
 *   82  小糸          四天王·钢
 *   84  円香          四天王·龙
 *   86  透            四天王·草
 *   88  雏菜          四天王·岩石
 *   93  恋钟          冠军
 *   98  巡            最终战
 *   99  灯织          最终战
 *   100 真乃          最终 Boss
 *
 * 单/双打由编排表控制，这里不再硬编码。
 */
export const classicFixedBattles: FixedBattleConfigs = {
  /* 序章 */
  [ClassicFixedBossWaves.TOWN_YOUNGSTER]: idol(5, TrainerType.IDOL_MANO),
  [ClassicFixedBossWaves.RIVAL_1]: idol(8, TrainerType.IDOL_AMANA),

  /* 序章之后、道馆巡礼之前 */
  [ClassicFixedBossWaves.IDOL_15]: idol(15, TrainerType.IDOL_FUYUKO),
  [ClassicFixedBossWaves.IDOL_20]: idol(20, TrainerType.IDOL_HAZUKI),

  /* 25 层：灯织，给太晶珠，剧情选项 */
  [ClassicFixedBossWaves.IDOL_25]: idol(25, TrainerType.IDOL_HIORI),

  /* 道馆巡礼 */
  [ClassicFixedBossWaves.IDOL_30]: idol(30, TrainerType.IDOL_HARUKI),
  [ClassicFixedBossWaves.IDOL_35]: idol(35, TrainerType.IDOL_ASAHI),
  [ClassicFixedBossWaves.IDOL_40]: idol(40, TrainerType.IDOL_YUIKA),
  [ClassicFixedBossWaves.IDOL_43]: idol(43, TrainerType.IDOL_KIRIKO),
  [ClassicFixedBossWaves.IDOL_47]: idol(47, TrainerType.IDOL_SAKUYA),

  /* 50 层：摩美美，给 MEGA 石 */
  [ClassicFixedBossWaves.IDOL_50]: idol(50, TrainerType.IDOL_MAMIMI),
  [ClassicFixedBossWaves.IDOL_54]: idol(54, TrainerType.IDOL_LUCA),

  [ClassicFixedBossWaves.IDOL_60]: idol(60, TrainerType.IDOL_NATSUHA),
  [ClassicFixedBossWaves.IDOL_62]: idol(62, TrainerType.IDOL_RINZE),
  [ClassicFixedBossWaves.IDOL_65]: idol(65, TrainerType.IDOL_JURI),
  [ClassicFixedBossWaves.IDOL_68]: idol(68, TrainerType.IDOL_CHIYOKO),

  /* 70 层：果穗，给极巨腕带 */
  [ClassicFixedBossWaves.IDOL_70]: idol(70, TrainerType.IDOL_KAHO),

  /* 75 层：巡，剧情选项 */
  [ClassicFixedBossWaves.IDOL_75]: idol(75, TrainerType.IDOL_MEGURU),

  /* noctchill 四天王 */
  [ClassicFixedBossWaves.IDOL_82]: idol(82, TrainerType.IDOL_KOITO),
  [ClassicFixedBossWaves.IDOL_84]: idol(84, TrainerType.IDOL_MADOKA),
  [ClassicFixedBossWaves.IDOL_86]: idol(86, TrainerType.IDOL_TORU),
  [ClassicFixedBossWaves.IDOL_88]: idol(88, TrainerType.IDOL_HINANA),

  /* 冠军 */
  [ClassicFixedBossWaves.IDOL_93]: idol(93, TrainerType.IDOL_KOGANE),

  /* 最终殿堂 */
  [ClassicFixedBossWaves.IDOL_98]: idol(98, TrainerType.IDOL_MEGURU),
  [ClassicFixedBossWaves.IDOL_99]: idol(99, TrainerType.IDOL_HIORI),
  [ClassicFixedBossWaves.IDOL_100]: idol(100, TrainerType.IDOL_MANO),
};
