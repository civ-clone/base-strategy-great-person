"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BlockedTargets = exports.BLOCKED_TURNS = exports.standDown = exports.walkTowards = exports.pathFor = exports.canReach = exports.dangerFor = exports.isHostile = void 0;
const treatyLevel_1 = require("@civ-clone/base-diplomacy/lib/treatyLevel");
const Move_1 = require("@civ-clone/base-unit-action-move/Move");
const NoOrders_1 = require("@civ-clone/base-unit-action-no-orders/NoOrders");
const Path_1 = require("@civ-clone/core-world-path/Path");
const isBarbarian_1 = require("@civ-clone/base-civilization-barbarian/isBarbarian");
// Steps at most in one turn, however the rules count a move.
const STEP_LIMIT = 100;
/**
 * Whether `other`'s units might attack `player`'s: the barbarians', and those of any player without at least a
 *  ceasefire with them, as the diplomacy packages have it (`hasTreatyLevel(…, TreatyLevel.Ceasefire)`: at war, or met
 *  with no treaty). Not their own, nor those of a player at peace or under a ceasefire.
 */
const isHostile = (player, other, game) => other !== player &&
    ((0, isBarbarian_1.default)(other) ||
        !(0, treatyLevel_1.hasTreatyLevel)({ interactionRegistry: game.interactions }, player, other, treatyLevel_1.TreatyLevel.Ceasefire));
exports.isHostile = isHostile;
/**
 * The tiles with, or beside, a unit that might attack `player`'s (`isHostile`) that `player` can see: one in sight of
 *  any of their units, where it stands now.
 */
const dangerFor = (player, game) => {
    const seen = new Set(), danger = new Set();
    game.units
        .getByPlayer(player)
        .filter((unit) => !unit.destroyed())
        .forEach((unit) => unit
        .tile()
        .getSurroundingArea(unit.visibility().value())
        .entries()
        .forEach((tile) => seen.add(tile)));
    seen.forEach((tile) => {
        if (game.units
            .getByTile(tile)
            .some((other) => !other.destroyed() && (0, exports.isHostile)(player, other.player(), game))) {
            danger.add(tile);
            tile.getNeighbours().forEach((near) => danger.add(near));
        }
    });
    return danger;
};
exports.dangerFor = dangerFor;
/** Whether `unit` can reach `tile`: on the same land mass, where the game knows both, else where there is a path. */
const canReach = (unit, tile, game) => {
    var _a, _b, _c, _d;
    if (unit.tile() === tile) {
        return true;
    }
    const from = (_b = (_a = game.landMasses) === null || _a === void 0 ? void 0 : _a.getByTile(unit.tile())) !== null && _b !== void 0 ? _b : null, to = (_d = (_c = game.landMasses) === null || _c === void 0 ? void 0 : _c.getByTile(tile)) !== null && _d !== void 0 ? _d : null;
    if (from !== null && to !== null) {
        return from === to;
    }
    return Path_1.default.for(unit, unit.tile(), tile, game.pathFinders) !== undefined;
};
exports.canReach = canReach;
/** `unit`'s path to `tile`, or `undefined` where the path finders find none. */
const pathFor = (unit, tile, game) => Path_1.default.for(unit, unit.tile(), tile, game.pathFinders);
exports.pathFor = pathFor;
/**
 * Walks `unit` along its path towards `tile`, a step at a time while it has moves left and isn't there yet (or, with
 *  `until`, until that holds), never onto a tile in danger (`dangerFor`, worked out again before each step) unless
 *  `safe` says it is (one its own player's soldiers hold, say), nor onto `tile` itself where `until` is given. Where
 *  the way is blocked, or it can find none, it waits where it is. Returns whether it moved.
 */
const walkTowards = (unit, tile, game, until = (walker) => walker.tile() === tile, safe = () => false) => {
    if (until(unit)) {
        return false;
    }
    const path = (0, exports.pathFor)(unit, tile, game);
    let moved = false;
    if (!path) {
        return false;
    }
    for (let steps = 0; steps < STEP_LIMIT &&
        path.length > 0 &&
        !unit.destroyed() &&
        unit.moves().value() > 0 &&
        !until(unit); steps++) {
        const next = path.start();
        // The path's start may be where the unit stands.
        if (next === unit.tile()) {
            path.shift();
            continue;
        }
        const move = next.isNeighbourOf(unit.tile()) &&
            (safe(next) || !(0, exports.dangerFor)(unit.player(), game).has(next))
            ? unit
                .actions(next)
                .find((action) => action.constructor === Move_1.default)
            : undefined;
        // Blocked, or into danger: it waits where it is.
        if (move === undefined) {
            return moved;
        }
        path.shift();
        unit.action(move);
        moved = true;
    }
    return moved;
};
exports.walkTowards = walkTowards;
/** Stands `unit` down for the turn where it is, if it has moves left. Returns whether it did. */
const standDown = (unit, game) => {
    if (unit.destroyed() || unit.moves().value() <= 0) {
        return false;
    }
    unit.action(new NoOrders_1.default(unit.tile(), unit.tile(), unit, game.rules));
    return true;
};
exports.standDown = standDown;
/** How many turns in a row a great person may be held up on its way before it gives up on where it is going. */
exports.BLOCKED_TURNS = 3;
/**
 * Where each great person is going, and how many turns in a row it has been held up on the way: one held up for
 *  `turns` turns gives that target up (`dropped`), so a way blocked for good sends it elsewhere, or to a golden age.
 *  Kept for the game's session only: a game loaded tries each target afresh.
 */
class BlockedTargets {
    constructor(turns = exports.BLOCKED_TURNS) {
        this._dropped = new WeakMap();
        this._held = new WeakMap();
        this._turns = turns;
    }
    /** Whether `unit` has given up on `target`. */
    dropped(unit, target) {
        var _a;
        return ((_a = this._dropped.get(unit)) !== null && _a !== void 0 ? _a : []).includes(target);
    }
    /**
     * Notes a turn of `unit` going to `target`: held up if it didn't move and isn't there. Returns whether it gives
     *  `target` up with this turn.
     */
    note(unit, target, heldUp) {
        var _a, _b;
        const [last, turns] = (_a = this._held.get(unit)) !== null && _a !== void 0 ? _a : [null, 0], count = heldUp ? (last === target ? turns : 0) + 1 : 0;
        if (count < this._turns) {
            this._held.set(unit, [target, count]);
            return false;
        }
        this._held.delete(unit);
        this._dropped.set(unit, [...((_b = this._dropped.get(unit)) !== null && _b !== void 0 ? _b : []), target]);
        return true;
    }
}
exports.BlockedTargets = BlockedTargets;
//# sourceMappingURL=walking.js.map