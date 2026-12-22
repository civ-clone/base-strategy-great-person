import { TradeMissionGame } from '@civ-clone/base-unit-action-great-person/trade';
import { WalkingGame } from './walking';
import City from '@civ-clone/core-city/City';
import GreatPerson from '@civ-clone/core-great-person/GreatPerson';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import { PlayerWorldRegistry } from '@civ-clone/core-player-world/PlayerWorldRegistry';
import Strategy from '@civ-clone/core-strategy/Strategy';
import TradeMission from '@civ-clone/base-unit-action-great-person/TradeMission';
import Unit from '@civ-clone/core-unit/Unit';
/**
 * What sending great people on trade missions reads of a game: with its players' worlds, where it has them, only
 *  cities the player has seen are gone to; with its turn, where it has one, where each goes is worked out once a turn.
 */
export type TradeWithGreatMerchantsGame = WalkingGame &
  TradeMissionGame & {
    playerWorlds?: Pick<PlayerWorldRegistry, 'getByPlayer'>;
    turn?: {
      value(): number;
    };
  };
/** How much a trade mission to a city `distance` tiles away is worth: its gold, less the further it is to go. */
export declare const tradeMissionWorth: (
  gold: number,
  distance: number
) => number;
/** Options for `TradeWithGreatMerchants`. */
export interface TradeWithGreatMerchantsOptions {
  /** The kinds that go on trade missions: the Great Merchant without. */
  kinds?: (typeof GreatPerson)[];
}
/** The `TradeMission` action `unit` is offered towards `city`, from where it stands, or `null`. */
export declare const tradeMissionFor: (
  unit: Unit,
  city: City
) => TradeMission | null;
/**
 * Before and after each of its turns, a computer player's Great Merchants go on trade missions. Each goes to the rival
 *  city it can trade with and reach that is worth most (`tradeMissionWorth`, its gold against how far it is): one the
 *  player has seen, of a player at peace with it (base-unit-action-great-person's `atPeace`), not a barbarian's, with
 *  gold to bring. It walks beside the city out of danger (`walking`), so it never steps next to a unit of a player at
 *  war, and gives the order once there with a move left; it stands down for the turn on the way, or where the way is
 *  blocked, and held up for `BLOCKED_TURNS` turns in a row, gives that city up. Where each goes is worked out once a
 *  turn, and again within it only where its city is taken, or gone, or the peace broken, so that sends it elsewhere.
 *  One with no city to go to is left to the golden ages (`wants` says which are taken).
 */
export declare class TradeWithGreatMerchants extends Strategy {
  private _blocked;
  private _game;
  private _targets;
  private _kinds;
  constructor(
    game: TradeWithGreatMerchantsGame,
    { kinds }?: TradeWithGreatMerchantsOptions
  );
  handles(action: PlayerAction): boolean;
  attempt(action: PlayerAction): boolean;
  /** Whether `unit` has a city to trade with, so this strategy uses it this turn. */
  wants(unit: Unit): boolean;
  /** `player`'s great people that go on trade missions. */
  private merchants;
  /** What `player` has seen, or `null` where the game doesn't say (a player with no world of their own). */
  private seenBy;
  /**
   * The tile beside `city` that `unit` walks to: a land tile it can reach, with no other player's unit on it, the
   *  nearest first; where it stands, if it is beside the city already. `null` where there is none.
   */
  private approachTo;
  /**
   * The city `unit` goes to: the one worth most (`tradeMissionWorth`) that it can trade with and reach and hasn't
   *  given up, or `null`. Worked out once a turn where the game has a turn, and again only where that city is taken,
   *  or gone, or the peace with its player broken.
   */
  targetFor(unit: Unit): City | null;
  /** The city worth most that `unit` can trade with and reach, and hasn't given up, or `null`. */
  private bestFor;
}
export default TradeWithGreatMerchants;
