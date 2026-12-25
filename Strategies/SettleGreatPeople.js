"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SettleGreatPeople = void 0;
const walking_1 = require("./walking");
const AfterTurn_1 = require("@civ-clone/core-strategy-ai-client/PlayerActions/AfterTurn");
const BeforeTurn_1 = require("@civ-clone/core-strategy-ai-client/PlayerActions/BeforeTurn");
const BuildGreatImprovement_1 = require("@civ-clone/base-unit-action-great-person/BuildGreatImprovement");
const GreatArtist_1 = require("@civ-clone/core-great-person/GreatArtist");
const GreatEngineer_1 = require("@civ-clone/core-great-person/GreatEngineer");
const GreatMerchant_1 = require("@civ-clone/core-great-person/GreatMerchant");
const GreatScientist_1 = require("@civ-clone/core-great-person/GreatScientist");
const JoinAsGreatPerson_1 = require("@civ-clone/base-unit-action-great-person/JoinAsGreatPerson");
const Strategy_1 = require("@civ-clone/core-strategy/Strategy");
const ResearchWithGreatScientists_1 = require("./ResearchWithGreatScientists");
const greatImprovements_1 = require("@civ-clone/base-great-improvement/greatImprovements");
/** The order of `Type` `unit` is offered where it stands, or `null`. */
const offered = (unit, Type) => {
    var _a;
    return (_a = unit
        .actions(unit.tile())
        .find((action) => action instanceof Type)) !== null && _a !== void 0 ? _a : null;
};
/**
 * Before and after each of its turns, a computer player settles each great person that has had nothing better to do
 *  for `patience` turns in a row: no Research to do, nothing another strategy wants it for (`leave`), and no golden
 *  age started with it in that time. With `use` `join`, it joins the best of its player's cities it can reach for
 *  good: the one with most buildings multiplying what it adds (`multipliers`), then the largest, then the nearest. With
 *  `improve`, it builds its great improvement on the best free tile (`mayBuildGreatImprovement`) of the player's
 *  cities it can reach: one the largest city works first, then any of its tiles, then the next city's, the nearest
 *  first. With `choose`, it builds on the best free tile one of those cities works that building on takes nothing
 *  away from (`losesNothing`), in the same order, and joins the best city where there is none. It walks there out of
 *  danger (`walking`), gives the order once there with a move left, and stands down for the turn on the way; held up
 *  for `BLOCKED_TURNS` turns in a row, it gives that place up.
 */
