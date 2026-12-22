import {
  BlockedTargets,
  WalkingGame,
  canReach,
  dangerFor,
  standDown,
  walkTowards,
} from './walking';
import {
  atWarWith,
  mayBuildGreatImprovement,
  ownerOf,
} from '@civ-clone/base-great-improvement/greatImprovements';
import ActiveUnit from '@civ-clone/base-player-action-active-unit/ActiveUnit';
import AfterTurn from '@civ-clone/core-strategy-ai-client/PlayerActions/AfterTurn';
import BeforeTurn from '@civ-clone/core-strategy-ai-client/PlayerActions/BeforeTurn';
import BuildGreatImprovement from '@civ-clone/base-unit-action-great-person/BuildGreatImprovement';
import { Citadel } from '@civ-clone/base-great-improvement/Improvements';
import City from '@civ-clone/core-city/City';
import { CityGrowthRegistry } from '@civ-clone/core-city-growth/CityGrowthRegistry';
import { CityRegistry } from '@civ-clone/core-city/CityRegistry';
import Game from '@civ-clone/core-game/Game';
import GreatGeneral from '@civ-clone/core-great-person/GreatGeneral';
import GreatPerson from '@civ-clone/core-great-person/GreatPerson';
import JoinAsGreatPerson from '@civ-clone/base-unit-action-great-person/JoinAsGreatPerson';
import NonCombatant from '@civ-clone/base-unit-trait-non-combatant/NonCombatant';
import Player from '@civ-clone/core-player/Player';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import { PlayerRegistry } from '@civ-clone/core-player/PlayerRegistry';
import Strategy from '@civ-clone/core-strategy/Strategy';
import Tile from '@civ-clone/core-world/Tile';
import { TileImprovementRegistry } from '@civ-clone/core-tile-improvement/TileImprovementRegistry';
import TileImprovement from '@civ-clone/core-tile-improvement/TileImprovement';
import { Turn } from '@civ-clone/core-turn-based-game/Turn';
import Unit from '@civ-clone/core-unit/Unit';
import { WorkedTileRegistry } from '@civ-clone/core-city/WorkedTileRegistry';
import isBarbarian from '@civ-clone/base-civilization-barbarian/isBarbarian';

/** What leading with Great Generals reads of a game. */
export type LeadWithGreatGeneralsGame = WalkingGame & {
  cities: CityRegistry;
  cityGrowth: CityGrowthRegistry;
  players: PlayerRegistry;
  tileImprovements: TileImprovementRegistry;
  turn: Turn;
  workedTiles: WorkedTileRegistry;
  /** A game's extensions, where it has them: whose each Citadel is (base-great-improvement's `ownerOf`). */
  extension?: Game['extension'];
};

/** Options for `LeadWithGreatGenerals`. */
export interface LeadWithGreatGeneralsOptions {
  /** The General's kind: core-great-person's without. */
  Kind?: typeof GreatPerson;
  /** The improvement a General builds near the border: base-great-improvement's Citadel without. */
  Improvement?: typeof TileImprovement;
  /** How many moves from a city of a rival at war a tile is near the border: 3 without. */
  border?: number;
  /** How many moves apart a player's Citadels are at least: 3 without. */
  apart?: number;
  /** How many turns in a row with no war a General waits before it joins a city: 5 without. Not saved. */
  patience?: number;
}

/** The moves it takes to get from `from` to `to`. */
const stepsBetween = (from: Tile, to: Tile): number =>
  from.map().topology().steps(from.x(), from.y(), to.x(), to.y());

/** Whether `unit` fights: no great person, no `NonCombatant`, and an attack of its own. */
const fights = (unit: Unit): boolean =>
  !unit.destroyed() &&
  !(unit instanceof GreatPerson) &&
  !unit.hasTrait(NonCombatant) &&
  unit.attack().value() > 0;

/** The order of `Type` `unit` is offered where it stands, or `null`. */
const offered = <T>(unit: Unit, Type: new (...args: any[]) => T): T | null =>
  (unit
    .actions(unit.tile())
    .find((action): boolean => action instanceof Type) as T | undefined) ??
  null;

/** What each General is to do this turn. */
type Role =
  | { kind: 'lead'; tile: Tile }
  | { kind: 'build'; tile: Tile }
  | { kind: 'join' }
  | { kind: 'wait' };

