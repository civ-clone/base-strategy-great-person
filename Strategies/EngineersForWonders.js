"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.EngineersForWonders = void 0;
const BeforeTurn_1 = require("@civ-clone/core-strategy-ai-client/PlayerActions/BeforeTurn");
const CivilDisorder_1 = require("@civ-clone/core-city-happiness/Rules/CivilDisorder");
const Food_1 = require("@civ-clone/base-terrain-yield-food/Food");
const Production_1 = require("@civ-clone/base-terrain-yield-production/Production");
const Strategy_1 = require("@civ-clone/core-strategy/Strategy");
const assignWorkers_1 = require("@civ-clone/base-city-lifecycle/lib/assignWorkers");
const assignWorkers_2 = require("@civ-clone/base-city-lifecycle/lib/assignWorkers");
const reduceYields_1 = require("@civ-clone/core-yield/lib/reduceYields");
/**
 * Before each of its turns, a computer player turns citizens into Engineers in the cities where shields count most
 *  (`shieldsCountMost`: while one builds a Wonder), and back where they don't.
 *
 * In such a city, not in disorder, it takes the citizen off the worked tile (not the centre) giving fewest shields,
 *  then least food, and makes them an Engineer, one at a time, up to `share` of the city's size. It keeps each only
 *  where the city makes more shields for it, still grows (has food to spare), and isn't in disorder (the set's `CivilDisorder` rules); otherwise it puts that one back and stops, so
 *  a city doesn't trade its growth for shields. Elsewhere, and in a city with Engineers in disorder or no longer
 *  growing, each Engineer becomes the set's first kind of specialist (an Entertainer), which the computer player's own
 *  routines put back on a tile, or keep to calm the city. Entertainers stay the default, and are never made Engineers.
 */
class EngineersForWonders extends Strategy_1.default {
    constructor(game, { share = 0.5, food = Food_1.default, production = Production_1.default, ...options }) {
        super(game.rules);
        this._game = game;
        this._options = { share, food, production, ...options };
    }
    handles(action) {
        return action instanceof BeforeTurn_1.default;
    }
    attempt(action) {
        if (!this.handles(action)) {
            return false;
        }
        let acted = false;
        this._game.cities
            .getByPlayer(action.player())
            .filter((city) => !city.destroyed())
            .forEach((city) => {
            acted = this.review(city) || acted;
        });
        return acted;
    }
    /** Turns `city`'s citizens into Engineers, or back. Returns whether any changed. */
    review(city) {
        const countMost = this._options.shieldsCountMost(city);
        // Nothing to do, and nothing worked out: a city's yields aren't cheap.
        if (!countMost && this.engineers(city).length === 0) {
            return false;
        }
        const yields = city.yields();
        if (!countMost ||
            this.inDisorder(city, yields) ||
            (0, reduceYields_1.reduceYield)(yields, this._options.food) <= 0) {
            return this.release(city) > 0;
        }
        let changed = false;
        while (this.engineers(city).length < this.limit(city)) {
            if (!this.makeEngineer(city)) {
                break;
            }
            changed = true;
        }
        return changed;
    }
    /** How many of `city`'s citizens may be Engineers. */
    limit(city) {
        if (!(0, assignWorkers_1.availableSpecialists)(city, this._game.availableSpecialists, this._game.rules).includes(this._options.engineer)) {
            return 0;
        }
        return Math.floor(this._game.cityGrowth.getByCity(city).size() * this._options.share);
    }
    /** `city`'s Engineers. */
    engineers(city) {
        return this._game.specialists
            .getByCity(city)
            .filter((specialist) => specialist instanceof this._options.engineer);
    }
    /** Whether the set's rules find `city` in civil disorder, with `yields`. */
    inDisorder(city, yields) {
        return this._game.rules
            .process(CivilDisorder_1.default, city, yields)
            .some((result) => result);
    }
    /** Turns each of `city`'s Engineers into the set's first kind of specialist. Returns how many changed. */
    release(city) {
        const [DefaultType] = this._game.availableSpecialists.entries(), engineers = this.engineers(city);
        if (!DefaultType || DefaultType === this._options.engineer) {
            return 0;
        }
        engineers.forEach((engineer) => {
            this._game.specialists.unregister(engineer);
            this._game.specialists.register(new DefaultType(city));
        });
        return engineers.length;
    }
    /** The tiles `city` works, but its centre, giving fewest shields first, then least food. */
    leastShields(city) {
        const rules = city.tileYieldRules(), { food, production } = this._options;
        return this._game.workedTiles
            .getByCity(city)
            .map((workedTile) => workedTile.tile())
            .filter((tile) => tile !== city.tile())
            .map((tile) => {
            const tileYields = city.tileYields(tile, rules);
            return [
                tile,
                (0, reduceYields_1.reduceYield)(tileYields, production),
                (0, reduceYields_1.reduceYield)(tileYields, food),
            ];
        })
            .sort(([, shieldsA, foodA], [, shieldsB, foodB]) => shieldsA - shieldsB || foodA - foodB)
            .map(([tile]) => tile);
    }
    /**
     * Takes the citizen off `city`'s tile giving fewest shields and makes them an Engineer, keeping them only where the
     *  city makes more shields, still has food to spare and isn't in disorder. Returns whether it kept one.
     */
    makeEngineer(city) {
        const [tile] = this.leastShields(city), { engineer, food, production } = this._options;
        if (!tile) {
            return false;
        }
        const before = (0, reduceYields_1.reduceYield)(city.yields(), production), toggle = () => (0, assignWorkers_2.changeWorkedTile)(city, tile, this._game.playerWorlds, this._game.cityGrowth, this._game.workedTiles, this._game.specialists, this._game.availableSpecialists, this._game.rules);
        if (toggle() !== 'removed') {
            return false;
        }
        // The citizen taken off is the set's first kind: it becomes an Engineer.
        const [DefaultType] = this._game.availableSpecialists.entries(), made = this._game.specialists
            .getByCity(city)
            .filter((specialist) => Boolean(DefaultType) && specialist instanceof DefaultType)
            .pop();
        if (!made) {
            toggle();
            return false;
        }
        const replacement = new engineer(city);
        this._game.specialists.unregister(made);
        this._game.specialists.register(replacement);
        const yields = city.yields();
        if ((0, reduceYields_1.reduceYield)(yields, production) > before &&
            (0, reduceYields_1.reduceYield)(yields, food) > 0 &&
            !this.inDisorder(city, yields)) {
            return true;
        }
        // Back to the tile: with the Engineer gone, the city has a citizen free to work it.
        this._game.specialists.unregister(replacement);
        toggle();
        return false;
    }
}
exports.EngineersForWonders = EngineersForWonders;
exports.default = EngineersForWonders;
//# sourceMappingURL=EngineersForWonders.js.map