import { globalScene } from "#app/global-scene";
import { speciesDataRegistry } from "#app/global-species-data-registry";
import { signatureSpecies } from "#balance/signature-species";
import { EntryHazardTag } from "#data/arena-tag";
import type { PokemonSpecies } from "#data/pokemon-species";
import { PokemonType } from "#enums/pokemon-type";
import { ArenaTagSide } from "#enums/arena-tag-side";
import { PartyMemberStrength } from "#enums/party-member-strength";
import { SpeciesId } from "#enums/species-id";
import { TeraAIMode } from "#enums/tera-ai-mode";
import { TrainerPoolTier } from "#enums/trainer-pool-tier";
import { PokemonMove } from "#moves/pokemon-move";
import { TrainerSlot } from "#enums/trainer-slot";
import { TrainerType } from "#enums/trainer-type";
import { IDOL_BATTLE_LINEUPS, type IdolAceSpec } from "#data/trainers/idol-battle-lineup";
import { IDOL_BGM_BY_WAVE } from "#data/trainers/idol-battle-bgm";
import { getActiveLineup } from "#data/trainers/idol-battle-variants";
import { TrainerVariant } from "#enums/trainer-variant";
import type { EnemyPokemon } from "#field/pokemon";
import type { PersistentModifier } from "#modifiers/modifier";
import type { TrainerConfig } from "#trainers/trainer-config";
import { IDOL_TRAINER_TYPES, trainerConfigs } from "#trainers/trainer-config";
import { TrainerPartyCompoundTemplate, TrainerPartyTemplate } from "#trainers/trainer-party-template";
import { getModifierTypeFuncById, ModifierTypeGenerator } from "#modifiers/modifier-type";
import { randSeedInt, randSeedItem } from "#utils/common";
import { getEnemyLevelFloor } from "#utils/pokemon-utils";
import { getRandomLocaleEntry } from "#utils/i18n";
import { toCamelCase } from "#utils/strings";
import i18next from "i18next";
import Phaser from "phaser";

/** 偶像高清立绘显示缩放（400x500 -> 48x60） */
/** 像素风立绘缩放（用户图 120x136、内容高约 120；
 *  乘 0.66 后内容约 79 单位，和原版 aaron 的 79 一致） */
/** 偶像立绘上移量（全身像素版底部对齐，不需要上移） */

/** 偶像战场像素立绘缩放（120x136 -> 66x75，底部对齐） */
const IDOL_PIXEL_SCALE = 0.55;

/**
 * 是否是偶像战。
 *
 * lineup 里配了阵容的波次算，训练家本身是偶像的也算 ——
 * 后者用于还没填表的波次，保证它们同样按偶像战规则走。
 */
function isIdolBattleWave(waveIndex: number, trainerType: TrainerType): boolean {
  if (IDOL_BATTLE_LINEUPS[waveIndex] !== undefined) {
    return true;
  }
  return IDOL_TRAINER_TYPES.includes(trainerType);
}

/**
 * 偶像战第 `waveIndex` 层的队伍规模。
 *
 * 前期偶像的阵容随剧情推进逐层变厚，25 层之后玩家已经满编六只，
 * 对面也一律六只。固定精灵优先，不够的用随机补位。
 */
function getIdolPartySize(waveIndex: number): number {
  if (waveIndex <= 5) {
    return 1;
  }
  if (waveIndex <= 8) {
    return 2;
  }
  if (waveIndex <= 15) {
    return 3;
  }
  if (waveIndex <= 20) {
    return 4;
  }
  if (waveIndex <= 25) {
    return 5;
  }
  return 6;
}

export class Trainer extends Phaser.GameObjects.Container {
  public config: TrainerConfig;
  public variant: TrainerVariant;
  public partyTemplateIndex: number;
  public partnerName: string;
  public nameKey: string;
  public partnerNameKey: string | undefined;
  public originalIndexes: { [key: number]: number } = {};
  private representedSpecies: Partial<Record<SpeciesId, SpeciesId[]>> = {};

