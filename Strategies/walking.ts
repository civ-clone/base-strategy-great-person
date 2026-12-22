import {
  TreatyLevel,
  hasTreatyLevel,
} from '@civ-clone/base-diplomacy/lib/treatyLevel';
import { ILandMassRegistry } from '@civ-clone/core-world/LandMassRegistry';
import { InteractionRegistry } from '@civ-clone/core-diplomacy/InteractionRegistry';
import Move from '@civ-clone/base-unit-action-move/Move';
import NoOrders from '@civ-clone/base-unit-action-no-orders/NoOrders';
import Path from '@civ-clone/core-world-path/Path';
import { PathFinderRegistry } from '@civ-clone/core-world-path/PathFinderRegistry';
import Player from '@civ-clone/core-player/Player';
import { RuleRegistry } from '@civ-clone/core-rule/RuleRegistry';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';
import { UnitRegistry } from '@civ-clone/core-unit/UnitRegistry';
import isBarbarian from '@civ-clone/base-civilization-barbarian/isBarbarian';

// How a computer player's great people walk: to where they can reach, out of the way of units that might attack them.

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

// Steps at most in one turn, however the rules count a move.
const STEP_LIMIT = 100;

/**
 * Whether `other`'s units might attack `player`'s: the barbarians', and those of any player without at least a
 *  ceasefire with them, as the diplomacy packages have it (`hasTreatyLevel(…, TreatyLevel.Ceasefire)`: at war, or met
 *  with no treaty). Not their own, nor those of a player at peace or under a ceasefire.
 */
export const isHostile = (
  player: Player,
  other: Player,
  game: Pick<WalkingGame, 'interactions'>
): boolean =>
  other !== player &&
  (isBarbarian(other) ||
    !hasTreatyLevel(
      { interactionRegistry: game.interactions },
      player,
      other,
      TreatyLevel.Ceasefire
    ));

/**
 * The tiles with, or beside, a unit that might attack `player`'s (`isHostile`) that `player` can see: one in sight of
 *  any of their units, where it stands now.
 */
export const dangerFor = (
  player: Player,
  game: Pick<WalkingGame, 'interactions' | 'units'>
): Set<Tile> => {
  const seen = new Set<Tile>(),
    danger = new Set<Tile>();

  game.units
    .getByPlayer(player)
    .filter((unit: Unit): boolean => !unit.destroyed())
    .forEach((unit: Unit): void =>
      unit
        .tile()
        .getSurroundingArea(unit.visibility().value())
        .entries()
        .forEach((tile: Tile) => seen.add(tile))
    );

  seen.forEach((tile: Tile): void => {
    if (
      game.units
        .getByTile(tile)
        .some(
          (other: Unit): boolean =>
            !other.destroyed() && isHostile(player, other.player(), game)
        )
    ) {
      danger.add(tile);
      tile.getNeighbours().forEach((near: Tile) => danger.add(near));
    }
  });

  return danger;
};

/** Whether `unit` can reach `tile`: on the same land mass, where the game knows both, else where there is a path. */
export const canReach = (
  unit: Unit,
  tile: Tile,
  game: Pick<WalkingGame, 'landMasses' | 'pathFinders'>
): boolean => {
  if (unit.tile() === tile) {
    return true;
  }

  const from = game.landMasses?.getByTile(unit.tile()) ?? null,
    to = game.landMasses?.getByTile(tile) ?? null;

  if (from !== null && to !== null) {
    return from === to;
  }

  return Path.for(unit, unit.tile(), tile, game.pathFinders) !== undefined;
};

/** `unit`'s path to `tile`, or `undefined` where the path finders find none. */
export const pathFor = (
  unit: Unit,
  tile: Tile,
  game: Pick<WalkingGame, 'pathFinders'>
): Path | undefined => Path.for(unit, unit.tile(), tile, game.pathFinders);

/**
 * Walks `unit` along its path towards `tile`, a step at a time while it has moves left and isn't there yet (or, with
 *  `until`, until that holds), never onto a tile in danger (`dangerFor`, worked out again before each step) unless
 *  `safe` says it is (one its own player's soldiers hold, say), nor onto `tile` itself where `until` is given. Where
 *  the way is blocked, or it can find none, it waits where it is. Returns whether it moved.
 */
export const walkTowards = (
  unit: Unit,
  tile: Tile,
  game: WalkingGame,
  until: (unit: Unit) => boolean = (walker: Unit): boolean =>
    walker.tile() === tile,
  safe: (tile: Tile) => boolean = (): boolean => false
): boolean => {
  if (until(unit)) {
    return false;
  }

  const path = pathFor(unit, tile, game);
  let moved = false;

  if (!path) {
    return false;
  }

  for (
    let steps = 0;
    steps < STEP_LIMIT &&
    path.length > 0 &&
    !unit.destroyed() &&
    unit.moves().value() > 0 &&
    !until(unit);
    steps++
  ) {
    const next = path.start();

    // The path's start may be where the unit stands.
    if (next === unit.tile()) {
      path.shift();

      continue;
    }

    const move =
      next.isNeighbourOf(unit.tile()) &&
      (safe(next) || !dangerFor(unit.player(), game).has(next))
        ? unit
            .actions(next)
            .find((action): boolean => action.constructor === Move)
        : undefined;

    // Blocked, or into danger: it waits where it is.
    if (move === undefined) {
      return moved;
    }

    path.shift();
    unit.action(move);
    moved = true;
  }

  return moved;
};

/** Stands `unit` down for the turn where it is, if it has moves left. Returns whether it did. */
export const standDown = (
  unit: Unit,
  game: Pick<WalkingGame, 'rules'>
): boolean => {
  if (unit.destroyed() || unit.moves().value() <= 0) {
    return false;
  }

  unit.action(new NoOrders(unit.tile(), unit.tile(), unit, game.rules));

  return true;
};

/** How many turns in a row a great person may be held up on its way before it gives up on where it is going. */
export const BLOCKED_TURNS = 3;

/**
 * Where each great person is going, and how many turns in a row it has been held up on the way: one held up for
 *  `turns` turns gives that target up (`dropped`), so a way blocked for good sends it elsewhere, or to a golden age.
 *  Kept for the game's session only: a game loaded tries each target afresh.
 */
export class BlockedTargets<Target> {
  private _dropped: WeakMap<Unit, Target[]> = new WeakMap();
  private _held: WeakMap<Unit, [Target, number]> = new WeakMap();
  private _turns: number;

  constructor(turns: number = BLOCKED_TURNS) {
    this._turns = turns;
  }

  /** Whether `unit` has given up on `target`. */
  dropped(unit: Unit, target: Target): boolean {
    return (this._dropped.get(unit) ?? []).includes(target);
  }

  /**
   * Notes a turn of `unit` going to `target`: held up if it didn't move and isn't there. Returns whether it gives
   *  `target` up with this turn.
   */
  note(unit: Unit, target: Target, heldUp: boolean): boolean {
    const [last, turns] = this._held.get(unit) ?? [null, 0],
      count = heldUp ? (last === target ? turns : 0) + 1 : 0;

    if (count < this._turns) {
      this._held.set(unit, [target, count]);

      return false;
    }

    this._held.delete(unit);
    this._dropped.set(unit, [...(this._dropped.get(unit) ?? []), target]);

    return true;
  }
}