class SettleGreatPeople extends Strategy_1.default {
    constructor(game, { use, kinds = [GreatScientist_1.default, GreatEngineer_1.default, GreatMerchant_1.default, GreatArtist_1.default], patience = 10, leave = () => false, multipliers = () => 0, losesNothing = (tile) => game.tileImprovements.getByTile(tile).length === 0, }) {
        super(game.rules);
        this._blocked = new walking_1.BlockedTargets();
        // The turn each great person started waiting, and the last turn it was still waiting. Not saved.
        this._waiting = new WeakMap();
        this._game = game;
        this._kinds = kinds;
        this._leave = leave;
        this._losesNothing = losesNothing;
        this._multipliers = multipliers;
        this._patience = patience;
        this._use = use;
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
        this.settling(player).forEach((unit) => {
            const target = this.targetFor(unit), there = () => target !== null && unit.tile() === target;
            if (target === null) {
                return;
            }
            if (action instanceof BeforeTurn_1.default) {
                const moved = (0, walking_1.walkTowards)(unit, target, this._game);
                acted = moved || acted;
                if (this._blocked.note(unit, target, !moved && !there())) {
                    return;
                }
            }
            const order = there()
                ? this.joins(target)
                    ? offered(unit, JoinAsGreatPerson_1.default)
                    : offered(unit, BuildGreatImprovement_1.default)
                : null;
            if (order !== null) {
                unit.action(order);
                acted = true;
                return;
            }
            if (action instanceof BeforeTurn_1.default) {
                acted = (0, walking_1.standDown)(unit, this._game) || acted;
            }
        });
        return acted;
    }
    /** Whether `unit` is settled this turn, so other strategies leave it be. */
    wants(unit) {
        return this.isSettling(unit) && this.targetFor(unit) !== null;
    }
    /** Whether `unit` has had nothing better to do for `patience` turns in a row. */
    isSettling(unit) {
        if (unit.destroyed() ||
            !this._kinds.some((Kind) => unit instanceof Kind) ||
            (0, ResearchWithGreatScientists_1.completeResearchFor)(unit) !== null ||
            this._leave(unit)) {
            this._waiting.delete(unit);
            return false;
        }
        const now = this._game.turn.value(), waiting = this._waiting.get(unit), 
        // Waiting still: it waited this turn or the last. Otherwise it starts again.
        since = waiting !== undefined && now - waiting.last <= 1 ? waiting.since : now;
        this._waiting.set(unit, { since, last: now });
        return now - since >= this._patience;
    }
    /** `player`'s great people to settle this turn. */
    settling(player) {
        return this._game.units
            .getByPlayer(player)
            .filter((unit) => this.isSettling(unit));
    }
    /** `player`'s cities `unit` can reach, those with most multipliers first, then the largest, then the nearest. */
    citiesFor(unit) {
        const Kind = unit.constructor, size = (city) => { var _a, _b; return (_b = (_a = this._game.cityGrowth.getByCity(city)) === null || _a === void 0 ? void 0 : _a.size()) !== null && _b !== void 0 ? _b : 0; }, distance = (city) => unit.tile().distanceFrom(city.tile());
        return this._game.cities
            .getByPlayer(unit.player())
            .filter((city) => !city.destroyed() &&
            !this._blocked.dropped(unit, city.tile()) &&
            (0, walking_1.canReach)(unit, city.tile(), this._game))
            .sort((a, b) => this._multipliers(b, Kind) - this._multipliers(a, Kind) ||
            size(b) - size(a) ||
            distance(a) - distance(b));
    }
    /** Whether a great person at `target` joins the city there, rather than building on it. */
    joins(target) {
        return (this._use === 'join' ||
            (this._use === 'choose' && this._game.cities.getByTile(target) !== null));
    }
    /**
     * Where `unit` goes: the best city's tile to join, or the best free tile to build on; `null` where there is none.
     *  Choosing, the best free tile one of the cities works that building on takes nothing away from (`losesNothing`),
     *  and the best city's tile where there is none.
     */
    targetFor(unit) {
        var _a, _b, _c, _d, _e;
        const cities = this.citiesFor(unit);
        if (this._use === 'join') {
            return (_b = (_a = cities[0]) === null || _a === void 0 ? void 0 : _a.tile()) !== null && _b !== void 0 ? _b : null;
        }
        const danger = (0, walking_1.dangerFor)(unit.player(), this._game), free = (tile) => !danger.has(tile) &&
            !this._blocked.dropped(unit, tile) &&
            (0, greatImprovements_1.mayBuildGreatImprovement)(unit.player(), tile, this._game) &&
            (0, walking_1.canReach)(unit, tile, this._game), nearest = (tiles) => {
            var _a;
            return (_a = tiles
                .filter(free)
                .sort((a, b) => unit.tile().distanceFrom(a) - unit.tile().distanceFrom(b))[0]) !== null && _a !== void 0 ? _a : null;
        };
        if (this._use === 'choose') {
            for (const city of cities) {
                const tile = nearest(this._game.workedTiles
                    .getByCity(city)
                    .map((worked) => worked.tile())
                    .filter((tile) => this._losesNothing(tile)));
                if (tile !== null) {
                    return tile;
                }
            }
            return (_d = (_c = cities[0]) === null || _c === void 0 ? void 0 : _c.tile()) !== null && _d !== void 0 ? _d : null;
        }
        for (const city of cities) {
            const tile = (_e = nearest(this._game.workedTiles
                .getByCity(city)
                .map((worked) => worked.tile()))) !== null && _e !== void 0 ? _e : nearest(city.tiles().entries());
            if (tile !== null) {
                return tile;
            }
        }
        return null;
    }
}
exports.SettleGreatPeople = SettleGreatPeople;
exports.default = SettleGreatPeople;
//# sourceMappingURL=SettleGreatPeople.js.map