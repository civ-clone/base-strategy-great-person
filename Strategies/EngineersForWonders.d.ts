import AvailableSpecialistRegistry from '@civ-clone/core-city/AvailableSpecialistRegistry';
import City from '@civ-clone/core-city/City';
import { CityBuildRegistry } from '@civ-clone/core-city-build/CityBuildRegistry';
import { CityGrowthRegistry } from '@civ-clone/core-city-growth/CityGrowthRegistry';
import { CityRegistry } from '@civ-clone/core-city/CityRegistry';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import { PlayerWorldRegistry } from '@civ-clone/core-player-world/PlayerWorldRegistry';
import { RuleRegistry } from '@civ-clone/core-rule/RuleRegistry';
import Specialist from '@civ-clone/core-city/Specialist';
import SpecialistRegistry from '@civ-clone/core-city/SpecialistRegistry';
import Strategy from '@civ-clone/core-strategy/Strategy';
import WorkedTileRegistry from '@civ-clone/core-city/WorkedTileRegistry';
import Yield from '@civ-clone/core-yield/Yield';
/** What turning citizens into Engineers reads of a game. */
export type EngineersForWondersGame = {
  availableSpecialists: AvailableSpecialistRegistry;
  cities: CityRegistry;
  cityBuilds: CityBuildRegistry;
  cityGrowth: CityGrowthRegistry;
  playerWorlds: PlayerWorldRegistry;
  rules: RuleRegistry;
  specialists: SpecialistRegistry;
  workedTiles: WorkedTileRegistry;
};
/** Options for `EngineersForWonders`. */
export interface EngineersForWondersOptions {
  /** The kind of specialist that makes shields: the plugin's Engineer. */
  engineer: typeof Specialist;
  /** Whether shields count most in `city`, so it has Engineers: while it builds a Wonder, say. */
  shieldsCountMost: (city: City) => boolean;
  /** The share of a city's size that may be Engineers at most: half without. */
  share?: number;
  /** The yields counted: base-terrain-yield-food's `Food` and base-terrain-yield-production's `Production` without. */
  food?: typeof Yield;
  production?: typeof Yield;
}
/**
 * Before each of its turns, a computer player turns citizens into Engineers in the cities where shields count most
 *  (`shieldsCountMost`: while one builds a Wonder), and back where they don't.
 *
 * In such a city, not in disorder, it takes the citizen off the worked tile (not the centre) giving fewest shields,
 *  then least food, and makes them an Engineer, one at a time, up to `share` of the city's size. It keeps each only
 *  where the city makes more shields for it, still grows (has food to spare), and isn't in disorder (the set's `CivilDisorder` rules); otherwise it puts that one back and stops, so
 *  a city doesn't trade its growth for shields. Elsewhere, and in a city with Engineers in disorder or no longer
 *  growing, each Engineer becomes the set's first kind of specialist (an Entertainer), which the computer player's own
 *  routines put back on a tile, or keep to calm the city. Entertainers stay the default, and are never made Engineers.
 */
export declare class EngineersForWonders extends Strategy {
  private _game;
  private _options;
  constructor(
    game: EngineersForWondersGame,
    { share, food, production, ...options }: EngineersForWondersOptions
  );
  handles(action: PlayerAction): boolean;
  attempt(action: PlayerAction): boolean;
  /** Turns `city`'s citizens into Engineers, or back. Returns whether any changed. */
  review(city: City): boolean;
  /** How many of `city`'s citizens may be Engineers. */
  private limit;
  /** `city`'s Engineers. */
  engineers(city: City): Specialist[];
  /** Whether the set's rules find `city` in civil disorder, with `yields`. */
  private inDisorder;
  /** Turns each of `city`'s Engineers into the set's first kind of specialist. Returns how many changed. */
  release(city: City): number;
  /** The tiles `city` works, but its centre, giving fewest shields first, then least food. */
  private leastShields;
  /**
   * Takes the citizen off `city`'s tile giving fewest shields and makes them an Engineer, keeping them only where the
   *  city makes more shields, still has food to spare and isn't in disorder. Returns whether it kept one.
   */
  private makeEngineer;
}
export default EngineersForWonders;
