import { AbilityId } from "#enums/ability-id";
import { MoveId } from "#enums/move-id";
import { PokemonType } from "#enums/pokemon-type";
import { SpeciesId } from "#enums/species-id";

/**
 * 一场偶像战的阵容定义。
 *
 * 王牌（ace）指的是这场里等级最高的那只，按 STRONG 档生成；
 * 其余成员按 AVERAGE 档。
 *
 * 本文件由 `battle/scripts/_gen_lineup.py` 从 `偶像战编排表.xlsx` 生成，
 * 不要手改——改表再跑脚本。
 */
export interface IdolAceSpec {
  /** 王牌物种 */
  readonly species: SpeciesId;
  /** 固定配招；留空则由等级自动生成 */
  readonly moves?: readonly MoveId[];
  /** 携带道具的 modifier id（如 `"LEFTOVERS"`）；留空则随机 */
  readonly heldItem?: string;
  /** 太晶属性；留空则按物种属性随机 */
  readonly teraType?: PokemonType;
  /** 形态键（极巨化 / 超级进化）；留空则用默认形态 */
  /** 形态键；可以是枚举名（mega / gigantamax），也可以是普通字符串（如洛托姆的 "wash"） */
  readonly formKey?: string;
  /** 是否闪光（编排表里写「（异色）」） */
  readonly shiny?: boolean;
  /** 特性；留空则按物种默认特性 */
  readonly ability?: AbilityId;
  /**
   * 这只精灵由谁派出。
   * - `"trainer"`：主训练家
   * - `"partner"`：双打搭档
   * - 留空：按队伍索引奇偶自动分配（偶数=主，奇数=搭档）
   */
  readonly owner?: "trainer" | "partner";
}

export interface IdolBattleLineup {
  /** 第 1 位偶像的王牌 */
  readonly ace1: IdolAceSpec;
  /** 第 2 位偶像的王牌（只有双打才有） */
  readonly ace2?: IdolAceSpec;
  /** 除两位王牌之外写死的成员 */
  readonly extra?: readonly IdolAceSpec[];
  /** 哪一只使用太晶化（填物种，比如「耿鬼」）；留空则默认王牌 */
  readonly teraSpecies?: SpeciesId;
  /** 补位随机成员的属性要求；留空表示不限 */
  readonly fillerTypes?: readonly PokemonType[];
  /** 太晶属性；留空则用该物种的默认第一属性 */
  readonly teraType?: PokemonType;
  /** 队伍最终规模；留空则用该偶像的原版模板 */
  readonly partySize?: number;
}

