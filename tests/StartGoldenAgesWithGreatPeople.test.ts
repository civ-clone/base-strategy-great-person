import {
  GreatArtist,
  GreatEngineer,
  GreatGeneral,
  GreatMerchant,
  GreatScientist,
} from '@civ-clone/core-great-person/Kinds';
import {
  goldenAgeLength,
  greatPeopleRequirement,
} from '@civ-clone/base-golden-age/styles';
import {
  inGoldenAge,
  registerGoldenAges,
} from '@civ-clone/base-golden-age/goldenAge';
import {
  researchRules,
  researchWhatIsLeft,
} from '@civ-clone/base-unit-action-great-person/research';
import Advance from '@civ-clone/core-science/Advance';
import BeforeTurn from '@civ-clone/core-strategy-ai-client/PlayerActions/BeforeTurn';
import City from '@civ-clone/core-city/City';
import Civilization from '@civ-clone/core-civilization/Civilization';
import Cost from '@civ-clone/core-science/Rules/Cost';
import Criterion from '@civ-clone/core-rule/Criterion';
import Effect from '@civ-clone/core-rule/Effect';
import { GREAT_PEOPLE } from '@civ-clone/base-golden-age/causes';
import Game from '@civ-clone/core-game/Game';
import Generator from '@civ-clone/core-world-generator/Generator';
import { Land } from '@civ-clone/core-terrain/Types';
import Move from '@civ-clone/base-unit-action-move/Move';
import Moved from '@civ-clone/core-unit/Rules/Moved';
import Path from '@civ-clone/core-world-path/Path';
import PathFinder from '@civ-clone/core-world-path/PathFinder';
import Player from '@civ-clone/core-player/Player';
import PlayerResearch from '@civ-clone/core-science/PlayerResearch';
import StartGoldenAgesWithGreatPeople, {
  StartGoldenAgesGame,
} from '../Strategies/StartGoldenAgesWithGreatPeople';
import Terrain from '@civ-clone/core-terrain/Terrain';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';
import { Action as UnitAction } from '@civ-clone/core-unit/Rules/Action';
import UnitDestroyed from '@civ-clone/core-unit/Rules/Destroyed';
import UnitYield from '@civ-clone/core-unit/Rules/Yield';
import { Visibility } from '@civ-clone/core-unit/Yields';
import Yield from '@civ-clone/core-yield/Yield';
import ValidateMove from '@civ-clone/core-unit/Rules/ValidateMove';
import World from '@civ-clone/core-world/World';
import { expect } from 'chai';
import { goldenAgeRules } from '@civ-clone/base-unit-action-great-person/goldenAge';
import { goldenAgesStarted } from '@civ-clone/base-golden-age/GoldenAgesStarted';

class Plains extends Land {}
class Testers extends Civilization {}
class Writing extends Advance {}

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

