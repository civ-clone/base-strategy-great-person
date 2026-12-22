import {
  BlockedTargets,
  WalkingGame,
  canReach,
  standDown,
  walkTowards,
} from './walking';
import {
  HurryGame,
  fullHurry,
  hurryAmount,
} from '@civ-clone/base-unit-action-great-person/hurry';
import AfterTurn from '@civ-clone/core-strategy-ai-client/PlayerActions/AfterTurn';
import BeforeTurn from '@civ-clone/core-strategy-ai-client/PlayerActions/BeforeTurn';
import { IBuildable as Buildable } from '@civ-clone/core-city-build/Buildable';
import BuildItem from '@civ-clone/core-city-build/BuildItem';
import City from '@civ-clone/core-city/City';
import GreatEngineer from '@civ-clone/core-great-person/GreatEngineer';
import GreatPerson from '@civ-clone/core-great-person/GreatPerson';
import HurryBuild from '@civ-clone/base-unit-action-great-person/HurryBuild';
import Player from '@civ-clone/core-player/Player';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import Strategy from '@civ-clone/core-strategy/Strategy';
import Unit from '@civ-clone/core-unit/Unit';
import Wonder from '@civ-clone/core-wonder/Wonder';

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
export const buildsWonder =
  (game: Pick<HurryGame, 'cityBuilds'>) =>
  (city: City): boolean => {
    const building = game.cityBuilds.getByCity(city).building();

    return building !== null && isWonder(building.item());
  };

/** Whether `item` is a Wonder, as core-wonder has it. */
export const isWonder = (item: Buildable): boolean =>
  Object.prototype.isPrototypeOf.call(Wonder, item);

/** The Wonders `city` could build, as core-wonder has them, the costliest first. */
export const availableWonders =
  (game: Pick<HurryGame, 'cityBuilds'>) =>
  (city: City): Buildable[] =>
    game.cityBuilds
      .getByCity(city)
      .available()
      .filter((buildItem: BuildItem): boolean => isWonder(buildItem.item()))
      .sort(
        (a: BuildItem, b: BuildItem): number =>
          b.cost().value() - a.cost().value()
      )
      .map((buildItem: BuildItem): Buildable => buildItem.item());

/** The `HurryBuild` action `unit` is offered where it stands, or `null`. */
export const hurryBuildFor = (unit: Unit): HurryBuild | null =>
  (unit
    .actions(unit.tile())
    .find((action): boolean => action instanceof HurryBuild) as
    | HurryBuild
    | undefined) ?? null;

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
export class HurryWithGreatEngineers extends Strategy {
  private _blocked: BlockedTargets<City> = new BlockedTargets();
  private _buildsWonder: (city: City) => boolean;
  private _game: HurryWithGreatEngineersGame;
  private _kinds: (typeof GreatPerson)[];
  private _wonders: (city: City) => Buildable[];
  private _worthwhile: number;

  constructor(
    game: HurryWithGreatEngineersGame,
    {
      kinds = [GreatEngineer],
      buildsWonder: wonder = buildsWonder(game),
      wonders = availableWonders(game),
      worthwhile = 0.75,
    }: HurryWithGreatEngineersOptions = {}
  ) {
    super(game.rules);

    this._buildsWonder = wonder;
    this._game = game;
    this._kinds = kinds;
    this._wonders = wonders;
    this._worthwhile = worthwhile;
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

    this.engineers(player).forEach((unit: Unit): void => {
      const target = this.targetFor(unit);

      if (target === null) {
        return;
      }

      const { city, wonder } = target,
        there = (): boolean => unit.tile() === city.tile();

      if (action instanceof BeforeTurn) {
        const moved = walkTowards(unit, city.tile(), this._game);

        acted = moved || acted;

        if (this._blocked.note(unit, city, !moved && !there())) {
          return;
        }
      }

      if (there() && unit.moves().value() > 0 && wonder !== null) {
        this._game.cityBuilds.getByCity(city).build(wonder);

        acted = true;
      }

      const hurry = there() ? hurryBuildFor(unit) : null;

      if (hurry !== null && hurry.city() === city) {
        unit.action(hurry);

        acted = true;

        return;
      }

      if (action instanceof BeforeTurn) {
        acted = standDown(unit, this._game) || acted;
      }
    });

    return acted;
  }

  /** Whether `unit` has a build worth hurrying, so this strategy uses it this turn. */
  wants(unit: Unit): boolean {
    return (
      this._kinds.some((Kind): boolean => unit instanceof Kind) &&
      this.targetFor(unit) !== null
    );
  }

  /** `player`'s great people that hurry builds. */
  private engineers(player: Player): Unit[] {
    return this._game.units
      .getByPlayer(player)
      .filter(
        (unit: Unit): boolean =>
          !unit.destroyed() &&
          this._kinds.some((Kind): boolean => unit instanceof Kind)
      );
  }

  /** Whether `unit` would add at least `worthwhile` of all it can to `city`'s build. */
  private worthHurrying(unit: Unit, city: City): boolean {
    const amount = hurryAmount(unit, city, this._game),
      full = fullHurry(unit, city, this._game) ?? amount;

    return amount > 0 && amount >= full * this._worthwhile;
  }

  /**
   * Where `unit` goes, of its player's cities it can reach and hasn't given up: one building a Wonder it can add to,
   *  or that could start one, the one building first, then the nearest; otherwise one with a build worth hurrying, the
   *  most expensive first, then the one it would add most to, then the nearest. `null` where there is none.
   */
  targetFor(unit: Unit): HurryTarget | null {
    const cities = this._game.cities
        .getByPlayer(unit.player())
        .filter(
          (city: City): boolean =>
            !city.destroyed() &&
            !this._blocked.dropped(unit, city) &&
            canReach(unit, city.tile(), this._game)
        ),
      distance = (city: City): number => unit.tile().distanceFrom(city.tile()),
      [forWonder] = cities
        .map((city: City): [HurryTarget, boolean] | null => {
          if (this._buildsWonder(city)) {
            return hurryAmount(unit, city, this._game) > 0
              ? [{ city, wonder: null }, true]
              : null;
          }

          const [wonder] = this._wonders(city);

          return wonder === undefined ? null : [{ city, wonder }, false];
        })
        .filter(
          (candidate): candidate is [HurryTarget, boolean] => candidate !== null
        )
        .sort(
          ([a, buildingA], [b, buildingB]): number =>
            Number(buildingB) - Number(buildingA) ||
            distance(a.city) - distance(b.city)
        );

    if (forWonder !== undefined) {
      return forWonder[0];
    }

    const [worthwhile] = cities
      .filter((city: City): boolean => this.worthHurrying(unit, city))
      .map((city: City): [City, number, number] => [
        city,
        this._game.cityBuilds.getByCity(city).cost().value(),
        hurryAmount(unit, city, this._game),
      ])
      .sort(
        ([a, costA, amountA], [b, costB, amountB]): number =>
          costB - costA || amountB - amountA || distance(a) - distance(b)
      );

    return worthwhile === undefined
      ? null
      : { city: worthwhile[0], wonder: null };
  }
}

export default HurryWithGreatEngineers;
