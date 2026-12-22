import { dangerFor, isHostile, walkTowards } from '../Strategies/walking';
import Barbarian from '@civ-clone/base-civilization-barbarian/Barbarian';
import Ceasefire from '@civ-clone/base-diplomacy-declaration-ceasefire/Ceasefire';
import { GreatMerchant } from '@civ-clone/core-great-person/Kinds';
import Peace from '@civ-clone/base-diplomacy-declaration-peace/Peace';
import Unit from '@civ-clone/core-unit/Unit';
import War from '@civ-clone/base-diplomacy-declaration-war/War';
import { expect } from 'chai';
import { setUpRow } from './lib/row';

describe('walking', (): void => {
  it("should count a unit as dangerous that is a barbarian's, or of a player with no ceasefire or peace, and no other", async (): Promise<void> => {
    const { game, player, rival } = await setUpRow();

    // Met, no treaty.
    expect(isHostile(player, rival, game)).to.equal(true);
    expect(isHostile(player, player, game)).to.equal(false);

    game.interactions.register(new War(player, rival, game.rules, game.turn));
    expect(isHostile(player, rival, game)).to.equal(true);

    game.interactions.register(
      new Ceasefire(player, rival, game.rules, game.turn)
    );
    expect(isHostile(player, rival, game)).to.equal(false);

    game.interactions.register(new Peace(player, rival, game.rules, game.turn));
    expect(isHostile(player, rival, game)).to.equal(false);

    rival.setCivilization(new Barbarian());
    expect(isHostile(player, rival, game)).to.equal(true);
  });

  it('should walk past a unit of a player at peace', async (): Promise<void> => {
    const { game, player, rival, unit, world } = await setUpRow(),
      merchant = unit(GreatMerchant, 0);

    unit(Unit, 2, rival);
    game.interactions.register(new Peace(player, rival, game.rules, game.turn));

    expect(dangerFor(player, game).size).to.equal(0);

    for (let i = 0; i < 4; i++) {
      merchant.moves().set(1);
      walkTowards(merchant, world.get(4, 0), game);
    }

    expect(merchant.tile().x()).to.equal(4);
  });

  it('should never step beside a unit of a player at war, nor a barbarian, but wait', async (): Promise<void> => {
    const { game, player, rival, unit, world } = await setUpRow(),
      merchant = unit(GreatMerchant, 0),
      enemy = unit(Unit, 3, rival);

    game.interactions.register(new War(player, rival, game.rules, game.turn));

    for (let i = 0; i < 4; i++) {
      merchant.moves().set(1);
      walkTowards(merchant, world.get(5, 0), game);
    }

    // It sees the unit on 3 only from 2, beside it: it goes no nearer.
    expect(merchant.tile().x()).to.equal(2);

    // Peace, but the rival now the barbarians.
    game.interactions.register(new Peace(player, rival, game.rules, game.turn));
    rival.setCivilization(new Barbarian());
    merchant.moves().set(1);
    walkTowards(merchant, world.get(5, 0), game);

    expect(merchant.tile().x()).to.equal(2);

    enemy.destroy();
    merchant.moves().set(1);
    walkTowards(merchant, world.get(5, 0), game);

    expect(merchant.tile().x()).to.equal(3);
  });
});