// With `landMasses`, the strategy reads those instead of the game's: the row is one land mass, wrapping round.
const setUp = async ({
  landMasses,
  leave,
}: {
  landMasses?: StartGoldenAgesGame['landMasses'];
  leave?: (unit: Unit) => boolean;
} = {}) => {
  const game = new Game(),
    world = await new World(
      new PlainsGenerator(1, 5),
      game.rules,
      game.landMasses
    ).build(),
    rival = new Player(game.rules),
    player = new Player(game.rules),
    playerResearch = new PlayerResearch(player, game.advances, game.rules),
    first = new City(player, world.get(0, 0), 'First', game.rules),
    second = new City(player, world.get(4, 0), 'Second', game.rules),
    unit = (Kind: typeof Unit, on: Tile = first.tile()): Unit => {
      const created = new Kind(null, player, on, game.rules);

      created.moves().set(1);
      game.units.register(created);

      return created;
    },
    strategy = new StartGoldenAgesWithGreatPeople(
      landMasses === undefined
        ? game
        : Object.assign(Object.create(game), { landMasses }),
      { leave }
    ),
    // A turn: every unit's moves back, and the strategy's turn before.
    turn = (): boolean => {
      game.units
        .getByPlayer(player)
        .forEach((each: Unit): void => each.moves().set(1));

      return strategy.attempt(new BeforeTurn(player, player));
    },
    started = (count: number): void => {
      for (let i = 0; i < count; i++) {
        game.extension(goldenAgesStarted).forPlayer(player).add(GREAT_PEOPLE);
      }
    };

  player.setCivilization(new Testers());
  game.advances.register(Writing);
  game.playerResearch.register(playerResearch);
  game.cities.register(first, second);
  game.pathFinders.register(AlongTheRow);
  registerGoldenAges(game, { prefix: 'test' });
  game.rules.register(
    new Cost(new Effect((): number => 40)),
    new UnitDestroyed(new Effect((unit: Unit): void => unit.setDestroyed())),
    // The set's own moves: to a neighbouring tile, a move each.
    new UnitAction(
      new Criterion((unit: Unit, to: Tile, from: Tile): boolean =>
        to.isNeighbourOf(from)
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
    ),
    ...goldenAgeLength(8, { prefix: 'test' }),
    ...greatPeopleRequirement(game, { prefix: 'test' }),
    ...goldenAgeRules(game, { prefix: 'test' }),
    ...researchRules(game, { prefix: 'test' }),
    ...researchWhatIsLeft({ prefix: 'test' })
  );

  return {
    first,
    game,
    player,
    playerResearch,
    rival,
    second,
    started,
    turn,
    unit,
    world,
  };
};

describe('StartGoldenAgesWithGreatPeople', (): void => {
  it('should start a golden age with one great person, while one is enough', async (): Promise<void> => {
    const { game, player, turn, unit } = await setUp(),
      engineer = unit(GreatEngineer);

    expect(turn()).to.equal(true);
    expect(engineer.destroyed()).to.equal(true);
    expect(inGoldenAge(player, game)).to.equal(true);
  });

  it('should have an Artist start one alone, while it is enough, before another is used', async (): Promise<void> => {
    const { started, turn, unit } = await setUp(),
      merchant = unit(GreatMerchant),
      artist = unit(GreatArtist);

    started(1);
    turn();

    expect(artist.destroyed()).to.equal(true);
    expect(merchant.destroyed()).to.equal(false);
  });

  it('should gather the others in one city, and start one once enough are there', async (): Promise<void> => {
    const { game, player, second, started, turn, unit } = await setUp(),
      merchant = unit(GreatMerchant),
      engineer = unit(GreatEngineer, second.tile());

    started(1);
    turn();

    // As many in each city: the first city it is. The Merchant waits, standing down.
    expect(engineer.tile().x()).to.equal(3);
    expect(merchant.moves().value()).to.equal(0);

    turn();
    turn();
    expect(inGoldenAge(player, game)).to.equal(false);
    turn();

    // There, but with its moves spent, so it doesn't count yet.
    expect(engineer.tile().x()).to.equal(0);
    expect(inGoldenAge(player, game)).to.equal(false);
    turn();

    expect(engineer.destroyed()).to.equal(true);
    expect(merchant.destroyed()).to.equal(true);
    expect(inGoldenAge(player, game)).to.equal(true);
  });

  it("should never step beside another player's unit it can see, and wait where it is instead", async (): Promise<void> => {
    const { game, rival, started, turn, unit, world } = await setUp(),
      merchant = unit(GreatMerchant),
      engineer = unit(GreatEngineer, world.get(3, 0)),
      enemy = new Unit(null, rival, world.get(1, 0), game.rules);

    game.units.register(enemy);
    started(1);
    turn();
    turn();

    // The tile ahead, 2, is beside the unit on 1: it waits on 3, standing down.
    expect(engineer.tile().x()).to.equal(3);
    expect(engineer.moves().value()).to.equal(0);
    expect(merchant.destroyed()).to.equal(false);

    // Once it's gone, on it goes.
    enemy.destroy();
    turn();
    expect(engineer.tile().x()).to.equal(2);
  });

  it('should gather only in cities each can reach, so none across the sea sets out', async (): Promise<void> => {
    // Two land masses, the sea between: the first city's half of the row and the second's.
    const masses = [{}, {}],
      { started, turn, unit, second } = await setUp({
        landMasses: {
          getByTile: (tile: Tile) => masses[tile.x() < 2 ? 0 : 1] as never,
        },
      }),
      merchant = unit(GreatMerchant),
      engineer = unit(GreatEngineer, second.tile());

    started(1);

    for (let i = 0; i < 4; i++) {
      turn();
    }

    // Each waits in its own city, the only one it can reach.
    expect(engineer.tile().x()).to.equal(4);
    expect(merchant.tile().x()).to.equal(0);
    expect(engineer.destroyed()).to.equal(false);
    expect(merchant.destroyed()).to.equal(false);
  });

  it('should leave a great person another strategy has a use for to it', async (): Promise<void> => {
    const taken = new Set<Unit>(),
      { player, game, turn, unit } = await setUp({
        leave: (each: Unit): boolean => taken.has(each),
      }),
      engineer = unit(GreatEngineer);

    taken.add(engineer);

    expect(turn()).to.equal(false);
    expect(engineer.destroyed()).to.equal(false);
    expect(engineer.moves().value()).to.equal(1);

    taken.clear();
    turn();

    expect(engineer.destroyed()).to.equal(true);
    expect(inGoldenAge(player, game)).to.equal(true);
  });

  it('should leave a Great Scientist to its Research, and the General out of it', async (): Promise<void> => {
    const { playerResearch, turn, unit } = await setUp(),
      general = unit(GreatGeneral),
      scientist = unit(GreatScientist);

    playerResearch.research(Writing);

    expect(turn()).to.equal(false);
    expect(scientist.destroyed()).to.equal(false);
    expect(general.destroyed()).to.equal(false);
    expect(general.moves().value()).to.equal(1);
  });
});
