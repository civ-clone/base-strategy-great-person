import {
  TradeMissionGame,
  atPeace,
  tradeMissionAmount,
} from '@civ-clone/base-unit-action-great-person/trade';
import {
  BlockedTargets,
  WalkingGame,
  canReach,
  standDown,
  walkTowards,
} from './walking';
import AfterTurn from '@civ-clone/core-strategy-ai-client/PlayerActions/AfterTurn';
import BeforeTurn from '@civ-clone/core-strategy-ai-client/PlayerActions/BeforeTurn';
import City from '@civ-clone/core-city/City';
import GreatMerchant from '@civ-clone/core-great-person/GreatMerchant';
import GreatPerson from '@civ-clone/core-great-person/GreatPerson';
import Player from '@civ-clone/core-player/Player';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import { PlayerWorldRegistry } from '@civ-clone/core-player-world/PlayerWorldRegistry';
import Strategy from '@civ-clone/core-strategy/Strategy';
import TradeMission from '@civ-clone/base-unit-action-great-person/TradeMission';
import Tile from '@civ-clone/core-world/Tile';
import Unit from '@civ-clone/core-unit/Unit';
import isBarbarian from '@civ-clone/base-civilization-barbarian/isBarbarian';

/**
 * What sending great people on trade missions reads of a game: with its players' worlds, where it has them, only
 *  cities the player has seen are gone to; with its turn, where it has one, where each goes is worked out once a turn.
 */
export type TradeWithGreatMerchantsGame = WalkingGame &
  TradeMissionGame & {
    playerWorlds?: Pick<PlayerWorldRegistry, 'getByPlayer'>;
    turn?: { value(): number };
  };

/** How much a trade mission to a city `distance` tiles away is worth: its gold, less the further it is to go. */
export const tradeMissionWorth = (gold: number, distance: number): number =>
  gold / (distance + 1);

/** Options for `TradeWithGreatMerchants`. */
export interface TradeWithGreatMerchantsOptions {
  /** The kinds that go on trade missions: the Great Merchant without. */
  kinds?: (typeof GreatPerson)[];
}

/** The `TradeMission` action `unit` is offered towards `city`, from where it stands, or `null`. */
export const tradeMissionFor = (unit: Unit, city: City): TradeMission | null =>
  (unit
    .actions(city.tile())
    .find(
      (action): boolean =>
        action instanceof TradeMission && action.city() === city
    ) as TradeMission | undefined) ?? null;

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
export class TradeWithGreatMerchants extends Strategy {
  private _blocked: BlockedTargets<City> = new BlockedTargets();
  private _game: TradeWithGreatMerchantsGame;
  private _targets: WeakMap<Unit, [number, City | null, Player | null]> =
    new WeakMap();
  private _kinds: (typeof GreatPerson)[];

  constructor(
    game: TradeWithGreatMerchantsGame,
    { kinds = [GreatMerchant] }: TradeWithGreatMerchantsOptions = {}
  ) {
    super(game.rules);

    this._game = game;
    this._kinds = kinds;
  }

  handles(action: PlayerAction): boolean {
    return action instanceof BeforeTurn || action instanceof AfterTurn;
  }

  attempt(action: PlayerAction): boolean {
    if (!this.handles(action)) {
      return false;
    }

    const player = action.player() as Player;
    let acted = false;

    this.merchants(player).forEach((unit: Unit): void => {
      const city = this.targetFor(unit);

      if (city === null) {
        return;
      }

      const beside = (walker: Unit): boolean =>
        walker.tile().isNeighbourOf(city.tile());

      const approach = this.approachTo(unit, city);

      if (action instanceof BeforeTurn && approach !== null) {
        const moved = walkTowards(unit, approach, this._game, beside);

        acted = moved || acted;

        if (this._blocked.note(unit, city, !moved && !beside(unit))) {
          this._targets.delete(unit);

          return;
        }
      }

      const mission =
        beside(unit) && unit.moves().value() > 0
          ? tradeMissionFor(unit, city)
          : null;

      if (mission !== null) {
        unit.action(mission);

        acted = true;

        return;
      }

      if (action instanceof BeforeTurn) {
        acted = standDown(unit, this._game) || acted;
      }
    });

    return acted;
  }