  /**
   * Create a new Trainer.
   * @param trainerType - The {@linkcode TrainerType} for this trainer, used to determine
   * name, sprite, party contents and other details.
   * @param variant - The {@linkcode TrainerVariant} for this trainer (if any are available)
   * @param partyTemplateIndex - If provided, will override the trainer's party template with the given
   * version.
   * @param nameKey - If provided, will override the name key of the trainer
   * @param partnerNameKey - If provided, will override the
   * @param trainerConfigOverride - If provided, will override the trainer config for the given trainer type
   * @todo Review how many of these parameters we actually need
   */
  constructor(
    trainerType: TrainerType,
    variant: TrainerVariant,
    partyTemplateIndex?: number,
    nameKey?: string,
    partnerNameKey?: string,
    trainerConfigOverride?: TrainerConfig,
  ) {
    super(globalScene, -72, 80);
    this.config =
      trainerConfigOverride
      ?? (Object.hasOwn(trainerConfigs, trainerType)
        ? trainerConfigs[trainerType]
        : trainerConfigs[TrainerType.ACE_TRAINER]);

    this.variant = variant;
    this.partyTemplateIndex = Math.min(
      partyTemplateIndex === undefined ? randSeedItem(this.config.partyTemplates.map((_, i) => i)) : partyTemplateIndex,
      this.config.partyTemplates.length - 1,
    );
    // TODO: Rework this and add actual error handling for missing names
    const classKey = `trainersCommon:${toCamelCase(TrainerType[trainerType])}`;
    /* 偶像这些自定义训练家在 locale 里没有 trainersCommon 条目，
       原来会跳过整段名字初始化，导致 this.name 是空串、partnerName 是 undefined，
       getName(TRAINER_PARTNER) 就退化成主训练家的名字。
       这里补一条：没有 locale 条目时用 config.setName / setHasDouble 里写的名字。 */
    if (!i18next.exists(classKey, { returnObjects: true }) && this.config.name) {
      this.name = this.config.name;
      if (variant === TrainerVariant.DOUBLE && this.config.doubleOnly && this.config.nameDouble) {
        [this.name, this.partnerName] = this.config.nameDouble.split(" & ");
      }
    }
    if (i18next.exists(classKey, { returnObjects: true })) {
      if (nameKey) {
        this.nameKey = nameKey;
        this.name = i18next.t(nameKey);
      } else {
        const genderKey = i18next.exists(`${classKey}.male`)
          ? variant === TrainerVariant.FEMALE
            ? ".female"
            : ".male"
          : "";
        [this.nameKey, this.name] = getRandomLocaleEntry(`${classKey}${genderKey}`);
      }

      if (variant === TrainerVariant.DOUBLE) {
        if (this.config.doubleOnly) {
          if (partnerNameKey) {
            this.partnerNameKey = partnerNameKey;
            this.partnerName = i18next.t(this.partnerNameKey);
          } else {
            [this.name, this.partnerName] = this.name.split(" & ");
          }
        } else {
          const partnerGenderKey = i18next.exists(`${classKey}.female`) ? ".female" : "";
          [this.partnerNameKey, this.partnerName] = getRandomLocaleEntry(`${classKey}${partnerGenderKey}`);
        }
      }
    }

    switch (this.variant) {
      case TrainerVariant.FEMALE:
        if (!this.config.hasGenders) {
          variant = TrainerVariant.DEFAULT;
        }
        break;
      case TrainerVariant.DOUBLE:
        if (!this.config.hasDouble) {
          variant = TrainerVariant.DEFAULT;
        }
        break;
    }

    const getSprite = (hasShadow?: boolean, forceFemale?: boolean): Phaser.GameObjects.Sprite => {
      const key = this.config.battleSpriteKey(this.config.getSpriteKey(variant === TrainerVariant.FEMALE || forceFemale, this.isDouble()));
      /* 偶像的主资源就是像素图（120x136），战场直接用它 */
      const isIdol = key.startsWith("idol_");
      const spr = globalScene
        .addFieldSprite(0, 0, key)
        .setOrigin(0.5, 1)
        .setRenderNodeRole("Submitter", globalScene.spriteSubmitter, {
          tone: [0.0, 0.0, 0.0, 0.0],
          hasShadow: !!hasShadow,
        })
        .setRenderNodeRole("BatchHandler", globalScene.spriteBatchHandler);

      /* setOrigin(0.5, 1) 是底部对齐，缩放后脚仍然踩在圆台上 */
      if (isIdol) {
        spr.setScale(IDOL_PIXEL_SCALE);
      }
      return spr;
    };

    /* 偶像立绘不挂阴影：像素图的透明区域会被 shadow 填成黑框 */
    const isIdolPortrait = this.config.getSpriteKey(variant === TrainerVariant.FEMALE, this.isDouble()).startsWith("idol_");
    const sprite = getSprite(!isIdolPortrait);
    const tintSprite = getSprite();

    tintSprite.setVisible(false);

    this.add(sprite);
    this.add(tintSprite);

    /* 有 trainerTypeDouble 就说明是「两个不同训练家」的双打，需要两个立绘；
       原版的 doubleOnly 是「双人组合共用一张图」，那种不该画第二个 */
    if (variant === TrainerVariant.DOUBLE && this.config.trainerTypeDouble) {
      /* 搭档同样按偶像规则处理阴影：像素图透明区域会被 shadow 填成黑框 */
      const partnerSprite = getSprite(!isIdolPortrait, true);
      const partnerTintSprite = getSprite(false, true);

      partnerTintSprite.setVisible(false);

      /* 两人并排站在同一个水平面上，左右各让半个身位，间距约 44 单位 */
      sprite.x = -22;
      tintSprite.x = -22;
      partnerSprite.x = 22;
      partnerTintSprite.x = 22;

      this.add(partnerSprite);
      this.add(partnerTintSprite);
    }
  }

  /**
   * 决定队长第 `index` 只宝可梦属于哪个训练家槽位。
   *
   * 原版逻辑是 `!(index % 2) ? TRAINER : TRAINER_PARTNER` —— 这是给
   * 「两个训练家组队双打」（`trainerTypeDouble`）设计的。
   *
   * 但偶像战是**单个训练家双打**（`TrainerVariant.DOUBLE`，没有搭档类型），
   * 套上那条规则会把奇数位的宝可梦标成「第二个训练家」的成员，
   * 结果场上只能站一只，后备还有一堆出不来。
   *
   * 所以这里多一道 `config.trainerTypeDouble` 判断：只有真的有搭档训练家时
   * 才用交替槽位，否则全部归主训练家。
   */
  private getSlotForIndex(index: number): TrainerSlot {
    const hasPartnerTrainer = !!this.config.trainerTypeDouble;
    const slot = !this.isDouble() || !hasPartnerTrainer || !(index % 2)
      ? TrainerSlot.TRAINER
      : TrainerSlot.TRAINER_PARTNER;
    console.error(
      "[slot] index=", index,
      "isDouble=", this.isDouble(),
      "trainerTypeDouble=", this.config.trainerTypeDouble,
      "hasPartner=", hasPartnerTrainer,
      "-> slot=", slot,
    );
    return slot;
  }

  getKey(forceFemale?: boolean): string {
    return this.config.getSpriteKey(this.variant === TrainerVariant.FEMALE || forceFemale, this.isDouble());
  }

  /**
   * 双打搭档的立绘 key。
   *
   * 原版 `getKey(true)` 的 `true` 是「女性变体」，不是「搭档」，
   * 所以直接用 `getKey(!!i)` 填 sprites[1] 拿到的是主训练家的女性版。
   * 这里按 `trainerTypeDouble` 找搭档自己的 config 取 key。
   */
  getPartnerKey(): string {
    const partnerType = this.config.trainerTypeDouble;
    const partnerConfig = partnerType != null ? (trainerConfigs as any)?.[partnerType] : null;
    if (partnerConfig?.getSpriteKey) {
      return partnerConfig.getSpriteKey(false, this.isDouble());
    }
    return this.getKey(true);
  }

