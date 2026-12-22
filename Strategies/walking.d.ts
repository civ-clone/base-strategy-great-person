import { ILandMassRegistry } from '@civ-clone/core-world/LandMassRegistry';
import { InteractionRegistry } from '@civ-clone/core-diplomacy/InteractionRegistry';
import Path from '@civ-clone/core-world-path/Path';
import { PathFinderRegistry } from '@civ-clone/core-world-path/PathFinderRegistry';
import Player from '@civ-clone/core-player/Player';
import { RuleRegistry } from '@civ-clone/core-rule/RuleRegistry';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';
import { UnitRegistry } from '@civ-clone/core-unit/UnitRegistry';
/**
 * What walking reads of a game: its land masses, where it has them, to tell what a great person can reach, and its
 *  interactions, to tell who might attack it.
 */
export type WalkingGame = {
  interactions: InteractionRegistry;
  landMasses?: Pick<ILandMassRegistry, 'getByTile'>;
  pathFinders: PathFinderRegistry;
  rules: RuleRegistry;
  units: UnitRegistry;
};
/**
 * Whether `other`'s units might attack `player`'s: the barbarians', and those of any player without at least a
 *  ceasefire with them, as the diplomacy packages have it (`hasTreatyLevel(…, TreatyLevel.Ceasefire)`: at war, or met
 *  with no treaty). Not their own, nor those of a player at peace or under a ceasefire.
 */
export declare const isHostile: (
  player: Player,
  other: Player,
  game: Pick<WalkingGame, 'interactions'>
) => boolean;
/**
 * The tiles with, or beside, a unit that might attack `player`'s (`isHostile`) that `player` can see: one in sight of
 *  any of their units, where it stands now.
 */
export declare const dangerFor: (
  player: Player,
  game: Pick<WalkingGame, 'interactions' | 'units'>
) => Set<Tile>;
/** Whether `unit` can reach `tile`: on the same land mass, where the game knows both, else where there is a path. */
export declare const canReach: (
  unit: Unit,
  tile: Tile,
  game: Pick<WalkingGame, 'landMasses' | 'pathFinders'>
) => boolean;
/** `unit`'s path to `tile`, or `undefined` where the path finders find none. */
export declare const pathFor: (
  unit: Unit,
  tile: Tile,
  game: Pick<WalkingGame, 'pathFinders'>
) => Path | undefined;
/**
 * Walks `unit` along its path towards `tile`, a step at a time while it has moves left and isn't there yet (or, with
 *  `until`, until that holds), never onto a tile in danger (`dangerFor`, worked out again before each step) unless
 *  `safe` says it is (one its own player's soldiers hold, say), nor onto `tile` itself where `until` is given. Where
 *  the way is blocked, or it can find none, it waits where it is. Returns whether it moved.
 */
export declare const walkTowards: (
  unit: Unit,
  tile: Tile,
  game: WalkingGame,
  until?: (unit: Unit) => boolean,
  safe?: (tile: Tile) => boolean
) => boolean;
/** Stands `unit` down for the turn where it is, if it has moves left. Returns whether it did. */
export declare const standDown: (
  unit: Unit,
  game: Pick<WalkingGame, 'rules'>
) => boolean;
/** How many turns in a row a great person may be held up on its way before it gives up on where it is going. */
export declare const BLOCKED_TURNS = 3;
/**
 * Where each great person is going, and how many turns in a row it has been held up on the way: one held up for
 *  `turns` turns gives that target up (`dropped`), so a way blocked for good sends it elsewhere, or to a golden age.
 *  Kept for the game's session only: a game loaded tries each target afresh.
 */
export declare class BlockedTargets<Target> {
  private _dropped;
  private _held;
  private _turns;
  constructor(turns?: number);
  /** Whether `unit` has given up on `target`. */
  dropped(unit: Unit, target: Target): boolean;
  /**
   * Notes a turn of `unit` going to `target`: held up if it didn't move and isn't there. Returns whether it gives
   *  `target` up with this turn.
   */
  note(unit: Unit, target: Target, heldUp: boolean): boolean;
}