  /** Whether `unit` has a city to trade with, so this strategy uses it this turn. */
  wants(unit: Unit): boolean {
    return (
      this._kinds.some((Kind): boolean => unit instanceof Kind) &&
      this.targetFor(unit) !== null
    );
  }

  /** `player`'s great people that go on trade missions. */
  private merchants(player: Player): Unit[] {
    return this._game.units
      .getByPlayer(player)
      .filter(
        (unit: Unit): boolean =>
          !unit.destroyed() &&
          this._kinds.some((Kind): boolean => unit instanceof Kind)
      );
  }

  /** What `player` has seen, or `null` where the game doesn't say (a player with no world of their own). */
  private seenBy(
    player: Player
  ): Pick<ReturnType<PlayerWorldRegistry['getByPlayer']>, 'includes'> | null {
    try {
      return this._game.playerWorlds?.getByPlayer(player) ?? null;
    } catch {
      return null;
    }
  }

  /**
   * The tile beside `city` that `unit` walks to: a land tile it can reach, with no other player's unit on it, the
   *  nearest first; where it stands, if it is beside the city already. `null` where there is none.
   */
  private approachTo(unit: Unit, city: City): Tile | null {
    if (unit.tile().isNeighbourOf(city.tile())) {
      return unit.tile();
    }

    const [nearest] = city
      .tile()
      .getNeighbours()
      .filter(
        (tile: Tile): boolean =>
          tile.isLand() &&
          this._game.cities.getByTile(tile) === null &&
          !this._game.units
            .getByTile(tile)
            .some((other: Unit): boolean => other.player() !== unit.player()) &&
          canReach(unit, tile, this._game)
      )
      .sort(
        (a: Tile, b: Tile): number =>
          unit.tile().distanceFrom(a) - unit.tile().distanceFrom(b)
      );

    return nearest ?? null;
  }

  /**
   * The city `unit` goes to: the one worth most (`tradeMissionWorth`) that it can trade with and reach and hasn't
   *  given up, or `null`. Worked out once a turn where the game has a turn, and again only where that city is taken,
   *  or gone, or the peace with its player broken.
   */
  targetFor(unit: Unit): City | null {
    const turn = this._game.turn?.value() ?? null,
      cached = this._targets.get(unit);

    if (turn !== null && cached !== undefined && cached[0] === turn) {
      const [, city, owner] = cached;

      if (
        city === null ||
        (!city.destroyed() &&
          city.player() === owner &&
          atPeace(unit.player(), city.player(), this._game) &&
          !this._blocked.dropped(unit, city))
      ) {
        return city;
      }
    }

    const city = this.bestFor(unit);

    if (turn !== null) {
      this._targets.set(unit, [turn, city, city?.player() ?? null]);
    }

    return city;
  }

  /** The city worth most that `unit` can trade with and reach, and hasn't given up, or `null`. */
  private bestFor(unit: Unit): City | null {
    const player = unit.player(),
      seen = this.seenBy(player),
      [best] = this._game.cities
        .entries()
        .filter(
          (city: City): boolean =>
            !city.destroyed() &&
            city.player() !== player &&
            !isBarbarian(city.player()) &&
            !this._blocked.dropped(unit, city) &&
            (seen === null || seen.includes(city.tile())) &&
            atPeace(player, city.player(), this._game)
        )
        .map((city: City): [City, number] => [
          city,
          tradeMissionAmount(unit, city, this._game),
        ])
        .filter(
          ([city, gold]): boolean =>
            gold > 0 && this.approachTo(unit, city) !== null
        )
        .map(([city, gold]): [City, number, number] => [
          city,
          tradeMissionWorth(gold, unit.tile().distanceFrom(city.tile())),
          unit.tile().distanceFrom(city.tile()),
        ])
        .sort(
          ([, worthA, distanceA], [, worthB, distanceB]): number =>
            worthB - worthA || distanceA - distanceB
        );

    return best?.[0] ?? null;
  }
}

export default TradeWithGreatMerchants;
