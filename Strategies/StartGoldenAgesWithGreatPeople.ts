import {
  takesPart,
  worthOf,
} from '@civ-clone/base-unit-action-great-person/goldenAge';
import AfterTurn from '@civ-clone/core-strategy-ai-client/PlayerActions/AfterTurn';
import BeforeTurn from '@civ-clone/core-strategy-ai-client/PlayerActions/BeforeTurn';
import City from '@civ-clone/core-city/City';
import { CityRegistry } from '@civ-clone/core-city/CityRegistry';
import {
  WalkingGame,
  canReach,
  standDown as standDownUnit,
  walkTowards,
} from './walking';
import Player from '@civ-clone/core-player/Player';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import StartGoldenAge from '@civ-clone/base-unit-action-great-person/StartGoldenAge';
import Strategy from '@civ-clone/core-strategy/Strategy';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';
import { completeResearchFor } from './ResearchWithGreatScientists';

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
export const startGoldenAgeFor = (unit: Unit): StartGoldenAge | null =>
  (unit
    .actions(unit.tile())
    .find((action): boolean => action instanceof StartGoldenAge) as
    | StartGoldenAge
    | undefined) ?? null;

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
export class StartGoldenAgesWithGreatPeople extends Strategy {
  private _game: StartGoldenAgesGame;
  private _leave: (unit: Unit) => boolean;

  constructor(
    game: StartGoldenAgesGame,
    { leave = (): boolean => false }: StartGoldenAgesOptions = {}
  ) {
    super(game.rules);

    this._game = game;
    this._leave = leave;
  }

  handles(action: PlayerAction): boolean {
    return action instanceof BeforeTurn || action instanceof AfterTurn;
  }

  attempt(action: PlayerAction): boolean {
    if (!this.handles(action)) {
      return false;
    }

    const player = action.player() as Player;
    let acted = this.start(player);

    if (action instanceof BeforeTurn) {
      acted = this.gather(player) || acted;
      acted = this.start(player) || acted;
      acted = this.standDown(player) || acted;
    }

    return acted;
  }

  /** `player`'s great people that would take part in a golden age, and aren't better used on their Research. */
  private waiting(player: Player): Unit[] {
    const uses = takesPart();

    return this._game.units
      .getByPlayer(player)
      .filter(
        (unit: Unit): boolean =>
          !unit.destroyed() &&
          uses(unit) &&
          completeResearchFor(unit) === null &&
          !this._leave(unit)
      );
  }

  /** Has each that is offered the order give it, the most worth first. Returns whether any did. */
  private start(player: Player): boolean {
    let started = false;

    [...this.waiting(player)]
      .sort((a: Unit, b: Unit): number => worthOf(b) - worthOf(a))
      .forEach((unit: Unit): void => {
        const start = unit.destroyed() ? null : startGoldenAgeFor(unit);

        if (start !== null) {
          unit.action(start);
          started = true;
        }
      });

    return started;
  }

  /**
   * The tile `unit` gathers on: of `player`'s cities it can reach, the one where most of `waiting` stand, else the
   *  first; `null` where it can reach none.
   */
  private meetingPointFor(
    unit: Unit,
    player: Player,
    waiting: Unit[]
  ): Tile | null {
    const standing = (city: City): number =>
      waiting.filter((other: Unit): boolean => other.tile() === city.tile())
        .length;

    // Stable, so of those with as many, the first city stays first.
    return (
      this._game.cities
        .getByPlayer(player)
        .filter(
          (city: City): boolean =>
            !city.destroyed() && canReach(unit, city.tile(), this._game)
        )
        .sort((a, b): number => standing(b) - standing(a))[0]
        ?.tile() ?? null
    );
  }

  /** Walks each waiting great person towards its meeting point, out of danger. Returns whether any moved. */
  private gather(player: Player): boolean {
    const waiting = this.waiting(player);
    let moved = false;

    waiting.forEach((unit: Unit): void => {
      const meetingPoint = this.meetingPointFor(unit, player, waiting);

      if (meetingPoint === null || unit.tile() === meetingPoint) {
        return;
      }

      moved = walkTowards(unit, meetingPoint, this._game) || moved;
    });

    return moved;
  }

  /** Stands down each waiting great person with moves left, for the turn. Returns whether any did. */
  private standDown(player: Player): boolean {
    let stood = false;

    this.waiting(player)
      .filter((unit: Unit): boolean => unit.moves().value() > 0)
      .forEach((unit: Unit): void => {
        stood = standDownUnit(unit, this._game) || stood;
      });

    return stood;
  }
}

export default StartGoldenAgesWithGreatPeople;