/**
 * A computer player's Great Generals go where they help most.
 *
 * - **At war** with a rival (a player met with no peace or ceasefire, not the barbarians: base-great-improvement's
 *  `atWarWith`), each General leads a stack of its player's soldiers (`stackFor`), one General to a stack: the stacks
 *  nearest a city of a rival at war first (in bands of 3 moves), so a front line before a home garrison, then stacks
 *  that stay put (fortified, sentried or in a city), then the largest, then the nearest. It goes to its stack after
 *  the soldiers have moved: offered as an active unit, it waits once, so it is offered again last, then walks to its
 *  stack and stands down (and in `AfterTurn` if it wasn't offered). Each General but the first builds a Citadel
 *  (`Improvement`) on a tile of its player's territory near the border (`border` moves from a city of a rival at war,
 *  `apart` moves from its player's own Citadels), the nearest that city first, where there is one; a General with no
 *  stack it can reach builds one too, or joins a city.
 * - **With no war** for `patience` turns in a row, a General joins the largest of its player's cities it can reach for
 *  good (`JoinAsGreatPerson`), so the units built there start as veterans; until then it stands down.
 *
 * It walks out of danger (`walking`), but onto a tile its player's soldiers hold, never alone into danger. Held up
 *  for `BLOCKED_TURNS` turns in a row, it gives that place up.
 */
export class LeadWithGreatGenerals extends Strategy {
  private _apart: number;
  private _blocked: BlockedTargets<Tile> = new BlockedTargets();
  private _border: number;
  private _game: LeadWithGreatGeneralsGame;
  private _Improvement: typeof TileImprovement;
  private _Kind: typeof GreatPerson;
  private _patience: number;
  // The turn each player's peace started, and the last turn it was still at peace. Not saved.
  private _peace: WeakMap<Player, { since: number; last: number }> =
    new WeakMap();

  constructor(
    game: LeadWithGreatGeneralsGame,
    {
      Kind = GreatGeneral,
      Improvement = Citadel,
      border = 3,
      apart = 3,
      patience = 5,
    }: LeadWithGreatGeneralsOptions = {}
  ) {
    super(game.rules);

    this._apart = apart;
    this._border = border;
    this._game = game;
    this._Improvement = Improvement;
    this._Kind = Kind;
    this._patience = patience;
  }

  handles(action: PlayerAction): boolean {
    return (
      action instanceof BeforeTurn ||
      action instanceof AfterTurn ||
      (action instanceof ActiveUnit && this.wants(action.value() as Unit))
    );
  }

  attempt(action: PlayerAction): boolean {
    if (!this.handles(action)) {
      return false;
    }

    const player = action.player() as Player;

    if (action instanceof ActiveUnit) {
      return this.offered(action.value() as Unit);
    }

    const roles = this.rolesOf(player);
    let acted = false;

    roles.forEach((role: Role, general: Unit): void => {
      if (role.kind === 'lead') {
        // Not before the soldiers have moved: as an active unit, or in `AfterTurn`.
        acted =
          (action instanceof AfterTurn && this.lead(general, role.tile)) ||
          acted;

        return;
      }

      if (!(action instanceof BeforeTurn)) {
        return;
      }

      acted =
        (role.kind === 'build'
          ? this.build(general, role.tile)
          : role.kind === 'join'
          ? this.join(general)
          : standDown(general, this._game)) || acted;
    });

    return acted;
  }

  /** Whether `unit` is one of this strategy's Generals, so other strategies leave it be. */
  wants(unit: Unit): boolean {
    return !unit.destroyed() && unit instanceof this._Kind;
  }

  /**
   * What each of `player`'s Generals is to do: at war, the first leads a stack, the others build a Citadel where there
   *  is a tile for one or else lead a stack of their own, and one with no stack builds or joins; with no war, each
   *  joins a city once the peace has lasted `patience` turns, and waits until then.
   */
  rolesOf(player: Player): Map<Unit, Role> {
    const roles = new Map<Unit, Role>(),
      generals = this.generalsOf(player),
      rivals = this.rivalsAtWar(player),
      joining = rivals.length === 0 && this.peaceful(player),
      taken = new Set<Tile>();

    generals.forEach((general: Unit, index: number): void => {
      if (rivals.length === 0) {
        roles.set(general, { kind: joining ? 'join' : 'wait' });

        return;
      }

      const citadel = (): Tile | null => this.citadelTile(general, rivals),
        early = index > 0 ? citadel() : null;

      if (early !== null) {
        roles.set(general, { kind: 'build', tile: early });

        return;
      }

      const stack = this.stackFor(general, rivals, taken);

      if (stack !== null) {
        taken.add(stack);
        roles.set(general, { kind: 'lead', tile: stack });

        return;
      }

      const late = index > 0 ? null : citadel();

      roles.set(
        general,
        late !== null ? { kind: 'build', tile: late } : { kind: 'join' }
      );
    });

    return roles;
  }

