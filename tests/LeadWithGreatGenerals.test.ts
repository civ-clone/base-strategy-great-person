import { Attack } from '@civ-clone/core-unit/Yields';
import { Citadel } from '@civ-clone/base-great-improvement/Improvements';
import City from '@civ-clone/core-city/City';
import Contact from '@civ-clone/base-diplomacy-interaction-contact/Contact';
import CityTiles from '@civ-clone/core-city/Rules/Tiles';
import Criterion from '@civ-clone/core-rule/Criterion';
import Effect from '@civ-clone/core-rule/Effect';
import { GreatGeneral } from '@civ-clone/core-great-person/Kinds';
import LeadWithGreatGenerals from '../Strategies/LeadWithGreatGenerals';
import ActiveUnit from '@civ-clone/base-player-action-active-unit/ActiveUnit';
import AfterTurn from '@civ-clone/core-strategy-ai-client/PlayerActions/AfterTurn';
import BeforeTurn from '@civ-clone/core-strategy-ai-client/PlayerActions/BeforeTurn';
import Peace from '@civ-clone/base-diplomacy-declaration-peace/Peace';
import Tile from '@civ-clone/core-world/Tile';
import Tileset from '@civ-clone/core-world/Tileset';
import Unit from '@civ-clone/core-unit/Unit';
import UnitYield from '@civ-clone/core-unit/Rules/Yield';
import War from '@civ-clone/base-diplomacy-declaration-war/War';
import Yield from '@civ-clone/core-yield/Yield';
import { builtRules } from '@civ-clone/base-tile-improvement/lib/lifecycle';
import { expect } from 'chai';
import { greatPersonKinds } from '@civ-clone/core-great-person/GreatPersonKinds';
import { improveRules } from '@civ-clone/base-unit-action-great-person/improve';
import { joinRules } from '@civ-clone/base-unit-action-great-person/join';
import { joinedTo } from '@civ-clone/core-great-person/greatPeople';
import { kinds } from '@civ-clone/core-great-person/greatPeople';
import registerGreatPersonStrategies from '../register';
import {
  buildGreatImprovement,
  registerGreatImprovements,
} from '@civ-clone/base-great-improvement/greatImprovements';
import setUpRow from './lib/row';

/** A unit that fights: an attack of 1. */
class Soldier extends Unit {}

// Tiles compared by where they are: chai describing a tile that isn't the one expected takes the whole map with it.
const xOf = (tile: Tile | null): number | null => tile?.x() ?? null;

/**
 * A row of 14 with the player's cities at 2 and 8, the one at 2 the larger, and the rival's at 12, each working the
 *  tiles beside it, the player and the rival met and at war (`war`) or at peace.
 */
const setUp = async (war: boolean = true) => {
  const row = await setUpRow(14),
    { game, player, rival } = row;

  game.extension(greatPersonKinds).register(...kinds);
  game.rules.register(
    ...builtRules([], game.tileImprovements, game.engine),
    new CityTiles(
      new Effect(
        (city: City): Tileset =>
          Tileset.from(...city.tile().getSurroundingArea(1).entries())
      )
    ),
    new UnitYield(
      new Criterion((unit: Unit): boolean => unit instanceof Soldier),
      new Effect((unit: Unit, unitYield: Yield): void => {
        if (unitYield instanceof Attack) {
          unitYield.set(1);
        }
      })
    )
  );
  registerGreatImprovements(game, { prefix: 'test' });
  game.rules.register(
    ...joinRules(game, { prefix: 'test' }),
    ...improveRules(game, { prefix: 'test' })
  );
  game.players.register(player, rival);

  const large = row.city(player, 2),
    near = row.city(player, 8),
    abroad = row.city(rival, 12),
    strategy = new LeadWithGreatGenerals(game, { patience: 2 }),
    turn = (): boolean => {
      game.turn.increment();

      return row.turn(strategy);
    };

  game.cityGrowth.getByCity(large).grow();

  // Met, and at war or not.
  game.interactions.register(new Contact(player, rival, game.rules, game.turn));

  game.interactions.register(
    war
      ? new War(player, rival, game.rules, game.turn)
      : new Peace(player, rival, game.rules, game.turn)
  );

  return { ...row, abroad, large, near, strategy, turn };
};

