import {
  Academy,
  Manufactory,
} from '@civ-clone/base-great-improvement/Improvements';
import {
  GreatArtist,
  GreatEngineer,
  GreatGeneral,
  GreatScientist,
} from '@civ-clone/core-great-person/Kinds';
import SettleGreatPeople, { SettleUse } from '../Strategies/SettleGreatPeople';
import City from '@civ-clone/core-city/City';
import CityTiles from '@civ-clone/core-city/Rules/Tiles';
import Effect from '@civ-clone/core-rule/Effect';
import GreatPerson from '@civ-clone/core-great-person/GreatPerson';
import Tileset from '@civ-clone/core-world/Tileset';
import Unit from '@civ-clone/core-unit/Unit';
import WorkedTile from '@civ-clone/core-city/WorkedTile';
import { builtRules } from '@civ-clone/base-tile-improvement/lib/lifecycle';
import { expect } from 'chai';
import { greatPersonKinds } from '@civ-clone/core-great-person/GreatPersonKinds';
import { improveRules } from '@civ-clone/base-unit-action-great-person/improve';
import { joinRules } from '@civ-clone/base-unit-action-great-person/join';
import { joinedTo } from '@civ-clone/core-great-person/greatPeople';
import { kinds } from '@civ-clone/core-great-person/greatPeople';
import { registerGreatImprovements } from '@civ-clone/base-great-improvement/greatImprovements';
import Tile from '@civ-clone/core-world/Tile';
import registerGreatPersonStrategies from '../register';
import setUpRow from './lib/row';

// Tiles compared by where they are: chai describing a tile that isn't the one expected takes the whole map with it.
const xOf = (tile: Tile | null): number | null => tile?.x() ?? null;

/**
 * A row of 12 with the player's cities at 2 and 8, the one at 8 the larger, and the rival's at 11, each working the
 *  tiles beside it.
 */
const setUp = async (
  use: SettleUse,
  options: {
    leave?: (unit: Unit) => boolean;
    multipliers?: (city: City, Kind: typeof GreatPerson) => number;
    losesNothing?: (tile: Tile) => boolean;
  } = {}
) => {
  const row = await setUpRow(12),
    { game, player, rival } = row;

  game.extension(greatPersonKinds).register(...kinds);
  game.rules.register(
    ...builtRules([], game.tileImprovements, game.engine),
    new CityTiles(
      new Effect(
        (city: City): Tileset =>
          Tileset.from(...city.tile().getSurroundingArea(1).entries())
      )
    )
  );
  registerGreatImprovements(game, { prefix: 'test' });
  game.rules.register(
    ...joinRules(game, { prefix: 'test' }),
    ...improveRules(game, { prefix: 'test' })
  );

  const small = row.city(player, 2),
    large = row.city(player, 8),
    abroad = row.city(rival, 11),
    strategy = new SettleGreatPeople(game, { use, patience: 2, ...options }),
    // A turn of the game: the turn counted, then the strategy's.
    turn = (): boolean => {
      game.turn.increment();

      return row.turn(strategy);
    };

  game.cityGrowth.getByCity(large).grow();

  return { ...row, abroad, large, small, strategy, turn };
};

