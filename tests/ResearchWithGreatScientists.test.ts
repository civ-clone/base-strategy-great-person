import {
  GreatArtist,
  GreatScientist,
} from '@civ-clone/core-great-person/Kinds';
import {
  researchRules,
  researchWhatIsLeft,
} from '@civ-clone/base-unit-action-great-person/research';
import Advance from '@civ-clone/core-science/Advance';
import AfterTurn from '@civ-clone/core-strategy-ai-client/PlayerActions/AfterTurn';
import BeforeTurn from '@civ-clone/core-strategy-ai-client/PlayerActions/BeforeTurn';
import Cost from '@civ-clone/core-science/Rules/Cost';
import Effect from '@civ-clone/core-rule/Effect';
import Game from '@civ-clone/core-game/Game';
import Generator from '@civ-clone/core-world-generator/Generator';
import Player from '@civ-clone/core-player/Player';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import PlayerResearch from '@civ-clone/core-science/PlayerResearch';
import ResearchWithGreatScientists from '../Strategies/ResearchWithGreatScientists';
import Terrain from '@civ-clone/core-terrain/Terrain';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';
import UnitDestroyed from '@civ-clone/core-unit/Rules/Destroyed';
import World from '@civ-clone/core-world/World';
import { expect } from 'chai';
import registerGreatPersonStrategies from '../register';

class Writing extends Advance {}
class Literacy extends Advance {}

const setUp = () => {
  const game = new Game(),
    world = new World(new Generator(1, 1)),
    tile = new Tile(0, 0, new Terrain(), world),
    player = new Player(game.rules),
    playerResearch = new PlayerResearch(player, game.advances, game.rules),
    unit = (Kind: typeof Unit = GreatScientist): Unit => {
      const created = new Kind(null, player, tile, game.rules);

      created.moves().set(1);
      game.units.register(created);

      return created;
    },
    strategy = new ResearchWithGreatScientists(game);

  game.advances.register(Writing, Literacy);
  game.playerResearch.register(playerResearch);
  game.rules.register(
    new Cost(new Effect((): number => 40)),
    // The set's own: a unit destroyed is marked so.
    new UnitDestroyed(new Effect((unit: Unit): void => unit.setDestroyed())),
    ...researchRules(game, { prefix: 'test' }),
    ...researchWhatIsLeft({ prefix: 'test' })
  );

  return { game, player, playerResearch, strategy, unit };
};

describe('ResearchWithGreatScientists', (): void => {
  it('should handle the turn before and after, and nothing else', (): void => {
    const { player, strategy } = setUp();

    expect(strategy.handles(new BeforeTurn(player, player))).to.equal(true);
    expect(strategy.handles(new AfterTurn(player, player))).to.equal(true);
    expect(strategy.handles(new PlayerAction(player, null))).to.equal(false);
  });

  it('should have a Great Scientist finish the advance being researched at once, and leave the other kinds', (): void => {
    const { player, playerResearch, strategy, unit } = setUp(),
      scientist = unit(),
      artist = unit(GreatArtist);

    playerResearch.research(Writing);

    expect(strategy.attempt(new BeforeTurn(player, player))).to.equal(true);
    expect(playerResearch.completed(Writing)).to.equal(true);
    expect(scientist.destroyed()).to.equal(true);
    expect(artist.destroyed()).to.equal(false);
    // Nothing more to do.
    expect(strategy.attempt(new AfterTurn(player, player))).to.equal(false);
  });

  it('should keep a Great Scientist while nothing is being researched', (): void => {
    const { player, strategy, unit } = setUp(),
      scientist = unit();

    expect(strategy.attempt(new BeforeTurn(player, player))).to.equal(false);
    expect(scientist.destroyed()).to.equal(false);
  });

  it("should be registered in the game's strategies, and nothing on import", (): void => {
    const { game } = setUp(),
      before = game.strategies.entries().length;

    registerGreatPersonStrategies(game);

    expect(game.strategies.entries()).to.have.length(before + 2);
    expect(
      game.strategies
        .entries()
        .some((strategy) => strategy instanceof ResearchWithGreatScientists)
    ).to.equal(true);
  });
});