  /**
   * Returns the name of the trainer based on the provided trainer slot and the option to include a title.
   * @param trainerSlot - The slot to determine which name to use; default `TrainerSlot.NONE`
   * @param includeTitle - Whether to include the title in the returned name; default `false`
   * @returns - The formatted name of the trainer
   */
  getName(trainerSlot: TrainerSlot = TrainerSlot.NONE, includeTitle = false): string {
    // Get the base title based on the trainer slot and variant.
    let name = this.config.getTitle(trainerSlot, this.variant);

    // Determine the title to include based on the configuration and includeTitle flag.
    const baseTitle =
      this.variant === TrainerVariant.FEMALE && this.config.titleFemale ? this.config.titleFemale : this.config.title;
    let title = includeTitle && baseTitle ? baseTitle : null;
    const evilTeamTitles = ["grunt"];
    if (this.name === "" && evilTeamTitles.some(t => name.toLocaleLowerCase().includes(t))) {
      // This is a evil team grunt so we localize it by only using the "name" as the title
      title = i18next.t(`trainerClasses:${toCamelCase(name)}`);
      console.log("Localized grunt name: " + title);
      // Since grunts are not named we can just return the title
      return title;
    }

    // If the trainer has a name (not null or undefined).
    if (this.name) {
      // If the title should be included.
      if (includeTitle) {
        /* 用「单个训练家」的名字查 class 文案。
           双打时 name 可能是 "A & B"，这个 key 在 trainerClasses 里不存在，
           i18next 会原样返回它，和下面的 name 一起输出就成了 "A&A A & A"。
           所以先确认 key 存在，并且优先用 this.name。 */
        const classKey = `trainerClasses:${toCamelCase(this.name || name)}`;
        if (i18next.exists(classKey)) {
          title = i18next.t(classKey);
        } else {
          title = null;
        }
      }

      // If no specific trainer slot is set.
      if (trainerSlot) {
        // Assign the name based on the trainer slot:
        // Use 'this.name' if 'trainerSlot' is TRAINER.
        // Otherwise, use 'this.partnerName' if it exists, or 'this.name' if it doesn't.
        name = trainerSlot === TrainerSlot.TRAINER ? this.name : this.partnerName || this.name;
      } else {
        // Use the trainer's name.
        name = this.name;
        // If there is a partner name, concatenate it with the trainer's name using "&".
        if (this.partnerName) {
          name = `${name} & ${this.partnerName}`;
        }
      }
    }

    if (this.config.titleDouble && this.variant === TrainerVariant.DOUBLE && !this.config.doubleOnly) {
      title = this.config.titleDouble;
      name = i18next.t(`trainerNames:${toCamelCase(this.config.nameDouble)}`);
    }

    console.log(title ? `${title} ${name}` : name);

    // Return the formatted name, including the title if it is set.
    return title ? `${title} ${name}` : name;
  }

  isDouble(): boolean {
    return this.config.doubleOnly || this.variant === TrainerVariant.DOUBLE;
  }

  /**
   * Return whether the trainer is a duo, like Tate & Liza
   */
  isPartner(): boolean {
    return this.variant === TrainerVariant.DOUBLE;
  }

  getMixedBattleBgm(waveIndex?: number): string {
    /* 打开「所有世代音乐」偏好时走的就是这条分支，同样要按波次查表，
       否则偶像战会一直播训练家配置里的默认曲。 */
    return IDOL_BGM_BY_WAVE[waveIndex ?? globalScene.currentBattle?.waveIndex] ?? this.config.mixedBattleBgm;
  }

  getBattleBgm(waveIndex?: number): string {
    /* 偶像战按波次取 BGM */
    return IDOL_BGM_BY_WAVE[waveIndex ?? globalScene.currentBattle?.waveIndex] ?? this.config.battleBgm;
  }

  getEncounterBgm(waveIndex?: number): string {
    /* 偶像战按波次取 BGM —— 同一个偶像在不同波次可能是不同的曲子。
       调用方（Battle.getBgm）要传自己的 waveIndex：那时 globalScene.currentBattle
       还指向上一场，直接读会拿到错层的曲子。 */
    const byWave = IDOL_BGM_BY_WAVE[waveIndex ?? globalScene.currentBattle?.waveIndex];
    if (byWave) {
      return byWave;
    }
    return this.variant
      ? (this.variant === TrainerVariant.DOUBLE ? this.config.doubleEncounterBgm : this.config.femaleEncounterBgm)
          || this.config.encounterBgm
      : this.config.encounterBgm;
  }

  getEncounterMessages(): string[] {
    return this.variant
      ? (this.variant === TrainerVariant.DOUBLE
          ? this.config.doubleEncounterMessages
          : this.config.femaleEncounterMessages) || this.config.encounterMessages
      : this.config.encounterMessages;
  }

  getVictoryMessages(): string[] {
    return this.variant
      ? (this.variant === TrainerVariant.DOUBLE ? this.config.doubleVictoryMessages : this.config.femaleVictoryMessages)
          || this.config.victoryMessages
      : this.config.victoryMessages;
  }

  getDefeatMessages(): string[] {
    return this.variant
      ? (this.variant === TrainerVariant.DOUBLE ? this.config.doubleDefeatMessages : this.config.femaleDefeatMessages)
          || this.config.defeatMessages
      : this.config.defeatMessages;
  }

  getPartyTemplate(): TrainerPartyTemplate {
    const template = this.config.partyTemplateFunc
      ? this.config.partyTemplateFunc()
      : this.config.partyTemplates[this.partyTemplateIndex];

    /* 本项目：对方队伍不得超过玩家队伍人数。
       这是所有训练家（含道馆/偶像/反派）的最终出口。 */
    if (!template) {
      return template;
    }
    const playerCount = globalScene.getPlayerParty().length;
    const cappedSize = Math.max(1, Math.min(template.size, playerCount));
    if (cappedSize === template.size) {
      return template;
    }
    return new TrainerPartyTemplate(
      cappedSize,
      template.strength,
      template.sameSpecies,
      template.balanced,
      template.evoLevelThresholdKind,
    );
  }

