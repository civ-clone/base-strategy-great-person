"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TradeWithGreatMerchants = exports.tradeMissionFor = exports.tradeMissionWorth = void 0;
const trade_1 = require("@civ-clone/base-unit-action-great-person/trade");
const walking_1 = require("./walking");
const AfterTurn_1 = require("@civ-clone/core-strategy-ai-client/PlayerActions/AfterTurn");
const BeforeTurn_1 = require("@civ-clone/core-strategy-ai-client/PlayerActions/BeforeTurn");
const GreatMerchant_1 = require("@civ-clone/core-great-person/GreatMerchant");
const Strategy_1 = require("@civ-clone/core-strategy/Strategy");
const TradeMission_1 = require("@civ-clone/base-unit-action-great-person/TradeMission");
const isBarbarian_1 = require("@civ-clone/base-civilization-barbarian/isBarbarian");
/** How much a trade mission to a city `distance` tiles away is worth: its gold, less the further it is to go. */
const tradeMissionWorth = (gold, distance) => gold / (distance + 1);
exports.tradeMissionWorth = tradeMissionWorth;
/** The `TradeMission` action `unit` is offered towards `city`, from where it stands, or `null`. */
const tradeMissionFor = (unit, city) => {
    var _a;
    return (_a = unit
        .actions(city.tile())
        .find((action) => action instanceof TradeMission_1.default && action.city() === city)) !== null && _a !== void 0 ? _a : null;
};
exports.tradeMissionFor = tradeMissionFor;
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
class TradeWithGreatMerchants extends Strategy_1.default {
    constructor(game, { kinds = [GreatMerchant_1.default] } = {}) {
        super(game.rules);
        this._blocked = new walking_1.BlockedTargets();
        this._targets = new WeakMap();
        this._game = game;
        this._kinds = kinds;
    }
    handles(action) {
        return action instanceof BeforeTurn_1.default || action instanceof AfterTurn_1.default;
    }
    attempt(action) {
        if (!this.handles(action)) {
            return false;
        }
        const player = action.player();
        let acted = false;
        this.merchants(player).forEach((unit) => {
            const city = this.targetFor(unit);
            if (city === null) {
                return;
            }
            const beside = (walker) => walker.tile().isNeighbourOf(city.tile());
            const approach = this.approachTo(unit, city);
            if (action instanceof BeforeTurn_1.default && approach !== null) {
                const moved = (0, walking_1.walkTowards)(unit, approach, this._game, beside);
                acted = moved || acted;
                if (this._blocked.note(unit, city, !moved && !beside(unit))) {
                    this._targets.delete(unit);
                    return;
                }
            }
            const mission = beside(unit) && unit.moves().value() > 0
                ? (0, exports.tradeMissionFor)(unit, city)
                : null;
            if (mission !== null) {
                unit.action(mission);
                acted = true;
                return;
            }
            if (action instanceof BeforeTurn_1.default) {
                acted = (0, walking_1.standDown)(unit, this._game) || acted;
            }
        });
        return acted;
    }
    /** Whether `unit` has a city to trade with, so this strategy uses it this turn. */
    wants(unit) {
        return (this._kinds.some((Kind) => unit instanceof Kind) &&
            this.targetFor(unit) !== null);
    }
    /** `player`'s great people that go on trade missions. */
    merchants(player) {
        return this._game.units
            .getByPlayer(player)
            .filter((unit) => !unit.destroyed() &&
            this._kinds.some((Kind) => unit instanceof Kind));
    }
    /** What `player` has seen, or `null` where the game doesn't say (a player with no world of their own). */
    seenBy(player) {
        var _a, _b;
        try {
            return (_b = (_a = this._game.playerWorlds) === null || _a === void 0 ? void 0 : _a.getByPlayer(player)) !== null && _b !== void 0 ? _b : null;
        }
        catch (_c) {
            return null;
        }
    }
    /**
     * The tile beside `city` that `unit` walks to: a land tile it can reach, with no other player's unit on it, the
     *  nearest first; where it stands, if it is beside the city already. `null` where there is none.
     */
    approachTo(unit, city) {
        if (unit.tile().isNeighbourOf(city.tile())) {
            return unit.tile();
        }
        const [nearest] = city
            .tile()
            .getNeighbours()
            .filter((tile) => tile.isLand() &&
            this._game.cities.getByTile(tile) === null &&
            !this._game.units
                .getByTile(tile)
                .some((other) => other.player() !== unit.player()) &&
            (0, walking_1.canReach)(unit, tile, this._game))
            .sort((a, b) => unit.tile().distanceFrom(a) - unit.tile().distanceFrom(b));
        return nearest !== null && nearest !== void 0 ? nearest : null;
    }
    /**
     * The city `unit` goes to: the one worth most (`tradeMissionWorth`) that it can trade with and reach and hasn't
     *  given up, or `null`. Worked out once a turn where the game has a turn, and again only where that city is taken,
     *  or gone, or the peace with its player broken.
     */
    targetFor(unit) {
        var _a, _b, _c;
        const turn = (_b = (_a = this._game.turn) === null || _a === void 0 ? void 0 : _a.value()) !== null && _b !== void 0 ? _b : null, cached = this._targets.get(unit);
        if (turn !== null && cached !== undefined && cached[0] === turn) {
            const [, city, owner] = cached;
            if (city === null ||
                (!city.destroyed() &&
                    city.player() === owner &&
                    (0, trade_1.atPeace)(unit.player(), city.player(), this._game) &&
                    !this._blocked.dropped(unit, city))) {
                return city;
            }
        }
        const city = this.bestFor(unit);
        if (turn !== null) {
            this._targets.set(unit, [turn, city, (_c = city === null || city === void 0 ? void 0 : city.player()) !== null && _c !== void 0 ? _c : null]);
        }
        return city;
    }
    /** The city worth most that `unit` can trade with and reach, and hasn't given up, or `null`. */
    bestFor(unit) {
        var _a;
        const player = unit.player(), seen = this.seenBy(player), [best] = this._game.cities
            .entries()
            .filter((city) => !city.destroyed() &&
            city.player() !== player &&
            !(0, isBarbarian_1.default)(city.player()) &&
            !this._blocked.dropped(unit, city) &&
            (seen === null || seen.includes(city.tile())) &&
            (0, trade_1.atPeace)(player, city.player(), this._game))
            .map((city) => [
            city,
            (0, trade_1.tradeMissionAmount)(unit, city, this._game),
        ])
            .filter(([city, gold]) => gold > 0 && this.approachTo(unit, city) !== null)
            .map(([city, gold]) => [
            city,
            (0, exports.tradeMissionWorth)(gold, unit.tile().distanceFrom(city.tile())),
            unit.tile().distanceFrom(city.tile()),
        ])
            .sort(([, worthA, distanceA], [, worthB, distanceB]) => worthB - worthA || distanceA - distanceB);
        return (_a = best === null || best === void 0 ? void 0 : best[0]) !== null && _a !== void 0 ? _a : null;
    }
}
exports.TradeWithGreatMerchants = TradeWithGreatMerchants;
exports.default = TradeWithGreatMerchants;
//# sourceMappingURL=TradeWithGreatMerchants.js.map