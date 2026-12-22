"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LeadWithGreatGenerals = void 0;
const walking_1 = require("./walking");
const greatImprovements_1 = require("@civ-clone/base-great-improvement/greatImprovements");
const ActiveUnit_1 = require("@civ-clone/base-player-action-active-unit/ActiveUnit");
const AfterTurn_1 = require("@civ-clone/core-strategy-ai-client/PlayerActions/AfterTurn");
const BeforeTurn_1 = require("@civ-clone/core-strategy-ai-client/PlayerActions/BeforeTurn");
const BuildGreatImprovement_1 = require("@civ-clone/base-unit-action-great-person/BuildGreatImprovement");
const Improvements_1 = require("@civ-clone/base-great-improvement/Improvements");
const GreatGeneral_1 = require("@civ-clone/core-great-person/GreatGeneral");
const GreatPerson_1 = require("@civ-clone/core-great-person/GreatPerson");
const JoinAsGreatPerson_1 = require("@civ-clone/base-unit-action-great-person/JoinAsGreatPerson");
const NonCombatant_1 = require("@civ-clone/base-unit-trait-non-combatant/NonCombatant");
const Strategy_1 = require("@civ-clone/core-strategy/Strategy");
const isBarbarian_1 = require("@civ-clone/base-civilization-barbarian/isBarbarian");
/** The moves it takes to get from `from` to `to`. */
const stepsBetween = (from, to) => from.map().topology().steps(from.x(), from.y(), to.x(), to.y());
/** Whether `unit` fights: no great person, no `NonCombatant`, and an attack of its own. */
const fights = (unit) => !unit.destroyed() &&
    !(unit instanceof GreatPerson_1.default) &&
    !unit.hasTrait(NonCombatant_1.default) &&
    unit.attack().value() > 0;
/** The order of `Type` `unit` is offered where it stands, or `null`. */
const offered = (unit, Type) => {
    var _a;
    return (_a = unit
        .actions(unit.tile())
        .find((action) => action instanceof Type)) !== null && _a !== void 0 ? _a : null;
};
/**
 * A computer player's Great Generals go where they help most.
 *
 * - **At war** with a rival (a player met with no peace or ceasefire, not the barbarians: base-great-improvement's
 *  `atWarWith`), each General leads a stack of its player's soldiers (`stackFor`), one General to a stack: the stacks
 *  nearest a city of a rival at war first (in bands of 3 moves), so a front line before a home garrison, then stacks
 *  that stay put (fortified, sentried or in a city), then the largest, then the nearest. It goes to its stack after
 *  the soldiers have moved: offered as an active unit, it waits once, so it is offered again last, then walks to its
 *  stack and stands down (and in `AfterTurn` if it wasn't offered). Each General but the first builds a Citadel
 *  (`Improvement`) on a tile of its player's territory near the border (`border` moves from a city of a rival at war,
 *  `apart` moves from its player's own Citadels), the nearest that city first, where there is one; a General with no
 *  stack it can reach builds one too, or joins a city.
 * - **With no war** for `patience` turns in a row, a General joins the largest of its player's cities it can reach for
 *  good (`JoinAsGreatPerson`), so the units built there start as veterans; until then it stands down.
 *
 * It walks out of danger (`walking`), but onto a tile its player's soldiers hold, never alone into danger. Held up
 *  for `BLOCKED_TURNS` turns in a row, it gives that place up.
 */