  public getPartyLevels(waveIndex: number): number[] {
    const ret: number[] = [];
    let partyTemplate = this.getPartyTemplate();

    const difficultyWaveIndex = globalScene.gameMode.getWaveForDifficulty(waveIndex);
    const baseLevel = 1 + difficultyWaveIndex / 2 + Math.pow(difficultyWaveIndex / 25, 2);

    if (this.isDouble() && partyTemplate.size < 2) {
      partyTemplate = new TrainerPartyTemplate(2, partyTemplate.strength);
    }

    /* 本项目：偶像战的队伍规模按波次算。
       这个循环的次数决定 battle.enemyLevels 的长度，而 encounter-phase
       是按 enemyLevels 逐个 genPartyMember 的 —— 只看 partyTemplate.size
       的话永远只生成 3 只。 */
    const idolPartySize = IDOL_BATTLE_LINEUPS[waveIndex] !== undefined
      ? getIdolPartySize(waveIndex)
      : partyTemplate.size;

    for (let i = 0; i < idolPartySize; i++) {
      let multiplier = 1;

      const strength = partyTemplate.getStrength(i);

      switch (strength) {
        case PartyMemberStrength.WEAKEST:
          multiplier = 0.95;
          break;
        case PartyMemberStrength.WEAKER:
          multiplier = 1;
          break;
        case PartyMemberStrength.WEAK:
          multiplier = 1.05;
          break;
        case PartyMemberStrength.AVERAGE:
          multiplier = 1.12;
          break;
        case PartyMemberStrength.STRONG:
          multiplier = 1.22;
          break;
        case PartyMemberStrength.STRONGER:
          multiplier = 1.24;
          break;
        case PartyMemberStrength.STRONGEST:
          multiplier = 1.25;
          break;
      }

      /* 本项目：偶像战的队伍整体高半档，让固定阵容的硬仗更有压迫感 */
      if (IDOL_BATTLE_LINEUPS[waveIndex] !== undefined) {
        multiplier += 0.1;
      }

      let levelOffset = 0;

      if (strength < PartyMemberStrength.STRONG) {
        multiplier = Math.min(multiplier + 0.025 * Math.floor(difficultyWaveIndex / 25), 1.225);
        levelOffset = -Math.floor((difficultyWaveIndex / 50) * (PartyMemberStrength.STRONG - strength));
      }

      const level = Math.max(
        Math.ceil(baseLevel * multiplier) + levelOffset,
        getEnemyLevelFloor(),
      );
      ret.push(level);
    }

    return ret;
  }


