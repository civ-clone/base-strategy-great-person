"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.registerGreatPersonStrategies = void 0;
const EngineersForWonders_1 = require("./Strategies/EngineersForWonders");
const HurryWithGreatEngineers_1 = require("./Strategies/HurryWithGreatEngineers");
const ResearchWithGreatScientists_1 = require("./Strategies/ResearchWithGreatScientists");
const StartGoldenAgesWithGreatPeople_1 = require("./Strategies/StartGoldenAgesWithGreatPeople");
const TradeWithGreatMerchants_1 = require("./Strategies/TradeWithGreatMerchants");
const SettleGreatPeople_1 = require("./Strategies/SettleGreatPeople");
const LeadWithGreatGenerals_1 = require("./Strategies/LeadWithGreatGenerals");
const ActiveUnit_1 = require("@civ-clone/base-player-action-active-unit/ActiveUnit");
const Criterion_1 = require("@civ-clone/core-rule/Criterion");
const Effect_1 = require("@civ-clone/core-rule/Effect");
const Priority_1 = require("@civ-clone/core-rule/Priority");
const Priority_2 = require("@civ-clone/core-strategy/Rules/Priority");
/**
 * Registers the computer players' strategies for great people in `game`: a Great Scientist does its Research at once,
 *  and great people start golden ages, gathering in one city for them. With `hurry`, a Great Engineer hurries a build
 *  first; with `trade`, a Great Merchant goes on a trade mission first; with `engineer`, citizens become Engineers while
 *  their city builds a Wonder; with `settle`, one with nothing better to do for `patience` turns joins a city, builds
 *  its great improvement, or chooses between them; with `generals`, Great Generals go with the largest stack at war, build Citadels near the
 *  border, or join a city with no war. Importing this package registers nothing.
 */
const registerGreatPersonStrategies = (game, { hurry = false, trade = false, engineer, shieldsCountMost, settle, patience, multipliers, losesNothing, generals = false, } = {}) => {
    const leading = generals
        ? new LeadWithGreatGenerals_1.default(game)
        : null, hurrying = hurry
        ? new HurryWithGreatEngineers_1.default(game)
        : null, trading = trade
        ? new TradeWithGreatMerchants_1.default(game)
        : null, used = (unit) => {
        var _a, _b, _c;
        return ((_a = hurrying === null || hurrying === void 0 ? void 0 : hurrying.wants(unit)) !== null && _a !== void 0 ? _a : false) ||
            ((_b = trading === null || trading === void 0 ? void 0 : trading.wants(unit)) !== null && _b !== void 0 ? _b : false) ||
            ((_c = leading === null || leading === void 0 ? void 0 : leading.wants(unit)) !== null && _c !== void 0 ? _c : false);
    }, settling = settle
        ? new SettleGreatPeople_1.default(game, {
            use: settle,
            patience,
            multipliers,
            losesNothing,
            leave: used,
        })
        : null, leave = (unit) => { var _a; return used(unit) || ((_a = settling === null || settling === void 0 ? void 0 : settling.wants(unit)) !== null && _a !== void 0 ? _a : false); };
    game.strategies.register(new ResearchWithGreatScientists_1.default(game), ...(hurrying ? [hurrying] : []), ...(trading ? [trading] : []), ...(settling ? [settling] : []), ...(leading ? [leading] : []), new StartGoldenAgesWithGreatPeople_1.default(game, { leave }));
    // A General offered as an active unit is the Generals' to move, ahead of the computer players' own unit strategies,
    //  which come first otherwise: it waits for the soldiers, then goes with them.
    if (leading !== null) {
        game.rules.register(new Priority_2.default('base-strategy-great-person:strategy/priority/lead-with-great-generals', new Criterion_1.default((action, candidate) => candidate === leading && action instanceof ActiveUnit_1.default), new Effect_1.default(() => new Priority_1.default(0))));
    }
    if (engineer) {
        game.strategies.register(new EngineersForWonders_1.default(game, {
            engineer,
            shieldsCountMost: shieldsCountMost !== null && shieldsCountMost !== void 0 ? shieldsCountMost : (0, HurryWithGreatEngineers_1.buildsWonder)(game),
        }));
    }
};
exports.registerGreatPersonStrategies = registerGreatPersonStrategies;
exports.default = exports.registerGreatPersonStrategies;
//# sourceMappingURL=register.js.map