class LeadWithGreatGenerals extends Strategy_1.default {
    constructor(game, { Kind = GreatGeneral_1.default, Improvement = Improvements_1.Citadel, border = 3, apart = 3, patience = 5, } = {}) {
        super(game.rules);
        this._blocked = new walking_1.BlockedTargets();
        // The turn each player's peace started, and the last turn it was still at peace. Not saved.
        this._peace = new WeakMap();
        this._apart = apart;
        this._border = border;
        this._game = game;
        this._Improvement = Improvement;
        this._Kind = Kind;
        this._patience = patience;
    }
    handles(action) {
        return (action instanceof BeforeTurn_1.default ||
            action instanceof AfterTurn_1.default ||
            (action instanceof ActiveUnit_1.default && this.wants(action.value())));
    }
    attempt(action) {
        if (!this.handles(action)) {
            return false;
        }
        const player = action.player();
        if (action instanceof ActiveUnit_1.default) {
            return this.offered(action.value());
        }
        const roles = this.rolesOf(player);
        let acted = false;
        roles.forEach((role, general) => {
            if (role.kind === 'lead') {
                // Not before the soldiers have moved: as an active unit, or in `AfterTurn`.
                acted =
                    (action instanceof AfterTurn_1.default && this.lead(general, role.tile)) ||
                        acted;
                return;
            }
            if (!(action instanceof BeforeTurn_1.default)) {
                return;
            }
            acted =
                (role.kind === 'build'
                    ? this.build(general, role.tile)
                    : role.kind === 'join'
                        ? this.join(general)
                        : (0, walking_1.standDown)(general, this._game)) || acted;
        });
        return acted;
    }
    /** Whether `unit` is one of this strategy's Generals, so other strategies leave it be. */
    wants(unit) {
        return !unit.destroyed() && unit instanceof this._Kind;
    }
    /**
     * What each of `player`'s Generals is to do: at war, the first leads a stack, the others build a Citadel where there
     *  is a tile for one or else lead a stack of their own, and one with no stack builds or joins; with no war, each
     *  joins a city once the peace has lasted `patience` turns, and waits until then.
     */
    rolesOf(player) {
        const roles = new Map(), generals = this.generalsOf(player), rivals = this.rivalsAtWar(player), joining = rivals.length === 0 && this.peaceful(player), taken = new Set();
        generals.forEach((general, index) => {
            if (rivals.length === 0) {
                roles.set(general, { kind: joining ? 'join' : 'wait' });
                return;
            }
            const citadel = () => this.citadelTile(general, rivals), early = index > 0 ? citadel() : null;
            if (early !== null) {
                roles.set(general, { kind: 'build', tile: early });
                return;
            }
            const stack = this.stackFor(general, rivals, taken);
            if (stack !== null) {
                taken.add(stack);
                roles.set(general, { kind: 'lead', tile: stack });
                return;
            }
            const late = index > 0 ? null : citadel();
            roles.set(general, late !== null ? { kind: 'build', tile: late } : { kind: 'join' });
        });
        return roles;
    }
    /**
     * The tile of the stack of `general`'s player's soldiers it should lead: of those it can reach, on land and not
     *  `taken` or held by another of their Generals, the nearest a city of `rivals` (in bands of 3 moves), then one that
     *  stays put (fortified, sentried or in a city), then the largest, then the nearest it.
     */
    stackFor(general, rivals = this.rivalsAtWar(general.player()), taken = new Set()) {
        var _a, _b;
        const player = general.player(), stacks = new Map(), enemyCities = rivals.flatMap((rival) => this._game.cities.getByPlayer(rival)), front = (tile) => enemyCities.length === 0
            ? 0
            : Math.floor(Math.min(...enemyCities.map((city) => stepsBetween(tile, city.tile()))) / 3), settled = (tile, units) => {
            var _a;
            return ((_a = this._game.cities.getByTile(tile)) === null || _a === void 0 ? void 0 : _a.player()) === player ||
                // Fortified or sentried: busy, and not active (base-unit-action-fortify's, base-unit-action-sleep's).
                units.some((unit) => unit.busy() !== null || !unit.active())
                ? 0
                : 1;
        }, led = new Set(this.generalsOf(player)
            .filter((other) => other !== general)
            .map((other) => other.tile()));
        this._game.units
            .getByPlayer(player)
            .filter(fights)
            .forEach((unit) => {
            var _a;
            stacks.set(unit.tile(), [...((_a = stacks.get(unit.tile())) !== null && _a !== void 0 ? _a : []), unit]);
        });
        return ((_b = (_a = [...stacks.entries()]
            .filter(([tile]) => tile.isLand() &&
            !taken.has(tile) &&
            !led.has(tile) &&
            !this._blocked.dropped(general, tile) &&
            (0, walking_1.canReach)(general, tile, this._game))
            .map(([tile, units]) => [
            tile,
            [
                front(tile),
                settled(tile, units),
                -units.length,
                stepsBetween(general.tile(), tile),
            ],
        ])
            .sort(([, a], [, b]) => { var _a; return (_a = a.map((value, index) => value - b[index]).find((d) => d !== 0)) !== null && _a !== void 0 ? _a : 0; })[0]) === null || _a === void 0 ? void 0 : _a[0]) !== null && _b !== void 0 ? _b : null);
    }
    /**
     * The tile `general` builds a Citadel on: one of its player's cities' tiles within `border` moves of a city of a
     *  rival at war, that it may build on and can reach, out of danger, `apart` moves from the player's own Citadels:
     *  the nearest that rival city first, then the nearest `general`. `null` where there is none.
     */
    citadelTile(general, rivals) {
        var _a;
        const player = general.player(), enemyCities = rivals.flatMap((rival) => this._game.cities.getByPlayer(rival)), citadels = this._game.tileImprovements
            .entries()
            .filter((improvement) => improvement instanceof this._Improvement &&
            this.ownsCitadel(player, improvement))
            .map((improvement) => improvement.tile()), danger = (0, walking_1.dangerFor)(player, this._game), nearestEnemy = (tile) => Math.min(...enemyCities.map((city) => stepsBetween(tile, city.tile())));
        if (enemyCities.length === 0) {
            return null;
        }
        const candidates = new Set();
        this._game.cities.getByPlayer(player).forEach((city) => city
            .tiles()
            .entries()
            .forEach((tile) => candidates.add(tile)));
        return ((_a = [...candidates]
            .filter((tile) => nearestEnemy(tile) <= this._border &&
            !danger.has(tile) &&
            !this._blocked.dropped(general, tile) &&
            citadels.every((other) => stepsBetween(tile, other) >= this._apart) &&
            (0, greatImprovements_1.mayBuildGreatImprovement)(player, tile, this._game) &&
            (0, walking_1.canReach)(general, tile, this._game))
            .sort((a, b) => nearestEnemy(a) - nearestEnemy(b) ||
            stepsBetween(general.tile(), a) - stepsBetween(general.tile(), b))[0]) !== null && _a !== void 0 ? _a : null);
    }
    /** The largest of `general`'s player's cities it can reach: then the nearest. */
    cityFor(general) {
        var _a;
        const size = (city) => { var _a, _b; return (_b = (_a = this._game.cityGrowth.getByCity(city)) === null || _a === void 0 ? void 0 : _a.size()) !== null && _b !== void 0 ? _b : 0; };
        return ((_a = this._game.cities
            .getByPlayer(general.player())
            .filter((city) => !city.destroyed() &&
            !this._blocked.dropped(general, city.tile()) &&
            (0, walking_1.canReach)(general, city.tile(), this._game))
            .sort((a, b) => size(b) - size(a) ||
            stepsBetween(general.tile(), a.tile()) -
                stepsBetween(general.tile(), b.tile()))[0]) !== null && _a !== void 0 ? _a : null);
    }
    /**
     * `general`, offered as an active unit: a leader waits the first time, so it is offered again after the player's
     *  other units, then goes to its stack; any other is stood down where it is. Always handled, so the turn goes on.
     */
    offered(general) {
        const role = this.rolesOf(general.player()).get(general);
        if ((role === null || role === void 0 ? void 0 : role.kind) === 'lead' && !general.waiting()) {
            general.setWaiting(true);
            return true;
        }
        if ((role === null || role === void 0 ? void 0 : role.kind) === 'lead') {
            this.lead(general, role.tile);
        }
        (0, walking_1.standDown)(general, this._game);
        return true;
    }
    /**
     * Whether `improvement` is `player`'s own Citadel: as base-great-improvement records it, or in a game with no
     *  extensions, on one of their cities' tiles.
     */
    ownsCitadel(player, improvement) {
        if (this._game.extension !== undefined) {
            return ((0, greatImprovements_1.ownerOf)(improvement, this._game) === player);
        }
        return this._game.cities
            .getByPlayer(player)
            .some((city) => city.tiles().entries().includes(improvement.tile()));
    }
    /** `player`'s Generals. */
    generalsOf(player) {
        return this._game.units
            .getByPlayer(player)
            .filter((unit) => !unit.destroyed() && unit instanceof this._Kind);
    }
    /** The players `player` is at war with, but the barbarians. */
    rivalsAtWar(player) {
        return this._game.players
            .entries()
            .filter((other) => !(0, isBarbarian_1.default)(other) && (0, greatImprovements_1.atWarWith)(player, other, this._game));
    }
    /** Whether `player` has been at war with no one for `patience` turns in a row, noting this turn. */
    peaceful(player) {
        const now = this._game.turn.value(), peace = this._peace.get(player), since = peace !== undefined && now - peace.last <= 1 ? peace.since : now;
        this._peace.set(player, { since, last: now });
        return now - since >= this._patience;
    }
    /** A tile `general`'s player's soldiers hold: safe for it to step onto. */
    held(general) {
        return (tile) => this._game.units
            .getByTile(tile)
            .some((unit) => unit.player() === general.player() && fights(unit));
    }
    /** Walks `general` to `target`, noting whether it was held up. Returns whether it moved. */
    walk(general, target) {
        const moved = (0, walking_1.walkTowards)(general, target, this._game, undefined, this.held(general));
        this._blocked.note(general, target, !moved && general.tile() !== target);
        return moved;
    }
    /** `general` goes to its stack, and stays with it for the turn. */
    lead(general, stack) {
        if (general.moves().value() <= 0) {
            return false;
        }
        const moved = this.walk(general, stack);
        return (0, walking_1.standDown)(general, this._game) || moved;
    }
    /** `general` goes to `tile` and builds its Citadel there. */
    build(general, tile) {
        const moved = this.walk(general, tile), order = general.tile() === tile
            ? offered(general, BuildGreatImprovement_1.default)
            : null;
        if (order !== null) {
            general.action(order);
            return true;
        }
        return (0, walking_1.standDown)(general, this._game) || moved;
    }
    /** `general` goes to the largest city it can reach, and joins it. */
    join(general) {
        const city = this.cityFor(general);
        if (city === null) {
            return (0, walking_1.standDown)(general, this._game);
        }
        const moved = this.walk(general, city.tile()), order = general.tile() === city.tile()
            ? offered(general, JoinAsGreatPerson_1.default)
            : null;
        if (order !== null) {
            general.action(order);
            return true;
        }
        return (0, walking_1.standDown)(general, this._game) || moved;
    }
}
exports.LeadWithGreatGenerals = LeadWithGreatGenerals;
exports.default = LeadWithGreatGenerals;
//# sourceMappingURL=LeadWithGreatGenerals.js.map