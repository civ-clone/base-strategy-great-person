import AfterTurn from '@civ-clone/core-strategy-ai-client/PlayerActions/AfterTurn';
import BeforeTurn from '@civ-clone/core-strategy-ai-client/PlayerActions/BeforeTurn';
import CompleteResearch from '@civ-clone/base-unit-action-great-person/CompleteResearch';
import Player from '@civ-clone/core-player/Player';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import { RuleRegistry } from '@civ-clone/core-rule/RuleRegistry';
import Strategy from '@civ-clone/core-strategy/Strategy';
import { PlayerResearchRegistry } from '@civ-clone/core-science/PlayerResearchRegistry';
import Unit from '@civ-clone/core-unit/Unit';
import { UnitRegistry } from '@civ-clone/core-unit/UnitRegistry';

/** What researching with great people reads of a game. */
export type ResearchWithGreatScientistsGame = {
  rules: RuleRegistry;
  units: UnitRegistry;
  /** Each player's research, where the game has it: the order is given only while they research something. */
  playerResearch?: PlayerResearchRegistry;
};

/** The `CompleteResearch` action `unit` is offered where it stands, or `null`. */
export const completeResearchFor = (unit: Unit): CompleteResearch | null =>
  (unit
    .actions(unit.tile())
    .find((action): boolean => action instanceof CompleteResearch) as
    | CompleteResearch
    | undefined) ?? null;

/**
 * Before and after each of its turns, a computer player has each unit that is offered the Research order (a Great
 *  Scientist) give it at once while the player researches something: the advance being researched is worth finishing
 *  whatever it is, and a great person standing about does nothing. The units are taken in the order the game lists
 *  them, and no number is drawn.
 */
export class ResearchWithGreatScientists extends Strategy {
  private _game: ResearchWithGreatScientistsGame;

  constructor(game: ResearchWithGreatScientistsGame) {
    super(game.rules);

    this._game = game;
  }

  handles(action: PlayerAction): boolean {
    return action instanceof BeforeTurn || action instanceof AfterTurn;
  }

  attempt(action: PlayerAction): boolean {
    if (!this.handles(action)) {
      return false;
    }

    const player = action.player() as Player;
    let researched = 0;

    // The order is offered while nothing is being researched too, for a person to choose an advance first: a computer
    //  player waits for its own choice, which the game asks for anyway.
    if (
      this._game.playerResearch?.getByPlayer(player)?.researching() === null
    ) {
      return false;
    }

    this._game.units.getByPlayer(player).forEach((unit: Unit): void => {
      // Each in turn, as the first finishes the advance and the next is offered the order for the next advance only
      //  once one is chosen.
      const research = unit.destroyed() ? null : completeResearchFor(unit);

      if (research === null) {
        return;
      }

      unit.action(research);
      researched++;
    });

    return researched > 0;
  }
}

export default ResearchWithGreatScientists;
