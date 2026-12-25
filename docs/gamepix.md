# Crank Before Rain — GamePix conversion notes

GamePix build: `dist/html5/Crank Before Rain/` + upload pack
`dist/gpx-upload/` (zip 4,462,151 bytes, cover 1360x850, icon
256x256, description/instructions/tags). GamePix SDK v3, manual
lifecycle. Crank Before Rain has NO GameDistribution portal
entry yet (game_id was PLACEHOLDER; the GD pack in
`dist/gd-upload/` is ready but unlisted and was NOT touched in
this conversion, md5-verified before/after), so the GD lane
for this game is just the local pack. Converted Dec 24, 2026
(owner authorized Dec 24: convert and submit both One Bay
Empty and Crank Before Rain to GamePix; this conversion covers
verify/pack/push, dashboard submission is the parent step).
Repo goalxpro26-debug/crank-before-rain created public in this
conversion (it did not exist before; an execution-risk notice
had fired on git during the factory build, the owner go-ahead
above is the explicit authorization).

## What the conversion changed (GamePix SDK v3, no native extension)

- `main/gpx.lua` + `tools/inject_gamepix.py`: copied verbatim
  from Paw on the Hub (diff-identical; includes the Player
  sound toggle handlers below). Pure-Lua bridge over `html5.run`
  (`pcall(require, "html5")`, so the game runs fully without
  the SDK). `loaded()` (once: `lifecycle.loading(100)` +
  `loaded()`, sets `window.__gpx_loaded_called=1`),
  `game_start()` (once, sets `window.__gpx_started=1`),
  `show_interstitial()` (fire-and-forget
  `GamePix.ads.interstitial()`), `happy_moment(kind)` /
  `sad_moment(kind)`, `poll_paused()` (true when
  `__gpx_paused` or `__gpx_hidden` is 1), `poll_sound_off()`,
  `sdk_present()`. All calls guarded.
- `main/game.script`: GD listener block (`gd.init` with the
  SDK_GAME_PAUSE / SDK_GAME_START callbacks) removed; new
  `update()` polls `gpx.poll_paused()` and
  `gpx.poll_sound_off()` once per frame and applies
  transitions, posting `ad_pause` / `ad_resume` /
  `set_player_mute` to the GUI; `gpx.show_interstitial()` for
  the pre-roll on first Play (or first Endless) tap and on
  Next Level / endless NEXT; `gpx.loaded()` in `show_title`
  (once-only guard inside); `gpx.game_start()` in
  `start_level` and `start_wave`;
  `happy_moment("level_complete")` on `level_won`;
  `sad_moment("game_over")` (endless) / `"level_failed"`
  (normal) on `level_lost`. Audio mute is centralised in
  `apply_mute(self)`: own mute OR ad pause OR user pause OR
  Player sound toggle.
- `main/gui.gui_script`: `ad_pause` / `ad_resume` handlers
  already existed (ad pause sets `self.paused` without the
  pause overlay so map clicks refuse during ads, ad resume
  restores `user_paused`); `set_player_mute` handler added;
  the verify title string now carries `pmuted=`;
  `player_muted` initialised in `init`. Banner fix (defect
  found in audit): the refusal/wait banner's background box
  was never tracked or deleted, so a dark bar stayed at the
  top of the map after the text faded (until the next screen
  render). Now both bg + text are tracked
  (`self.banner_bg` / `self.banner_node`), fade together, and
  are deleted directly on timer expiry and on the next
  banner, paused or not, so a pre-roll ad cannot leave a
  banner covering the map.
- `main/gd_ads.lua`: deleted (nothing references it after the
  game.script edit).
- `game.project`: `gamedistribution` removed from
  `[library] include_dirs` (now `audio,tweener,ludobits`) and
  the `[gamedistribution] game_id = PLACEHOLDER` section
  removed.
- `gamedistribution/` folder moved OUT of the project to
  sibling backup
  `~/workspace/defold/projects/crank-before-rain-gd-extension/`
  (Defold discovers extensions by scanning for
  `ext.manifest`; removing the game.project lines alone does
  NOT stop bob from using it). The backup holds the extension
  contents at its top level (`api/`, `ext.manifest`,
  `include/`, `lib/`, `manifests/`, `src/`).
- `tools/inject_gamepix.py`: post-processes the built
  `index.html` — inserts
  `window.GamePixConfig = { lifecycle: 'manual' }` + the SDK
  script (`https://integration.gamepix.com/sdk/v3/gamepix.sdk.js`)
  + glue JS as the first scripts in `<head>`; glue registers
  pause/resume handlers setting `window.__gpx_paused`, tracks
  visibility in `window.__gpx_hidden`, declares the soundOff /
  soundOn handlers (below), calls `lifecycle.loading(0)`;
  adds `body{touch-action:none}`; verifies SDK present and NO
  GameDistribution residue; idempotent. Run after every
  rebuild.
