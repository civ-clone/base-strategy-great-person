# base-strategy-great-person

How civ-clone's computer players use their great people, as strategies for `core-strategy-ai-client`.

- `ResearchWithGreatScientists`: before and after each of its turns, a computer player has each unit offered the
  Research order (`base-unit-action-great-person`'s `CompleteResearch`, a Great Scientist's while the player researches
  something) give it at once.
- `StartGoldenAgesWithGreatPeople`: before and after each of its turns, a computer player starts a golden age wherever
  its great people are offered the order (`StartGoldenAge`), those worth most first, so an Artist alone goes before an
  Artist and another. A Great Scientist offered its Research is left to it, and the General takes no part. Before its
  turn, the rest gather in a city: of those each can reach (on its land mass, or where a path finder finds a way), the
  one where most of them stand already, else the first. They walk there along their path, never onto a tile with or
  beside a unit that might attack them that the player can see, and stand down for the turn once there, or where the
  way is blocked or they can't find one. Any great person another strategy has a use for this turn (`leave`) is left
  to it.
- `HurryWithGreatEngineers`: before and after each of its turns, a Great Engineer hurries a Wonder where it can: it
  goes to a city of its player's it can reach that builds one, or else the nearest that could, starts the Wonder there
  if need be (core-wonder's `Wonder`, or `buildsWonder` and `wonders`) and hurries it (`HurryBuild`). With no Wonder to
  build, it hurries only a build that takes at least three quarters of what it can add (`worthwhile`), the costliest
  first. One with no build worth hurrying is kept for a golden age.
- `TradeWithGreatMerchants`: before and after each of its turns, a Great Merchant goes beside the rival city worth
  most to it, its gold against how far it is (`tradeMissionWorth`), that it can reach and trade with (seen by its
  player, of a player at peace with it, not a barbarian's, with gold to bring), and goes on its trade mission
  (`TradeMission`). Where each goes is worked out once a turn, and again only where that city is taken or the peace
  broken, which sends it elsewhere, or leaves it to the golden ages.
- `EngineersForWonders`: before each of its turns, in a city where shields count most (while it builds a Wonder), a
  computer player makes Engineers (the plugin's specialist) of the citizens on the tiles giving fewest shields, one at
  a time up to half the city's size, keeping each only where the city makes more shields, still grows (food to spare)
  and isn't in disorder. Elsewhere, and in a city in disorder or no longer growing,
  Engineers become the set's first kind of specialist, an Entertainer, which the computer player's own routines put
  back to work or keep to calm the city.

- `SettleGreatPeople`: before and after each of its turns, a great person (not a General) that has had nothing better
  to do for `patience` turns in a row (10 by default: no Research, no build to hurry, no trade mission, and no golden
  age started with it) is settled. The count isn't saved, so after a load it starts again. With `use` `join`, it joins
  the best city for its kind it can reach for good (`JoinAsGreatPerson`): the one with most buildings multiplying what
  it adds (`multipliers`, the set's own), then the largest, then the nearest. With `improve`, it builds its great
  improvement (`BuildGreatImprovement`) on the best free tile: one the best such city works, the nearest first, else
  any of that city's tiles, then the next city's. With `choose`, it builds on the best free tile one of those cities
  works where building takes nothing away (`losesNothing`, by default a tile with no improvement at all), and joins
  the best city where there is none. The golden ages leave the great people it settles.

- `LeadWithGreatGenerals`: a computer player's Great Generals go where they help most. At war with a rival (met, no
  peace or ceasefire, not the barbarians), each General leads a stack of its soldiers it can reach, one General to a
  stack (`rolesOf`, `stackFor`): the stacks nearest a city of a rival at war first, in bands of 3 moves, so a front line
  before a home garrison, then a stack that stays put (fortified, sentried or in a city), then the largest, then the
  nearest. It goes after the soldiers have moved, so it isn't left behind: offered as an active unit (a `Priority` rule
  puts this strategy first for those), it waits once, so it is offered again last, then walks to its stack and stands
  down; in `AfterTurn` if it wasn't offered. Each General but the first builds a Citadel on a tile of its player's
  territory near the border (`border`, 3 moves from a city of a rival at war, and `apart`, 3 moves from its player's
  own Citadels), the nearest that city first, where there is one. A General with no stack to reach builds a Citadel,
  or else joins a city. With no war for `patience` turns in a row (5), a General joins the largest of its player's
  cities it can reach, so the units built there start as veterans. It never walks alone into danger, only onto a tile
  its player's soldiers hold. The other strategies leave Generals to it.

Each of the Engineers and Merchants held up on its way for three turns in a row (`BLOCKED_TURNS`) gives that city up,
and goes elsewhere, or to a golden age.

Walking (`Strategies/walking`): a great person walks along its path a step at a time, never onto a tile with or beside
a unit it can see of a barbarian or of a player without a ceasefire or peace with its player (base-diplomacy's
`hasTreatyLevel`), so units of players at peace don't hold it up, unless the strategy says a tile is safe (a General's,
where its soldiers stand).

`registerGreatPersonStrategies(game, { hurry, trade, engineer, shieldsCountMost, settle, patience, multipliers,
losesNothing, generals })` registers them in the game's strategies: the Engineers' and Merchants' with `hurry` and
`trade`, the Engineer specialists' given the `engineer` kind (while `shieldsCountMost(city)` says, by default while the
city builds a Wonder), settling great people with `settle` (`join`, `improve` or `choose`, after `patience` turns, with
`multipliers` for joining and `losesNothing` for choosing), and the Generals' with `generals`. Importing this package
registers nothing.

By default `losesNothing` only passes a tile with no improvements at all, roads included, so by mid-game `choose` mostly
joins. A rule set whose great improvements keep roads should pass its own, as the Great People add-on does.