  /** 按 modifier id 给指定精灵挂一个携带道具；id 无效时静默跳过 */
  private giveConfiguredHeldItem(pokemon: EnemyPokemon, itemId: string): void {
    try {
      const func = getModifierTypeFuncById(itemId);
      if (!func) {
        console.warn(`[idol-lineup] unknown heldItem id: ${itemId}`);
        return;
      }
      const generated = func().withIdFromFunc(func);
      const mt = generated instanceof ModifierTypeGenerator ? generated.generateType([pokemon]) : generated;
      const modifier = mt?.newModifier?.(pokemon);
      if (!modifier) {
        return;
      }
      globalScene.addEnemyModifier(modifier as PersistentModifier, true, true);
    } catch (e) {
      console.warn(`[idol-lineup] failed to give ${itemId}:`, e);
    }
  }
  public genPartyMember(index: number): EnemyPokemon {
    const battle = globalScene.currentBattle;
    console.error("[genParty] 进入 index=", index, "wave=", battle?.waveIndex,
      "trainerType=", TrainerType[this.config.getDerivedType()] ?? this.config.getDerivedType());
    const level = battle.enemyLevels?.[index]!; // TODO: is this bang correct?

    let ret!: EnemyPokemon;
    const genMon = () => {
      const template = this.getPartyTemplate();
      const strength: PartyMemberStrength = template.getStrength(index);

      /* 本项目：这场偶像战如果指定了王牌，就用指定的物种和配招。

         出场顺序按「随机补位 -> 固定精灵 -> 王牌压轴」排：
         王牌放队伍最后，玩家先打普通队员，最后才见到 MEGA / 极巨化那只。 */
      const lineup = getActiveLineup(battle?.waveIndex ?? 0);
      console.error("[lineup] wave=", battle?.waveIndex, "index=", index, "lineup=", lineup ? "有" : "无");
      if (lineup) {
        /* 本项目：偶像战的队伍规模按波次递增 ——
           5/8/15/20/25 层分别是 1/2/3/4/5 只，第 25 层之后固定 6 只。
           固定精灵（王牌 + 其他固定）优先，不够的用随机补位。 */
        const partySize = getIdolPartySize(battle?.waveIndex ?? 0);
        const aceCount = this.variant === TrainerVariant.DOUBLE ? 2 : 1;
        const extraSpecs = lineup.extra ?? [];
        /* 固定成员占满后剩下的槽位由模板随机生成 */
        const fillerCount = Math.max(partySize - aceCount - extraSpecs.length, 0);

        let fixedSpec: IdolAceSpec | undefined;
        if (index >= fillerCount + extraSpecs.length) {
          const aceOffset = index - fillerCount - extraSpecs.length;
          fixedSpec =
            aceOffset === 0
              ? lineup.ace1
              : aceOffset === 1 && this.variant === TrainerVariant.DOUBLE
                ? lineup.ace2
                : undefined;
        } else if (index >= fillerCount) {
          fixedSpec = extraSpecs[index - fillerCount];
        }
        if (fixedSpec) {
          const aceSpec = fixedSpec;
          const aceSpecies = speciesDataRegistry.getSpecies(aceSpec.species);
          /* 阵容里显式标了 owner 的，用它决定归属；否则沿用奇偶分配 */
          const slot =
            aceSpec.owner === "partner"
              ? TrainerSlot.TRAINER_PARTNER
              : aceSpec.owner === "trainer"
                ? TrainerSlot.TRAINER
                : this.getSlotForIndex(index);
          console.error(
            "[owner] wave=", battle?.waveIndex,
            "index=", index,
            "species=", SpeciesId[aceSpec.species],
            "owner=", aceSpec.owner ?? "(auto)",
            "-> slot=", slot,
            "mainName=", this.getName(1, true),
            "partnerName=", this.partnerName,
          );
          ret = globalScene.addEnemyPokemon(
            aceSpecies,
            level,
            slot,
          );
          // 骑黑马形态要在生成招式及匹配特性之前生效。
          if (aceSpec.species === SpeciesId.CALYREX && aceSpec.formKey === "shadow") {
            const shadow = ret.species.forms.findIndex(f => f.formKey === "shadow");
            if (shadow > 0) {
              ret.formIndex = shadow;
              ret.calculateStats();
            }
          }
          if (aceSpec.moves && aceSpec.moves.length > 0) {
            ret.moveset = aceSpec.moves.map(m => new PokemonMove(m));
          } else {
            ret.generateAndPopulateMoveset();
          }
          /* 编排表标了「（异色）」就转成闪光 */
          if ((aceSpec as { shiny?: boolean }).shiny) {
            ret.shiny = true;
            ret.variant = 0;
            ret.generateName();
            void ret.updateInfo(true);
          }

          /* 配置里指定的携带道具 */
          if (aceSpec.heldItem) {
            this.giveConfiguredHeldItem(ret, aceSpec.heldItem);
          }
          /* 配置里指定的太晶属性 */
          if (aceSpec.teraType !== undefined) {
            ret.teraType = aceSpec.teraType;
          }
          /* 应用指定的特性：把 AbilityId 换算成该物种形态下的槽位索引 */
          if (aceSpec.ability !== undefined) {
            const form = ret.getSpeciesForm();
            const abilityCount = form.getAbilityCount();
            for (let i = 0; i < abilityCount; i++) {
              if (form.getAbility(i) === aceSpec.ability) {
                ret.abilityIndex = i;
                break;
              }
            }
          }
          /* 配置里指定的形态（极巨化 / 超级进化） */
          if (aceSpec.formKey) {
            const formIdx = ret.species.forms.findIndex(f => f.formKey === aceSpec.formKey);
            if (formIdx > 0) {
              ret.formIndex = formIdx;
              /* formIndex 是构造之后才改的，名字还停在默认形态。
                 generateName 会按新 formIndex 重新取 species.getName()，
                 才会显示成「超级巨喷火龙」而不是「喷火龙」。 */
              ret.generateName();
            }
          }
          /* 编排表里为「太晶精灵名」指定的属性，覆盖物种默认第一属性 */
          if (lineup.teraType !== undefined && lineup.teraSpecies === aceSpec.species) {
            ret.teraType = lineup.teraType;
          }
          this.representedSpecies[aceSpecies.speciesId] = speciesDataRegistry.getPrevolutionChain(
            aceSpecies.speciesId,
          );
          return;
        }
      }

      if (!(this.config.trainerTypeDouble && this.isDouble())) {
        if (Object.hasOwn(this.config.partyMemberFuncs, index)) {
          ret = this.config.partyMemberFuncs[index](level, strength, template.getEvoThresholdKind(index));
          this.representedSpecies[ret.species.speciesId] = speciesDataRegistry.getPrevolutionChain(
            ret.species.speciesId,
          );
          return;
        }
        if (Object.hasOwn(this.config.partyMemberFuncs, index - template.size)) {
          ret = this.config.partyMemberFuncs[index - template.size](
            level,
            template.getStrength(index),
            template.getEvoThresholdKind(index),
          );
          this.representedSpecies[ret.species.speciesId] = speciesDataRegistry.getPrevolutionChain(
            ret.species.speciesId,
          );
          return;
        }
      }
      let offset = 0;

      if (template instanceof TrainerPartyCompoundTemplate) {
        for (const innerTemplate of template.templates) {
          if (offset + innerTemplate.size > index) {
            break;
          }
          offset += innerTemplate.size;
        }
      }

      let newSpeciesPool: SpeciesId[] = [];
      let useNewSpeciesPool = false;

      // If we are in a double battle of named trainers,
      // we need to use alternate species pools (generate half the party from each trainer)
      if (this.config.trainerTypeDouble && this.isDouble()) {
        useNewSpeciesPool = true;

        const speciesPoolPartner = signatureSpecies[TrainerType[this.config.trainerTypeDouble]];
        const speciesPool = signatureSpecies[TrainerType[this.config.trainerType]];

        // Get the species that are already in the enemy party so we dont generate the same species twice
        const alreadyUsedSpecies = battle.enemyParty.map(p => p.species.speciesId);

        // Filter out the species that are already in the enemy party from the main trainer species pool
        const speciesPoolFiltered = speciesPool
          .filter(sp => {
            // Since some species pools have arrays in them (use either of those species),
            // we need to check if one of the species is already in the party and filter the whole array if it is
            if (Array.isArray(sp)) {
              return !sp.some(s => alreadyUsedSpecies.includes(s));
            }
            return !alreadyUsedSpecies.includes(sp);
          })
          .flat();

        // Filter out the species that are already in the enemy party from the partner trainer species pool
        const speciesPoolPartnerFiltered = speciesPoolPartner
          .filter(sp => {
            // Since some species pools have arrays in them (use either of those species),
            // we need to check if one of the species is already in the party and filter the whole array if it is
            if (Array.isArray(sp)) {
              return !sp.some(s => alreadyUsedSpecies.includes(s));
            }
            return !alreadyUsedSpecies.includes(sp);
          })
          .flat();

        // If the index is even, use the species pool for the main trainer (that way he only uses his own pokemon in battle)
        if (!(index % 2)) {
          // Since the only currently allowed double battle with named trainers is Tate & Liza,
          // we need to make sure that Solrock is the first pokemon in the party for Tate and Lunatone for Liza
          if (index === 0 && TrainerType[this.config.trainerType] === TrainerType[TrainerType.TATE]) {
            newSpeciesPool = [SpeciesId.SOLROCK];
          } else if (index === 0 && TrainerType[this.config.trainerType] === TrainerType[TrainerType.LIZA]) {
            newSpeciesPool = [SpeciesId.LUNATONE];
          } else {
            newSpeciesPool = speciesPoolFiltered;
          }
          // If the index is odd, use the species pool for the partner trainer (that way he only uses his own pokemon in battle)
          // Since the only currently allowed double battle with named trainers is Tate & Liza,
          // we need to make sure that Solrock is the first pokemon in the party for Tate and Lunatone for Liza
        } else if (index === 1 && TrainerType[this.config.trainerTypeDouble] === TrainerType[TrainerType.TATE]) {
          newSpeciesPool = [SpeciesId.SOLROCK];
        } else if (index === 1 && TrainerType[this.config.trainerTypeDouble] === TrainerType[TrainerType.LIZA]) {
          newSpeciesPool = [SpeciesId.LUNATONE];
        } else {
          newSpeciesPool = speciesPoolPartnerFiltered;
        }
        if (newSpeciesPool.length === 0) {
          useNewSpeciesPool = false;
        }
      }

      let species = this.genNewPartyMemberSpecies(level, strength);
      if (useNewSpeciesPool) {
        species = speciesDataRegistry.getSpecies(randSeedItem(newSpeciesPool));
      } else if (template.isSameSpecies(index) && index > offset) {
        species = speciesDataRegistry.getSpecies(
          battle.enemyParty[offset].species.getTrainerSpeciesForLevel(
            level,
            false,
            template.getStrength(offset),
            template.evoLevelThresholdKind,
          ),
        );
      }

      if (newSpeciesPool) {
        species = speciesDataRegistry.getSpecies(
          species.getSpeciesForLevel(level, true, true, strength, template.evoLevelThresholdKind),
        );
      }

      ret = globalScene.addEnemyPokemon(
        species,
        level,
        this.getSlotForIndex(index),
      );
      this.representedSpecies[species.speciesId] = speciesDataRegistry.getPrevolutionChain(species.speciesId);
    };
    const seedOffset = this.config.hasStaticParty
      ? this.config.getDerivedType() + ((index + 1) << 8)
      : globalScene.currentBattle.waveIndex
        + (this.config.getDerivedType() << 10)
        + (((this.config.useSameSeedForAllMembers ? 0 : index) + 1) << 8);

    globalScene.executeWithSeedOffset(genMon, seedOffset);

    return ret;
  }

