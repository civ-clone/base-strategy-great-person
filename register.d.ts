import { EngineersForWondersGame } from './Strategies/EngineersForWonders';
import { HurryWithGreatEngineersGame } from './Strategies/HurryWithGreatEngineers';
import { ResearchWithGreatScientistsGame } from './Strategies/ResearchWithGreatScientists';
import { StartGoldenAgesGame } from './Strategies/StartGoldenAgesWithGreatPeople';
import { TradeWithGreatMerchantsGame } from './Strategies/TradeWithGreatMerchants';
import {
  SettleGreatPeopleGame,
  SettleUse,
} from './Strategies/SettleGreatPeople';
import { LeadWithGreatGeneralsGame } from './Strategies/LeadWithGreatGenerals';
import City from '@civ-clone/core-city/City';
import GreatPerson from '@civ-clone/core-great-person/GreatPerson';
import Specialist from '@civ-clone/core-city/Specialist';
import { StrategyRegistry } from '@civ-clone/core-strategy/StrategyRegistry';
import Tile from '@civ-clone/core-world/Tile';
/** What registering the strategies reads of a game. */
export type GreatPersonStrategiesGame = ResearchWithGreatScientistsGame &
  StartGoldenAgesGame &
  Partial<
    HurryWithGreatEngineersGame &
      TradeWithGreatMerchantsGame &
      EngineersForWondersGame &
      SettleGreatPeopleGame &
      LeadWithGreatGeneralsGame
  > & {
    strategies: StrategyRegistry;
  };
/** Options for `registerGreatPersonStrategies`. */
export interface GreatPersonStrategiesOptions {
  /** Hurry builds with Great Engineers: the game needs its city builds. */
  hurry?: boolean;
  /** Go on trade missions with Great Merchants: the game needs its interactions and treasuries. */
  trade?: boolean;
  /** The kind of specialist that makes shields: with one, citizens become them while a city builds a Wonder. */
  engineer?: typeof Specialist;
  /** Whether shields count most in `city`, for the Engineers: while it builds a Wonder without. */
  shieldsCountMost?: (city: City) => boolean;
  /**
   * What a great person with nothing better to do for `patience` turns is used for (`SettleGreatPeople`): joining a
   *  city, building its great improvement, or choosing between them (`choose`). Without, it waits for a golden age.
   *  The game needs its cities' growth, tile improvements, turn and worked tiles.
   */
  settle?: SettleUse;
  /** Whether building a great improvement on `tile` takes nothing away from it, for `choose`: none on it without. */
  losesNothing?: (tile: Tile) => boolean;
  /** How many turns a great person waits for a better use before it is settled: 10 without. */
  patience?: number;
  /** How many of `city`'s buildings multiply what a great person of `Kind` adds, for joining: none without. */
  multipliers?: (city: City, Kind: typeof GreatPerson) => number;
  /**
   * Lead with Great Generals (`LeadWithGreatGenerals`): with a stack at war, a Citadel near the border, or joining a
   *  city with no war. The game needs its cities' growth, players, tile improvements, turn and worked tiles.
   */
  generals?: boolean;
}
/**
 * Registers the computer players' strategies for great people in `game`: a Great Scientist does its Research at once,
 *  and great people start golden ages, gathering in one city for them. With `hurry`, a Great Engineer hurries a build
 *  first; with `trade`, a Great Merchant goes on a trade mission first; with `engineer`, citizens become Engineers while
 *  their city builds a Wonder; with `settle`, one with nothing better to do for `patience` turns joins a city, builds
 *  its great improvement, or chooses between them; with `generals`, Great Generals go with the largest stack at war,
 *  build Citadels near the border, or join a city with no war. Importing this package registers nothing.
 */
export declare const registerGreatPersonStrategies: (
  game: GreatPersonStrategiesGame,
  {
    hurry,
    trade,
    engineer,
    shieldsCountMost,
    settle,
    patience,
    multipliers,
    losesNothing,
    generals,
  }?: GreatPersonStrategiesOptions
) => void;
export default registerGreatPersonStrategies;
