import { IBuildable as Buildable } from '@civ-clone/core-city-build/Buildable';
import {
  GreatEngineer,
  GreatMerchant,
} from '@civ-clone/core-great-person/Kinds';
import { Palace, Pyramid, setUpRow } from './lib/row';
import {
  hurryBySize,
  hurryRules,
} from '@civ-clone/base-unit-action-great-person/hurry';
import City from '@civ-clone/core-city/City';
import HurryWithGreatEngineers from '../Strategies/HurryWithGreatEngineers';
import Unit from '@civ-clone/core-unit/Unit';
import War from '@civ-clone/base-diplomacy-declaration-war/War';
import { expect } from 'chai';

const setUp = async () => {
  const row = await setUpRow(),
    { city, game, player } = row,
    home = city(player, 0, 'Home'),
    away = city(player, 4, 'Away'),
    progressOf = (of: City): number =>
      game.cityBuilds.getByCity(of).progress().value(),
    // The builds counted as Wonders here.
    wonders = new Set<Buildable>(),
    strategy = new HurryWithGreatEngineers(game, {
      buildsWonder: (of: City): boolean => {
        const building = game.cityBuilds.getByCity(of).building();

        return building !== null && wonders.has(building.item());
      },
      wonders: (of: City): Buildable[] =>
        game.cityBuilds
          .getByCity(of)
          .available()
          .map((buildItem): Buildable => buildItem.item())
          .filter((item: Buildable): boolean => wonders.has(item)),
    }),
    targetOf = (engineer: Unit): string | null =>
      strategy.targetFor(engineer)?.city.name() ?? null;

  game.rules.register(
    ...hurryRules(game, { prefix: 'test' }),
    ...hurryBySize(game, { prefix: 'test', base: 150, perSize: 15 })
  );

  return { ...row, away, home, progressOf, strategy, targetOf, wonders };
};