  genNewPartyMemberSpecies(level: number, strength: PartyMemberStrength, attempt?: number): PokemonSpecies {
    const battle = globalScene.currentBattle;
    const template = this.getPartyTemplate();
    let baseSpecies: PokemonSpecies;
    if (this.config.speciesPools) {
      const tierValue = randSeedInt(512);
      let tier: TrainerPoolTier;
      if (tierValue >= 156) {
        tier = TrainerPoolTier.COMMON;
      } else if (tierValue >= 32) {
        tier = TrainerPoolTier.UNCOMMON;
      } else if (tierValue >= 6) {
        tier = TrainerPoolTier.RARE;
      } else if (tierValue >= 1) {
        tier = TrainerPoolTier.SUPER_RARE;
      } else {
        tier = TrainerPoolTier.ULTRA_RARE;
      }
      console.log(TrainerPoolTier[tier]);
      while (!Object.hasOwn(this.config.speciesPools, tier) || this.config.speciesPools[tier].length === 0) {
        console.log(
          `Downgraded trainer Pokemon rarity tier from ${TrainerPoolTier[tier]} to ${TrainerPoolTier[tier - 1]}`,
        );
        tier--;
      }
      const tierPool = this.config.speciesPools[tier];
      let rolledSpecies = randSeedItem(tierPool);
      while (typeof rolledSpecies !== "number") {
        rolledSpecies = randSeedItem(tierPool);
      }
      baseSpecies = speciesDataRegistry.getSpecies(rolledSpecies);
    } else {
      /* 偶像战的补位成员要满足两条：
         1. 符合编排表里的「补位随机精灵要求」属性
         2. 不和已经在队伍里的成员重复（按进化链判断，避免小火龙和喷火龙同时出现） */
      const fillerLineup = IDOL_BATTLE_LINEUPS[battle.waveIndex];
      let speciesFilter = this.config.speciesFilter;
      if (fillerLineup) {
        const fillerTypes = fillerLineup.fillerTypes;
        const usedRoots = new Set(
          globalScene
            .getEnemyParty()
            .filter((p): p is EnemyPokemon => !!p?.species)
            .map(p => p.species.getRootSpeciesId()),
        );

        console.info(
          "[filler] wave=", battle.waveIndex,
          "types=", fillerTypes,
          "usedRoots=", [...usedRoots],
        );
        speciesFilter = (sp: PokemonSpecies) => {
          if (fillerTypes && fillerTypes.length > 0) {
            const wanted = fillerTypes as readonly PokemonType[];
            const typeOk =
              wanted.includes(sp.type1 as PokemonType)
              || (sp.type2 != null && wanted.includes(sp.type2 as PokemonType));
            if (!typeOk) {
              return false;
            }
          }
          return !usedRoots.has(sp.getRootSpeciesId());
        };
      }
      /* filterAllEvolutions = true：按进化后的形态判断属性。
         不这么做的话，纯火系的炭小侍会因为「进化成火/超能的红莲铠骑」通过筛选，
         然后回退成未进化形态刷出来，属性就不对了。 */
      baseSpecies = globalScene.randomSpecies(battle.waveIndex, level, false, speciesFilter, true);
      if (fillerLineup) {
        console.info(
          "[filler] 生成了", baseSpecies.getName(),
          "type1=", baseSpecies.type1, "type2=", baseSpecies.type2,
        );
      }
    }

    let ret = speciesDataRegistry.getSpecies(
      baseSpecies.getTrainerSpeciesForLevel(level, true, strength, template.evoLevelThresholdKind),
    );
    let retry = false;

    console.log(ret.getName());

    const specialtyType = this.config.specialtyType;
    // Retry if a species that loses the specialty type on evolution is generated after it would evolve
    if (this.config.hasSpecialtyType() && baseSpecies.isOfType(specialtyType) && !ret.isOfType(specialtyType)) {
      retry = true;
    }

    // Retry if an evolved mon was rolled but it wouldn't be evolved at this point
    if (speciesDataRegistry.getPrevolutionChain(baseSpecies.speciesId).includes(ret.speciesId)) {
      retry = true;
    } else if (template.isBalanced(battle.enemyParty.length)) {
      const partyMemberTypes = battle.enemyParty.flatMap(p => p.getTypes());
      if (
        partyMemberTypes.indexOf(ret.type1) > -1
        || (ret.type2 !== null && partyMemberTypes.indexOf(ret.type2) > -1)
      ) {
        retry = true;
      }
    }

    // Retry if a mon or its prevolution(s) is already in the party
    if (!retry) {
      let currentSpeciesId: SpeciesId | null = ret.speciesId;
      while (currentSpeciesId !== null) {
        if (currentSpeciesId in this.representedSpecies) {
          retry = true;
          break;
        }
        currentSpeciesId = speciesDataRegistry.getPrevolution(currentSpeciesId);
      }
    }

    // Retry if the evolution of the mon is already in the party
    if (!retry) {
      const preEvolutionLines = Object.values(this.representedSpecies);
      for (const line of preEvolutionLines) {
        if (line.includes(ret.speciesId)) {
          retry = true;
          break;
        }
      }
    }

    if (retry && (attempt ?? 0) < 25) {
      console.log("Rerolling party member...");
      ret = this.genNewPartyMemberSpecies(level, strength, (attempt ?? 0) + 1);
    }

    return ret;
  }

