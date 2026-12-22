import CityTiles from '@civ-clone/core-city/Rules/Tiles';
import CityYield from '@civ-clone/core-city/Rules/Yield';
import City from '@civ-clone/core-city/City';
import CivilDisorder from '@civ-clone/core-city-happiness/Rules/CivilDisorder';
import Effect from '@civ-clone/core-rule/Effect';
import EngineersForWonders from '../Strategies/EngineersForWonders';
import Food from '@civ-clone/base-terrain-yield-food/Food';
import PlayerWorld from '@civ-clone/core-player-world/PlayerWorld';
import Production from '@civ-clone/base-terrain-yield-production/Production';
import Specialist from '@civ-clone/core-city/Specialist';
import Tile from '@civ-clone/core-world/Tile';
import TileYield from '@civ-clone/core-world/Rules/Yield';
import Tileset from '@civ-clone/core-world/Tileset';
import WorkedTile from '@civ-clone/core-city/WorkedTile';
import Yield from '@civ-clone/core-yield/Yield';
import { expect } from 'chai';
import { reduceYield } from '@civ-clone/core-yield/lib/reduceYields';
import { setUpRow } from './lib/row';

class Entertainer extends Specialist {}
class EngineerSpecialist extends Specialist {}

// A city on 2 of a row of 9, working 1 and 3 besides its centre: its centre gives 4 food and the others 2 (`foodOn`),
//  and each as many shields as it is from the start of the row, so 1 gives 1 and 3 gives 3. An Engineer makes 2
//  shields. A citizen eats 2 food; the city is in disorder while `unrest` says so.
const setUp = async ({ wonder = true }: { wonder?: boolean } = {}) => {
  const row = await setUpRow(),
    { game, player, world } = row,
    state = {
      foodOn: (x: number): number => (x === 2 ? 4 : 2),
      unrest: (city: City): boolean => false,
      wonder,
    };

  game.rules.register(
    new CityTiles(
      new Effect(
        (city: City): Tileset =>
          Tileset.from(...city.tile().getSurroundingArea(1).entries())
      )
    ),
    new TileYield(
      new Effect((tile: Tile): Yield[] => [
        new Food(state.foodOn(tile.x())),
        new Production(tile.x() === 2 ? 1 : tile.x()),
      ])
    ),
    new CityYield(
      new Effect((city: City): Yield[] => [
        ...game.workedTiles
          .getByCity(city)
          .flatMap((workedTile: WorkedTile): Yield[] =>
            city.tileYields(workedTile.tile())
          ),
        ...game.specialists
          .getByCity(city)
          .filter((specialist) => specialist instanceof EngineerSpecialist)
          .map((): Yield => new Production(2)),
        new Food(-2 * game.cityGrowth.getByCity(city).size()),
      ])
    ),
    new CivilDisorder(new Effect((city: City): boolean => state.unrest(city)))
  );

  const playerWorld = new PlayerWorld(player, world, game.rules);

  playerWorld.register(...world.entries());
  game.playerWorlds.register(playerWorld);
  game.availableSpecialists.register(Entertainer, EngineerSpecialist);

  const city = row.city(player, 2, 'Home'),
    growth = game.cityGrowth.getByCity(city);

  growth.grow();
  game.workedTiles.register(
    new WorkedTile(city.tile(), city),
    new WorkedTile(world.get(1, 0), city),
    new WorkedTile(world.get(3, 0), city)
  );

  const strategy = new EngineersForWonders(game, {
      engineer: EngineerSpecialist,
      shieldsCountMost: (): boolean => state.wonder,
      share: 1,
    }),
    review = (): boolean => strategy.review(city),
    kinds = (): string[] =>
      game.specialists
        .getByCity(city)
        .map((specialist: Specialist): string => specialist.constructor.name),
    worked = (): number[] =>
      game.workedTiles
        .getByCity(city)
        .map((workedTile: WorkedTile): number => workedTile.tile().x())
        .sort(),
    shields = (): number => reduceYield(city.yields(), Production);

  return { ...row, city, kinds, review, shields, state, strategy, worked };
};

describe('EngineersForWonders', (): void => {
  it('should make an Engineer of the citizen on the tile giving fewest shields, while shields count most', async (): Promise<void> => {
    const { kinds, review, shields, worked } = await setUp();

    expect(shields()).to.equal(5);
    expect(review()).to.equal(true);
    // 1 gives 1 shield, less than an Engineer; 3 gives 3, more, so its citizen stays.
    expect(kinds()).to.eql(['EngineerSpecialist']);
    expect(worked()).to.eql([2, 3]);
    expect(shields()).to.equal(6);
  });

  it('should keep none that would leave the city short of food, and stop', async (): Promise<void> => {
    const { game, kinds, review, worked, city } = await setUp();

    game.cityGrowth.getByCity(city).grow();

    expect(review()).to.equal(false);
    expect(kinds()).to.eql([]);
    expect(worked()).to.eql([1, 2, 3]);
  });

  it('should keep one that leaves the city any food to spare, however little', async (): Promise<void> => {
    const { kinds, review, state } = await setUp();

    // 5 to spare, 2 with the Engineer: still growing, so it is kept.
    state.foodOn = (x: number): number => (x === 2 ? 4 : x === 1 ? 3 : 2);

    expect(review()).to.equal(true);
    expect(kinds()).to.eql(['EngineerSpecialist']);
  });

  it('should turn Engineers back where the city stops growing', async (): Promise<void> => {
    const { kinds, player, review, state, world } = await setUp();

    review();
    expect(kinds()).to.eql(['EngineerSpecialist']);

    // Its centre gives 2 now: none to spare with the Engineer.
    state.foodOn = (): number => 2;
    world.entries().forEach((tile: Tile): void => tile.clearYieldCache(player));

    expect(review()).to.equal(true);
    expect(kinds()).to.eql(['Entertainer']);
  });

  it('should keep none that would leave the city in disorder', async (): Promise<void> => {
    const { game, kinds, review, state, worked } = await setUp();

    state.unrest = (city: City): boolean =>
      game.specialists
        .getByCity(city)
        .some((specialist) => specialist instanceof EngineerSpecialist);

    expect(review()).to.equal(false);
    expect(kinds()).to.eql([]);
    expect(worked()).to.eql([1, 2, 3]);
  });

  it("should turn Engineers into the set's first kind where shields don't count most, or the city is in disorder", async (): Promise<void> => {
    const { game, kinds, review, state } = await setUp();

    review();
    expect(kinds()).to.eql(['EngineerSpecialist']);

    state.wonder = false;
    expect(review()).to.equal(true);
    expect(kinds()).to.eql(['Entertainer']);
    // The Entertainer stays the default kind, and is never made an Engineer.
    expect(game.availableSpecialists.entries()[0]).to.equal(Entertainer);
  });

  it('should turn Engineers back in a city in disorder, as they are no use there', async (): Promise<void> => {
    const { kinds, review, state } = await setUp();

    review();
    expect(kinds()).to.eql(['EngineerSpecialist']);

    state.unrest = (): boolean => true;
    expect(review()).to.equal(true);
    expect(kinds()).to.eql(['Entertainer']);
  });
});