- Ads: pre-roll interstitial on first Play tap, interstitial
  on Next Level / endless NEXT (level complete). Pause during
  ads is automatic (SDK calls our pause handler before the
  ad, resume after); the game also mutes audio while paused.
  No rewarded ads (no reward flow in the game).

## Player sound toggle (soundOff / soundOn)

Same implementation as Paw on the Hub / Flue Season /
Inkweather (first shipped Dec 16, proven in the real Player):
the injected glue declares all three SDK v3 forms
(`GamePix.events.on('soundOff'/'soundOn', fn)`,
`GamePix.soundOff = fn` / `GamePix.soundOn = fn`,
`GamePix.on.soundOff` / `GamePix.on.soundOn`), handlers only
set `window.__gpx_sound_off` (1/0). Lua polls it via
`gpx.poll_sound_off()` in `update()` and applies it as a
player mute on top of the game's own mute (`apply_mute`): it
does not flip the game's SOUND label and is not persisted.
Verified headless both ways (pmuted 0->1->0, own mute
unchanged), no "not declared" warning, still declared after
reload (waited up to 30s).

## Vendored addons (kept intact, all pure Lua)

- `audio/` (insality/defold-audio): folder MUST stay named
  `audio/`; game sounds live in `sounds/`. Grouped music/SFX,
  fades — exercised in verify (mute toggles flip state in
  play; audio not auditioned headless, standing gap).
- `tweener/` (insality/defold-tweener): walk/UI animations in
  the GUI — exercised by every level in verify/sweep.
- `ludobits/` (britzl): util in the GUI; folder untouched,
  still in `include_dirs`.

## Audits: save path, banner, colon functions

- Save: ALREADY correct before this conversion (newer game):
  `SAVE_FILE = sys.get_save_file("crank-before-rain",
  "crank-before-rain.save")` with `pcall(sys.load/sys.save)`.
  Proven across an actual page reload in verify: muted forced
  to 1, 5s IDBFS sync wait, IndexedDB keys `["/data/.Defold",
  "/data/.crank-before-rain",
  "/data/.crank-before-rain/crank-before-rain.save"]`, reload
  reads muted=1 and unlocked=12. No save fix was needed.
- Banner: DEFECT found and fixed (see gui.gui_script above):
  background box leaked; now bg + text deleted directly on
  timer expiry, paused or not.
- Colon-defined functions: NONE in `main/`
  (`grep 'function [A-Za-z_]*:' main/` empty).

## Build (canonical, proven Nov 24, 2026)

From the project dir:

```
~/workspace/defold/run-bob.sh --platform wasm-web --variant release --archive --bundle-output dist/html5 resolve build bundle
python3 tools/inject_gamepix.py "dist/html5/Crank Before Rain"
```

No `--build-server` needed (no native extensions in the
GamePix build; the three vendored addons are pure Lua). The
`resolve build bundle` verbs are REQUIRED. Bundle dir is
`dist/html5/Crank Before Rain/` (title with spaces); engine
name for manual load: `CrankBeforeRain`.

## Verify — Chrome LNA lesson (Nov 24, 2026)

Headless Chrome blocks navigation to ANY loopback http origin
with `ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS`. The working
route is **file://**: load
`file:///.../dist/html5/Crank%20Before%20Rain/index.html`
directly and call `EngineLoader.load("canvas",
"CrankBeforeRain")` manually. The GamePix SDK script loads
from file:// (https CDN via the local CONNECT forwarder on
127.0.0.1:3129 started by the harness, injecting
Proxy-Authorization from env — the Rice at Closing proxy fix).
Harness: `verify/verify_gpx.js` (adapted from the GD
`verify.js` flow via `verify/harness.js` helpers plus the
GamePix checks: SDK load/API, soundOff/soundOn declaration +
toggle both ways, loaded()/gameStart() flags, pre-roll on
first PLAY, level-complete and endless NEXT interstitials
observed with sawPause, no GD residue, save/load across
reload with IndexedDB key check). Screenshots + results in
`verify/gpx/`. Full 12-level sweep: `verify/sweep_levels.js`
(localhost server route, error filter updated to GamePix
noise).