  getPartyMemberMatchupScores(trainerSlot: TrainerSlot = TrainerSlot.NONE, forSwitch = false): [number, number][] {
    /* 单训练家双打（偶像战）时不按槽位过滤 —— 全队都应该能被补位。
       只有当真的配了搭档训练家、两个训练家各自出人时才分流。 */
    const hasPartnerTrainer = !!this.config.trainerTypeDouble;
    if (trainerSlot && (!this.isDouble() || !hasPartnerTrainer)) {
      trainerSlot = TrainerSlot.NONE;
    }

    const party = globalScene.getEnemyParty();
    const nonFaintedLegalPartyMembers = party
      .slice(globalScene.currentBattle.getBattlerCount())
      .filter(p => p.isAllowedInBattle())
      .filter(p => !trainerSlot || p.trainerSlot === trainerSlot);
    const partyMemberScores = nonFaintedLegalPartyMembers.map(p => {
      const playerField = globalScene.getPlayerField().filter(p => p.isAllowedInBattle());
      let score = 0;

      if (playerField.length > 0) {
        for (const playerPokemon of playerField) {
          score += p.getMatchupScore(playerPokemon);
          if (playerPokemon.species.legendary) {
            score /= 2;
          }
        }
        score /= playerField.length;
        if (forSwitch && !p.isOnField()) {
          globalScene.arena
            .findTagsOnSide(t => t instanceof EntryHazardTag, ArenaTagSide.ENEMY)
            .map(t => (score *= (t as EntryHazardTag).getMatchupScoreMultiplier(p)));
        }
      }

      return [party.indexOf(p), score];
    }) as [number, number][];

    return partyMemberScores;
  }

  getSortedPartyMemberMatchupScores(partyMemberScores: [number, number][] = this.getPartyMemberMatchupScores()) {
    const sortedPartyMemberScores = partyMemberScores.slice(0);
    sortedPartyMemberScores.sort((a, b) => {
      const scoreA = a[1];
      const scoreB = b[1];
      return scoreA < scoreB ? 1 : scoreA > scoreB ? -1 : 0;
    });

    return sortedPartyMemberScores;
  }

  getNextSummonIndex(
    trainerSlot: TrainerSlot = TrainerSlot.NONE,
    partyMemberScores: [number, number][] = this.getPartyMemberMatchupScores(trainerSlot),
  ): number {
    const hasPartnerTrainer = !!this.config.trainerTypeDouble;
    if (trainerSlot && (!this.isDouble() || !hasPartnerTrainer)) {
      trainerSlot = TrainerSlot.NONE;
    }

    const sortedPartyMemberScores = this.getSortedPartyMemberMatchupScores(partyMemberScores);

    const maxScorePartyMemberIndexes = partyMemberScores
      .filter(pms => pms[1] === sortedPartyMemberScores[0][1])
      .map(pms => pms[0]);

    if (maxScorePartyMemberIndexes.length > 1) {
      let rand: number;
      // TODO: should this use `randSeedItem`?

      globalScene.executeWithSeedOffset(
        () => (rand = randSeedInt(maxScorePartyMemberIndexes.length)),
        globalScene.currentBattle.turn << 2,
      );
      return maxScorePartyMemberIndexes[rand!];
    }

    if (maxScorePartyMemberIndexes.length > 0) {
      console.info(
        "[summon] 正常路径 slot=", trainerSlot,
        "scores=", JSON.stringify(partyMemberScores),
        "-> index=", maxScorePartyMemberIndexes[0],
      );
      return maxScorePartyMemberIndexes[0];
    }

    console.warn(
      "[summon] 正常路径为空，走兜底 slot=", trainerSlot,
      "scores=", JSON.stringify(partyMemberScores),
    );

    /* 兜底：按槽位过滤后一个都没有（比如单训练家双打却传了 TRAINER_PARTNER），
       退回全体后备里第一个还能打的。
       必须排除 hp <= 0 —— 放宽容错不等于允许派出昏厥的宝可梦。 */
    const enemyParty = globalScene.getEnemyParty();
    const fallback = enemyParty
      .map((p, i) => ({ index: i, ok: !!p && p.hp > 0 && !p.isOnField() }))
      .filter(x => x.ok);
    console.warn(
      "[summon] 兜底结果=", fallback.length > 0 ? fallback[0].index : -1,
      "全队=", JSON.stringify(
        enemyParty.map((p, i) => `${i}:${p?.species?.getName()},hp=${p?.hp},on=${p?.isOnField()}`),
      ),
    );
    return fallback.length > 0 ? fallback[0].index : -1;
  }

  getPartyMemberModifierChanceMultiplier(index: number): number {
    switch (this.getPartyTemplate().getStrength(index)) {
      case PartyMemberStrength.WEAKER:
        return 0.75;
      case PartyMemberStrength.WEAK:
        return 0.675;
      case PartyMemberStrength.AVERAGE:
        return 0.5625;
      case PartyMemberStrength.STRONG:
        return 0.45;
      case PartyMemberStrength.STRONGER:
        return 0.375;
      default:
        console.warn("getPartyMemberModifierChanceMultiplier not defined. Using default 0");
        return 0;
    }
  }

  genModifiers(party: readonly EnemyPokemon[]): PersistentModifier[] {
    if (this.config.genModifiersFunc) {
      return this.config.genModifiersFunc(party);
    }
    return [];
  }

  genAI(party: readonly EnemyPokemon[]) {
    if (this.config.genAIFuncs) {
      this.config.genAIFuncs.forEach(f => f(party));
    }
    console.log("Generated AI funcs");
  }

  loadAssets(): Promise<void> {
    return this.config.loadAssets(this.variant);
  }

  initSprite(): void {
    const mainKey = this.config.battleSpriteKey(this.getKey());
    this.getSprites().map((sprite, i) => sprite.setTexture(i ? this.getPartnerKey() : mainKey).setFrame(0));
    this.getTintSprites().map((tintSprite, i) => tintSprite.setTexture(i ? this.getPartnerKey() : mainKey).setFrame(0));
  }