  /**
   * The tile of the stack of `general`'s player's soldiers it should lead: of those it can reach, on land and not
   *  `taken` or held by another of their Generals, the nearest a city of `rivals` (in bands of 3 moves), then one that
   *  stays put (fortified, sentried or in a city), then the largest, then the nearest it.
   */
  stackFor(
    general: Unit,
    rivals: Player[] = this.rivalsAtWar(general.player()),
    taken: Set<Tile> = new Set()
  ): Tile | null {
    const player = general.player(),
      stacks = new Map<Tile, Unit[]>(),
      enemyCities = rivals.flatMap((rival: Player): City[] =>
        this._game.cities.getByPlayer(rival)
      ),
      front = (tile: Tile): number =>
        enemyCities.length === 0
          ? 0
          : Math.floor(
              Math.min(
                ...enemyCities.map((city: City): number =>
                  stepsBetween(tile, city.tile())
                )
              ) / 3
            ),
      settled = (tile: Tile, units: Unit[]): number =>
        this._game.cities.getByTile(tile)?.player() === player ||
        // Fortified or sentried: busy, and not active (base-unit-action-fortify's, base-unit-action-sleep's).
        units.some(
          (unit: Unit): boolean => unit.busy() !== null || !unit.active()
        )
          ? 0
          : 1,
      led = new Set<Tile>(
        this.generalsOf(player)
          .filter((other: Unit): boolean => other !== general)
          .map((other: Unit): Tile => other.tile())
      );

    this._game.units
      .getByPlayer(player)
      .filter(fights)
      .forEach((unit: Unit): void => {
        stacks.set(unit.tile(), [...(stacks.get(unit.tile()) ?? []), unit]);
      });

    return (
      [...stacks.entries()]
        .filter(
          ([tile]): boolean =>
            tile.isLand() &&
            !taken.has(tile) &&
            !led.has(tile) &&
            !this._blocked.dropped(general, tile) &&
            canReach(general, tile, this._game)
        )
        .map(([tile, units]): [Tile, number[]] => [
          tile,
          [
            front(tile),
            settled(tile, units),
            -units.length,
            stepsBetween(general.tile(), tile),
          ],
        ])
        .sort(
          ([, a], [, b]): number =>
            a.map((value, index) => value - b[index]).find((d) => d !== 0) ?? 0
        )[0]?.[0] ?? null
    );
  }

  /**
   * The tile `general` builds a Citadel on: one of its player's cities' tiles within `border` moves of a city of a
   *  rival at war, that it may build on and can reach, out of danger, `apart` moves from the player's own Citadels:
   *  the nearest that rival city first, then the nearest `general`. `null` where there is none.
   */
  citadelTile(general: Unit, rivals: Player[]): Tile | null {
    const player = general.player(),
      enemyCities = rivals.flatMap((rival: Player): City[] =>
        this._game.cities.getByPlayer(rival)
      ),
      citadels = this._game.tileImprovements
        .entries()
        .filter(
          (improvement: TileImprovement): boolean =>
            improvement instanceof this._Improvement &&
            this.ownsCitadel(player, improvement)
        )
        .map((improvement: TileImprovement): Tile => improvement.tile()),
      danger = dangerFor(player, this._game),
      nearestEnemy = (tile: Tile): number =>
        Math.min(
          ...enemyCities.map((city: City): number =>
            stepsBetween(tile, city.tile())
          )
        );

    if (enemyCities.length === 0) {
      return null;
    }

    const candidates = new Set<Tile>();

    this._game.cities.getByPlayer(player).forEach((city: City): void =>
      city
        .tiles()
        .entries()
        .forEach((tile: Tile) => candidates.add(tile))
    );

    return (
      [...candidates]
        .filter(
          (tile: Tile): boolean =>
            nearestEnemy(tile) <= this._border &&
            !danger.has(tile) &&
            !this._blocked.dropped(general, tile) &&
            citadels.every(
              (other: Tile): boolean => stepsBetween(tile, other) >= this._apart
            ) &&
            mayBuildGreatImprovement(player, tile, this._game) &&
            canReach(general, tile, this._game)
        )
        .sort(
          (a: Tile, b: Tile): number =>
            nearestEnemy(a) - nearestEnemy(b) ||
            stepsBetween(general.tile(), a) - stepsBetween(general.tile(), b)
        )[0] ?? null
    );
  }

