import {
  GreatEngineer,
  GreatMerchant,
} from '@civ-clone/core-great-person/Kinds';
import City from '@civ-clone/core-city/City';
import Peace from '@civ-clone/base-diplomacy-declaration-peace/Peace';
import Player from '@civ-clone/core-player/Player';
import TradeWithGreatMerchants, {
  tradeMissionWorth,
} from '../Strategies/TradeWithGreatMerchants';
import Unit from '@civ-clone/core-unit/Unit';
import War from '@civ-clone/base-diplomacy-declaration-war/War';
import { expect } from 'chai';
import { outputHistory } from '@civ-clone/core-great-person/OutputHistory';
import { setUpRow } from './lib/row';
import { tradeMissionRules } from '@civ-clone/base-unit-action-great-person/trade';

// A row of 14, so the far city, on 8, is 6 away round either way.
const setUp = async () => {
  const row = await setUpRow(14),
    { city, game, player, rival } = row,
    third = new Player(game.rules),
    home = city(player, 0, 'Home'),
    near = city(rival, 4, 'Near'),
    far = city(rival, 8, 'Far'),
    gold = (): number => game.playerTreasuries.getByPlayer(player)[0].value(),
    strategy = new TradeWithGreatMerchants(game),
    peace = (): Peace => {
      const treaty = new Peace(player, rival, game.rules, game.turn);

      game.interactions.register(treaty);

      return treaty;
    };

  [near, far].forEach((each: City): void =>
    game.extension(outputHistory).forCity(each).record(10, 1)
  );
  game.rules.register(...tradeMissionRules(game, { prefix: 'test' }));

  return { ...row, far, gold, home, near, peace, strategy, third };
};