/** 按波次索引的阵容表 */
export const IDOL_BATTLE_LINEUPS: Readonly<Record<number, IdolBattleLineup>> = {
  /* ── 第 5 波 ── */
  5: {
    ace1: {
      species: SpeciesId.PIDOVE,
      moves: [MoveId.GUST, MoveId.GROWL, MoveId.LEER],
      ability: AbilityId.SUPER_LUCK,
    },
  },

  /* ── 第 8 波 ── */
  8: {
    /* 甘奈 + 甜花双打：不良蛙归甘奈，勾魂眼归甜花 */
    ace1: {
      species: SpeciesId.CROAGUNK,
      moves: [MoveId.POISON_STING, MoveId.MUD_SLAP, MoveId.ASTONISH, MoveId.TAUNT],
      ability: AbilityId.POISON_TOUCH,
      owner: "trainer",
    },
    ace2: {
      species: SpeciesId.SABLEYE,
      moves: [MoveId.SCRATCH, MoveId.LEER, MoveId.ASTONISH],
      ability: AbilityId.PRANKSTER,
      owner: "partner",
    },
  },

  /* ── 第 15 波 ── */
  15: {
    ace1: {
      species: SpeciesId.GALAR_PONYTA,
      ability: AbilityId.PASTEL_VEIL,
    },
    extra: [
      {
        species: SpeciesId.MORPEKO,
        ability: AbilityId.HUNGER_SWITCH,
      },
      {
        species: SpeciesId.ZORUA,
        ability: AbilityId.ILLUSION,
      },
    ],
  },

  /* ── 第 20 波 ── */
  20: {
    /* 叶月 + 日花双打：犬系归叶月，伊布与梦幻是日花的宝可梦 */
    ace1: {
      species: SpeciesId.ROCKRUFF,
      ability: AbilityId.VITAL_SPIRIT,
      owner: "trainer",
    },
    ace2: {
      species: SpeciesId.MEW,
      moves: [MoveId.HELPING_HAND, MoveId.REFLECT, MoveId.LIGHT_SCREEN, MoveId.SAFEGUARD],
      ability: AbilityId.SYNCHRONIZE,
      owner: "partner",
    },
    extra: [
      {
        species: SpeciesId.POOCHYENA,
        ability: AbilityId.RUN_AWAY,
        owner: "trainer",
      },
      {
        species: SpeciesId.EEVEE,
        ability: AbilityId.ADAPTABILITY,
        owner: "partner",
      },
    ],
  },

  /* ── 第 25 波 ── */
  25: {
    teraSpecies: SpeciesId.ABSOL,
    teraType: PokemonType.FIGHTING,
    ace1: {
      species: SpeciesId.ABSOL,
      ability: AbilityId.SUPER_LUCK,
    },
    extra: [
      {
        species: SpeciesId.MEOWSTIC,
        formKey: "male",
        ability: AbilityId.PRANKSTER,
      },
      {
        species: SpeciesId.FLITTLE,
        ability: AbilityId.FRISK,
      },
    ],
  },

  /* ── 第 30 波 ── */
  30: {
    teraSpecies: SpeciesId.SMEARGLE,
    teraType: PokemonType.GHOST,
    fillerTypes: [PokemonType.NORMAL],
    ace1: {
      species: SpeciesId.SMEARGLE,
      ability: AbilityId.MOODY,
    },
    extra: [
      {
        species: SpeciesId.WOOLOO,
        ability: AbilityId.FLUFFY,
      },
    ],
  },

  /* ── 第 35 波 ── */
  35: {
    teraSpecies: SpeciesId.VIKAVOLT,
    teraType: PokemonType.ELECTRIC,
    fillerTypes: [PokemonType.BUG],
    ace1: {
      species: SpeciesId.VIKAVOLT,
      ability: AbilityId.LEVITATE,
    },
    extra: [
      {
        species: SpeciesId.NINJASK,
        ability: AbilityId.SPEED_BOOST,
      },
      {
        species: SpeciesId.SHEDINJA,
        ability: AbilityId.WONDER_GUARD,
      },
    ],
  },

  /* ── 第 40 波 ── */
  40: {
    teraSpecies: SpeciesId.SLIGGOO,
    teraType: PokemonType.WATER,
    fillerTypes: [PokemonType.WATER],
    ace1: {
      species: SpeciesId.SLIGGOO,
      ability: AbilityId.SAP_SIPPER,
    },
    extra: [
      {
        species: SpeciesId.HISUI_SLIGGOO,
        ability: AbilityId.GOOEY,
      },
      {
        species: SpeciesId.POLITOED,
        ability: AbilityId.DRIZZLE,
      },
    ],
  },

  /* ── 第 43 波 ── */
  43: {
    teraSpecies: SpeciesId.DUSCLOPS,
    teraType: PokemonType.GHOST,
    fillerTypes: [PokemonType.GHOST],
    ace1: {
      species: SpeciesId.DUSCLOPS,
      ability: AbilityId.PRESSURE,
    },
    extra: [
      {
        species: SpeciesId.CHANDELURE,
        ability: AbilityId.FLASH_FIRE,
      },
      {
        species: SpeciesId.FLUTTER_MANE,
        ability: AbilityId.PROTOSYNTHESIS,
      },
    ],
  },

  /* ── 第 47 波 ── */
  47: {
    teraSpecies: SpeciesId.MILOTIC,
    teraType: PokemonType.PSYCHIC,
    fillerTypes: [PokemonType.PSYCHIC],
    ace1: {
      species: SpeciesId.MILOTIC,
      ability: AbilityId.COMPETITIVE,
    },
    extra: [
      {
        species: SpeciesId.GARDEVOIR,
        shiny: true,
        ability: AbilityId.TRACE,
      },
      {
        species: SpeciesId.GALLADE,
        ability: AbilityId.SHARPNESS,
      },
    ],
  },

  /* ── 第 50 波 ── */
  50: {
    fillerTypes: [PokemonType.POISON],
    ace1: {
      species: SpeciesId.GENGAR,
      formKey: "mega",
      ability: AbilityId.SHADOW_TAG,
    },
    extra: [
      {
        species: SpeciesId.ALOLA_MUK,
        ability: AbilityId.POISON_TOUCH,
      },
      {
        species: SpeciesId.TOXAPEX,
        ability: AbilityId.MERCILESS,
      },
    ],
  },

  /* ── 第 54 波 ── */
  54: {
    teraSpecies: SpeciesId.HISUI_ZOROARK,
    teraType: PokemonType.DARK,
    fillerTypes: [PokemonType.DARK],
    ace1: {
      species: SpeciesId.HISUI_ZOROARK,
      ability: AbilityId.ILLUSION,
    },
    extra: [
      {
        species: SpeciesId.HYDREIGON,
        ability: AbilityId.LEVITATE,
      },
      {
        species: SpeciesId.UMBREON,
        ability: AbilityId.SYNCHRONIZE,
      },
      {
        species: SpeciesId.CHIEN_PAO,
        ability: AbilityId.SWORD_OF_RUIN,
      },
      {
        species: SpeciesId.CROBAT,
        ability: AbilityId.INFILTRATOR,
      },
      {
        species: SpeciesId.LYCANROC,
        formKey: "midnight",
        ability: AbilityId.NO_GUARD,
      },
    ],
  },

  /* ── 第 60 波 ── */
  60: {
    fillerTypes: [PokemonType.FIGHTING],
    ace1: {
      species: SpeciesId.METAGROSS,
      formKey: "mega",
      ability: AbilityId.TOUGH_CLAWS,
    },
    extra: [
      {
        species: SpeciesId.MACHAMP,
        ability: AbilityId.NO_GUARD,
      },
      {
        species: SpeciesId.MIENSHAO,
        ability: AbilityId.RECKLESS,
      },
      {
        species: SpeciesId.BLAZIKEN,
        ability: AbilityId.SPEED_BOOST,
      },
    ],
  },

  /* ── 第 62 波 ── */
  62: {
    fillerTypes: [PokemonType.ICE],
    ace1: {
      species: SpeciesId.FROSLASS,
      formKey: "mega",
      ability: AbilityId.SNOW_WARNING,
    },
    extra: [
      {
        species: SpeciesId.GLACEON,
        ability: AbilityId.SNOW_CLOAK,
      },
      {
        species: SpeciesId.ALOLA_NINETALES,
        ability: AbilityId.SNOW_WARNING,
      },
    ],
  },

  /* ── 第 65 波 ── */
  65: {
    teraSpecies: SpeciesId.PANGORO,
    teraType: PokemonType.ELECTRIC,
    fillerTypes: [PokemonType.ELECTRIC],
    ace1: {
      species: SpeciesId.PANGORO,
      ability: AbilityId.SCRAPPY,
    },
    extra: [
      {
        species: SpeciesId.LUXRAY,
        ability: AbilityId.INTIMIDATE,
      },
      {
        species: SpeciesId.JOLTEON,
        ability: AbilityId.VOLT_ABSORB,
      },
      {
        species: SpeciesId.ROTOM,
        formKey: "wash",
        ability: AbilityId.LEVITATE,
      },
    ],
  },

  /* ── 第 68 波 ── */
  68: {
    fillerTypes: [PokemonType.FAIRY],
    ace1: {
      species: SpeciesId.ALCREMIE,
      formKey: "gigantamax",
      ability: AbilityId.AROMA_VEIL,
    },
    extra: [
      {
        species: SpeciesId.SYLVEON,
        ability: AbilityId.PIXILATE,
      },
      {
        species: SpeciesId.JIGGLYPUFF,
        ability: AbilityId.FRIEND_GUARD,
      },
      {
        species: SpeciesId.SLURPUFF,
        ability: AbilityId.SWEET_VEIL,
      },
    ],
  },

  /* ── 第 70 波 ── */
  70: {
    fillerTypes: [PokemonType.FIRE],
    ace1: {
      species: SpeciesId.CHARIZARD,
      formKey: "gigantamax",
      ability: AbilityId.SOLAR_POWER,
    },
    extra: [
      {
        species: SpeciesId.VICTINI,
        ability: AbilityId.VICTORY_STAR,
      },
      {
        species: SpeciesId.FLAREON,
        ability: AbilityId.FLASH_FIRE,
      },
      {
        species: SpeciesId.ARCANINE,
        ability: AbilityId.INTIMIDATE,
      },
    ],
  },

  /* ── 第 75 波 ── */
  75: {
    teraSpecies: SpeciesId.EELEKTROSS,
    teraType: PokemonType.ELECTRIC,
    ace1: {
      species: SpeciesId.EELEKTROSS,
      heldItem: "LEFTOVERS",
      ability: AbilityId.LEVITATE,
    },
    extra: [
      {
        species: SpeciesId.HAXORUS,
        ability: AbilityId.MOLD_BREAKER,
      },
      {
        species: SpeciesId.SAMUROTT,
        ability: AbilityId.TORRENT,
      },
      {
        species: SpeciesId.AMOONGUSS,
        ability: AbilityId.EFFECT_SPORE,
      },
      {
        species: SpeciesId.BRAVIARY,
        ability: AbilityId.DEFIANT,
      },
      {
        species: SpeciesId.LANDORUS,
        ability: AbilityId.SHEER_FORCE,
      },
    ],
  },

  /* ── 第 82 波 ── */
  82: {
    teraSpecies: SpeciesId.TINKATON,
    teraType: PokemonType.STEEL,
    fillerTypes: [PokemonType.STEEL, PokemonType.WATER],
    ace1: {
      species: SpeciesId.TINKATON,
      heldItem: "LEFTOVERS",
      ability: AbilityId.MOLD_BREAKER,
    },
    extra: [
      {
        species: SpeciesId.MELMETAL,
        formKey: "gigantamax",
        heldItem: "SHELL_BELL",
        ability: AbilityId.IRON_FIST,
      },
      {
        species: SpeciesId.EMPOLEON,
        ability: AbilityId.COMPETITIVE,
      },
      {
        species: SpeciesId.FERROTHORN,
        ability: AbilityId.IRON_BARBS,
      },
    ],
  },

  /* ── 第 84 波 ── */
  84: {
    teraSpecies: SpeciesId.DRAGALGE,
    teraType: PokemonType.DRAGON,
    fillerTypes: [PokemonType.DRAGON, PokemonType.WATER],
    ace1: {
      species: SpeciesId.SALAMENCE,
      formKey: "mega",
      heldItem: "SHELL_BELL",
      ability: AbilityId.AERILATE,
    },
    extra: [
      {
        species: SpeciesId.DRAGAPULT,
        heldItem: "SCOPE_LENS",
        ability: AbilityId.CURSED_BODY,
      },
      {
        species: SpeciesId.KINGDRA,
        ability: AbilityId.SNIPER,
      },
      {
        species: SpeciesId.NOIVERN,
        ability: AbilityId.TELEPATHY,
      },
      {
        species: SpeciesId.DRAGALGE,
        ability: AbilityId.ADAPTABILITY,
      },
    ],
  },

  /* ── 第 86 波 ── */
  86: {
    teraSpecies: SpeciesId.SLOWKING,
    teraType: PokemonType.GRASS,
    fillerTypes: [PokemonType.GRASS, PokemonType.WATER],
    ace1: {
      species: SpeciesId.VENUSAUR,
      formKey: "mega",
      heldItem: "LEFTOVERS",
      ability: AbilityId.THICK_FAT,
    },
    extra: [
      {
        species: SpeciesId.SLOWKING,
        ability: AbilityId.OWN_TEMPO,
      },
      {
        species: SpeciesId.SHAYMIN,
        ability: AbilityId.SERENE_GRACE,
      },
      {
        species: SpeciesId.RILLABOOM,
        ability: AbilityId.GRASSY_SURGE,
      },
    ],
  },

  /* ── 第 88 波 ── */
  88: {
    teraSpecies: SpeciesId.REGIGIGAS,
    teraType: PokemonType.ROCK,
    fillerTypes: [PokemonType.ROCK, PokemonType.WATER],
    ace1: {
      species: SpeciesId.COALOSSAL,
      formKey: "gigantamax",
      heldItem: "LEFTOVERS",
      ability: AbilityId.STEAM_ENGINE,
    },
    extra: [
      {
        species: SpeciesId.GARGANACL,
        ability: AbilityId.STURDY,
      },
      {
        species: SpeciesId.REGIGIGAS,
        ability: AbilityId.SLOW_START,
      },
      {
        species: SpeciesId.OGERPON,
        formKey: "cornerstone-mask",
        heldItem: "FOCUS_BAND",
        ability: AbilityId.STURDY,
      },
      {
        species: SpeciesId.NIHILEGO,
        ability: AbilityId.BEAST_BOOST,
      },
    ],
  },

  /* ── 第 93 波 ── */
  93: {
    teraSpecies: SpeciesId.CRESSELIA,
    teraType: PokemonType.FAIRY,
    ace1: {
      species: SpeciesId.CINDERACE,
      formKey: "gigantamax",
      heldItem: "SCOPE_LENS",
      ability: AbilityId.LIBERO,
    },
    extra: [
      {
        species: SpeciesId.LOPUNNY,
        formKey: "mega",
        ability: AbilityId.SCRAPPY,
      },
      {
        species: SpeciesId.CRESSELIA,
        heldItem: "LEFTOVERS",
        ability: AbilityId.LEVITATE,
      },
      {
        species: SpeciesId.GOODRA,
        ability: AbilityId.GOOEY,
      },
      {
        species: SpeciesId.UMBREON,
        ability: AbilityId.SYNCHRONIZE,
      },
      {
        species: SpeciesId.AZUMARILL,
        ability: AbilityId.SAP_SIPPER,
      },
    ],
  },

  /* ── 第 98 波 ── */
  98: {
    teraSpecies: SpeciesId.KINGAMBIT,
    teraType: PokemonType.DARK,
    ace1: {
      species: SpeciesId.DURALUDON,
      formKey: "gigantamax",
      heldItem: "LEFTOVERS",
      ability: AbilityId.HEAVY_METAL,
    },
    extra: [
      {
        species: SpeciesId.LANDORUS,
        ability: AbilityId.SHEER_FORCE,
      },
      {
        species: SpeciesId.KINGAMBIT,
        heldItem: "SHELL_BELL",
        ability: AbilityId.SUPREME_OVERLORD,
      },
      {
        species: SpeciesId.EELEKTROSS,
        ability: AbilityId.LEVITATE,
      },
      {
        species: SpeciesId.WHIMSICOTT,
        ability: AbilityId.PRANKSTER,
      },
      {
        species: SpeciesId.TYRANITAR,
        formKey: "mega",
        heldItem: "FOCUS_BAND",
        ability: AbilityId.SAND_STREAM,
      },
    ],
  },

  /* ── 第 99 波 ── */
  99: {
    teraSpecies: SpeciesId.ESPATHRA,
    teraType: PokemonType.FAIRY,
    ace1: {
      species: SpeciesId.ABSOL,
      formKey: "mega",
      heldItem: "SCOPE_LENS",
      ability: AbilityId.MAGIC_BOUNCE,
    },
    extra: [
      {
        species: SpeciesId.ESPATHRA,
        ability: AbilityId.SPEED_BOOST,
      },
      {
        species: SpeciesId.MEOWSTIC,
        formKey: "male",
        ability: AbilityId.PRANKSTER,
      },
      {
        species: SpeciesId.CALYREX,
        formKey: "shadow",
        heldItem: "FOCUS_BAND",
        ability: AbilityId.AS_ONE_SPECTRIER,
      },
      {
        species: SpeciesId.GRIMMSNARL,
        formKey: "gigantamax",
        ability: AbilityId.PICKPOCKET,
      },
      {
        species: SpeciesId.JIRACHI,
        ability: AbilityId.SERENE_GRACE,
      },
    ],
  },

  /* ── 第 100 波 ── */
  100: {
    teraSpecies: SpeciesId.TALONFLAME,
    teraType: PokemonType.STEEL,
    ace1: {
      species: SpeciesId.RAYQUAZA,
      formKey: "mega",
      heldItem: "LEFTOVERS",
      ability: AbilityId.DELTA_STREAM,
    },
    extra: [
      {
        species: SpeciesId.AERODACTYL,
        ability: AbilityId.PRESSURE,
      },
      {
        species: SpeciesId.BUTTERFREE,
        formKey: "gigantamax",
        ability: AbilityId.TINTED_LENS,
      },
      {
        species: SpeciesId.TALONFLAME,
        heldItem: "FOCUS_BAND",
        ability: AbilityId.GALE_WINGS,
      },
      {
        species: SpeciesId.SCRAFTY,
        ability: AbilityId.INTIMIDATE,
      },
      {
        species: SpeciesId.URSALUNA,
        heldItem: "SHELL_BELL",
        ability: AbilityId.BULLETPROOF,
      },
    ],
  },
};
/**
 * 每场偶像战的对战形式，由编排表的「对战形式」列生成。
 *
 * 留空时按偶像数量推断：两个偶像 = 双打，一个 = 单打。
 * 单偶像也可能双打，所以在表里显式填「双打」即可覆盖。
 */
export const IDOL_BATTLE_VARIANTS: Readonly<Record<number, "single" | "double">> = {
  5: "single",
  8: "double",
  15: "single",
  20: "double",
  25: "single",
  30: "single",
  35: "single",
  40: "double",
  43: "single",
  47: "double",
  50: "double",
  54: "single",
  60: "double",
  62: "single",
  65: "single",
  68: "double",
  70: "double",
  75: "double",
  82: "double",
  84: "double",
  86: "double",
  88: "double",
  93: "double",
  98: "double",
  99: "single",
  100: "double",
};
