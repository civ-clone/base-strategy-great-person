"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HurryWithGreatEngineers = exports.hurryBuildFor = exports.availableWonders = exports.isWonder = exports.buildsWonder = void 0;
const walking_1 = require("./walking");
const hurry_1 = require("@civ-clone/base-unit-action-great-person/hurry");
const AfterTurn_1 = require("@civ-clone/core-strategy-ai-client/PlayerActions/AfterTurn");
const BeforeTurn_1 = require("@civ-clone/core-strategy-ai-client/PlayerActions/BeforeTurn");
const GreatEngineer_1 = require("@civ-clone/core-great-person/GreatEngineer");
const HurryBuild_1 = require("@civ-clone/base-unit-action-great-person/HurryBuild");
const Strategy_1 = require("@civ-clone/core-strategy/Strategy");
const Wonder_1 = require("@civ-clone/core-wonder/Wonder");
/** Whether what `city` is building is a Wonder, as core-wonder has it. */
const buildsWonder = (game) => (city) => {
    const building = game.cityBuilds.getByCity(city).building();
    return building !== null && (0, exports.isWonder)(building.item());
};
exports.buildsWonder = buildsWonder;
/** Whether `item` is a Wonder, as core-wonder has it. */
const isWonder = (item) => Object.prototype.isPrototypeOf.call(Wonder_1.default, item);
exports.isWonder = isWonder;
/** The Wonders `city` could build, as core-wonder has them, the costliest first. */
const availableWonders = (game) => (city) => game.cityBuilds
    .getByCity(city)
    .available()
    .filter((buildItem) => (0, exports.isWonder)(buildItem.item()))
    .sort((a, b) => b.cost().value() - a.cost().value())
    .map((buildItem) => buildItem.item());
exports.availableWonders = availableWonders;
/** The `HurryBuild` action `unit` is offered where it stands, or `null`. */
const hurryBuildFor = (unit) => {
    var _a;
    return (_a = unit
        .actions(unit.tile())
        .find((action) => action instanceof HurryBuild_1.default)) !== null && _a !== void 0 ? _a : null;
};
exports.hurryBuildFor = hurryBuildFor;
/**
 * Before and after each of its turns, a computer player's Great Engineers hurry what its cities build. Where one of
 *  the cities it can reach builds a Wonder, or could, each goes to one, a city building a Wonder first, then the
 *  nearest, starts the Wonder there if the city isn't building one (`wonders`' first) and hurries it. Otherwise it
 *  hurries a build only where it would add at least `worthwhile` of what it can (all a build takes at most): the
 *  costliest build first, then the one it would add most to, then the nearest. It walks there out of danger
 *  (`walking`), hurries once it stands in the city with a move left, and stands down for the turn on the way, or
 *  where the way is blocked; held up for `BLOCKED_TURNS` turns in a row, it gives that city up. One with no build
 *  worth hurrying that it can reach is kept for a golden age (`wants` says which are taken).
 */
class HurryWithGreatEngineers extends Strategy_1.default {
    constructor(game, { kinds = [GreatEngineer_1.default], buildsWonder: wonder = (0, exports.buildsWonder)(game), wonders = (0, exports.availableWonders)(game), worthwhile = 0.75, } = {}) {
        super(game.rules);
        this._blocked = new walking_1.BlockedTargets();
        this._buildsWonder = wonder;
        this._game = game;
        this._kinds = kinds;
        this._wonders = wonders;
        this._worthwhile = worthwhile;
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
        this.engineers(player).forEach((unit) => {
            const target = this.targetFor(unit);
            if (target === null) {
                return;
            }
            const { city, wonder } = target, there = () => unit.tile() === city.tile();
            if (action instanceof BeforeTurn_1.default) {
                const moved = (0, walking_1.walkTowards)(unit, city.tile(), this._game);
                acted = moved || acted;
                if (this._blocked.note(unit, city, !moved && !there())) {
                    return;
                }
            }
            if (there() && unit.moves().value() > 0 && wonder !== null) {
                this._game.cityBuilds.getByCity(city).build(wonder);
                acted = true;
            }
            const hurry = there() ? (0, exports.hurryBuildFor)(unit) : null;
            if (hurry !== null && hurry.city() === city) {
                unit.action(hurry);
                acted = true;
                return;
            }
            if (action instanceof BeforeTurn_1.default) {
                acted = (0, walking_1.standDown)(unit, this._game) || acted;
            }
        });
        return acted;
    }
    /** Whether `unit` has a build worth hurrying, so this strategy uses it this turn. */
    wants(unit) {
        return (this._kinds.some((Kind) => unit instanceof Kind) &&
            this.targetFor(unit) !== null);
    }
    /** `player`'s great people that hurry builds. */
    engineers(player) {
        return this._game.units
            .getByPlayer(player)
            .filter((unit) => !unit.destroyed() &&
            this._kinds.some((Kind) => unit instanceof Kind));
    }
    /** Whether `unit` would add at least `worthwhile` of all it can to `city`'s build. */
    worthHurrying(unit, city) {
        var _a;
        const amount = (0, hurry_1.hurryAmount)(unit, city, this._game), full = (_a = (0, hurry_1.fullHurry)(unit, city, this._game)) !== null && _a !== void 0 ? _a : amount;
        return amount > 0 && amount >= full * this._worthwhile;
    }
    /**
     * Where `unit` goes, of its player's cities it can reach and hasn't given up: one building a Wonder it can add to,
     *  or that could start one, the one building first, then the nearest; otherwise one with a build worth hurrying, the
     *  most expensive first, then the one it would add most to, then the nearest. `null` where there is none.
     */
    targetFor(unit) {
        const cities = this._game.cities
            .getByPlayer(unit.player())
            .filter((city) => !city.destroyed() &&
            !this._blocked.dropped(unit, city) &&
            (0, walking_1.canReach)(unit, city.tile(), this._game)), distance = (city) => unit.tile().distanceFrom(city.tile()), [forWonder] = cities
            .map((city) => {
            if (this._buildsWonder(city)) {
                return (0, hurry_1.hurryAmount)(unit, city, this._game) > 0
                    ? [{ city, wonder: null }, true]
                    : null;
            }
            const [wonder] = this._wonders(city);
            return wonder === undefined ? null : [{ city, wonder }, false];
        })
            .filter((candidate) => candidate !== null)
            .sort(([a, buildingA], [b, buildingB]) => Number(buildingB) - Number(buildingA) ||
            distance(a.city) - distance(b.city));
        if (forWonder !== undefined) {
            return forWonder[0];
        }
        const [worthwhile] = cities
            .filter((city) => this.worthHurrying(unit, city))
            .map((city) => [
            city,
            this._game.cityBuilds.getByCity(city).cost().value(),
            (0, hurry_1.hurryAmount)(unit, city, this._game),
        ])
            .sort(([a, costA, amountA], [b, costB, amountB]) => costB - costA || amountB - amountA || distance(a) - distance(b));
        return worthwhile === undefined
            ? null
            : { city: worthwhile[0], wonder: null };
    }
}
exports.HurryWithGreatEngineers = HurryWithGreatEngineers;
exports.default = HurryWithGreatEngineers;
//# sourceMappingURL=HurryWithGreatEngineers.js.map