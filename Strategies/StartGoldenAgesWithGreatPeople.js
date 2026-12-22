"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.StartGoldenAgesWithGreatPeople = exports.startGoldenAgeFor = void 0;
const goldenAge_1 = require("@civ-clone/base-unit-action-great-person/goldenAge");
const AfterTurn_1 = require("@civ-clone/core-strategy-ai-client/PlayerActions/AfterTurn");
const BeforeTurn_1 = require("@civ-clone/core-strategy-ai-client/PlayerActions/BeforeTurn");
const walking_1 = require("./walking");
const StartGoldenAge_1 = require("@civ-clone/base-unit-action-great-person/StartGoldenAge");
const Strategy_1 = require("@civ-clone/core-strategy/Strategy");
const ResearchWithGreatScientists_1 = require("./ResearchWithGreatScientists");
/** The `StartGoldenAge` action `unit` is offered where it stands, or `null`. */
const startGoldenAgeFor = (unit) => {
    var _a;
    return (_a = unit
        .actions(unit.tile())
        .find((action) => action instanceof StartGoldenAge_1.default)) !== null && _a !== void 0 ? _a : null;
};
exports.startGoldenAgeFor = startGoldenAgeFor;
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
class StartGoldenAgesWithGreatPeople extends Strategy_1.default {
    constructor(game, { leave = () => false } = {}) {
        super(game.rules);
        this._game = game;
        this._leave = leave;
    }
    handles(action) {
        return action instanceof BeforeTurn_1.default || action instanceof AfterTurn_1.default;
    }
    attempt(action) {
        if (!this.handles(action)) {
            return false;
        }
        const player = action.player();
        let acted = this.start(player);
        if (action instanceof BeforeTurn_1.default) {
            acted = this.gather(player) || acted;
            acted = this.start(player) || acted;
            acted = this.standDown(player) || acted;
        }
        return acted;
    }
    /** `player`'s great people that would take part in a golden age, and aren't better used on their Research. */
    waiting(player) {
        const uses = (0, goldenAge_1.takesPart)();
        return this._game.units
            .getByPlayer(player)
            .filter((unit) => !unit.destroyed() &&
            uses(unit) &&
            (0, ResearchWithGreatScientists_1.completeResearchFor)(unit) === null &&
            !this._leave(unit));
    }
    /** Has each that is offered the order give it, the most worth first. Returns whether any did. */
    start(player) {
        let started = false;
        [...this.waiting(player)]
            .sort((a, b) => (0, goldenAge_1.worthOf)(b) - (0, goldenAge_1.worthOf)(a))
            .forEach((unit) => {
            const start = unit.destroyed() ? null : (0, exports.startGoldenAgeFor)(unit);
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
    meetingPointFor(unit, player, waiting) {
        var _a, _b;
        const standing = (city) => waiting.filter((other) => other.tile() === city.tile())
            .length;
        // Stable, so of those with as many, the first city stays first.
        return ((_b = (_a = this._game.cities
            .getByPlayer(player)
            .filter((city) => !city.destroyed() && (0, walking_1.canReach)(unit, city.tile(), this._game))
            .sort((a, b) => standing(b) - standing(a))[0]) === null || _a === void 0 ? void 0 : _a.tile()) !== null && _b !== void 0 ? _b : null);
    }
    /** Walks each waiting great person towards its meeting point, out of danger. Returns whether any moved. */
    gather(player) {
        const waiting = this.waiting(player);
        let moved = false;
        waiting.forEach((unit) => {
            const meetingPoint = this.meetingPointFor(unit, player, waiting);
            if (meetingPoint === null || unit.tile() === meetingPoint) {
                return;
            }
            moved = (0, walking_1.walkTowards)(unit, meetingPoint, this._game) || moved;
        });
        return moved;
    }
    /** Stands down each waiting great person with moves left, for the turn. Returns whether any did. */
    standDown(player) {
        let stood = false;
        this.waiting(player)
            .filter((unit) => unit.moves().value() > 0)
            .forEach((unit) => {
            stood = (0, walking_1.standDown)(unit, this._game) || stood;
        });
        return stood;
    }
}
exports.StartGoldenAgesWithGreatPeople = StartGoldenAgesWithGreatPeople;
exports.default = StartGoldenAgesWithGreatPeople;
//# sourceMappingURL=StartGoldenAgesWithGreatPeople.js.map