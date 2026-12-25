import { WalkingGame } from './walking';
import City from '@civ-clone/core-city/City';
import { CityGrowthRegistry } from '@civ-clone/core-city-growth/CityGrowthRegistry';
import { CityRegistry } from '@civ-clone/core-city/CityRegistry';
import GreatPerson from '@civ-clone/core-great-person/GreatPerson';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import Strategy from '@civ-clone/core-strategy/Strategy';
import Tile from '@civ-clone/core-world/Tile';
import { TileImprovementRegistry } from '@civ-clone/core-tile-improvement/TileImprovementRegistry';
import { Turn } from '@civ-clone/core-turn-based-game/Turn';
import Unit from '@civ-clone/core-unit/Unit';
import { WorkedTileRegistry } from '@civ-clone/core-city/WorkedTileRegistry';
/** What settling great people reads of a game. */
export type SettleGreatPeopleGame = WalkingGame & {
  cities: CityRegistry;
  cityGrowth: CityGrowthRegistry;
  tileImprovements: TileImprovementRegistry;
  turn: Turn;
  workedTiles: WorkedTileRegistry;
};
/**
 * What a great person with nothing better to do is used for: joining a city, building its great improvement, or
 *  choosing between them (`choose`): building where that takes nothing away, and joining otherwise.
 */
export type SettleUse = 'join' | 'improve' | 'choose';
/** Options for `SettleGreatPeople`. */
export interface SettleGreatPeopleOptions {
  /** What they are used for. */
  use: SettleUse;
  /** The kinds it uses: the Scientist, Engineer, Merchant and Artist without (the General's uses are its own). */
  kinds?: (typeof GreatPerson)[];
  /**
   * How many turns in a row a great person waits for a better use (a golden age, say) before it is settled: 10
   *  without. A turn it has a use for, or isn't asked about, starts the count again, and so does loading a game: the
   *  count isn't saved, so one loaded waits up to `patience` turns more.
   */
  patience?: number;
  /**
   * Whether another strategy has a use for `unit` this turn, as a Great Engineer with a build to hurry or a Great
   *  Merchant with a city to trade with: none without.
   */
  leave?: (unit: Unit) => boolean;
  /**
   * How many of `city`'s buildings multiply what a great person of `Kind` adds (a Library's research, a Factory's
   *  shields), the set's own: none without, so the largest city is the best. They count before size: the best city
   *  for a kind is the one with most of them.
   */
  multipliers?: (city: City, Kind: typeof GreatPerson) => number;
  /**
   * Whether building a great improvement on `tile` takes nothing away from it, for `choose`. By default, whether it has
   *  no tile improvement at all, roads included; a set whose great improvements replace only farming and mining passes
   *  its own.
   */
  losesNothing?: (tile: Tile) => boolean;
}
/**
 * Before and after each of its turns, a computer player settles each great person that has had nothing better to do
 *  for `patience` turns in a row: no Research to do, nothing another strategy wants it for (`leave`), and no golden
 *  age started with it in that time. With `use` `join`, it joins the best of its player's cities it can reach for
 *  good: the one with most buildings multiplying what it adds (`multipliers`), then the largest, then the nearest. With
 *  `improve`, it builds its great improvement on the best free tile (`mayBuildGreatImprovement`) of the player's
 *  cities it can reach: one the largest city works first, then any of its tiles, then the next city's, the nearest
 *  first. With `choose`, it builds on the best free tile one of those cities works that building on takes nothing
 *  away from (`losesNothing`), in the same order, and joins the best city where there is none. It walks there out of
 *  danger (`walking`), gives the order once there with a move left, and stands down for the turn on the way; held up
 *  for `BLOCKED_TURNS` turns in a row, it gives that place up.
 */
export declare class SettleGreatPeople extends Strategy {
  private _blocked;
  private _game;
  private _kinds;
  private _leave;
  private _losesNothing;
  private _multipliers;
  private _patience;
  private _waiting;
  private _use;
  constructor(
    game: SettleGreatPeopleGame,
    {
      use,
      kinds,
      patience,
      leave,
      multipliers,
      losesNothing,
    }: SettleGreatPeopleOptions
  );
  handles(action: PlayerAction): boolean;
  attempt(action: PlayerAction): boolean;
  /** Whether `unit` is settled this turn, so other strategies leave it be. */
  wants(unit: Unit): boolean;
  /** Whether `unit` has had nothing better to do for `patience` turns in a row. */
  private isSettling;
  /** `player`'s great people to settle this turn. */
  private settling;
  /** `player`'s cities `unit` can reach, those with most multipliers first, then the largest, then the nearest. */
  private citiesFor;
  /** Whether a great person at `target` joins the city there, rather than building on it. */
  private joins;
  /**
   * Where `unit` goes: the best city's tile to join, or the best free tile to build on; `null` where there is none.
   *  Choosing, the best free tile one of the cities works that building on takes nothing away from (`losesNothing`),
   *  and the best city's tile where there is none.
   */
  targetFor(unit: Unit): Tile | null;
}
export default SettleGreatPeople;
