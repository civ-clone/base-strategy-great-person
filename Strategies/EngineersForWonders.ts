import AvailableSpecialistRegistry from '@civ-clone/core-city/AvailableSpecialistRegistry';
import BeforeTurn from '@civ-clone/core-strategy-ai-client/PlayerActions/BeforeTurn';
import City from '@civ-clone/core-city/City';
import { CityBuildRegistry } from '@civ-clone/core-city-build/CityBuildRegistry';
import { CityGrowthRegistry } from '@civ-clone/core-city-growth/CityGrowthRegistry';
import { CityRegistry } from '@civ-clone/core-city/CityRegistry';
import CivilDisorder from '@civ-clone/core-city-happiness/Rules/CivilDisorder';
import Food from '@civ-clone/base-terrain-yield-food/Food';
import Player from '@civ-clone/core-player/Player';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import { PlayerWorldRegistry } from '@civ-clone/core-player-world/PlayerWorldRegistry';
import Production from '@civ-clone/base-terrain-yield-production/Production';
import { RuleRegistry } from '@civ-clone/core-rule/RuleRegistry';
import Specialist from '@civ-clone/core-city/Specialist';
import SpecialistRegistry from '@civ-clone/core-city/SpecialistRegistry';
import Strategy from '@civ-clone/core-strategy/Strategy';
import Tile from '@civ-clone/core-world/Tile';
import WorkedTile from '@civ-clone/core-city/WorkedTile';
import WorkedTileRegistry from '@civ-clone/core-city/WorkedTileRegistry';
import Yield from '@civ-clone/core-yield/Yield';
import { availableSpecialists } from '@civ-clone/base-city-lifecycle/lib/assignWorkers';
import { changeWorkedTile } from '@civ-clone/base-city-lifecycle/lib/assignWorkers';
import { reduceYield } from '@civ-clone/core-yield/lib/reduceYields';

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
export class EngineersForWonders extends Strategy {
  private _game: EngineersForWondersGame;
  private _options: Required<EngineersForWondersOptions>;

  constructor(
    game: EngineersForWondersGame,
    {
      share = 0.5,
      food = Food,
      production = Production,
      ...options
    }: EngineersForWondersOptions
  ) {
    super(game.rules);

    this._game = game;
    this._options = { share, food, production, ...options };
  }

  handles(action: PlayerAction): boolean {
    return action instanceof BeforeTurn;
  }

  attempt(action: PlayerAction): boolean {
    if (!this.handles(action)) {
      return false;
    }

    let acted = false;

    this._game.cities
      .getByPlayer(action.player() as Player)
      .filter((city: City): boolean => !city.destroyed())
      .forEach((city: City): void => {
        acted = this.review(city) || acted;
      });

    return acted;
  }

  /** Turns `city`'s citizens into Engineers, or back. Returns whether any changed. */
  review(city: City): boolean {
    const countMost = this._options.shieldsCountMost(city);

    // Nothing to do, and nothing worked out: a city's yields aren't cheap.
    if (!countMost && this.engineers(city).length === 0) {
      return false;
    }

    const yields = city.yields();

    if (
      !countMost ||
      this.inDisorder(city, yields) ||
      reduceYield(yields, this._options.food) <= 0
    ) {
      return this.release(city) > 0;
    }

    let changed = false;

    while (this.engineers(city).length < this.limit(city)) {
      if (!this.makeEngineer(city)) {
        break;
      }

      changed = true;
    }

    return changed;
  }

  /** How many of `city`'s citizens may be Engineers. */
  private limit(city: City): number {
    if (
      !availableSpecialists(
        city,
        this._game.availableSpecialists,
        this._game.rules
      ).includes(this._options.engineer)
    ) {
      return 0;
    }

    return Math.floor(
      this._game.cityGrowth.getByCity(city).size() * this._options.share
    );
  }

  /** `city`'s Engineers. */
  engineers(city: City): Specialist[] {
    return this._game.specialists
      .getByCity(city)
      .filter(
        (specialist: Specialist): boolean =>
          specialist instanceof this._options.engineer
      );
  }

  /** Whether the set's rules find `city` in civil disorder, with `yields`. */
  private inDisorder(city: City, yields: Yield[]): boolean {
    return this._game.rules
      .process(CivilDisorder, city, yields)
      .some((result: boolean): boolean => result);
  }

  /** Turns each of `city`'s Engineers into the set's first kind of specialist. Returns how many changed. */
  release(city: City): number {
    const [DefaultType] = this._game.availableSpecialists.entries(),
      engineers = this.engineers(city);

    if (!DefaultType || DefaultType === this._options.engineer) {
      return 0;
    }

    engineers.forEach((engineer: Specialist): void => {
      this._game.specialists.unregister(engineer);
      this._game.specialists.register(new DefaultType(city));
    });

    return engineers.length;
  }

  /** The tiles `city` works, but its centre, giving fewest shields first, then least food. */
  private leastShields(city: City): Tile[] {
    const rules = city.tileYieldRules(),
      { food, production } = this._options;

    return this._game.workedTiles
      .getByCity(city)
      .map((workedTile: WorkedTile): Tile => workedTile.tile())
      .filter((tile: Tile): boolean => tile !== city.tile())
      .map((tile: Tile): [Tile, number, number] => {
        const tileYields = city.tileYields(tile, rules);

        return [
          tile,
          reduceYield(tileYields, production),
          reduceYield(tileYields, food),
        ];
      })
      .sort(
        ([, shieldsA, foodA], [, shieldsB, foodB]): number =>
          shieldsA - shieldsB || foodA - foodB
      )
      .map(([tile]): Tile => tile);
  }

  /**
   * Takes the citizen off `city`'s tile giving fewest shields and makes them an Engineer, keeping them only where the
   *  city makes more shields, still has food to spare and isn't in disorder. Returns whether it kept one.
   */
  private makeEngineer(city: City): boolean {
    const [tile] = this.leastShields(city),
      { engineer, food, production } = this._options;

    if (!tile) {
      return false;
    }

    const before = reduceYield(city.yields(), production),
      toggle = () =>
        changeWorkedTile(
          city,
          tile,
          this._game.playerWorlds,
          this._game.cityGrowth,
          this._game.workedTiles,
          this._game.specialists,
          this._game.availableSpecialists,
          this._game.rules
        );

    if (toggle() !== 'removed') {
      return false;
    }

    // The citizen taken off is the set's first kind: it becomes an Engineer.
    const [DefaultType] = this._game.availableSpecialists.entries(),
      made = this._game.specialists
        .getByCity(city)
        .filter(
          (specialist: Specialist): boolean =>
            Boolean(DefaultType) && specialist instanceof DefaultType
        )
        .pop();

    if (!made) {
      toggle();

      return false;
    }

    const replacement = new engineer(city);

    this._game.specialists.unregister(made);
    this._game.specialists.register(replacement);

    const yields = city.yields();

    if (
      reduceYield(yields, production) > before &&
      reduceYield(yields, food) > 0 &&
      !this.inDisorder(city, yields)
    ) {
      return true;
    }

    // Back to the tile: with the Engineer gone, the city has a citizen free to work it.
    this._game.specialists.unregister(replacement);
    toggle();

    return false;
  }
}

export default EngineersForWonders;