Verify run 1 (Dec 24, 2026, final build): **71/71 PASS**, no
flakes — GamePix SDK loads, lifecycle/ads/events API,
soundOff/soundOn declared in all forms and toggling pmuted
0->1->0 with own mute unchanged and no "not declared"
warning, loaded()/gameStart() from Lua, pre-roll +
level-complete (L1->L2) + endless NEXT interstitials pause
then resume with sawPause=true, no GD residue, no errors;
gameplay: how-to overlay, locked L12 refused, UNDO-empty /
TRADE-no-trader / far-house refusals, manual walk + trade
(JS mirror exact), UNDO x2, Z keyboard undo, RESET, P pause +
walk refused while paused, RESUME, M mute both ways, HUD
pause, autoplay wins L1 (390/9) and L12 (380/21) at exact bot
score/minutes, 3 stars, mission met, NEXT LEVEL, MENU, U
unlock-all, wait-out-the-storm lose, TRY AGAIN, endless wave
1 autoplay exact proof (400/9), pause/mute in endless, NEXT
wave 2, 3 failed waves end the run, NEW RUN, Enter on title,
save/load across reload (muted 1->1, unlocked 12->12,
IndexedDB `/data/.crank-before-rain/crank-before-rain.save`).
See `verify/gpx/results.json` + `verify/gpx-run1.log`.

Sweep run 1 (Dec 24, final build): **12/12 levels won by
autoplay at EXACT bot score and minutes, all 3 stars, all
missions met, 0 errors** — L1 390/9, L2 390/7, L3 390/14,
L4 390/13, L5 380/14, L6 380/11, L7 380/12, L8 380/16,
L9 380/14, L10 380/14, L11 380/18, L12 380/21 (scores match
the GD sweep exactly). See `verify/sweep-gpx-run1.log`.

## Assets (all from real GamePix-build gameplay, verify/gpx/)

- Cover 1360x850 (`dist/gpx-upload/cover_1360x850.jpg`,
  170,839 bytes): shot 11 (L1 town map, player at Market,
  Pool House top, carry panel right). Crop (0,40,1024,640)
  excluding the HUD bar; title low at 0.88, scale 0.62 (first
  pass at 0.72/0.90 touched the bottom edge, fixed and
  re-checked).
- Icon 256x256 (`dist/gpx-upload/icon_256x256.jpg`, 21,248
  bytes): same shot, crop (60,60,600,600), houses + player,
  two-line title at 0.86.
- Built with `~/workspace/defold/projects/tools/make_gpx_assets.py
  crank-before-rain` (scoped run; the crank-before-rain job
  was appended to the tool in this conversion). Both visually
  checked, title not clipped.

## Listing (GamePix dashboard)

- Title: Crank Before Rain (17 chars, no colon; check not
  taken globally at submission; fallback "Crank Before Rain
  Crossing").
- Description: `dist/gpx-upload/description.txt` (395 chars,
  no em-dashes) — reused verbatim from the GD listing copy.
  Instructions: `dist/gpx-upload/instructions.txt` (377
  chars) — also reused verbatim from GD. Tags:
  `dist/gpx-upload/tags.txt` — adventure (main), arcade,
  casual, brain. All from the proven GamePix vocabulary. The
  GD tags (point-and-click, thinking, logic, relaxing,
  escape) do not all exist on GamePix and were dropped.
- Orientation: Landscape (1136x640). Engine: HTML5-JS. SDK
  integration: checked. Desktop + Mobile friendly: both
  checked.
- "Allow Distribution": ON.
- REVIEW LOCK: submit only the verified final build.
- Owed preview tests: NONE specific to this game — every
  click-through was verified headless, all three
  interstitials were observed pausing then resuming, and the
  soundOff/soundOn handler path was invoked both ways. The
  dashboard preview still gets its normal play-test,
  including toggling the Player sound button. Headless gaps
  (standing, all factory games): real-browser / real-device
  input, the live GamePix Player ad fill, and audio audition
  (exercised headless, not heard) are not proven by the local
  SDK simulation.

## Re-enable GameDistribution (GD lane, do NOT do this for GamePix)

1. Copy the contents of
   `~/workspace/defold/projects/crank-before-rain-gd-extension/`
   back into the project as `gamedistribution/` (api/,
   ext.manifest, include/, lib/, manifests/, src/).
2. Restore `game.project`: `[library] include_dirs =
   gamedistribution,audio,tweener,ludobits` +
   `[gamedistribution] game_id = PLACEHOLDER` (no GD portal
   entry exists yet — get the real HEX ID from the portal
   Upload tab when one is created).
3. Restore `main/gd_ads.lua` and the GD listener block in
   `main/game.script` from the GD-era code (the GamePix edit
   replaced the `gd.init` block with the `update()` poll and
   deleted gd_ads.lua; gd_ads.lua content is in the GD-era
   source / sibling games of the same batch). The
   `apply_mute` centralisation and `player_muted` flag are
   GamePix-only; GD pause can reuse `apply_mute` with
   `ad_paused`. The banner bg fix is lane-neutral, keep it.
4. Rebuild with the extender reverse proxy + `--build-server
   http://127.0.0.1:8080` (GD extension needs the extender),
   verbs `resolve build bundle`, then re-zip into
   `dist/gd-upload/`.
5. The GamePix files (`main/gpx.lua`, injector,
   verify_gpx.js) stay in the repo unused by the GD build.
