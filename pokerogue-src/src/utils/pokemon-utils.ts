import { MAX_TERAS_PER_ARENA } from "#app/constants";
import { globalScene } from "#app/global-scene";
import { speciesDataRegistry } from "#app/global-species-data-registry";
import { POKERUS_STARTER_COUNT } from "#balance/starters";
import { starterColors } from "#data/data-lists";
import { BattlerIndex } from "#enums/battler-index";
import { MAX_REGULAR_POKEMON_TYPE, MIN_REGULAR_POKEMON_TYPE, type RegularPokemonType } from "#enums/pokemon-type";
import { SpeciesId } from "#enums/species-id";
import type { EnemyPokemon, PlayerPokemon, Pokemon } from "#field/pokemon";
import type { StarterSpeciesId } from "#types/starter-species-id";
import { randSeedIntRange, randSeedItem } from "#utils/common";

/**
 * Converts the internal id of the Pokemon into its national dex number
 * @param speciesId - The {@linkcode SpeciesId} to get the dex number of
 * @returns The national dex number matching the `SpeciesId`
 */
export function getDexNumber(speciesId: SpeciesId): number {
  return speciesId % 2000;
}

/**
 * Method to get the daily list of starters with Pokerus.
 * @returns A list of starters with Pokerus
 */
export function getPokerusStarters(): StarterSpeciesId[] {
  /* 本项目关闭了 Pokerus（紫色边框 / 经验病毒）。
     返回空列表即可：初始选择界面拿到的是空数组，紫框永远不显示，
     对应的教程也不会触发，其他地方引用的 `pokerusSpeciesIds.includes(...)`
     一律返回 false。
     下面的原实现保留着，将来要恢复直接放回去。 */
  return [];

  // eslint-disable-next-line no-unreachable
  const pokerusStarters: StarterSpeciesId[] = [];
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  globalScene.executeWithSeedOffset(
    () => {
      while (pokerusStarters.length < POKERUS_STARTER_COUNT) {
        const randomSpeciesId = randSeedItem(speciesDataRegistry.getAllStarters());
        if (!pokerusStarters.includes(randomSpeciesId)) {
          pokerusStarters.push(randomSpeciesId);
        }
      }
    },
    0,
    date.getTime().toString(),
  );
  return pokerusStarters;
}

