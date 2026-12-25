import EngineersForWonders, {
  EngineersForWondersGame,
} from './Strategies/EngineersForWonders';
import HurryWithGreatEngineers, {
  HurryWithGreatEngineersGame,
  buildsWonder,
} from './Strategies/HurryWithGreatEngineers';
import ResearchWithGreatScientists, {
  ResearchWithGreatScientistsGame,
} from './Strategies/ResearchWithGreatScientists';
import StartGoldenAgesWithGreatPeople, {
  StartGoldenAgesGame,
} from './Strategies/StartGoldenAgesWithGreatPeople';
import TradeWithGreatMerchants, {
  TradeWithGreatMerchantsGame,
} from './Strategies/TradeWithGreatMerchants';
import SettleGreatPeople, {
  SettleGreatPeopleGame,
  SettleUse,
} from './Strategies/SettleGreatPeople';
import LeadWithGreatGenerals, {
  LeadWithGreatGeneralsGame,
} from './Strategies/LeadWithGreatGenerals';
import ActiveUnit from '@civ-clone/base-player-action-active-unit/ActiveUnit';
import City from '@civ-clone/core-city/City';
import Criterion from '@civ-clone/core-rule/Criterion';
import Effect from '@civ-clone/core-rule/Effect';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import Priority from '@civ-clone/core-rule/Priority';
import PriorityRule from '@civ-clone/core-strategy/Rules/Priority';
import Strategy from '@civ-clone/core-strategy/Strategy';
import GreatPerson from '@civ-clone/core-great-person/GreatPerson';
import Specialist from '@civ-clone/core-city/Specialist';
import { StrategyRegistry } from '@civ-clone/core-strategy/StrategyRegistry';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';

/** What registering the strategies reads of a game. */
export type GreatPersonStrategiesGame = ResearchWithGreatScientistsGame &
  StartGoldenAgesGame &
  Partial<
    HurryWithGreatEngineersGame &
      TradeWithGreatMerchantsGame &
      EngineersForWondersGame &
      SettleGreatPeopleGame &
      LeadWithGreatGeneralsGame
  > & { strategies: StrategyRegistry };

/** Options for `registerGreatPersonStrategies`. */
export interface GreatPersonStrategiesOptions {
  /** Hurry builds with Great Engineers: the game needs its city builds. */
  hurry?: boolean;
  /** Go on trade missions with Great Merchants: the game needs its interactions and treasuries. */
  trade?: boolean;
  /** The kind of specialist that makes shields: with one, citizens become them while a city builds a Wonder. */
  engineer?: typeof Specialist;
  /** Whether shields count most in `city`, for the Engineers: while it builds a Wonder without. */
  shieldsCountMost?: (city: City) => boolean;
  /**
   * What a great person with nothing better to do for `patience` turns is used for (`SettleGreatPeople`): joining a
   *  city, building its great improvement, or choosing between them (`choose`). Without, it waits for a golden age.
   *  The game needs its cities' growth, tile improvements, turn and worked tiles.
   */
  settle?: SettleUse;
  /** Whether building a great improvement on `tile` takes nothing away from it, for `choose`: none on it without. */
  losesNothing?: (tile: Tile) => boolean;
  /** How many turns a great person waits for a better use before it is settled: 10 without. */
  patience?: number;
  /** How many of `city`'s buildings multiply what a great person of `Kind` adds, for joining: none without. */
  multipliers?: (city: City, Kind: typeof GreatPerson) => number;
  /**
   * Lead with Great Generals (`LeadWithGreatGenerals`): with a stack at war, a Citadel near the border, or joining a
   *  city with no war. The game needs its cities' growth, players, tile improvements, turn and worked tiles.
   */
  generals?: boolean;
}

/**
 * Registers the computer players' strategies for great people in `game`: a Great Scientist does its Research at once,
 *  and great people start golden ages, gathering in one city for them. With `hurry`, a Great Engineer hurries a build
 *  first; with `trade`, a Great Merchant goes on a trade mission first; with `engineer`, citizens become Engineers while
 *  their city builds a Wonder; with `settle`, one with nothing better to do for `patience` turns joins a city, builds
 *  its great improvement, or chooses between them; with `generals`, Great Generals go with the largest stack at war, build Citadels near the
 *  border, or join a city with no war. Importing this package registers nothing.
 */
export const registerGreatPersonStrategies = (
  game: GreatPersonStrategiesGame,
  {
    hurry = false,
    trade = false,
    engineer,
    shieldsCountMost,
    settle,
    patience,
    multipliers,
    losesNothing,
    generals = false,
  }: GreatPersonStrategiesOptions = {}
): void => {
  const leading = generals
      ? new LeadWithGreatGenerals(game as LeadWithGreatGeneralsGame)
      : null,
    hurrying = hurry
      ? new HurryWithGreatEngineers(game as HurryWithGreatEngineersGame)
      : null,
    trading = trade
      ? new TradeWithGreatMerchants(game as TradeWithGreatMerchantsGame)
      : null,
    used = (unit: Unit): boolean =>
      (hurrying?.wants(unit) ?? false) ||
      (trading?.wants(unit) ?? false) ||
      (leading?.wants(unit) ?? false),
    settling = settle
      ? new SettleGreatPeople(game as SettleGreatPeopleGame, {
          use: settle,
          patience,
          multipliers,
          losesNothing,
          leave: used,
        })
      : null,
    leave = (unit: Unit): boolean =>
      used(unit) || (settling?.wants(unit) ?? false);

  game.strategies.register(
    new ResearchWithGreatScientists(game),
    ...(hurrying ? [hurrying] : []),
    ...(trading ? [trading] : []),
    ...(settling ? [settling] : []),
    ...(leading ? [leading] : []),
    new StartGoldenAgesWithGreatPeople(game, { leave })
  );

  // A General offered as an active unit is the Generals' to move, ahead of the computer players' own unit strategies,
  //  which come first otherwise: it waits for the soldiers, then goes with them.
  if (leading !== null) {
    game.rules.register(
      new PriorityRule(
        'base-strategy-great-person:strategy/priority/lead-with-great-generals',
        new Criterion(
          (action: PlayerAction, candidate: Strategy): boolean =>
            candidate === leading && action instanceof ActiveUnit
        ),
        new Effect((): Priority => new Priority(0))
      )
    );
  }

  if (engineer) {
    game.strategies.register(
      new EngineersForWonders(game as EngineersForWondersGame, {
        engineer,
        shieldsCountMost:
          shieldsCountMost ??
          buildsWonder(game as Pick<HurryWithGreatEngineersGame, 'cityBuilds'>),
      })
    );
  }
};

export default registerGreatPersonStrategies;
