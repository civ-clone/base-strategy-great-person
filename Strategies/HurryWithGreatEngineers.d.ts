import { WalkingGame } from './walking';
import { HurryGame } from '@civ-clone/base-unit-action-great-person/hurry';
import { IBuildable as Buildable } from '@civ-clone/core-city-build/Buildable';
import City from '@civ-clone/core-city/City';
import GreatPerson from '@civ-clone/core-great-person/GreatPerson';
import HurryBuild from '@civ-clone/base-unit-action-great-person/HurryBuild';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import Strategy from '@civ-clone/core-strategy/Strategy';
import Unit from '@civ-clone/core-unit/Unit';
/** What hurrying builds with great people reads of a game. */
export type HurryWithGreatEngineersGame = WalkingGame & HurryGame;
/** Options for `HurryWithGreatEngineers`. */
export interface HurryWithGreatEngineersOptions {
  /** The kinds that hurry builds: the Great Engineer without. */
  kinds?: (typeof GreatPerson)[];
  /** Whether what `city` builds is a Wonder, which is hurried first: core-wonder's `Wonder` without. */
  buildsWonder?: (city: City) => boolean;
  /** The Wonders `city` could build instead, the best first: core-wonder's, the costliest first, without. */
  wonders?: (city: City) => Buildable[];
  /**
   * How much of what a great person can add a build must take, where no Wonder can be built, for it to be hurried
   *  rather than kept for a golden age: three quarters without.
   */
  worthwhile?: number;
}
/** Whether what `city` is building is a Wonder, as core-wonder has it. */
export declare const buildsWonder: (
  game: Pick<HurryGame, 'cityBuilds'>
) => (city: City) => boolean;
/** Whether `item` is a Wonder, as core-wonder has it. */
export declare const isWonder: (item: Buildable) => boolean;
/** The Wonders `city` could build, as core-wonder has them, the costliest first. */
export declare const availableWonders: (
  game: Pick<HurryGame, 'cityBuilds'>
) => (city: City) => Buildable[];
/** The `HurryBuild` action `unit` is offered where it stands, or `null`. */
export declare const hurryBuildFor: (unit: Unit) => HurryBuild | null;
/** Where a Great Engineer goes, and the Wonder its city starts first, if it isn't building one. */
export interface HurryTarget {
  city: City;
  wonder: Buildable | null;
}
/**
 * Before and after each of its turns, a computer player's Great Engineers hurry what its cities build. Where one of
 *  the cities it can reach builds a Wonder, or could, each goes to one, a city building a Wonder first, then the
 *  nearest, starts the Wonder there if the city isn't building one (`wonders`' first) and hurries it. Otherwise it
 *  hurries a build only where it would add at least `worthwhile` of what it can (all a build takes at most): the
 *  costliest build first, then the one it would add most to, then the nearest. It walks there out of danger
 *  (`walking`), hurries once it stands in the city with a move left, and stands down for the turn on the way, or
 *  where the way is blocked; held up for `BLOCKED_TURNS` turns in a row, it gives that city up. One with no build
 *  worth hurrying that it can reach is kept for a golden age (`wants` says which are taken).
 */
export declare class HurryWithGreatEngineers extends Strategy {
  private _blocked;
  private _buildsWonder;
  private _game;
  private _kinds;
  private _wonders;
  private _worthwhile;
  constructor(
    game: HurryWithGreatEngineersGame,
    {
      kinds,
      buildsWonder: wonder,
      wonders,
      worthwhile,
    }?: HurryWithGreatEngineersOptions
  );
  handles(action: PlayerAction): boolean;
  attempt(action: PlayerAction): boolean;
  /** Whether `unit` has a build worth hurrying, so this strategy uses it this turn. */
  wants(unit: Unit): boolean;
  /** `player`'s great people that hurry builds. */
  private engineers;
  /** Whether `unit` would add at least `worthwhile` of all it can to `city`'s build. */
  private worthHurrying;
  /**
   * Where `unit` goes, of its player's cities it can reach and hasn't given up: one building a Wonder it can add to,
   *  or that could start one, the one building first, then the nearest; otherwise one with a build worth hurrying, the
   *  most expensive first, then the one it would add most to, then the nearest. `null` where there is none.
   */
  targetFor(unit: Unit): HurryTarget | null;
}
export default HurryWithGreatEngineers;
