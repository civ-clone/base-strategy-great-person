import {
  BlockedTargets,
  WalkingGame,
  canReach,
  dangerFor,
  standDown,
  walkTowards,
} from './walking';
import AfterTurn from '@civ-clone/core-strategy-ai-client/PlayerActions/AfterTurn';
import BeforeTurn from '@civ-clone/core-strategy-ai-client/PlayerActions/BeforeTurn';
import BuildGreatImprovement from '@civ-clone/base-unit-action-great-person/BuildGreatImprovement';
import City from '@civ-clone/core-city/City';
import { CityGrowthRegistry } from '@civ-clone/core-city-growth/CityGrowthRegistry';
import { CityRegistry } from '@civ-clone/core-city/CityRegistry';
import GreatArtist from '@civ-clone/core-great-person/GreatArtist';
import GreatEngineer from '@civ-clone/core-great-person/GreatEngineer';
import GreatMerchant from '@civ-clone/core-great-person/GreatMerchant';
import GreatPerson from '@civ-clone/core-great-person/GreatPerson';
import GreatScientist from '@civ-clone/core-great-person/GreatScientist';
import JoinAsGreatPerson from '@civ-clone/base-unit-action-great-person/JoinAsGreatPerson';
import Player from '@civ-clone/core-player/Player';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import Strategy from '@civ-clone/core-strategy/Strategy';
import Tile from '@civ-clone/core-world/Tile';
import { TileImprovementRegistry } from '@civ-clone/core-tile-improvement/TileImprovementRegistry';
import { Turn } from '@civ-clone/core-turn-based-game/Turn';
import Unit from '@civ-clone/core-unit/Unit';
import { WorkedTileRegistry } from '@civ-clone/core-city/WorkedTileRegistry';
import { completeResearchFor } from './ResearchWithGreatScientists';
import { mayBuildGreatImprovement } from '@civ-clone/base-great-improvement/greatImprovements';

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

/** The order of `Type` `unit` is offered where it stands, or `null`. */
const offered = <T>(unit: Unit, Type: new (...args: any[]) => T): T | null =>
  (unit
    .actions(unit.tile())
    .find((action): boolean => action instanceof Type) as T | undefined) ??
  null;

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
export class SettleGreatPeople extends Strategy {
  private _blocked: BlockedTargets<Tile> = new BlockedTargets();
  private _game: SettleGreatPeopleGame;
  private _kinds: (typeof GreatPerson)[];
  private _leave: (unit: Unit) => boolean;
  private _losesNothing: (tile: Tile) => boolean;
  private _multipliers: (city: City, Kind: typeof GreatPerson) => number;
  private _patience: number;
  // The turn each great person started waiting, and the last turn it was still waiting. Not saved.
  private _waiting: WeakMap<Unit, { since: number; last: number }> =
    new WeakMap();
  private _use: SettleUse;

  constructor(
    game: SettleGreatPeopleGame,
    {
      use,
      kinds = [GreatScientist, GreatEngineer, GreatMerchant, GreatArtist],
      patience = 10,
      leave = (): boolean => false,
      multipliers = (): number => 0,
      losesNothing = (tile: Tile): boolean =>
        game.tileImprovements.getByTile(tile).length === 0,
    }: SettleGreatPeopleOptions
  ) {
    super(game.rules);

    this._game = game;
    this._kinds = kinds;
    this._leave = leave;
    this._losesNothing = losesNothing;
    this._multipliers = multipliers;
    this._patience = patience;
    this._use = use;
  }

  handles(action: PlayerAction): boolean {
    return action instanceof BeforeTurn || action instanceof AfterTurn;
  }

  attempt(action: PlayerAction): boolean {
    if (!this.handles(action)) {
      return false;
    }

    const player = action.player() as Player;
    let acted = false;

    this.settling(player).forEach((unit: Unit): void => {
      const target = this.targetFor(unit),
        there = (): boolean => target !== null && unit.tile() === target;

      if (target === null) {
        return;
      }

      if (action instanceof BeforeTurn) {
        const moved = walkTowards(unit, target, this._game);

        acted = moved || acted;

        if (this._blocked.note(unit, target, !moved && !there())) {
          return;
        }
      }

      const order = there()
        ? this.joins(target!)
          ? offered(unit, JoinAsGreatPerson)
          : offered(unit, BuildGreatImprovement)
        : null;

      if (order !== null) {
        unit.action(order);
        acted = true;

        return;
      }

      if (action instanceof BeforeTurn) {
        acted = standDown(unit, this._game) || acted;
      }
    });

    return acted;
  }