  /** The largest of `general`'s player's cities it can reach: then the nearest. */
  cityFor(general: Unit): City | null {
    const size = (city: City): number =>
      this._game.cityGrowth.getByCity(city)?.size() ?? 0;

    return (
      this._game.cities
        .getByPlayer(general.player())
        .filter(
          (city: City): boolean =>
            !city.destroyed() &&
            !this._blocked.dropped(general, city.tile()) &&
            canReach(general, city.tile(), this._game)
        )
        .sort(
          (a: City, b: City): number =>
            size(b) - size(a) ||
            stepsBetween(general.tile(), a.tile()) -
              stepsBetween(general.tile(), b.tile())
        )[0] ?? null
    );
  }

  /**
   * `general`, offered as an active unit: a leader waits the first time, so it is offered again after the player's
   *  other units, then goes to its stack; any other is stood down where it is. Always handled, so the turn goes on.
   */
  private offered(general: Unit): boolean {
    const role = this.rolesOf(general.player()).get(general);

    if (role?.kind === 'lead' && !general.waiting()) {
      general.setWaiting(true);

      return true;
    }

    if (role?.kind === 'lead') {
      this.lead(general, role.tile);
    }

    standDown(general, this._game);

    return true;
  }

  /**
   * Whether `improvement` is `player`'s own Citadel: as base-great-improvement records it, or in a game with no
   *  extensions, on one of their cities' tiles.
   */
  private ownsCitadel(player: Player, improvement: TileImprovement): boolean {
    if (this._game.extension !== undefined) {
      return (
        ownerOf(improvement, this._game as Pick<Game, 'extension'>) === player
      );
    }

    return this._game.cities
      .getByPlayer(player)
      .some((city: City): boolean =>
        city.tiles().entries().includes(improvement.tile())
      );
  }

  /** `player`'s Generals. */
  private generalsOf(player: Player): Unit[] {
    return this._game.units
      .getByPlayer(player)
      .filter(
        (unit: Unit): boolean => !unit.destroyed() && unit instanceof this._Kind
      );
  }

  /** The players `player` is at war with, but the barbarians. */
  private rivalsAtWar(player: Player): Player[] {
    return this._game.players
      .entries()
      .filter(
        (other: Player): boolean =>
          !isBarbarian(other) && atWarWith(player, other, this._game)
      );
  }

  /** Whether `player` has been at war with no one for `patience` turns in a row, noting this turn. */
  private peaceful(player: Player): boolean {
    const now = this._game.turn.value(),
      peace = this._peace.get(player),
      since = peace !== undefined && now - peace.last <= 1 ? peace.since : now;

    this._peace.set(player, { since, last: now });

    return now - since >= this._patience;
  }

  /** A tile `general`'s player's soldiers hold: safe for it to step onto. */
  private held(general: Unit): (tile: Tile) => boolean {
    return (tile: Tile): boolean =>
      this._game.units
        .getByTile(tile)
        .some(
          (unit: Unit): boolean =>
            unit.player() === general.player() && fights(unit)
        );
  }

  /** Walks `general` to `target`, noting whether it was held up. Returns whether it moved. */
  private walk(general: Unit, target: Tile): boolean {
    const moved = walkTowards(
      general,
      target,
      this._game,
      undefined,
      this.held(general)
    );

    this._blocked.note(general, target, !moved && general.tile() !== target);

    return moved;
  }

  /** `general` goes to its stack, and stays with it for the turn. */
  private lead(general: Unit, stack: Tile): boolean {
    if (general.moves().value() <= 0) {
      return false;
    }

    const moved = this.walk(general, stack);

    return standDown(general, this._game) || moved;
  }

  /** `general` goes to `tile` and builds its Citadel there. */
  private build(general: Unit, tile: Tile): boolean {
    const moved = this.walk(general, tile),
      order =
        general.tile() === tile
          ? offered(general, BuildGreatImprovement)
          : null;

    if (order !== null) {
      general.action(order);

      return true;
    }

    return standDown(general, this._game) || moved;
  }

  /** `general` goes to the largest city it can reach, and joins it. */
  private join(general: Unit): boolean {
    const city = this.cityFor(general);

    if (city === null) {
      return standDown(general, this._game);
    }

    const moved = this.walk(general, city.tile()),
      order =
        general.tile() === city.tile()
          ? offered(general, JoinAsGreatPerson)
          : null;

    if (order !== null) {
      general.action(order);

      return true;
    }

    return standDown(general, this._game) || moved;
  }
}

export default LeadWithGreatGenerals;
