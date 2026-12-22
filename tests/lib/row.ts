import Build, { IBuildCriterion } from '@civ-clone/core-city-build/Rules/Build';
import AfterTurn from '@civ-clone/core-strategy-ai-client/PlayerActions/AfterTurn';
import BeforeTurn from '@civ-clone/core-strategy-ai-client/PlayerActions/BeforeTurn';
import Buildable from '@civ-clone/core-city-build/Buildable';
import City from '@civ-clone/core-city/City';
import CityBuild from '@civ-clone/core-city-build/CityBuild';
import CityGrowth from '@civ-clone/core-city-growth/CityGrowth';
import Civilization from '@civ-clone/core-civilization/Civilization';
import Criterion from '@civ-clone/core-rule/Criterion';
import Effect from '@civ-clone/core-rule/Effect';
import Game from '@civ-clone/core-game/Game';
import Generator from '@civ-clone/core-world-generator/Generator';
import Gold from '@civ-clone/base-city-yield-gold/Gold';
import { Land } from '@civ-clone/core-terrain/Types';
import Move from '@civ-clone/base-unit-action-move/Move';
import Moved from '@civ-clone/core-unit/Rules/Moved';
import Path from '@civ-clone/core-world-path/Path';
import PathFinder from '@civ-clone/core-world-path/PathFinder';
import Player from '@civ-clone/core-player/Player';
import PlayerTreasury from '@civ-clone/core-treasury/PlayerTreasury';
import Strategy from '@civ-clone/core-strategy/Strategy';
import Terrain from '@civ-clone/core-terrain/Terrain';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';
import { Action as UnitAction } from '@civ-clone/core-unit/Rules/Action';
import UnitDestroyed from '@civ-clone/core-unit/Rules/Destroyed';
import UnitYield from '@civ-clone/core-unit/Rules/Yield';
import ValidateMove from '@civ-clone/core-unit/Rules/ValidateMove';
import { Visibility } from '@civ-clone/core-unit/Yields';
import World from '@civ-clone/core-world/World';
import Yield from '@civ-clone/core-yield/Yield';
import { buildCost } from '@civ-clone/core-city-build/Rules/BuildCost';

export class Plains extends Land {}
export class Testers extends Civilization {}

/** Something to build: 400 shields. */
export class Pyramid extends Buildable {}

/** Something else, bigger: 600 shields. */
export class Palace extends Buildable {}

class PlainsGenerator extends Generator {
  async generate(): Promise<Terrain[]> {
    return new Array(this.height() * this.width())
      .fill(0)
      .map((): Terrain => new Plains());
  }
}

// Along the row, a tile at a time.
class AlongTheRow extends PathFinder {
  generate(): Path {
    const path = new Path(),
      [from, to] = [this.start(), this.end()],
      step = Math.sign(to.x() - from.x());

    for (let x = from.x(); x !== to.x() + step; x += step) {
      path.push(from.map().get(x, 0));
    }

    return path;
  }
}

/**
 * A row of `width` plains with a player and a rival, each with a treasury of gold, units that move a tile a move and
 *  see the tiles beside them, and cities that build a `Pyramid` (400 shields) or a `Palace` (600).
 */
export const setUpRow = async (width: number = 9) => {
  const game = new Game(),
    world = await new World(
      new PlainsGenerator(1, width),
      game.rules,
      game.landMasses
    ).build(),
    player = new Player(game.rules),
    rival = new Player(game.rules),
    city = (owner: Player, x: number, name: string = `City ${x}`): City => {
      const created = new City(owner, world.get(x, 0), name, game.rules);

      game.cities.register(created);
      game.cityBuilds.register(
        new CityBuild(created, game.availableCityBuildItems, game.rules)
      );
      game.cityGrowth.register(new CityGrowth(created, game.rules));

      return created;
    },
    unit = (Kind: typeof Unit, x: number, owner: Player = player): Unit => {
      const created = new Kind(null, owner, world.get(x, 0), game.rules);

      created.moves().set(1);
      game.units.register(created);

      return created;
    },
    // A turn for `strategy`: every unit's moves back, then its turn before and after.
    turn = (strategy: Strategy, of: Player = player): boolean => {
      game.units
        .getByPlayer(of)
        .forEach((each: Unit): void => each.moves().set(1));

      const before = strategy.attempt(new BeforeTurn(of, of)),
        after = strategy.attempt(new AfterTurn(of, of));

      return before || after;
    };

  [player, rival].forEach((each: Player): void => {
    each.setCivilization(new Testers());
    game.playerTreasuries.register(
      new PlayerTreasury(each, Gold, game.cityBuilds, game.rules)
    );
  });
  game.availableCityBuildItems.register(Pyramid, Palace);
  game.pathFinders.register(AlongTheRow);
  game.rules.register(
    new Build(new Effect((): IBuildCriterion => new Criterion(() => true))),
    ...buildCost(Pyramid, 400),
    ...buildCost(Palace, 600),
    new UnitDestroyed(new Effect((unit: Unit): void => unit.setDestroyed())),
    // The set's own moves: to a neighbouring tile with no city of another player, a move each.
    new UnitAction(
      new Criterion((unit: Unit, to: Tile, from: Tile): boolean =>
        to.isNeighbourOf(from)
      ),
      new Criterion((unit: Unit, to: Tile): boolean =>
        game.cities.getByTile(to)?.player() !== undefined
          ? game.cities.getByTile(to)!.player() === unit.player()
          : true
      ),
      new Effect(
        (unit: Unit, to: Tile, from: Tile): Move =>
          new Move(from, to, unit, game.rules)
      )
    ),
    new ValidateMove(
      new Effect((unit: Unit): boolean => unit.moves().value() > 0)
    ),
    new Moved(new Effect((unit: Unit): void => unit.moves().subtract(1))),
    // Each unit sees the tiles beside its own.
    new UnitYield(
      new Effect((unit: Unit, unitYield: Yield): void => {
        if (unitYield instanceof Visibility) {
          unitYield.set(1);
        }
      })
    )
  );

  return { city, game, player, rival, turn, unit, world };
};

export default setUpRow;