export function getFusedSpeciesName(speciesAName: string, speciesBName: string): string {
  const fragAPattern = /([a-z]{2}.*?[aeiou(?:y$)\-']+)(.*?)$/i;
  const fragBPattern = /([a-z]{2}.*?[aeiou(?:y$)\-'])(.*?)$/i;

  const [speciesAPrefixMatch, speciesBPrefixMatch] = [speciesAName, speciesBName].map(n => /^(?:[^ ]+) /.exec(n));
  const [speciesAPrefix, speciesBPrefix] = [speciesAPrefixMatch, speciesBPrefixMatch].map(m => (m ? m[0] : ""));

  if (speciesAPrefix) {
    speciesAName = speciesAName.slice(speciesAPrefix.length);
  }
  if (speciesBPrefix) {
    speciesBName = speciesBName.slice(speciesBPrefix.length);
  }

  const [speciesASuffixMatch, speciesBSuffixMatch] = [speciesAName, speciesBName].map(n => / (?:[^ ]+)$/.exec(n));
  const [speciesASuffix, speciesBSuffix] = [speciesASuffixMatch, speciesBSuffixMatch].map(m => (m ? m[0] : ""));

  if (speciesASuffix) {
    speciesAName = speciesAName.slice(0, -speciesASuffix.length);
  }
  if (speciesBSuffix) {
    speciesBName = speciesBName.slice(0, -speciesBSuffix.length);
  }

  const splitNameA = speciesAName.split(/ /g);
  const splitNameB = speciesBName.split(/ /g);

  const fragAMatch = fragAPattern.exec(speciesAName);
  const fragBMatch = fragBPattern.exec(speciesBName);

  let fragA: string;
  let fragB: string;

  fragA = splitNameA.length === 1 ? (fragAMatch ? fragAMatch[1] : speciesAName) : splitNameA.at(-1)!;

  if (splitNameB.length === 1) {
    if (fragBMatch) {
      const lastCharA = fragA.slice(fragA.length - 1);
      const prevCharB = fragBMatch[1].slice(fragBMatch.length - 1);
      fragB = (/[-']/.test(prevCharB) ? prevCharB : "") + fragBMatch[2] || prevCharB;
      if (lastCharA === fragB[0]) {
        if (/[aiu]/.test(lastCharA)) {
          fragB = fragB.slice(1);
        } else {
          const newCharMatch = new RegExp(`[^${lastCharA}]`).exec(fragB);
          if (newCharMatch?.index !== undefined && newCharMatch.index > 0) {
            fragB = fragB.slice(newCharMatch.index);
          }
        }
      }
    } else {
      fragB = speciesBName;
    }
  } else {
    fragB = splitNameB.at(-1)!;
  }

  if (splitNameA.length > 1) {
    fragA = `${splitNameA.slice(0, splitNameA.length - 1).join(" ")} ${fragA}`;
  }

  fragB = `${fragB.slice(0, 1).toLowerCase()}${fragB.slice(1)}`;

  // Prevents some unfortunate fusion names from Rapidash + X
  if (fragA === "Rapi") {
    fragA = "Rapid";
    if (fragB === "ng") {
      fragB = speciesBName.slice(speciesBName.length - 3);
    }
  }

  return `${speciesAPrefix || speciesBPrefix}${fragA}${fragB}${speciesBSuffix || speciesASuffix}`;
}

/**
 * Return whether two battler indices are considered allies.
 * To instead check with {@linkcode Pokemon} objects, use {@linkcode Pokemon.isOpponent}.
 * @param a - First battler index
 * @param b - Second battler index
 * @returns Whether the two battler indices are allies. Always `false` if either index is `ATTACKER`.
 */
export function areAllies(a: BattlerIndex, b: BattlerIndex): boolean {
  if (a === BattlerIndex.ATTACKER || b === BattlerIndex.ATTACKER) {
    return false;
  }
  return (
    (a === BattlerIndex.PLAYER || a === BattlerIndex.PLAYER_2)
    === (b === BattlerIndex.PLAYER || b === BattlerIndex.PLAYER_2)
  );
}

/**
 * Determine whether an enemy Pokémon will Terastallize the user
 *
 * Does not check if the Pokémon is allowed to Terastallize (e.g., if it's a mega)
 * @param pokemon - The Pokémon to check
 * @returns Whether the Pokémon will Terastallize
 *
 * @remarks
 * Should really only be called with an enemy Pokémon, but will technically work with any Pokémon.
 *
 * @privateRemarks
 * Assumes that Pokémon without a trainer will never tera, so this must be changed if
 * a wild Pokémon is allowed to tera, e.g. for a Mystery Encounter.
 */
/** 敌人等级相对玩家最高等级允许低多少级 */
const ENEMY_LEVEL_FLOOR_GAP = 5;

/**
 * 敌人等级下限：不低于队伍里最高等级减去 {@linkcode ENEMY_LEVEL_FLOOR_GAP} 级。
 *
 * 玩家练级快的时候，敌人才不会一路被碾压；前期玩家等级低时这个下限不起作用，
 * 仍然是原版的波次曲线。
 */
/** `?test=1` 时缓存一次，避免每次生成敌人都去解析 URL */
let cachedTestMode: boolean | null = null;

/** 是否处于 `?test=1` 的测试模式 */
export function isTestMode(): boolean {
  if (cachedTestMode !== null) {
    return cachedTestMode;
  }
  try {
    cachedTestMode = new URLSearchParams(window.location.search).get("test") === "1";
  } catch {
    cachedTestMode = false;
  }
  return cachedTestMode;
}

/** `?oneshot=` 的缓存值 */
let cachedOneShot: boolean | null = null;

/**
 * 玩家打敌人是否一击必杀。
 *
 * 默认跟随 `?test=1`（测试模式下自动开），也可以用 URL 单独控制：
 *   `?oneshot=0`  即使 test=1 也关掉
 *   `?oneshot=1`  不开 test 也想秒杀时用
 */
export function isOneShotEnabled(): boolean {
  if (cachedOneShot !== null) {
    return cachedOneShot;
  }
  try {
    const raw = new URLSearchParams(window.location.search).get("oneshot");
    if (raw === "0") {
      cachedOneShot = false;
    } else if (raw === "1") {
      cachedOneShot = true;
    } else {
      cachedOneShot = isTestMode();
    }
  } catch {
    cachedOneShot = false;
  }
  return cachedOneShot;
}

export function getEnemyLevelFloor(): number {
  /* 测试模式（?test=1）下玩家被硬拉到 100 级，敌人不该跟着飞涨，
     否则看不出原始波次曲线 */
  if (isTestMode()) {
    return 1;
  }
  const party = globalScene.getPlayerParty();
  if (party.length === 0) {
    return 1;
  }
  return Math.max(Math.max(...party.map(p => p.level)) - ENEMY_LEVEL_FLOOR_GAP, 1);
}

export function willTerastallize(pokemon: Pokemon): boolean {
  // cast is safe, as if it is just a Pokémon, initialTeamIndex will be undefined triggering the null check
  const initialTeamIndex = (pokemon as EnemyPokemon).initialTeamIndex;
  return (
    initialTeamIndex != null
    && pokemon.hasTrainer()
    && (globalScene.currentBattle?.trainer?.config.trainerAI.instantTeras.includes(initialTeamIndex) ?? false)
  );
}

/**
 * Determine whether the Pokémon's species is tera capable, and that the player has acquired the tera orb.
 * @param pokemon - The Pokémon to check
 * @returns Whether
 */
export function canSpeciesTera(pokemon: Pokemon): boolean {
  const hasTeraMod = globalScene.findModifier(modifier => modifier.is("TerastallizeAccessModifier")) != null;
  const isBlockedForm = pokemon.isMega() || pokemon.isMax() || pokemon.hasSpecies(SpeciesId.NECROZMA, "ultra");
  return hasTeraMod && !isBlockedForm;
}

/**
 * Same as {@linkcode canSpeciesTera}, but also checks that the player has not already used their tera in the arena.
 *
 * @remarks
 * ⚠️ This does not account for tera commands that may be pending, so this should not be used during command selection!
 * @param pokemon - The Pokémon to check
 * @returns Whether the Pokémon can Terastallize
 */
export function canTerastallize(pokemon: PlayerPokemon): boolean {
  const hasAvailableTeras = globalScene.arena.playerTerasUsed < MAX_TERAS_PER_ARENA;
  return hasAvailableTeras && canSpeciesTera(pokemon);
}

export function decodeNickname(nickname: string, pokemonName: string): string {
  try {
    return decodeURIComponent(escape(atob(nickname))); // TODO: this seems jank, and `escape` is deprecated
  } catch (err) {
    console.error(`Failed to decode nickname for ${pokemonName}!\n`, err);
    return pokemonName;
  }
}

/** @returns A random {@linkcode RegularPokemonType} */
export function getRandomRegularPokemonType(): RegularPokemonType {
  return randSeedIntRange(MIN_REGULAR_POKEMON_TYPE, MAX_REGULAR_POKEMON_TYPE) as RegularPokemonType;
}

/**
 * Get the starter color for a given speciesId.
 * @remarks
 * Falls back to white if no color is found for the speciesId.
 * @param speciesId - The {@linkcode SpeciesId} of the Pokémon to get the starter color for
 * @returns A tuple of the starter color
 */
export function getStarterColors(speciesId: SpeciesId): [string, string] {
  if (!starterColors[speciesId]) {
    console.warn(`Missing starter colors for "${SpeciesId[speciesId]}".`);
    // Default to white if no colors are found
    starterColors[speciesId] = ["#FFFFFF", "#FFFFFF"];
  }
  return starterColors[speciesId];
}
