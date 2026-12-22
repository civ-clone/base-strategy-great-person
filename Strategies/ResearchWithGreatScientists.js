"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ResearchWithGreatScientists = exports.completeResearchFor = void 0;
const AfterTurn_1 = require("@civ-clone/core-strategy-ai-client/PlayerActions/AfterTurn");
const BeforeTurn_1 = require("@civ-clone/core-strategy-ai-client/PlayerActions/BeforeTurn");
const CompleteResearch_1 = require("@civ-clone/base-unit-action-great-person/CompleteResearch");
const Strategy_1 = require("@civ-clone/core-strategy/Strategy");
/** The `CompleteResearch` action `unit` is offered where it stands, or `null`. */
const completeResearchFor = (unit) => {
    var _a;
    return (_a = unit
        .actions(unit.tile())
        .find((action) => action instanceof CompleteResearch_1.default)) !== null && _a !== void 0 ? _a : null;
};
exports.completeResearchFor = completeResearchFor;
/**
 * Before and after each of its turns, a computer player has each unit that is offered the Research order (a Great
 *  Scientist) give it at once while the player researches something: the advance being researched is worth finishing
 *  whatever it is, and a great person standing about does nothing. The units are taken in the order the game lists
 *  them, and no number is drawn.
 */
class ResearchWithGreatScientists extends Strategy_1.default {
    constructor(game) {
        super(game.rules);
        this._game = game;
    }
    handles(action) {
        return action instanceof BeforeTurn_1.default || action instanceof AfterTurn_1.default;
    }
    attempt(action) {
        var _a, _b;
        if (!this.handles(action)) {
            return false;
        }
        const player = action.player();
        let researched = 0;
        // The order is offered while nothing is being researched too, for a person to choose an advance first: a computer
        //  player waits for its own choice, which the game asks for anyway.
        if (((_b = (_a = this._game.playerResearch) === null || _a === void 0 ? void 0 : _a.getByPlayer(player)) === null || _b === void 0 ? void 0 : _b.researching()) === null) {
            return false;
        }
        this._game.units
            .getByPlayer(player)
            .forEach((unit) => {
            // Each in turn, as the first finishes the advance and the next is offered the order for the next advance only
            //  once one is chosen.
            const research = unit.destroyed() ? null : (0, exports.completeResearchFor)(unit);
            if (research === null) {
                return;
            }
            unit.action(research);
            researched++;
        });
        return researched > 0;
    }
}
exports.ResearchWithGreatScientists = ResearchWithGreatScientists;
exports.default = ResearchWithGreatScientists;
//# sourceMappingURL=ResearchWithGreatScientists.js.map