describe('TradeWithGreatMerchants', (): void => {
  it('should walk beside the nearest rival city at peace and go on its trade mission', async (): Promise<void> => {
    const { gold, near, peace, strategy, turn, unit } = await setUp(),
      merchant = unit(GreatMerchant, 0);

    peace();

    expect(strategy.targetFor(merchant)?.name() ?? null).to.equal(near.name());

    for (let i = 0; i < 3; i++) {
      turn(strategy);
    }

    // Beside it on 3, with its move spent.
    expect(merchant.tile().x()).to.equal(3);
    expect(merchant.destroyed()).to.equal(false);

    turn(strategy);

    expect(merchant.destroyed()).to.equal(true);
    expect(gold()).to.equal(10);
  });

  it('should leave one with no city at peace to go to, and other kinds, alone', async (): Promise<void> => {
    const { game, player, rival, strategy, turn, unit } = await setUp(),
      merchant = unit(GreatMerchant, 0),
      engineer = unit(GreatEngineer, 0);

    // Met, no treaty; then at war.
    expect(strategy.wants(merchant)).to.equal(false);

    game.interactions.register(new War(player, rival, game.rules, game.turn));

    expect(strategy.wants(merchant)).to.equal(false);
    expect(turn(strategy)).to.equal(false);
    expect(merchant.tile().x()).to.equal(0);
    expect(strategy.wants(engineer)).to.equal(false);
  });

  it('should go to one the player has seen, where the game knows what each has seen', async (): Promise<void> => {
    const { game, near, peace, strategy, unit } = await setUp(),
      merchant = unit(GreatMerchant, 0),
      seen = new Set([near.tile()]),
      blind = new TradeWithGreatMerchants(
        Object.assign(Object.create(game), {
          playerWorlds: {
            getByPlayer: () => ({
              includes: (tile: unknown) => seen.has(tile as never),
            }),
          },
        })
      );

    peace();
    seen.clear();

    expect(strategy.targetFor(merchant)?.name() ?? null).to.equal(near.name());
    expect(blind.targetFor(merchant)?.name() ?? null).to.equal(null);
  });

  it('should think again when the city is captured on the way, or the peace broken', async (): Promise<void> => {
    const {
        far,
        game,
        gold,
        near,
        peace,
        player,
        rival,
        strategy,
        third,
        turn,
        unit,
      } = await setUp(),
      merchant = unit(GreatMerchant, 0);

    const treaty = peace();

    turn(strategy);

    expect(merchant.tile().x()).to.equal(1);

    // Taken by a player it has no treaty with: the far city it is.
    near.capture(third);

    expect(strategy.targetFor(merchant)?.name() ?? null).to.equal(far.name());

    // Now at war with the rival: none.
    treaty.expire();
    game.interactions.register(new War(player, rival, game.rules, game.turn));

    expect(strategy.targetFor(merchant)?.name() ?? null).to.equal(null);
    expect(turn(strategy)).to.equal(false);
    expect(gold()).to.equal(0);
    expect(merchant.destroyed()).to.equal(false);
  });

  it('should never step beside a unit of a player at war on the way', async (): Promise<void> => {
    const { game, peace, player, strategy, third, turn, unit } = await setUp(),
      merchant = unit(GreatMerchant, 0);

    peace();
    game.interactions.register(new War(player, third, game.rules, game.turn));
    unit(Unit, 3, third);

    for (let i = 0; i < 4; i++) {
      turn(strategy);
    }

    expect(merchant.tile().x()).to.equal(2);
    expect(merchant.destroyed()).to.equal(false);
  });

  it('should give a city up after three turns held up on the way, then the next, and be left to the golden ages', async (): Promise<void> => {
    const { far, game, near, peace, player, strategy, third, turn, unit } =
        await setUp(),
      merchant = unit(GreatMerchant, 0),
      targetOf = (): string | null =>
        strategy.targetFor(merchant)?.name() ?? null;

    peace();
    game.interactions.register(new War(player, third, game.rules, game.turn));
    unit(Unit, 3, third);

    // Two turns to 2, then held up there for two.
    for (let i = 0; i < 4; i++) {
      turn(strategy);
    }

    expect(targetOf()).to.equal(near.name());

    turn(strategy);

    expect(targetOf()).to.equal(far.name());

    // The way to the far city is past the same unit.
    turn(strategy);
    turn(strategy);

    expect(strategy.wants(merchant)).to.equal(true);

    turn(strategy);

    expect(targetOf()).to.equal(null);
    expect(strategy.wants(merchant)).to.equal(false);
    expect(merchant.tile().x()).to.equal(2);
  });

  it('should weigh the gold a city brings against how far it is', async (): Promise<void> => {
    const { far, game, near, peace, strategy, unit } = await setUp(),
      merchant = unit(GreatMerchant, 0);

    peace();

    // 10 gold 4 away is worth more than 10 6 away, and than 13 (13 / 7 < 10 / 5).
    expect(tradeMissionWorth(10, 4)).to.be.above(tradeMissionWorth(10, 6));
    game.extension(outputHistory).forCity(far).record(3, 2);

    expect(strategy.targetFor(merchant)?.name() ?? null).to.equal(near.name());

    // 15 (15 / 7 > 10 / 5) is worth the walk, the next turn.
    game.extension(outputHistory).forCity(far).record(2, 3);
    game.turn.increment();

    expect(strategy.targetFor(merchant)?.name() ?? null).to.equal(far.name());
  });

  it('should work out where each goes once a turn', async (): Promise<void> => {
    const { far, game, near, peace, strategy, unit } = await setUp(),
      merchant = unit(GreatMerchant, 0);

    peace();

    expect(strategy.targetFor(merchant)?.name() ?? null).to.equal(near.name());

    // Worth more now, but not looked at again till the next turn.
    game.extension(outputHistory).forCity(far).record(100, 2);

    expect(strategy.targetFor(merchant)?.name() ?? null).to.equal(near.name());
    expect(strategy.wants(merchant)).to.equal(true);

    game.turn.increment();

    expect(strategy.targetFor(merchant)?.name() ?? null).to.equal(far.name());
  });
});