describe('SettleGreatPeople', (): void => {
  it('should have a great person with nothing better to do join the largest city it can reach, once it has waited', async (): Promise<void> => {
    const { game, large, small, strategy, turn, unit } = await setUp('join'),
      engineer = unit(GreatEngineer, 3);

    expect(strategy.wants(engineer)).to.equal(false);
    expect(turn()).to.equal(false);
    expect(engineer.tile().x()).to.equal(3);

    turn();

    expect(strategy.wants(engineer)).to.equal(true);
    expect(xOf(strategy.targetFor(engineer))).to.equal(xOf(large.tile()));

    for (let i = 0; i < 6 && !engineer.destroyed(); i++) {
      turn();
    }

    expect(engineer.destroyed()).to.equal(true);
    expect(joinedTo(large, game)).to.eql({ GreatEngineer: 1 });
    expect(joinedTo(small, game)).to.eql({});
  });

  it('should choose, of cities as large, the one with most multipliers for its kind', async (): Promise<void> => {
    const { small, strategy, turn, unit, game, large } = await setUp('join', {
        multipliers: (city: City, Kind): number =>
          city === small && Kind === GreatScientist ? 2 : 0,
      }),
      scientist = unit(GreatScientist, 6),
      artist = unit(GreatArtist, 6);

    game.cityGrowth.getByCity(small).grow();
    turn();
    turn();

    expect(xOf(strategy.targetFor(scientist))).to.equal(xOf(small.tile()));
    expect(xOf(strategy.targetFor(artist))).to.equal(xOf(large.tile()));
  });

  it('should choose the city with most multipliers for its kind over a larger one', async (): Promise<void> => {
    const { small, strategy, turn, unit, large } = await setUp('join', {
        multipliers: (city: City, Kind): number =>
          city === small && Kind === GreatScientist ? 1 : 0,
      }),
      scientist = unit(GreatScientist, 6),
      artist = unit(GreatArtist, 6);

    turn();
    turn();

    expect(xOf(strategy.targetFor(scientist))).to.equal(xOf(small.tile()));
    // With none for its kind anywhere, the largest.
    expect(xOf(strategy.targetFor(artist))).to.equal(xOf(large.tile()));
  });

  it('should count the turns it waits in a row, starting again after a turn it had a use for', async (): Promise<void> => {
    let busy = false;

    const { strategy, turn, unit } = await setUp('join', {
        leave: (): boolean => busy,
      }),
      engineer = unit(GreatEngineer, 3);

    turn();
    busy = true;
    turn();
    busy = false;
    turn();
    turn();

    // One turn waiting since it was busy (three since it first waited): not yet the two it waits.
    expect(strategy.wants(engineer)).to.equal(false);

    turn();

    expect(strategy.wants(engineer)).to.equal(true);
  });

  it('should leave a great person another strategy has a use for, and the General', async (): Promise<void> => {
    const { strategy, turn, unit } = await setUp('join', {
        leave: (unit: Unit): boolean => unit instanceof GreatArtist,
      }),
      artist = unit(GreatArtist, 2),
      general = unit(GreatGeneral, 2);

    turn();
    turn();
    turn();

    expect(strategy.wants(artist)).to.equal(false);
    expect(strategy.wants(general)).to.equal(false);
    expect(artist.destroyed()).to.equal(false);
    expect(general.destroyed()).to.equal(false);
  });

  it('should build its great improvement on a free tile the largest city works, the nearest first', async (): Promise<void> => {
    const { game, large, strategy, turn, unit, world } = await setUp('improve'),
      engineer = unit(GreatEngineer, 3);

    game.workedTiles.register(new WorkedTile(world.get(7, 0), large));
    turn();
    turn();

    expect(xOf(strategy.targetFor(engineer))).to.equal(7);

    for (let i = 0; i < 6 && !engineer.destroyed(); i++) {
      turn();
    }

    const [manufactory] = game.tileImprovements.getByTile(world.get(7, 0)),
      scientist = unit(GreatScientist, 5);

    expect(engineer.destroyed()).to.equal(true);
    expect(manufactory).to.be.instanceOf(Manufactory);

    turn();
    turn();

    // The worked tile has one, so the Scientist builds on the largest city's next free tile, the nearest.
    expect(xOf(strategy.targetFor(scientist))).to.equal(9);

    for (let i = 0; i < 6 && !scientist.destroyed(); i++) {
      turn();
    }

    expect(scientist.destroyed()).to.equal(true);
    expect(
      game.tileImprovements.getByTile(world.get(9, 0))[0]
    ).to.be.instanceOf(Academy);
  });

  it('should choose to build where that takes nothing away, and to join a city where nothing is free', async (): Promise<void> => {
    let lost = (tile: Tile): boolean => tile.x() === 7;

    const { game, large, strategy, turn, unit, world } = await setUp('choose', {
        losesNothing: (tile: Tile): boolean => !lost(tile),
      }),
      engineer = unit(GreatEngineer, 3);

    game.workedTiles.register(
      new WorkedTile(world.get(7, 0), large),
      new WorkedTile(world.get(9, 0), large)
    );
    turn();
    turn();

    // The nearer worked tile would lose something, so it builds on the other.
    expect(xOf(strategy.targetFor(engineer))).to.equal(9);

    for (let i = 0; i < 8 && !engineer.destroyed(); i++) {
      turn();
    }

    expect(engineer.destroyed()).to.equal(true);
    expect(
      game.tileImprovements.getByTile(world.get(9, 0))[0]
    ).to.be.instanceOf(Manufactory);

    lost = (): boolean => true;

    const scientist = unit(GreatScientist, 5),
      size = game.cityGrowth.getByCity(large).size();

    turn();
    turn();

    // Building anywhere would lose something, so it joins the largest city.
    expect(xOf(strategy.targetFor(scientist))).to.equal(8);

    for (let i = 0; i < 8 && !scientist.destroyed(); i++) {
      turn();
    }

    expect(scientist.destroyed()).to.equal(true);
    expect(joinedTo(large, game)).to.eql({ GreatScientist: 1 });
    expect(game.tileImprovements.getByTile(world.get(7, 0))).to.have.length(0);
    expect(game.cityGrowth.getByCity(large).size()).to.equal(size);
  });

  it("should build on no tile another player's city works, nor go where none is free", async (): Promise<void> => {
    const { abroad, game, strategy, turn, unit, world } = await setUp(
        'improve'
      ),
      engineer = unit(GreatEngineer, 9);

    game.workedTiles.register(new WorkedTile(world.get(9, 0), abroad));
    [1, 3, 7].forEach((x) => new Academy(world.get(x, 0), game.rules));
    turn();
    turn();

    // The tile beside the rival's city is worked by it; the rest have a great improvement.
    expect(xOf(strategy.targetFor(engineer))).to.equal(xOf(null));

    turn();

    expect(engineer.destroyed()).to.equal(false);
  });
});

describe('registerGreatPersonStrategies', (): void => {
  it('should settle great people only when asked, ahead of the golden ages, which leave those it settles', async (): Promise<void> => {
    const without = await setUpRow(),
      settled = await setUpRow();

    registerGreatPersonStrategies(without.game);
    registerGreatPersonStrategies(settled.game, { settle: 'improve' });

    const names = (strategies: unknown[]): string[] =>
      strategies.map((strategy) => (strategy as object).constructor.name);

    expect(names(without.game.strategies.entries())).to.not.include(
      'SettleGreatPeople'
    );
    expect(names(settled.game.strategies.entries())).to.eql([
      'ResearchWithGreatScientists',
      'SettleGreatPeople',
      'StartGoldenAgesWithGreatPeople',
    ]);
  });
});