  /** Whether `unit` is settled this turn, so other strategies leave it be. */
  wants(unit: Unit): boolean {
    return this.isSettling(unit) && this.targetFor(unit) !== null;
  }

  /** Whether `unit` has had nothing better to do for `patience` turns in a row. */
  private isSettling(unit: Unit): boolean {
    if (
      unit.destroyed() ||
      !this._kinds.some((Kind): boolean => unit instanceof Kind) ||
      completeResearchFor(unit) !== null ||
      this._leave(unit)
    ) {
      this._waiting.delete(unit);

      return false;
    }

    const now = this._game.turn.value(),
      waiting = this._waiting.get(unit),
      // Waiting still: it waited this turn or the last. Otherwise it starts again.
      since =
        waiting !== undefined && now - waiting.last <= 1 ? waiting.since : now;

    this._waiting.set(unit, { since, last: now });

    return now - since >= this._patience;
  }

  /** `player`'s great people to settle this turn. */
  private settling(player: Player): Unit[] {
    return this._game.units
      .getByPlayer(player)
      .filter((unit: Unit): boolean => this.isSettling(unit));
  }

  /** `player`'s cities `unit` can reach, those with most multipliers first, then the largest, then the nearest. */
  private citiesFor(unit: Unit): City[] {
    const Kind = unit.constructor as typeof GreatPerson,
      size = (city: City): number =>
        this._game.cityGrowth.getByCity(city)?.size() ?? 0,
      distance = (city: City): number => unit.tile().distanceFrom(city.tile());

    return this._game.cities
      .getByPlayer(unit.player())
      .filter(
        (city: City): boolean =>
          !city.destroyed() &&
          !this._blocked.dropped(unit, city.tile()) &&
          canReach(unit, city.tile(), this._game)
      )
      .sort(
        (a: City, b: City): number =>
          this._multipliers(b, Kind) - this._multipliers(a, Kind) ||
          size(b) - size(a) ||
          distance(a) - distance(b)
      );
  }

  /** Whether a great person at `target` joins the city there, rather than building on it. */
  private joins(target: Tile): boolean {
    return (
      this._use === 'join' ||
      (this._use === 'choose' && this._game.cities.getByTile(target) !== null)
    );
  }

  /**
   * Where `unit` goes: the best city's tile to join, or the best free tile to build on; `null` where there is none.
   *  Choosing, the best free tile one of the cities works that building on takes nothing away from (`losesNothing`),
   *  and the best city's tile where there is none.
   */
  targetFor(unit: Unit): Tile | null {
    const cities = this.citiesFor(unit);

    if (this._use === 'join') {
      return cities[0]?.tile() ?? null;
    }

    const danger = dangerFor(unit.player(), this._game),
      free = (tile: Tile): boolean =>
        !danger.has(tile) &&
        !this._blocked.dropped(unit, tile) &&
        mayBuildGreatImprovement(unit.player(), tile, this._game) &&
        canReach(unit, tile, this._game),
      nearest = (tiles: Tile[]): Tile | null =>
        tiles
          .filter(free)
          .sort(
            (a: Tile, b: Tile): number =>
              unit.tile().distanceFrom(a) - unit.tile().distanceFrom(b)
          )[0] ?? null;

    if (this._use === 'choose') {
      for (const city of cities) {
        const tile = nearest(
          this._game.workedTiles
            .getByCity(city)
            .map((worked): Tile => worked.tile())
            .filter((tile: Tile): boolean => this._losesNothing(tile))
        );

        if (tile !== null) {
          return tile;
        }
      }

      return cities[0]?.tile() ?? null;
    }

    for (const city of cities) {
      const tile =
        nearest(
          this._game.workedTiles
            .getByCity(city)
            .map((worked): Tile => worked.tile())
        ) ?? nearest(city.tiles().entries());

      if (tile !== null) {
        return tile;
      }
    }

    return null;
  }
}

export default SettleGreatPeople;
