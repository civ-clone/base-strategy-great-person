import { WalkingGame } from './walking';
import City from '@civ-clone/core-city/City';
import { CityGrowthRegistry } from '@civ-clone/core-city-growth/CityGrowthRegistry';
import { CityRegistry } from '@civ-clone/core-city/CityRegistry';
import Game from '@civ-clone/core-game/Game';
import GreatPerson from '@civ-clone/core-great-person/GreatPerson';
import Player from '@civ-clone/core-player/Player';
import PlayerAction from '@civ-clone/core-player/PlayerAction';
import { PlayerRegistry } from '@civ-clone/core-player/PlayerRegistry';
import Strategy from '@civ-clone/core-strategy/Strategy';
import Tile from '@civ-clone/core-world/Tile';
import { TileImprovementRegistry } from '@civ-clone/core-tile-improvement/TileImprovementRegistry';
import TileImprovement from '@civ-clone/core-tile-improvement/TileImprovement';
import { Turn } from '@civ-clone/core-turn-based-game/Turn';
import Unit from '@civ-clone/core-unit/Unit';
import { WorkedTileRegistry } from '@civ-clone/core-city/WorkedTileRegistry';
/** What leading with Great Generals reads of a game. */
export type LeadWithGreatGeneralsGame = WalkingGame & {
  cities: CityRegistry;
  cityGrowth: CityGrowthRegistry;
  players: PlayerRegistry;
  tileImprovements: TileImprovementRegistry;
  turn: Turn;
  workedTiles: WorkedTileRegistry;
  /** A game's extensions, where it has them: whose each Citadel is (base-great-improvement's `ownerOf`). */
  extension?: Game['extension'];
};
/** Options for `LeadWithGreatGenerals`. */
export interface LeadWithGreatGeneralsOptions {
  /** The General's kind: core-great-person's without. */
  Kind?: typeof GreatPerson;
  /** The improvement a General builds near the border: base-great-improvement's Citadel without. */
  Improvement?: typeof TileImprovement;
  /** How many moves from a city of a rival at war a tile is near the border: 3 without. */
  border?: number;
  /** How many moves apart a player's Citadels are at least: 3 without. */
  apart?: number;
  /** How many turns in a row with no war a General waits before it joins a city: 5 without. Not saved. */
  patience?: number;
}
/** What each General is to do this turn. */
type Role =
  | {
      kind: 'lead';
      tile: Tile;
    }
  | {
      kind: 'build';
      tile: Tile;
    }
  | {
      kind: 'join';
    }
  | {
      kind: 'wait';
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
export declare class LeadWithGreatGenerals extends Strategy {
  private _apart;
  private _blocked;
  private _border;
  private _game;
  private _Improvement;
  private _Kind;
  private _patience;
  private _peace;
  constructor(
    game: LeadWithGreatGeneralsGame,
    {
      Kind,
      Improvement,
      border,
      apart,
      patience,
    }?: LeadWithGreatGeneralsOptions
  );
  handles(action: PlayerAction): boolean;
  attempt(action: PlayerAction): boolean;
  /** Whether `unit` is one of this strategy's Generals, so other strategies leave it be. */
  wants(unit: Unit): boolean;
  /**
   * What each of `player`'s Generals is to do: at war, the first leads a stack, the others build a Citadel where there
   *  is a tile for one or else lead a stack of their own, and one with no stack builds or joins; with no war, each
   *  joins a city once the peace has lasted `patience` turns, and waits until then.
   */
  rolesOf(player: Player): Map<Unit, Role>;
  /**
   * The tile of the stack of `general`'s player's soldiers it should lead: of those it can reach, on land and not
   *  `taken` or held by another of their Generals, the nearest a city of `rivals` (in bands of 3 moves), then one that
   *  stays put (fortified, sentried or in a city), then the largest, then the nearest it.
   */
  stackFor(general: Unit, rivals?: Player[], taken?: Set<Tile>): Tile | null;
  /**
   * The tile `general` builds a Citadel on: one of its player's cities' tiles within `border` moves of a city of a
   *  rival at war, that it may build on and can reach, out of danger, `apart` moves from the player's own Citadels:
   *  the nearest that rival city first, then the nearest `general`. `null` where there is none.
   */
  citadelTile(general: Unit, rivals: Player[]): Tile | null;
  /** The largest of `general`'s player's cities it can reach: then the nearest. */
  cityFor(general: Unit): City | null;
  /**
   * `general`, offered as an active unit: a leader waits the first time, so it is offered again after the player's
   *  other units, then goes to its stack; any other is stood down where it is. Always handled, so the turn goes on.
   */
  private offered;
  /**
   * Whether `improvement` is `player`'s own Citadel: as base-great-improvement records it, or in a game with no
   *  extensions, on one of their cities' tiles.
   */
  private ownsCitadel;
  /** `player`'s Generals. */
  private generalsOf;
  /** The players `player` is at war with, but the barbarians. */
  private rivalsAtWar;
  /** Whether `player` has been at war with no one for `patience` turns in a row, noting this turn. */
  private peaceful;
  /** A tile `general`'s player's soldiers hold: safe for it to step onto. */
  private held;
  /** Walks `general` to `target`, noting whether it was held up. Returns whether it moved. */
  private walk;
  /** `general` goes to its stack, and stays with it for the turn. */
  private lead;
  /** `general` goes to `tile` and builds its Citadel there. */
  private build;
  /** `general` goes to the largest city it can reach, and joins it. */
  private join;
}
export default LeadWithGreatGenerals;
