# Crank Before Rain - spec

Game 38, Adventure, DIY theme. Defold 1.14.0, HTML5
`wasm-web`, 1136x640 stretch. GD SDK vendored in
`gamedistribution/`, game_id PLACEHOLDER (portal session
expired since Nov 27).

## Mechanic

Town map of 7-9 houses. Node 1 is Your Workshop (start),
node n is the Pool House (goal). You carry one borrowed tool
(items 1-9: wrench, lamp, rope, hammer, saw, bucket, crank,
pliers, key). Tap a neighbouring house to walk there (1
minute). Neighbours trade only for the exact tool they want:
TRADE swaps your tool for theirs (1 minute), once each.
Decoy neighbours want a chain tool and give junk, which cuts
the trade chain. Low streets (blue) can only be crossed
while the new minute count is at most their flood minute.
Dark underpasses (purple) need the lamp. WAIT costs a minute
and only makes the storm worse. Win: reach the Pool House
holding the crank (item 7) with minutes at most budget.
Lose: minutes over budget, or no route to a win remains
inside the budget (solver stuck detection). Score =
(budget - minutes + 20) * 10 + 150 if mission complete.
Stars: 3 at minutes at most star3, 2 at most star2, 1 at
most budget.

## Missions (one per level, cycle of six)

- swift: finish in at most param minutes
- fewhands: trade at most param times
- visit: stop at the param house on the way
- dry: never cross a low street
- lamp: carry the lamp at some point
- underpass: cross a dark underpass with the lamp

Generator, param logic and solver: `tools/gen_levels.py`,
mirrored exactly by `main/model.lua` (BFS over pos/held/
traded-mask/trades/flags; endless LCG 1664525). Endless:
8-9 houses, 3-5 chain trades, budget = optimal + margin
shrinking with wave, 3 fails end the run.

## Screens and input

Title (PLAY / LEVELS / ENDLESS / HOW TO PLAY / sound), how-to
overlay, level select with locks and stars, play (town map,
carried tool, minute budget bar, mission, TRADE/WAIT/UNDO/
RESET, pause, mute, menu), win panel (stars, score, NEXT/
REPLAY/MENU), lose panel (TRY AGAIN/MENU), pause overlay
(RESUME/RESTART/MENU), run-over (NEW RUN/MENU).
Keys: P/Esc pause, M mute, Z undo, R reset, Enter primary.
QA aids: A autoplay solver bot, X bot-hold, U unlock all.

## Ads (GD)

Pre-roll on first Play tap only, interstitial on Next after a
level/wave complete. SDK_GAME_PAUSE pauses + mutes;
SDK_GAME_START / CONTENT_RESUME_REQUESTED resumes;
SDK_ERROR / AD_ERROR / AD_SDK_CANCELED resume if ad-paused.
Stale-pause fix: show_play and show_title reset paused and
user_paused. All pcall-guarded in `main/gd_ads.lua`.

## Save

`sys.get_save_file("crank-before-rain",
"crank-before-rain.save")`: unlocked, stars per level,
endless best wave/score, muted, played_once.

## document.title state (verify harness)

CBR|screen=|level=|n=|pos=|held=|mask=|steps=|budget=|
trades=|waits=|start_held=|mission=|param=|missionok=|
score=|stars=|unlocked=|endless=|wave=|fails=|paused=|
muted=|auto=|dbg=

## Assets

Art: original PIL-drawn (`tools/make_art.py`, 25 sprites).
Audio: numpy-synthesized (`tools/synth_audio.py`, 12 SFX +
2 music loops). No AI-generated images, text or audio.
English only, no external links, no non-GD ads, no
watermarks.