  /**
   * Attempts to animate a given set of {@linkcode Phaser.GameObjects.Sprite}
   * @see {@linkcode Phaser.GameObjects.Sprite.play}
   * @param sprite {@linkcode Phaser.GameObjects.Sprite} to animate
   * @param tintSprite {@linkcode Phaser.GameObjects.Sprite} placed on top of the sprite to add a color tint
   * @param animConfig {@linkcode Phaser.Types.Animations.PlayAnimationConfig} to pass to {@linkcode Phaser.GameObjects.Sprite.play}
   * @returns true if the sprite was able to be animated
   */
  tryPlaySprite(
    sprite: Phaser.GameObjects.Sprite,
    tintSprite: Phaser.GameObjects.Sprite,
    animConfig: Phaser.Types.Animations.PlayAnimationConfig,
  ): boolean {
    // Show an error in the console if there isn't a texture loaded
    if (sprite.texture.key === "__MISSING") {
      console.error(`No texture found for '${animConfig.key}'!`);

      return false;
    }
    // Don't try to play an animation when there isn't one
    if (sprite.texture.frameTotal <= 1) {
      console.warn(`No animation found for '${animConfig.key}'. Is this intentional?`);

      return false;
    }

    sprite.play(animConfig);
    tintSprite.play(animConfig);

    return true;
  }

  playAnim(): void {
    const trainerAnimConfig = {
      key: this.config.battleSpriteKey(this.getKey()),
      repeat: 0,
      startFrame: 0,
    };
    const sprites = this.getSprites();
    const tintSprites = this.getTintSprites();

    this.tryPlaySprite(sprites[0], tintSprites[0], trainerAnimConfig);

    // Queue an animation for the second trainer if this is a double battle against two separate trainers
    if (this.variant === TrainerVariant.DOUBLE && this.config.trainerTypeDouble) {
      const partnerTrainerAnimConfig = {
        key: this.getPartnerKey(),
        repeat: 0,
        startFrame: 0,
      };

      this.tryPlaySprite(sprites[1], tintSprites[1], partnerTrainerAnimConfig);
    }
  }

  getSprites(): Phaser.GameObjects.Sprite[] {
    const ret: Phaser.GameObjects.Sprite[] = [this.getAt(0)];
    /* 和构造里的判断保持一致：有 trainerTypeDouble 才是「两个不同训练家」 */
    if (this.variant === TrainerVariant.DOUBLE && this.config.trainerTypeDouble) {
      ret.push(this.getAt(2));
    }
    return ret;
  }

  getTintSprites(): Phaser.GameObjects.Sprite[] {
    const ret: Phaser.GameObjects.Sprite[] = [this.getAt(1)];
    if (this.variant === TrainerVariant.DOUBLE && this.config.trainerTypeDouble) {
      ret.push(this.getAt(3));
    }
    return ret;
  }

  tint(color: number, alpha?: number, duration?: number, ease?: string): void {
    const tintSprites = this.getTintSprites();
    tintSprites.forEach(tintSprite => {
      tintSprite //
        .setTint(color)
        .setTintMode(Phaser.TintModes.FILL)
        .setVisible(true);

      if (duration) {
        tintSprite.setAlpha(0);

        globalScene.tweens.add({
          targets: tintSprite,
          alpha: alpha || 1,
          duration,
          ease: ease || "Linear",
        });
      } else {
        tintSprite.setAlpha(alpha);
      }
    });
  }

  untint(duration: number, ease?: string): void {
    const tintSprites = this.getTintSprites();
    tintSprites.map(tintSprite => {
      if (duration) {
        globalScene.tweens.add({
          targets: tintSprite,
          alpha: 0,
          duration,
          ease: ease || "Linear",
          onComplete: () => {
            tintSprite.setVisible(false);
            tintSprite.setAlpha(1);
          },
        });
      } else {
        tintSprite.setVisible(false);
        tintSprite.setAlpha(1);
      }
    });
  }

  /**
   * Determines whether a Trainer should Terastallize their Pokemon
   * @param pokemon {@linkcode EnemyPokemon} Trainer Pokemon in question
   * @returns boolean Whether the EnemyPokemon should Terastalize this turn
   */
  shouldTera(pokemon: EnemyPokemon): boolean {
    const waveIndex = globalScene.currentBattle?.waveIndex ?? 0;

    /* 偶像战：25 层起王牌必太晶。
       25 层是灯织第一次登场，大纲写她「最初遇到她时就会使用太晶化，并给你太晶珠」，
       所以门槛定在 25。5 / 8 层是新手战，不让太晶。
       太晶属性走 IdolAceSpec.teraType，没填就用物种默认第一属性。
       MEGA / 极巨化形态不能再太晶，先挡掉。 */
    if (isIdolBattleWave(waveIndex, this.config.trainerType)) {
      if (waveIndex < 25 || pokemon.isTerastallized) {
        return false;
      }
      /* 太晶由编排表的「太晶精灵名」列指定，填物种名；留空则默认王牌。
         王牌压轴，所以默认取队伍最后 aceCount 只里的第一只。 */
      const lineup = getActiveLineup(waveIndex);
      /* 编排表没填「太晶精灵名」= 这一场没有会太晶的宝可梦，
         不能退化成「默认王牌太晶」。 */
      if (lineup?.teraSpecies == null) {
        return false;
      }
      if (pokemon.species.speciesId !== lineup.teraSpecies) {
        return false;
      }
      /* 用现成的 isMega / isMax 判断，它们内部比对的是 SpeciesFormKey 的枚举值（小写）。
         手写 formKey.indexOf("MEGA") 会因为大小写不匹配永远返回 -1，让形态互斥失效。 */
      return !pokemon.isMega() && !pokemon.isMax();
    }
    if (
      this.config.trainerAI.teraMode === TeraAIMode.INSTANT_TERA
      && !pokemon.isTerastallized
      && this.config.trainerAI.instantTeras.includes(pokemon.initialTeamIndex)
      && !globalScene.currentBattle.enemyFaintsHistory.some(f => f.pokemon.id === pokemon.id)
    ) {
      return true;
    }
    return false;
  }
}
