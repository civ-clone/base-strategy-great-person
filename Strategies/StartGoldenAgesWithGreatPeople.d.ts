import { CityRegistry } from '@civ-clone/core-city/CityRegistry';
import { WalkingGame } from './walking';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import StartGoldenAge from '@civ-clone/base-unit-action-great-person/StartGoldenAge';
import Strategy from '@civ-clone/core-strategy/Strategy';
import Unit from '@civ-clone/core-unit/Unit';
/** What starting golden ages with great people reads of a game: its cities, and what walking reads (`WalkingGame`). */
export type StartGoldenAgesGame = WalkingGame & {
  cities: CityRegistry;
};
/** Options for `StartGoldenAgesWithGreatPeople`. */
export interface StartGoldenAgesOptions {
  /**
   * Whether `unit` is left to another strategy this turn, as a Great Engineer with a build to hurry or a Great
   *  Merchant with a city to trade with: none without.
   */
  leave?: (unit: Unit) => boolean;
}
/** The `StartGoldenAge` action `unit` is offered where it stands, or `null`. */
export declare const startGoldenAgeFor: (unit: Unit) => StartGoldenAge | null;
/**
 * Before and after each of its turns, a computer player starts a golden age with its great people wherever the
 *  order is offered: an Artist on its own as soon as it is enough, and the others once enough of them stand together.
 *  The great people worth most give the order first, so an Artist alone is used before an Artist and another. A
 *  Great Scientist offered its Research is left to it, as is any great person `leave` says another strategy has a use
 *  for this turn, and the General takes no part.
 *
 * Before its turn, the others gather in one city: of the player's cities each can reach (on its land mass, or where a
 *  path finder finds a way), the one where most of them stand already, else the first. Each walks there along its
 *  path, a step at a time while it has moves left, never onto a tile with or beside a unit that might attack it
 *  (`walking`'s `dangerFor`: a barbarian's, or one of a player without a ceasefire or peace with its player) that any of
 *  the player's units can see, and
 *  then, or where the way is blocked or it can find none, stands down for the turn where it is (in a city, it stays
 *  there), so nothing else sends it elsewhere. One that can reach none of its player's cities waits where it is.
 */
export declare class StartGoldenAgesWithGreatPeople extends Strategy {
  private _game;
  private _leave;
  constructor(game: StartGoldenAgesGame, { leave }?: StartGoldenAgesOptions);
  handles(action: PlayerAction): boolean;
  attempt(action: PlayerAction): boolean;
  /** `player`'s great people that would take part in a golden age, and aren't better used on their Research. */
  private waiting;
  /** Has each that is offered the order give it, the most worth first. Returns whether any did. */
  private start;
  /**
   * The tile `unit` gathers on: of `player`'s cities it can reach, the one where most of `waiting` stand, else the
   *  first; `null` where it can reach none.
   */
  private meetingPointFor;
  /** Walks each waiting great person towards its meeting point, out of danger. Returns whether any moved. */
  private gather;
  /** Stands down each waiting great person with moves left, for the turn. Returns whether any did. */
  private standDown;
}
export default StartGoldenAgesWithGreatPeople;