describe('LeadWithGreatGenerals', (): void => {
  it('should take a General to the largest stack of its player’s soldiers at war, and keep it there', async (): Promise<void> => {
    const { turn, unit } = await setUp(),
      general = unit(GreatGeneral, 4);

    // 5 and 6 as near the rival's city as each other, in bands of 3 moves: the larger stack.
    unit(Soldier, 5);
    unit(Soldier, 6);
    unit(Soldier, 6);

    turn();
    expect(general.tile().x()).to.equal(5);

    turn();
    expect(general.tile().x()).to.equal(6);

    turn();
    expect(general.tile().x()).to.equal(6);
    expect(general.moves().value()).to.equal(0);
  });

  it('should go as far as its moves take it in a turn, and build its Citadel the turn it arrives with a move left', async (): Promise<void> => {
    const { game, player, strategy, unit } = await setUp(),
      leader = unit(GreatGeneral, 2),
      builder = unit(GreatGeneral, 8);

    unit(Soldier, 6);
    // A General moves 2 (base-unit-action-great-person's `greatPersonUnitRules`).
    leader.moves().set(2);
    builder.moves().set(2);

    strategy.attempt(new BeforeTurn(player, player));
    // The leader goes once the soldiers have moved.
    expect(leader.tile().x()).to.equal(2);
    strategy.attempt(new AfterTurn(player, player));

    expect(leader.tile().x()).to.equal(4);
    expect(builder.destroyed()).to.true;
    expect(
      game.tileImprovements
        .entries()
        .filter((improvement): boolean => improvement instanceof Citadel)
        .map((improvement): number => improvement.tile().x())
    ).to.eql([9]);
  });

  it('should never walk alone into danger, but onto a tile its soldiers hold', async (): Promise<void> => {
    const { rival, turn, unit } = await setUp(),
      general = unit(GreatGeneral, 3);

    unit(Soldier, 7);
    unit(Soldier, 7);
    // Beside 7, and 5: the General may step onto 7, held, but not onto 5 or 6 alone.
    unit(Soldier, 6, rival);

    turn();
    turn();
    expect(general.tile().x()).to.equal(4);

    // Its own soldiers hold 5 now.
    unit(Soldier, 5);
    unit(Soldier, 5);
    unit(Soldier, 5);
    turn();
    expect(general.tile().x()).to.equal(5);
  });

  it('should have a second General build a Citadel near the border, in its territory, the nearest the rival first', async (): Promise<void> => {
    const { game, rival, turn, unit } = await setUp(),
      leader = unit(GreatGeneral, 8),
      builder = unit(GreatGeneral, 7);

    unit(Soldier, 8);

    expect(
      xOf(new LeadWithGreatGenerals(game).citadelTile(builder, [rival]))
    ).to.equal(9);

    // To 8, to 9, and there with a move left.
    turn();
    turn();
    turn();

    const [citadel] = game.tileImprovements
      .entries()
      .filter((improvement): boolean => improvement instanceof Citadel);

    expect(citadel?.tile().x()).to.equal(9);
    expect(builder.destroyed()).to.true;
    expect(leader.destroyed()).to.false;
    expect(leader.tile().x()).to.equal(8);
  });

  it('should keep Citadels apart, and build none with no tile near enough', async (): Promise<void> => {
    const { game, player, rival, unit, world } = await setUp(),
      builder = unit(GreatGeneral, 7);

    // 1 move from the rival's city at 12: none of the player's tiles.
    expect(
      new LeadWithGreatGenerals(game, { border: 1 }).citadelTile(builder, [
        rival,
      ])
    ).to.null;

    // A Citadel at 9 already: 7 is too near it, and 9 is taken, so the nearest is 1, 3 moves from 12 the other way
    //  round the world.
    buildGreatImprovement(Citadel, world.get(9, 0), player, game);

    expect(
      xOf(new LeadWithGreatGenerals(game).citadelTile(builder, [rival]))
    ).to.equal(1);
    // And one at 1: with Citadels 2 apart, 7 will do, as near the rival's city as 3, and nearer the General.
    buildGreatImprovement(Citadel, world.get(1, 0), player, game);

    expect(
      xOf(
        new LeadWithGreatGenerals(game, { apart: 2, border: 5 }).citadelTile(
          builder,
          [rival]
        )
      )
    ).to.equal(7);
  });

  it('should have a General join the largest city it can reach once there has been no war for a while', async (): Promise<void> => {
    const { game, large, turn, unit } = await setUp(false),
      general = unit(GreatGeneral, 5);

    // Waiting: no war for 2 turns first.
    turn();
    expect(general.tile().x()).to.equal(5);

    for (let i = 0; i < 5 && !general.destroyed(); i++) {
      turn();
    }

    expect(general.destroyed()).to.true;
    expect(joinedTo(large, game)).to.eql({ GreatGeneral: 1 });
  });

  it('should not join a city while at war, nor straight after peace', async (): Promise<void> => {
    const { game, player, rival, turn, unit } = await setUp(),
      general = unit(GreatGeneral, 5);

    unit(Soldier, 4);

    turn();
    game.interactions.register(new Peace(player, rival, game.rules, game.turn));
    turn();

    expect(general.destroyed()).to.false;
  });

  it('should go with its stack once the soldiers have moved, not be left behind', async (): Promise<void> => {
    const { player, strategy, unit, world } = await setUp(),
      general = unit(GreatGeneral, 6),
      soldiers = [unit(Soldier, 6), unit(Soldier, 6)];

    strategy.attempt(new BeforeTurn(player, player));
    expect(general.moves().value()).to.equal(1);

    // The soldiers march on in their turn.
    soldiers.forEach((soldier: Unit): void => {
      soldier.setTile(world.get(7, 0));
      soldier.moves().set(0);
    });

    strategy.attempt(new AfterTurn(player, player));
    expect(general.tile().x()).to.equal(7);
  });

  it('should wait once when offered as an active unit, so it goes after the soldiers, then lead', async (): Promise<void> => {
    const { player, strategy, unit } = await setUp(),
      general = unit(GreatGeneral, 4),
      offer = new ActiveUnit(player, general);

    unit(Soldier, 6);

    expect(strategy.handles(offer)).to.true;
    expect(strategy.attempt(offer)).to.true;
    expect(general.waiting()).to.true;
    expect(general.tile().x()).to.equal(4);

    expect(strategy.attempt(offer)).to.true;
    expect(general.tile().x()).to.equal(5);
    expect(general.moves().value()).to.equal(0);
  });

  it('should prefer a stack nearer the front, then one that stays put, over a larger one at home', async (): Promise<void> => {
    const { game, rival, strategy, unit } = await setUp(),
      general = unit(GreatGeneral, 6);

    // A larger stack at 5, 7 moves from the rival's city (the row wraps, so the cities are all nearer).
    unit(Soldier, 5);
    unit(Soldier, 5);
    unit(Soldier, 5);
    // 7 and 8 both 4 or 5 from the rival's city at 12; 8 is a city of the player's, so it stays put.
    unit(Soldier, 7);
    unit(Soldier, 8);

    expect(xOf(strategy.stackFor(general, [rival]))).to.equal(8);

    // With one at 10, nearer still.
    unit(Soldier, 10);
    expect(
      xOf(new LeadWithGreatGenerals(game).stackFor(general, [rival]))
    ).to.equal(10);
  });

  it('should prefer a fortified stack outside a city to a nearer one on the move', async (): Promise<void> => {
    const { rival, strategy, unit } = await setUp(),
      general = unit(GreatGeneral, 10),
      // 7 and 9 are both 3 to 5 moves from the rival's city at 12; 9 is nearer the General.
      fortified = unit(Soldier, 7);

    unit(Soldier, 9);

    expect(xOf(strategy.stackFor(general, [rival]))).to.equal(9);

    // Fortified, as base-unit-action-fortify leaves a unit: no longer active.
    fortified.setActive(false);

    expect(xOf(strategy.stackFor(general, [rival]))).to.equal(7);
  });

  it('should spread its Generals across stacks, one to each', async (): Promise<void> => {
    const { game, player, unit } = await setUp(),
      // No tile near enough the border for a Citadel: both lead.
      strategy = new LeadWithGreatGenerals(game, { border: 0 }),
      first = unit(GreatGeneral, 5),
      second = unit(GreatGeneral, 5);

    unit(Soldier, 6);
    unit(Soldier, 6);
    unit(Soldier, 4);

    const roles = strategy.rolesOf(player);

    expect(xOf((roles.get(first) as { tile: Tile }).tile)).to.equal(6);
    expect(xOf((roles.get(second) as { tile: Tile }).tile)).to.equal(4);
  });

  it('should have a first General with no stack to lead build a Citadel at war, or else join a city', async (): Promise<void> => {
    const { game, player, unit } = await setUp(),
      general = unit(GreatGeneral, 6);

    const role = new LeadWithGreatGenerals(game).rolesOf(player).get(general);

    expect(role?.kind).to.equal('build');
    expect(xOf((role as { tile: Tile }).tile)).to.equal(9);
    expect(
      new LeadWithGreatGenerals(game, { border: 0 })
        .rolesOf(player)
        .get(general)
    ).to.eql({ kind: 'join' });
  });

  it('should keep apart only from its player’s own Citadels, not a rival’s', async (): Promise<void> => {
    const { game, rival, unit, world } = await setUp(),
      builder = unit(GreatGeneral, 7);

    // A rival's Citadel at 10, a move from 9: its own Citadels would rule 9 out.
    buildGreatImprovement(Citadel, world.get(10, 0), rival, game);

    expect(
      game.tileImprovements
        .entries()
        .filter((improvement): boolean => improvement instanceof Citadel)
    ).to.have.length(1);
    expect(
      xOf(new LeadWithGreatGenerals(game).citadelTile(builder, [rival]))
    ).to.equal(9);
  });

  it('should be registered with `generals`, and the golden ages leave its Generals', async (): Promise<void> => {
    const { game, unit } = await setUp(false);

    registerGreatPersonStrategies(game as any, { generals: true });

    expect(
      game.strategies
        .entries()
        .some((strategy): boolean => strategy instanceof LeadWithGreatGenerals)
    ).to.true;
    expect(new LeadWithGreatGenerals(game).wants(unit(GreatGeneral, 5))).to
      .true;

    // Its Generals offered as active units come to it first.
    const leading = game.strategies
        .entries()
        .find(
          (strategy): boolean => strategy instanceof LeadWithGreatGenerals
        )!,
      general = unit(GreatGeneral, 4);

    expect(
      leading.priority(new ActiveUnit(general.player(), general)).value()
    ).to.equal(0);
  });
});
