import CompleteResearch from '@civ-clone/base-unit-action-great-person/CompleteResearch';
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
export declare const completeResearchFor: (
  unit: Unit
) => CompleteResearch | null;
/**
 * Before and after each of its turns, a computer player has each unit that is offered the Research order (a Great
 *  Scientist) give it at once while the player researches something: the advance being researched is worth finishing
 *  whatever it is, and a great person standing about does nothing. The units are taken in the order the game lists
 *  them, and no number is drawn.
 */
export declare class ResearchWithGreatScientists extends Strategy {
  private _game;
  constructor(game: ResearchWithGreatScientistsGame);
  handles(action: PlayerAction): boolean;
  attempt(action: PlayerAction): boolean;
}
export default ResearchWithGreatScientists;