describe('HurryWithGreatEngineers', (): void => {
  it('should hurry the build in the city it stands in, if it is the best', async (): Promise<void> => {
    const { game, home, progressOf, strategy, turn, unit } = await setUp(),
      engineer = unit(GreatEngineer, 0);

    game.cityBuilds.getByCity(home).build(Pyramid);

    expect(turn(strategy)).to.equal(true);
    expect(engineer.destroyed()).to.equal(true);
    expect(progressOf(home)).to.equal(165);
  });

  it('should go to the city building a Wonder, over one that could start it or a bigger build, and hurry it there', async (): Promise<void> => {
    const {
        away,
        game,
        home,
        progressOf,
        strategy,
        targetOf,
        turn,
        unit,
        wonders,
      } = await setUp(),
      engineer = unit(GreatEngineer, 0);

    game.cityBuilds.getByCity(home).build(Palace);
    game.cityBuilds.getByCity(away).build(Pyramid);
    wonders.add(Pyramid);

    expect(targetOf(engineer)).to.equal(away.name());
    expect(strategy.targetFor(engineer)?.wonder).to.equal(null);

    turn(strategy);

    expect(engineer.tile().x()).to.equal(1);
    expect(engineer.destroyed()).to.equal(false);

    for (let i = 0; i < 4; i++) {
      turn(strategy);
    }

    expect(engineer.destroyed()).to.equal(true);
    expect(progressOf(away)).to.equal(165);
    expect(progressOf(home)).to.equal(0);
    expect(game.cityBuilds.getByCity(home).building()?.item()).to.equal(Palace);
  });

  it('should start a Wonder where none is being built, in the nearest city that can, and hurry it', async (): Promise<void> => {
    const {
        away,
        game,
        home,
        progressOf,
        strategy,
        targetOf,
        turn,
        unit,
        wonders,
      } = await setUp(),
      engineer = unit(GreatEngineer, 1);

    game.cityBuilds.getByCity(home).build(Palace);
    game.cityBuilds.getByCity(away).build(Palace);
    wonders.add(Pyramid);

    expect(targetOf(engineer)).to.equal(home.name());
    expect(strategy.targetFor(engineer)?.wonder).to.equal(Pyramid);
    expect(strategy.wants(engineer)).to.equal(true);

    turn(strategy);

    // A move there, then the Wonder is started and hurried the next turn.
    expect(engineer.tile()).to.equal(home.tile());
    expect(game.cityBuilds.getByCity(home).building()?.item()).to.equal(Palace);

    turn(strategy);

    expect(engineer.destroyed()).to.equal(true);
    expect(game.cityBuilds.getByCity(home).building()?.item()).to.equal(
      Pyramid
    );
    expect(progressOf(home)).to.equal(165);
    expect(game.cityBuilds.getByCity(away).building()?.item()).to.equal(Palace);
  });

  it('should hurry, with no Wonder, only a build that takes three quarters of what it adds, the most expensive first, then the one with most left', async (): Promise<void> => {
    const { away, game, home, strategy, targetOf, unit } = await setUp(),
      engineer = unit(GreatEngineer, 0);

    // A Palace (600) at home, a Pyramid (400) away: the Palace.
    game.cityBuilds.getByCity(home).build(Palace);
    game.cityBuilds.getByCity(away).build(Pyramid);

    expect(targetOf(engineer)).to.equal(home.name());

    // Both a Pyramid, the one at home with 130 left, away with 300: away, where it adds more.
    game.cityBuilds.getByCity(home).build(Pyramid);
    game.cityBuilds.getByCity(home).progress().set(270);
    game.cityBuilds.getByCity(away).progress().set(100);

    expect(targetOf(engineer)).to.equal(away.name());

    // Exactly three quarters of 165 left at home (124 is less): still taken; the other done.
    game.cityBuilds.getByCity(away).progress().set(400);
    game.cityBuilds
      .getByCity(home)
      .progress()
      .set(400 - 165 * 0.75);

    expect(targetOf(engineer)).to.equal(home.name());

    // 30 left: not worth it, so it is kept for a golden age.
    game.cityBuilds.getByCity(home).progress().set(370);

    expect(targetOf(engineer)).to.equal(null);
    expect(strategy.wants(engineer)).to.equal(false);
  });

  it('should give a city up after three turns held up on the way, and be kept for a golden age', async (): Promise<void> => {
    const { away, game, player, rival, strategy, turn, unit } = await setUp(),
      engineer = unit(GreatEngineer, 0);

    game.cityBuilds.getByCity(away).build(Pyramid);
    game.interactions.register(new War(player, rival, game.rules, game.turn));
    unit(Unit, 2, rival);

    // It steps beside the enemy, unseen till then, and is held up there.
    turn(strategy);

    expect(engineer.tile().x()).to.equal(1);

    turn(strategy);
    turn(strategy);

    expect(strategy.wants(engineer)).to.equal(true);

    turn(strategy);

    expect(engineer.tile().x()).to.equal(1);
    expect(strategy.targetFor(engineer)).to.equal(null);
    expect(strategy.wants(engineer)).to.equal(false);
    expect(engineer.destroyed()).to.equal(false);
  });

  it('should leave one with nothing to hurry, and other kinds, alone', async (): Promise<void> => {
    const { game, home, strategy, turn, unit } = await setUp(),
      engineer = unit(GreatEngineer, 0),
      merchant = unit(GreatMerchant, 0);

    // Nothing being built.
    expect(strategy.wants(engineer)).to.equal(false);
    expect(turn(strategy)).to.equal(false);
    expect(engineer.moves().value()).to.equal(1);

    // Nothing left to build.
    game.cityBuilds.getByCity(home).build(Pyramid);
    game.cityBuilds.getByCity(home).progress().set(400);

    expect(strategy.wants(engineer)).to.equal(false);
    expect(strategy.wants(merchant)).to.equal(false);
  });

  it('should think again when the city it walks to is captured on the way, and never walk beside an enemy', async (): Promise<void> => {
    const { away, game, home, player, rival, strategy, targetOf, turn, unit } =
        await setUp(),
      engineer = unit(GreatEngineer, 0);

    game.cityBuilds.getByCity(away).build(Pyramid);
    turn(strategy);

    expect(engineer.tile().x()).to.equal(1);

    away.capture(rival);
    game.interactions.register(new War(player, rival, game.rules, game.turn));
    unit(Unit, 3, rival);

    // Nothing to hurry now: it is left alone.
    expect(targetOf(engineer)).to.equal(null);

    // Home builds, so it goes back.
    game.cityBuilds.getByCity(home).build(Pyramid);
    turn(strategy);

    expect(engineer.tile().x()).to.equal(0);

    turn(strategy);

    expect(engineer.destroyed()).to.equal(true);
  });
});
