# Omori Dual Space (folder OMORI-DS) — Research & Plan (2026-11-28)

A dual-screen companion for **OMORI** on the AYN Thor. Same family as BOICA,
DS-Graveyard, Mistria-DS and TUNIC-DS.

**Name (2026-11-30):** the app is **"Omori Dual Space"** (launcher label; "OMORI DUAL SPACE" on
screen). Folder `Omori-DS`, package id `com.omorids.companion` and code names (`omorids`) stay:
a new package id would install as a separate app and lose its settings.

Status (2026-11-30): **native app working, 0.4.31** (versionCode 96; 0.3.0 from 2026-12-02 at the player's request; earlier jumped from 0.0.25 to 0.2.0 at the
player's request, patch bumps from here). Route B chosen: our own Kotlin app runs
the player's OMORI in a WebView on the top screen, companion on the bottom screen
(section 11 onward is the dated log; sections 4–8 are the original research).

## Roadmap focus (player, 2026-12-03)

1. **Now: polish the prologue** (Headspace up to the real world). Everything tested so far is
   prologue; fix what the player finds there first.
2. **Next big step: the real world (Faraway) and the night parts** (the horror-leaning side):
   discuss what the 2nd screen should do there, then test it in-game.

Roadmap items (player, 2026-12-04):
- **Attack / skill effects on the 2nd screen. BUILT in 0.4.38 (versionCode 103), 2026-12-05.**
  The battle animations the top screen plays (attacks, some skills) shown on the 2nd screen too.
  omorids.js 3p wraps `Game_Battler.prototype.startAnimation` (per target battler: foe hits land
  on a child of Sprite_Enemy, friend hits on Sprite_BattleFaceAnimation with no actor link, so
  the battler is the only reliable hook) and sends every non-full-screen animation (position ≠ 3)
  to `omoridsNative.battleHit` with target "enemy"/"actor", index and actorId. The bridge keeps
  the last 6 s (max 12) in `hits`; `HitOverlay` shows a card per target (foe sprite or friend
  face + name, at most 4 side by side, centred) with the same cells played by
  `BattleAnimOverlay(onCard = true)` (sized to the card, head / centre / feet, random flip and
  tilt only). A card goes 18 frames after its animation ends. **Verified on device** (save 2 in
  memory, troop 14): face cards for KEL and OMORI when the foe hit them, Forest Bunny cards with
  OMORI's slash and KEL's ball hit.
  **0.4.39 (versionCode 104), 2026-12-05: foe attacks only.** Player: hits on foes aren't wanted
  here (the follow-up bubbles already fill the screen then), but the foe's attack on a friend is
  (the bunny hitting a friend, face reacting). omorids.js 3p now sends only when the target is a
  friend and `BattleManager._subject` is a foe (so heals/snacks on friends don't show either).
  **Verified on device:** HERO's card when the bunny attacked, no cards during follow-ups.
- **Energy bar over the SKILL / SNACK / TOY list. FIXED in 0.4.40 (versionCode 105), 2026-12-05.**
  Player: the game's list on the top screen went under our energy bar. Cause: with BATTLE BUTTONS
  = 2ND SCREEN we park the bar at H − 56 (y 424); the game slides `_skillWindow` /
  `_itemWindow` (snacks and toys) in to y 415, and the bar sprite is drawn above the window layer.
  Fix (player picked option 1 of 3): while either list is visible and on screen (y < H − 20), the
  bar slides up to H − 140 (y 340, the game's own spot above the buttons, same
  Object_Movement slide), back to 424 when the list leaves. **Verified on device:** 424 → 340
  with SKILL open (whole list readable under the bar) → 424 on B; same with the snack list.
- **Speed tier on tap. BUILT in 0.4.37 (versionCode 102), 2026-12-05.** Tapping the speed
  badge (top-right of the top screen, only shown while fast-forward is on) calls
  `omorids.nextFastSpeed()`: next of X1.5 / X2 / X3 / X4, X4 wraps to X1.5, stored in
  config.rpgsave like OPTIONS → FAST FORWARD; the badge follows via speedApplied, a short
  press-scale on tap. **Verified on device** (title screen, R2 on, 4 taps on the badge):
  1.5 → 2 → 3 → 4, saved each time; ended on the player's own X4.
- **Still open from older sections (collected 2026-12-05, details at the section named):**
  - **Widescreen / stretch the game to 16:9** (11.10 option 4; "still open" in 11.12). Ambient
    sidebars are built; real widescreen isn't researched yet (menus, battle UI, pictures and
    cutscenes are placed for 640 px; check for a community widescreen mod first).
  - **Mods via OneLoader** (11.16 / 11.17): story / mechanics mods (REVERIE, THE DREAMER,
    AUTUMN BREAK, NEMURI, CEP, Customisable Difficulty). nwcompat supports OneLoader.
  - **Companion settings** (11.17: "later, once the 2nd screen has real content").
  - **Small:** ambient sidebars miss `.webm` cutscenes (11.12); STRESS OUT animation on the 2nd
    screen (I); one tap to open the game's quest log / bestiary (6.6 #2); save list wrap 1 ↔ 20
    could snap (11.15).
  - **On hold / parked:** photo album (11.17, discuss first), hidden built-in settings (find out
    why OMORI hides them), best-target hint ("might be too cheaty"). Tap-to-walk scrapped.
  - **Not proven yet:** a real new Steam achievement unlock in play; a save from here loading in
    the PC game.
- **Look-at views may change later.** Looking at a drawing, sign, photo, mirror, telescope view
  or area logo keeps the map for now (0.4.31, `omorids.LOOK_PICTURE`); the player tests them
  like this first and may want the logo (or something else) there later.

## Verify queue results (player, in-game)

- **2026-12-03 (evening) PASS:** auto text mid-line stops (0.3.13), backlog adds a line once
  finished (0.4.22), backlog newest on top (0.4.23), foe emotions on MATCHUPS (0.4.22), no white
  flash on SELECT (0.4.23), game-style setup screen (0.3.21), quiet 2nd screen in story scenes
  (0.3.10), skills + follow-ups on the turn card (0.4.23), turn order on MATCHUPS (0.4.22),
  turn card layout (0.3.5), White Space static (0.4.19), world backgrounds (0.4.21).
- **2026-12-03 FAIL → fixed in 0.4.24:** RELEASE ENERGY's purple screen flashes on the 2nd screen
  (only the hits wanted); battle intro flickered back to the map at its end; tapping a foe on the
  TOP screen to target it did nothing (the 2nd-screen tap worked, but that wasn't the ask).
- **2026-12-03 PASS:** DEEDS list on the title screen (0.4.12), deed card on the 2nd screen
  (0.4.15), long conversations show the running dialogue (0.3.11), emotion chart fills the
  CHART page (0.3.5).
- **2026-12-02 PASS:** battle buttons follow the visible page (0.3.3), clock & battery (0.3.0),
  energy bar stays at the bottom (0.3.0), no "…" on the 2nd screen (0.3.0), sidebar styles
  (0.2.11).
- **2026-12-02 FAIL → reworked in 0.3.17:** RELEASE ENERGY. Player: the opening animation can
  stay on the top screen; what should show on the 2nd screen are the hit effects after it (one
  per friend attacking), ideally a bit random so they're not identical. Cause: the hits are a
  battle animation (#15 "ACS RELEASE ENERGY", position 3, 102 frames, sheets
  a_last_resort_alt / o_release_energy_alt, pink screen flash + BA_basic_attack_* per hit), not
  the picture we mirrored. Fix: picture mirror off (`MIRROR_PICTURES = false`); omorids.js 3m
  sends battle animations whose name matches /RELEASE ENERGY/ (Sprite_Animation.setup, once for
  full-screen ones) to the app, `BattleAnimOverlay` plays the same cells (192-px cells, 5 per
  row, pattern ≥ 100 = sheet 2; position / rotation / scale / mirror / opacity / blend like
  Sprite_Animation) + screen flashes at the game's rate × speed, counted from arrival (never
  replays). Random per playback: flip, ±40/±24 px shift, ±6° tilt, 90–110 % size.
  **Verified on device (0.3.17, versionCode 60):** animation 15 started on a foe the game's way
  (`startAnimation`) in a test battle → the 2nd screen plays the shards and a big slash over the
  dimmed battle page (screenshots), battle page back after. Note: a first 0.3.17 build had
  failed to compile (in `ComposeView.apply{}` a parameter named `animation` resolves to
  View.getAnimation) and the old APK was installed and tested by mistake; caught by checking
  the APK's assets for the new code. Builds are now checked for "BUILD SUCCESSFUL" + content.

## Next round: player feedback 2026-12-01 (A–P built)

Researched on 2026-12-01 against the game's own code (plugins and data decrypted locally into
the session scratchpad, never into a repo) and live checks over CDP. In the suggested order:

**A–E BUILT in 0.3.0 (versionCode 43), 2026-12-02.** Verified on device: clock option default
0; all 13,263 English lines through the new backlog logic → 0 of 9,390 speaker lines keep the
name ("…silly!" clean); test battle (save 2 in memory, switch 41 off by hand, never saved):
bar stays at y 424 while FIGHT/RUN waits (screenshot), "ENERGY BAR (TOP SCREEN): HIDE" →
`renderable` false, top bar gone, 2nd-screen bar still shown. E's hide is a new option
`omoridsEnergyBarTop` (SHOW default).

**F + G BUILT in 0.3.1–0.3.3 (versionCode 44–46), 2026-12-02.**
- F: `CompanionScreen` switches context (STATUS / TRAVEL / BATTLE / BACKLOG) through
  `AnimatedContent`: travel → battle fades + grows in from 0.92 (260 ms), the rest cross-fades.
  The leaving screen keeps its last data (lastBattle / lastTravel). Not caught on screenshots
  (the switch lands ~2 s into the battle start, the animation is 260 ms): check by eye.
- G: the app reports whether its BATTLE page is on screen (`BattleScreen` tab + backlog →
  `omorids.setCompanionBattleVisible`). Off → `commandsOnSecondScreen()` is false: the game's
  FIGHT/RUN or ATTACK… windows show up top again (alpha fade ~6 frames right after a switch,
  instant otherwise) and the energy bar goes back above them (H − 140); on → hidden again,
  bar back to H − 56. Bug found + fixed on the way (0.3.3): skipping the bar move when it was
  already at H − 56 left the game's slide to H − 140 running at battle start.
- **Verified on device** (test battle, save 2 in memory, never saved): battle start bar 424;
  swipe to MATCHUPS → FIGHT/RUN up top, bar 340 (screenshot: game's own layout); back → hidden,
  bar 424; SELECT backlog → up top, close → hidden; on MATCHUPS, A → FIGHT runs and ATTACK /
  SKILL / SNACK / TOY show up top (screenshot).

**Quick fixes (one build, ~1 h):**
- **A. CLOCK & BATTERY default → OFF.** One value in `omorids.OPTIONS` (`def: 0`). Only
  affects players who never touched it (the value is stored once OPTIONS is closed).
- **B. Remove the "…" on the battle page** (BattleScreen `CommandPage`, `else ->` branch):
  show nothing while the game isn't asking for a command.
- **C. Loading text instead of "…"** (CompanionPresentation `StatusScreen`, `else ->`):
  "Loading…" for anything that isn't title / save menu (boot, map loading, scene changes).
- **D. Backlog ":NAME" bug: found and reproduced.** OMORI often puts the speaker macro at the
  END of a line (`"...silly!\aub"` → `\n<AUBREY>`). `cleanText` turns any name box into
  "NAME: " and `recordMessage` only strips it when the text *starts* with it, so the name stays
  glued to the end ("…silly!AUBREY:"). 2,333 of 13,263 English lines are shaped like this
  (checked by running every line through the same logic). Probably only seen sometimes
  because most lines reach Window_Message with the codes moved up front by the game's message
  plugin, some paths don't. Fix: remove every name box from the text (the speaker is stored
  separately); recheck all 13k lines → 0 left.
- **E. Energy bar floats on the top screen: cause found.** `Scene_Battle.showPartyCommand`
  (Omori Battle System.js) slides the bar to y = H − 140 so it sits above FIGHT/RUN;
  `hidePartyCommand` / the intro place it at H − 56 (bottom). Our FIGHT/RUN window is
  invisible but still triggers the slide. Fix: when BATTLE BUTTONS = 2ND SCREEN, after
  `showPartyCommand` start a move of the bar back to H − 56 (same Object_Movement call the game
  uses). Optional setting **"ENERGY BAR (TOP): SHOW / HIDE"**: hide must not use the sprite's
  `visible` (our 2nd-screen bar follows it) → use opacity, keep `visible` as the game sets it.

**Small features (~2–3 h together):**
- **F. Transition travel ↔ battle on the 2nd screen.** `CompanionScreen` switches with a plain
  `when`; wrap the context (status / traveling / battle / backlog) in `AnimatedContent`
  (fade + slight slide/scale, ~250 ms).
- **G. Battle buttons only work where you can see them (player leans to option 1).** The
  controller drives the game's hidden command window, so A works while MATCHUPS / CHART / the
  backlog is open. Option 1: the app tells the game whether the BATTLE page is on screen
  (`omorids.setCompanionBattleVisible(bool)` from GameActivity whenever tab/backlog changes);
  `commandsOnSecondScreen()` becomes `option == 2ND && visible`, so the existing update patch
  shows the window on the top screen again (and hides it when you come back). Transition: fade
  the window's `openness`/opacity in instead of popping. Alternative noted: A on another page
  jumps back to BATTLE (option 2) — easier, but the press is "lost".
- **H. Turn card position. BUILT in 0.3.5 (versionCode 48), 2026-12-02:** the player picked
  layout 1 from device screenshots of three (old / centred block / card on top): card + buttons
  as one centred block; the area under the card has a fixed height (two ATTACK rows + BACK) so
  the card doesn't move when the buttons turn into "Pick a target…" (checked by screenshot).
  FIGHT/RUN (no card) stays centred. Original note:
  Was pinned to the top of the BATTLE page, buttons centred in the
  space below → a gap between them. Try two layouts on device and pick by screenshot:
  (1) card + buttons as one group, centred; (2) card higher, buttons right under it.

**Bigger features:**
- **I. Ultimate attack on the 2nd screen. BUILT in 0.3.6 (versionCode 49), 2026-12-02**, as a
  mirror instead of a re-timed copy: omorids.js 3k finds, during a battle, the topmost
  picture whose current custom frame is screen-sized (≥ 600×440), and sends name + frame rect +
  opacity to `omoridsNative.battlePicture` on every game frame it changes (cleared on
  Scene_Battle.terminate). `CompanionScreen` draws that crop from the player's img/pictures over
  the battle screen (black scrim at 85 % × the game's opacity), fit to the panel. Stays in step
  at any game speed; covers other full-screen frame animations built the same way too.
  **Verified on device:** CE912 run in a test interpreter during a test battle (memory only):
  frames 2560,0 → 640,960 → 1920,1440 → 2560,2400, opacity 175 → 255 → 196 → gone; screenshots
  show OMORI, then the four friends, over the dimmed battle page, back to the page after.
  Original plan: RELEASE ENERGY = common event 912: picture
  3 `release_energy[5x7]` (img/pictures, 3200×3360 → 640×480 cells, 5×7), frames
  0–20, 24–27 at 5 game frames each, then 28–34 at 6 each (~2.8 s), sound BA_release_energy.
  Plan: hook `Game_Screen.showPicture`; when the name matches a known full-screen battle
  animation, push `{name, seq}` to the app, which plays the same frame list over the battle
  page (read from the player's folder at runtime, like faces; never shipped). Same mechanism
  could later cover STRESS OUT (CE913 `release_stress[5x5]`), opt-in per animation.
- **J. Cutscene mode on the 2nd screen. BUILT in 0.3.7–0.3.8 (versionCode 50–51), 2026-12-02.**
  omorids.js 3l wraps `Game_Interpreter.commandShowLanguageMessage` (what the ShowMessage plugin
  command runs): a line from a file matching /cutscene/ said by the main map interpreter or a
  child of it (parallel events don't count) starts a story scene; it lasts while that event
  runs + 1.5 s grace (map changes mid-scene). 31 such files exist: `01_cutscenes_neighbors` …
  `29_cutscenes_basilsplea` + `xx_cutscenes_ems`. New option **"STORY SCENES (2ND SCREEN): LOGO /
  NORMAL"** (`omoridsStoryScenes`, default LOGO). App: context STORY (after battle/backlog,
  before travel), slow fade (700 / 500 ms), `StoryScreen` = black + the game's title logo put
  together like Omori Title Screen.js: OMO_TITLE_BS lettering, OMO_BULB_BS at (120, −2) as the
  second O, hanging on OMO_STRING_BS from the top of the screen (all from the atlas).
  **Verified on device** (slot 3 in memory, test lines through the main interpreter): story line
  → logo (screenshot), 0.5 s after it ends still logo, 2.1 s → map back (screenshot); NPC line
  (`dreamworld_npc_dialogue_playground`) → stays normal; MARI talk → normal. Not yet seen in a
  real story scene.
  Original plan: Signal found: OMORI's dialogue files
  are named by kind. Story scenes use `NN_cutscenes_*` (e.g. `01_cutscenes_neighbors`,
  `02_cutscenes_lostball`), NPC chatter `*_npc_dialogue_*`, flavour `*_flavor_text`, plus
  `party_dialogue`, `hide_and_seek`, `breaktime_chatter`. Every line goes through the
  `ShowMessage <file>.<key>` plugin command → record the current file. Cutscene = an event is
  running and its lines come from a `cutscenes` file; ends when no event runs for ~1 s.
  (`<Enable Skip>` labels were checked too: only 11 of 517 maps, not usable.) In cutscene mode
  the 2nd screen shows a quiet title screen (our "OMORI DUAL SPACE" window, or the game's own
  logo read from the player's folder — to check which file the title screen uses).
- **K3. Known at the first line + divider. BUILT in 0.3.11 (versionCode 54), 2026-12-02** (player:
  show the logo / dialogue from the start, not at the 3rd line; divider between conversations).
  How long a conversation is can't be read off the event list alone: of 1,853 pages with 3+
  lines, 1,156 have 3+ lines outside any branch, 697 depend on a branch (mostly one big "if"
  around everything). So it's decided per line, looking ahead: when a line shows, the branches
  are taken; `omorids.linesAhead()` counts the lines certain to follow (same or lower indent
  from the current command, along the main interpreter and its child chain, + base-level lines
  of called common events, stop at Exit Event). `run.expected = max(lines + ahead)`; the rules
  use max(lines shown, expected) ≥ 3. **Verified on device:** 3 straight lines → dialogue at
  line 1 (expected 3); 2 lines → normal; "if switch: 3 lines else 1" → switch on: dialogue at
  line 1, off: normal (expected 1). Divider: every backlog line carries `conv` = the event run id;
  `BacklogScreen` draws a short dotted line above the first line of a new conversation
  (screenshot: three conversations, two dividers).
- **K2. Cutscenes vs long dialogue. BUILT in 0.3.10 (versionCode 53), 2026-12-02** (player: the
  setting for cutscenes, default logo; long non-cutscene conversations → the dialogue screen).
  Research over all 9,925 event pages with dialogue (maps + common events, decrypted locally):
  390 use cutscenes files; of the other 9,535, 7,871 have 1–2 lines. Long non-cutscene talk:
  party_dialogue (to 41 lines), MARI/quests, side quests, Faraway day dialogue, minigames, and
  the photo memories `basils_finalmemories` (autorun, 10–34 lines; the player's "cookies on the
  picnic blanket" scene is one of these, not a cutscene file). ~178 cutscene-file pages are 1–2
  lines (e.g. inspecting PLAYER'S HOME).
  Rules (omorids.js 3l, counted per run of the main map event = lines actually shown; a new
  event on `$gameMap._interpreter.setup` resets): CUTSCENE = a cutscenes-file line, at once when
  the event started by itself (trigger 1–3 or no map event), from the 3rd line when started
  with A; LONG DIALOGUE = otherwise from the 3rd line. + 1.5 s grace. Options: **"CUTSCENES
  (2ND SCREEN): LOGO / DIALOGUE / NORMAL"** (same key/indices as before) and new **"LONG
  DIALOGUE (2ND SCREEN): DIALOGUE / NORMAL"** (`omoridsLongDialogue`, default DIALOGUE). App:
  state.storyKind (0/1/2) + storyView (0 normal / 1 logo / 2 dialogue); CLOSE on the dialogue
  → cutscene falls back to the logo, long dialogue to the normal screen, until the next one.
  **Verified on device** (slot 3 in memory, lines through the main interpreter): self-started
  cutscene line → logo at once; 3 NPC lines → normal at lines 1–2, dialogue at line 3
  (screenshots); 2 NPC lines → normal; 1 cutscene line from an action-button event (ev 5) →
  normal; grace 2 at +1.0 s, 0 at +1.8 s. Note: the dialogue screen is the backlog, so lines of
  earlier conversations sit above the current one.
- **K. BUILT in 0.3.9 (versionCode 52), 2026-12-02:** the J option became **"STORY SCENES (2ND
  SCREEN): LOGO / BACKLOG / NORMAL"** (indices 0/1/2; spacing 150). BACKLOG = during a story
  scene the 2nd screen shows the backlog (running dialogue, newest at the bottom, the line on
  screen included); its CLOSE → the logo for the rest of that scene, reset when the next scene
  starts (`storyBacklogClosed`, reset on scene start so the fade-out never flips). Cross-fade
  400 ms between the two. **Verified on device** (slot 3 in memory, two-line test scene):
  line 1 shown, line 2 added under it (screenshots), CLOSE → logo, scene end → map.
  Original plan: **Open the backlog by itself in long story dialogue** (builds on J): option
  "STORY DIALOGUE (2ND SCREEN): LOGO / BACKLOG", so story scenes show the running dialogue
  instead of the logo. NPC lines (1–2 lines, non-cutscene files) never trigger it. Closing it
  by hand during a scene keeps it closed until the scene ends.

**Extra feedback 2026-12-02 (logged, discuss when we get there):**
- **L. BUILT in 0.3.12 (versionCode 55), 2026-12-02:** state.whiteSpace = current map's editor
  name matches /white ?space/ (87 WHITESPACE, 308 / 388 WHITE SPACE in 1.0.8; the NEIGHBOUR'S
  ROOM maps are something else). MAP page there = an empty pale sheet (F2F2F0) in the window;
  no area-name chip, no objective strip. Verified on device by pointing $gameMap._mapId at 87
  in memory (no events run): empty sheet (screenshot), back to VAST FOREST → map again.
  **Soft white static BUILT in 0.4.19 (versionCode 84), 2026-12-03:** `WhiteStatic` in
  TravelingScreen.kt replaces the empty sheet: 160×120 grain bitmap, greys E8–F8 around F2F2F0,
  rare darker fleck, a faint lighter band drifting down, redrawn every 83 ms, scaled up with
  FilterQuality.None. **Verified on device** (slot 3 in memory, `$gameMap._mapId` = 87 by hand,
  never saved): MAP page shows the grain, no area chip / objective (screenshot); two frames
  0.3 s apart differ (animates); mapId back → VAST FOREST map returns; back to title after.
  Original note:
  **No map in White Space.** It should feel eerie; the MAP panel takes that away. White
  Space maps by editor name: 87 WHITESPACE, 308 / 388 WHITE SPACE (check for more, e.g. via
  map names or a region/world signal — var 22 has no White Space value of its own). Removing
  the map there is small (hide the MAP content by map id). Later idea (player): a soft white
  static effect in its place — to be discussed.
- **M. Tap the enemy to attack.** The player taps ATTACK on the 2nd screen, but still picks
  the target with the controller. Research needed: the game has no mouse targeting either
  (DisableMouse.js). Likely route: target picking is `Scene_Battle._enemyWindow`
  (Window_BattleEnemy) → `select(i)` + `processOk()`, same as our command taps; the 2nd screen
  would show the enemies (we already draw their sprites on MATCHUPS) as tap targets while
  `back === "target"`. Open questions: layout, actor targets (snacks on friends), how it feels.
  **Researched 2026-12-02** (decrypted Omori Battle System.js + YEP_BattleEngineCore.js, live
  test battle):
  - Enemy targets: `Scene_Battle._enemyWindow` (Window_BattleEnemy, YEP BEC). Its list
    `_enemies` = `$gameTroop.aliveMembers()` sorted by sprite X (then Y) — the order the
    controller's left/right walks. **Verified live:** `select(1)` + `processOk()` during
    target picking → the action's target = LOST SPROUT MOLE (troop index 1), the game moved
    on to the next member, `back` became "command". So a tap = same call as our button taps.
  - Positions: `spritePosX/Y()` (feet, 640×480: bunny 232,312 / mole 408,312);
    `spriteWidth/Height()` return 0 in OMORI (YEP sizes unused) → size the tap areas from our
    own enemy art. `isSpriteVisible()` for hidden ones.
  - YEP even has touch targeting built in (tap = select, tap the selected one again = OK), but
    OMORI blanks the mouse (DisableMouse.js) — our taps would bring that pattern back.
  - Friend targets (snacks / skills on the party): `Scene_Battle._actorWindow`, index = battle
    STATUS index (`$gameParty.memberAtStatusIndex`); `onActorOk` buzzes on invalid picks
    (living friend for a revive, self for "not user") — tapping just calls it and the game
    decides. Some actions swap between enemies and friends with SHIFT
    (`canChangeTargetGroups` → `groupTargetSwap`): a small "SWITCH SIDE" button could call it.
  - "All enemies" / self actions skip target picking, nothing to tap.
  Proposed 2nd-screen view while picking: the visible enemies in the game's order, laid out
  like the battlefield (x from spritePosX), their art + name; the game's current pick
  highlighted (mirrors the top-screen cursor); friend picking = the four faces in the 2×2 box
  layout; BACK stays. Decision for the player: one tap confirms, or tap = select (cursor moves
  up top) and a second tap / A confirms.
  **BUILT in 0.3.14–0.3.16 (versionCode 57–59), 2026-12-02 — one tap** (player: "one tap for now,
  change later if it causes issues"). omorids.js: `targetState()` (battle state `target`: kind
  enemy/actor, the game's cursor index, canSwap, items in the game's order; actor items carry
  col/row = the corner of their status box, from `_faceWindows[]._homePosition`, because the
  status index order (AUBREY, HERO, OMORI, KEL) is not the on-screen order), `tapTarget(kind, i)`
  = select + processOk, `swapTargets()` = the game's `_groupTargetSwap`. App: `TargetPicker`
  on the BATTLE page while back == "target": foe cards (art + name) in the game's order, friend
  cards (face + name, one line) in their top-screen corners, the game's pick outlined,
  SWITCH TO FRIENDS / FOES when canSwap. **Verified on device** (test battle, save 2 in memory):
  foe picker (screenshot) → tap LOST SPROUT MOLE → OMORI's attack target 1, AUBREY's turn next;
  TOFU → friend picker in the same corners as the top screen, OMORI outlined like the game's
  red cursor (screenshots) → tap KEL → TOFU target = KEL (party index 2). 0.3.15 fixed the
  corner layout, 0.3.16 made the friend cards one line so BACK fits. SWITCH SIDE not tested
  live (no swap-able action in the test save).
- **N. Opening screen + setup for new players (later).** Today's MainActivity is three steps
  (storage access, game folder, decryption key). Goal: as close to one tap as possible. Ideas
  to research: auto-find the game folder (DroidDeck / common paths), read the key from the
  player's Steam/DroidDeck install with root when available, clear fallbacks without root, a
  friendlier first screen in the game's style.
  **Researched 2026-12-02** (MainActivity / Prefs.kt read; device checked read-only with root):
  - Today: (1) all-files access, (2) a typed path, default `/storage/emulated/0/OMORI/www`
    (checked: index.html + data/System.KEL), (3) a typed 32-char key, validated by decrypting
    System.KEL, or "Read from DroidDeck (root)" = the `--<key>` argument of a *running* OMORI.exe.
  - **The key is also in a file:** DroidDeck's Steam `appcache/appinfo.vdf` holds OMORI's launch
    entry `OMORI.exe … --<32 hex>` (one match). Checked on device: equal to the key the app
    uses — so the key can be read without starting OMORI in DroidDeck (root, DroidDeck's
    private dir). **PC Steam checked too** (player's `J:\Programs\Steam\appcache\appinfo.vdf`,
    newer format, header `29 44 56 07` = field names in a string table): the same key sits 15
    bytes after `OMORI.exe` (plus a second copy 128 bytes after), with binary bytes in between —
    so extract it by scanning the bytes after "OMORI.exe" for `--` + 32 hex (not a text regex
    over `.{0,40}`, which missed it). Non-root route = copy this one file to the device and pick
    it. Never ship the key; always read it from the player's own install.
  - Game files: DroidDeck's Steam copy still at `/data/data/com.droiddeck.launcher/files/
    linuxfs/root/.local/share/Steam/steamapps/common/OMORI/` (root only, so the WebView can't
    read it in place → copy once to shared storage). GameNative (`app.gamenative`) is installed
    with many games but **not OMORI**, and has no appinfo.vdf (own Steam client) — key source
    there unknown until OMORI is installed in it. Current copy: `/storage/emulated/0/OMORI`,
    1.6 GB.
  - Proposed flow (~3–4 h): a first screen in the game's style (title logo as on the story
    screen), then automatic checks with one action per missing piece:
    1. Storage access (one button, back automatically).
    2. Find OMORI: scan known places (`/storage/emulated/0/OMORI/www`, `Download/OMORI/www`,
       any `*/www` with data/System.KEL up to 4 levels) → found = done. Not found + root +
       DroidDeck copy → **"Copy OMORI from DroidDeck (1.6 GB)"** with progress. Otherwise:
       short instructions for copying `www` from a PC, plus a folder picker instead of typing.
    3. Key: try DroidDeck's appinfo.vdf (root) → running OMORI.exe (root) → paste field with
       a one-line hint where to find it on a PC. Validated live as now.
    4. Only PLAY left; later launches skip straight to it.
  - Open for the player: copy from DroidDeck in-app (root, 1.6 GB) — yes/no; keep the manual
    path field as an "advanced" fallback; how much non-root support matters (only relevant if
    the app is ever shared).
  - **Player's answers (2026-12-02):** copy from DroidDeck — yes; manual fields — yes, under
    ADVANCED; non-root — include it. Root only changes setup; the game and the 2nd screen are
    the same with or without root (checked: the only `su` use was the running-DroidDeck key).
  - **BUILT in 0.3.18–0.3.19 (versionCode 61–62), 2026-12-02.** New `GameSetup.kt`:
    `findGameDir()` (usual places, then any `*/www` with data/System.KEL ≤ 4 levels), `hasRoot()`,
    `droidDeckHasOmori()`, `copyFromDroidDeck()` (root; into `…/OMORI/www.copying` on
    /data/media, chown 1023:1023, dirs 2770 / files 660, then rename; never over an existing
    folder; progress from `du`), `keyFromDroidDeck()` (root, appinfo.vdf), `keyFromAppinfo()`
    (scan after each "OMORI.exe" for `--` + 32 hex within 512 bytes; works on DroidDeck's
    older and the PC's newer format). MainActivity: three steps that check themselves on every
    resume, one action per missing piece (allow storage / copy from DroidDeck / pick
    appinfo.vdf), PLAY reads "SETTING UP…" until ready; root only asked when something is
    missing; ADVANCED = path, key, read from a running DroidDeck. 0.3.19: the folder is saved
    as soon as it works (0.3.18 only saved the default place on PLAY), and the non-root hints
    name the **DroidDeck route without root**: DroidDeck exposes its app folder through
    Android's file picker (documents provider `com.droiddeck.launcher.documents`), so
    DroidDeck › files › linuxfs › root › .local › share › Steam (Files menu: Show hidden files)
    reaches both appinfo.vdf and steamapps/common/OMORI/www — checked in the Files app.
  - **Verified on device:** key scan on the PC file and DroidDeck's file → same key as the app
    (fingerprints only). First-run simulation (settings backed up, cleared, restored after):
    storage ✓, OMORI found by itself ✓; Magisk asked for root and timed out to deny (the
    player's call, not granted by me) → the non-root route showed; the real PC appinfo.vdf
    copied to Download and picked in the system picker → key ✓, PLAY ready (screenshots).
    Root copy: the app's exact commands into a test folder → 1.6 GB in 4 s, media_rw
    ownership, readable as the app (`run-as`), test folder deleted. With normal settings:
    three ticks + PLAY, no root prompt. **Not tested live:** reading the key from DroidDeck
    with root granted (needs the player to grant root once), the in-app copy button itself
    (only shown when no OMORI folder exists).
  - **Game-style first screen BUILT in 0.3.20–0.3.21 (versionCode 63–64), 2026-12-02.** Left half:
    OMORI's title logo hanging from the top (`OmoriLogo`, now shared with the story screen);
    right half: "DUAL SPACE", the steps in OMORI_GAME2, PLAY as a game window (Window_DreamWorld
    skin). The game normally hands the image key and atlas table over while it runs, so setup
    reads them itself once folder + key are known: `GameSetup.imageKey` (System.KEL →
    encryptionKey) and `GameSetup.atlasJson` (decrypts data/Atlas.PLUTO, YAML entries →
    the same JSON as `GameAssets.setAtlas`). Before that (first run) the left half shows
    "OMORI / DUAL SPACE" in text and PLAY is a plain button. 0.3.20 crashed on open: Android's
    ICU regex needs `\}` escaped (desktop Java doesn't) → fixed in 0.3.21, and the art loading is
    wrapped so a failure only keeps the text title. **Verified on device:** screenshot of the
    finished screen (logo, game font, window PLAY); PLAY starts the game (GameActivity,
    Scene_SplashScreens). The first-run look before the art loads is not screenshotted.

- **O. BUILT in 0.3.12–0.3.13 (versionCode 55–56), 2026-12-02:** the wait at each stop now
  follows the characters drawn since the previous stop (Window_Message `_textState.index`,
  escape codes not counted; reset on startMessage / newPage). At the end of a message the
  game nulls `_textState` (onEndOfText), so a copy is taken there (fixed in 0.3.13 after the
  first measurement still gave the full length for the last stop). **Measured on device** (AUTO
  TEXT NORMAL in memory, 01_cutscenes_neighbors.message_1, 142 chars, two \! stops):
  before 4.7 s at every stop (> 20 s for the line); after 49 chars → 2.3 s, 26 → 1.6 s,
  43 → 2.1 s (8.2 s for the line). Original note:
  **Auto text waits too long at mid-line stops.** The wait is computed from the WHOLE
  message length (`$gameMessage.allText()`), also at OMORI's `\!` stops inside a line, so a
  long line with several stops waits the full time at each one. Fix: base the wait on the text
  shown since the last stop (Window_Message's `_textState.index` at pause time vs the previous
  pause), keep the 60-frame minimum. Checked 2026-12-02: a real A press does reset the timer
  (each pause starts its own count; `_omoridsPauseAt` cleared on a press).
- **P. CHART zoomed in more** (player, 2026-12-02): too much blue space around HERO's chart
  on the battle CHART page. **BUILT in 0.3.4–0.3.5:** the cause was the picture itself
  (emotions_guide is a 640×480 overlay; the paper sits in a wide transparent border). Cropped
  to the non-transparent pixels (found at runtime, so translated/modded charts fit too), then
  drawn at 90 % of a full fit (player: a full fit looked off, keep some window colour).

## Pick up here next session (player feedback 2026-11-29, end of day)

1. **"Missing" flower quest — investigated 2026-11-29: not our bug, decision needed.**
   - Quest `FlowerPuzzle` ("DAISY'S DILEMMA", world 1) is **not in `$gameParty._questList`**,
     so the game's own quest menu doesn't show it either. Its start switch 190
     "Q- Flower Puzzle (Start)" is already ON.
   - OMORI fills the quest list only in **common event 63 "★★ MARI QUEST TRACKER"**
     (36 `addQuest`/`setQuestMessageIndex`/`setQuestCompleteState` blocks, each gated by
     switches; autorun while switch 714 "Mari quest tracker" is ON, switches 714 off at the
     end). **Switch 714 is turned on only by MARI events** — 24 of them, one per picnic spot
     (FOREST PLAYGROUND, PATH TO BASIL, ORANGE OASIS, …; found by scanning all decrypted maps).
     → **Quests get logged when you talk to MARI.** Our tab mirrors that exactly.
   - Option: show "pending" quests (start switch ON, not logged yet) as e.g.
     "DAISY'S DILEMMA — new, tell MARI". The quest → start-switch map can be read from CE 63
     at runtime (`addQuest('X')` + nearest enclosing `111 [0, switch, 0]`): e.g.
     FlowerPuzzle ← 190, BasilHouse ← 1559, Missing ← 981, Mixtape/FrontRow ← 1202,
     Aubergine ← none. The step text for a pending quest would need the nested switch logic
     (or just show the name).
   - **Decision (player, 2026-11-29): make it a setting.**
     - Setting **ON** ("show untracked quests"): show quests from their start switches right
       away, before MARI logs them (pending ones marked as such).
     - Setting **OFF**: only quests MARI has tracked, exactly like the game.
     - **No journal yet → no QUESTS tab** while the setting is OFF. The player has no journal
       and sees no quests in-game yet, so the tab shouldn't exist until the game would show
       quests. To find out: what gates OMORI's own quest menu (journal item? a switch? the
       menu entry's enable condition in `Omori Main Menu.js`).
     - Where the setting lives: the game's OPTIONS menu (same pattern as FAST FORWARD, 11.14),
       or a future companion-settings screen — decide when building.
   - **BUILT in 0.0.7 (versionCode 12), 2026-11-29.** OPTIONS → GENERAL entry
     **"UNLOGGED QUESTS (2ND SCREEN): HIDE / SHOW"** (default HIDE, `omoridsUnloggedQuests`
     in config.rpgsave). Our options are now a table (`omorids.OPTIONS`), one entry each.
     OMORI has **no journal item**: the quest screen opens only at the end of MARI's tracker
     event (`this.callQuestMenu()`). So "has a quest log" = we saw `Scene_OmoriQuest` start
     at least once (`$gameSystem._omoridsQuestLogSeen`, in the save; earlier visits can't be
     detected). QUESTS tab shown when that flag is set or the option is SHOW. Pending quests
     come from the tracker's start switches (parsed at runtime: 32 quests), name only, badge
     NEW + "Talk to MARI to log it". Verified with save slot 7 loaded in memory on the title
     screen (then reloaded): HIDE → no tab; SHOW → "BASIL" [NEW] (main quest) + STUFFED TOY
     [DONE]. **Player-checked 2026-11-29: done.**
2. **Show the main objective** ("go to BASIL's house"). The main story **is** in the quest
   data: `BasilHouse` ("BASIL", 4 steps) and `Missing` ("BASIL", 18 steps), world 1, both via
   the same MARI tracker. So this largely merges with item 1: logged after talking to MARI,
   or shown as pending. Consider pinning the main quest at the top of QUESTS (or on MAP).
   Spoiler-safe: only the current step, never later ones.
   - **BUILT in 0.0.8 (versionCode 13), 2026-11-29.** OMORI's data and quest menu have no
     "main" flag (checked live: `$dataQuests.quests[id]` = `{world, name, text}` only;
     `Window_OmoriQuestList` lists everything alike). All 36 real quests listed live: only
     `BasilHouse` and `Missing` are story quests → `omorids.MAIN_QUESTS`, exported as
     `main: true`. QUESTS: open main quest pinned first, pink border + MAIN badge. MAP: strip
     under the map with the current step (logged before pending), tap → QUESTS; hidden when
     the QUESTS tab is hidden (same `questLog` rule). **Player-checked 2026-11-29: works.**
3. **Map looks boring.** Works, but should look more like the game / an actual map later
   (look & feel pass).
   - **BUILT in 0.0.9 (versionCode 14), 2026-11-29**, new file `MapPanel.kt`. Sketchbook
     style, own drawing only: paper + faint grid, pastel floor (1 px/tile bitmap), seen walls
     pencil-hatched (clipPath over wall rects), wobbly ink outline on floor↔wall edges
     (per-vertex deterministic jitter so edges join). Per-world styles (Headspace pastel,
     Faraway newsprint, else plain). Markers now `[x, y, kind]` from `omorids.markerKind`:
     exit (`MAP TELEPORT`/`TRANSFER` names or code 201; invisible events, plugin-driven) →
     chevron toward nearest border; save (`Picnic Save`) → star; shop (`… SHOP`) → diamond;
     npc (sheet contains NPC or a party name) → dot; other sprites → small square. Player
     shows facing (`$gamePlayer.direction()`). Legend for kinds present. Player-checked
     (screenshot): looks good; exit chevrons didn't line up with the map.
   - **QOL round, 0.0.10 (versionCode 15), 2026-11-29** (player requests):
     - **Auto-reveal:** FOREST PLAYGROUND had 782/782 walkable tiles seen but only 86% of all
       tiles (wall/void corners the camera never reaches). Rule: once ≥ 95% of *walkable*
       tiles are seen, show the whole map (`omorids.isSeen`, display only; stored string
       unchanged).
     - **Exits removed** from map + legend (still classified in JS, not exported).
     - **Zoom like Mistria:** pinch zoom/pan (1–6×), double-tap toggles whole map ↔ 2.5×.
       Big maps open zoomed to ≥ 7 dp/tile, following the player; a drag/pinch stops
       following, tapping the player resumes it. **Tap a person** (or save/shop) → ink name
       tag. Labels from event names with " (n)" stripped; generic "EV028" → no label; only
       npc/shop/save get one.
     - **Swipe between tabs:** 28 dp edge strips on top of everything (also over the map);
       QUESTS/PARTY swipe anywhere. Slide animation between tabs.
     Player check pending.
   - **0.0.11 fixes after on-device test:** (a) edge swipe did nothing — gesture navigation
     (`navigation_mode` 2) gives both edges to the system back gesture. Edge strips now use
     `systemGestureExclusion()` (Android honours ≤ 200 dp height per edge → strips 200 dp,
     centred). (b) **That back gesture was forwarded to GameActivity and opened "Quit
     OMORI?"** — `CompanionPresentation.dispatchKeyEvent` now drops BACK from
     `KeyCharacterMap.VIRTUAL_KEYBOARD` (the gesture); real controller keys still forwarded.
     (c) Auto-zoom threshold 7 → 4 dp/tile (FOREST PLAYGROUND at 15 px/tile ≈ 6.5 dp got
     zoomed and cropped).
     **Verified on device (0.0.11, save 2 loaded in memory):** auto-reveal drawing (forced on),
     tap → name tag (BUN), mid-edge swipe MAP → QUESTS, back gesture outside the strip no
     longer opens the quit dialog, map opens un-cropped.
4. **PARTY tab doesn't fit OMORI's vibe.** Idea: show the same stats/visuals as the game's
   pause menu, so the player sees them without pausing (look & feel pass).
   - **BUILT in 0.0.11 (versionCode 16), 2026-11-29**, new file `PartyPanel.kt`. Pause menu
     read live: `Window_OmoMainMenuActorStatus.refresh` draws name (black on light box),
     **EXP bar** = gradient `rgba(51,0,196)` → `rgba(254,145,246)` at
     `(currentExp − currentLevelExp) / (nextLevelExp − currentLevelExp)`, **hidden in world 2**
     (Faraway), then HP/MP bars with "cur/max" right-aligned. Ours: 4 columns in that style
     (own heart/drop icons, colours from the code), plus a black/white-line box with WEAPON,
     CHARM, ATK/DEF/SPD/LUCK, skills + JUICE cost; clam counter (own clam drawing) at the
     bottom. No portraits (game art). Exported: `exp` (−1 in Faraway), `atk/def/agi/luk`,
     `state.gold`. Checked live on save 2: OMORI exp 0.64 (matches the menu), clams 72;
     screenshot matches the menu layout. Player check pending.
   - **Game assets, 0.0.12 (versionCode 17), 2026-11-29** (player: use game assets, just
     never ship them). New `GameAssets.kt`: reads from the player's `www/` at runtime;
     `.rpgmvp` = 16-byte header + PNG with first 16 bytes XOR `$dataSystem.encryptionKey`
     (page sends it once via `omoridsNative.setImageKey`); LRU cache, decoded off the main
     thread (`rememberGameImage`). **Font:** `fonts/OMORI_GAME2.ttf` for the whole second
     screen, text scaled ×1.35 (it draws much smaller than Roboto). **Portraits:**
     `FaceSprite` = the game's `Sprite_OmoMenuStatusFace`: sheet `img/faces/<actor
     .battleStatusFaceName()>` (318 px wide = 3 × 106 px frames; 15 rows OMORI, 11 others),
     row = `actor.statusFaceIndex()` (emotion; 9 = hurt, 10 = victory), 200 ms per frame.
     Shown on PARTY (above the name box, menu-style; clams moved to the tab header) and in
     the battle grid (follows emotion). Verified on device (screenshots, save 2).
   - **Asset review (for later):**
     - Dialogue faces: `$gameMessage.faceName()/faceIndex()`, sheets like
       `MainCharacters_DreamWorld` 424 px wide = 4 × 106 px, frame = index (`i % 4`,
       `floor(i / 4)`) → dialogue backlog + current speaker.
     - Item icons: `img/atlases/item{Weapon,Charms,Consumables,Important}` + `.json` frame
       maps → gear on PARTY, items panel.
     - UI pieces: `img/system/hp_icon`, `mp_icon`, `newtagmenud` (the menu's bar strips),
       `Window_DreamWorld/Faraway/BlackSpace` (window skins) → swap for our drawn versions.
     - Enemy art `img/enemies` → battle enemy cards. Tilesets → a real-tile MAP (big).
5. **New direction: move UI off the top screen.** Declutter the game screen by showing some
   of its UI elements on the second screen instead. Example: the money (clams) display the
   pause/shop screens show — on the bottom screen, maybe only while shopping. Needs a list of
   candidate HUD elements + a way to hide them on top (same patch approach as the options).
   - **First element BUILT in 0.0.11: clams.** Every clam counter is a `Window_Gold`
     (found live: `Scene_Menu`, `Scene_OmoMenuOptions`, `Scene_OmoriItemShop`, `Scene_Shop`
     `.createGoldWindow`, plus `Window_Message`'s `\$` sub-window). New OPTIONS entry
     **"CLAMS: TOP SCREEN / 2ND SCREEN"** (`omoridsClams`, default TOP = like the game; **default
     2ND SCREEN since 0.2.5**, player's choice 2026-11-30 — a saved setting is kept). On
     2ND SCREEN: `Window_Gold.update` keeps `visible = false`; instances are tracked per
     scene, `state.clamsUp` = one is open (`openness > 0`, not closing) → the bottom screen's
     header shows the clam box (PARTY always shows clams). Verified on device with the
     option set in memory: menu counter gone up top, clam box in the bottom header.
     Player check pending.
   - Other candidates (not built; OMORI's overworld has almost no HUD): pause-menu party
     cards (but they're the actor cursor for EQUIP/SKILLS — risky), shop item description/
     price panel, battle status boxes (core to battle — no).

### Next round (player feedback 2026-11-29, after 0.0.12)

Party visuals + font: **player-checked, looks great.** Guiding rule for battle: the companion
must **add info** the game doesn't show, or **declutter** the top screen. A mirror alone is not enough.

6. **Battle screen as 2–3 swipe tabs** (same swipe as traveling).
   - **Emotion chart tab:** show the game's own picture `img/pictures/emotions_guide`
     (640×480, HERO's chart on graph paper). **Hidden until the player has it:** it is item
     **136 "EMOTION CHART"** (`$gameParty.hasItem($dataItems[136])`, found in decrypted
     `Items.json`). Replaces our drawn triangle.
   - The matchup grid stays the main tab, restyled (see 10).
   - **BUILT in 0.0.14 (versionCode 19), 2026-11-29**, together with the battle part of 10.
     Tabs MATCHUPS · CHART (CHART only while `emotionChart` = owns item 136), tap or swipe.
     The drawn triangle is gone; without the item there is no chart at all, as asked.
     CHART = `emotions_guide` fitted in a game window. Verified on device: no tab on save 2,
     tab appears after `gainItem($dataItems[136])` in memory (not saved), picture shows.
7. **Battle actions on the second screen only.** The command menu (ATTACK / SKILL / SNACK / TOY,
   plus the party commands) goes from the top screen to touch buttons on the bottom screen. Art
   already exists: `img/system/BattleCommands_{DreamWorld,Faraway,BlackSpace}` (356×110,
   4 buttons) and `PartyCommands_*`. Needs: hide `Window_ActorCommand`/party command window up
   top (same patch style as clams), plus an app → game path (first two-way feature, see 6.6).
   The controller must keep working. Test target selection and the skill/snack sub-lists. ~1 day.
   - **BUILT in 0.0.15 (versionCode 20), 2026-11-29** (ATTACK/SKILL/SNACK/TOY only; FIGHT/RUN
     party commands stay on top for now). OPTIONS → GENERAL **"BATTLE BUTTONS: TOP SCREEN /
     2ND SCREEN"** (`omoridsBattleCommands`, default 2ND SCREEN). Page: `Window_ActorCommand`
     show/hide calls are recorded (`_omoridsShown`), `update` forces `visible = false` on
     2ND SCREEN — input still works because MV only checks open + active. `battle.commands`
     (while the window is open, active and shown): sheet by var 22 (the sprites' bitmaps
     have no `_url`), cols (`maxCols`), cursor `index`, items + enabled
     (`isBattleCommandDisabled`). Internal names are ATTACK / POWER OF FRIENDSHIP / GUARD /
     ITEMS, the art says ATTACK / SKILL / SNACK / TOY, so we draw the art. App → game, the
     first two-way path: tap → `evaluateJavascript("omorids.tapCommand(i)")` → `select(i)` +
     `processOk()` (game's own OK: sound, buzzer when disabled, handler). Companion: one row
     of the 4 buttons under the battle info (both tabs), selected = white frame + the game's
     `cursor_menu` hand; MATCHUPS scrolls when it doesn't fit. Cursor mirror lags ≤ 250 ms
     (state tick).
     **Verified on device** (troop 14 from save 2 in memory): top screen shows no buttons;
     bottom shows the art with the cursor; tap SKILL → the game opened OMORI's skill list;
     cancel → buttons back; cursor moved in the game to TOY → bottom followed. The active
     member's polaroid lift (0.0.14) also seen working here.
   - **0.0.16 (versionCode 21), 2026-11-29: FIGHT / RUN too.** Same show/hide patch on
     `Window_PartyCommand`; `commandWindow()` returns whichever of the two is waiting.
     Party sheet per `Window_PartyCommand.createCommandSprites`: `PartyCommands_<world>`
     (360×110, frames stacked: FIGHT 0, RUN 1), `PartyCommands_FinalBattle` (1 frame) in
     world 5 / troop 891 retry — that file is not in this game folder, falls back to text.
     State gained `rows`. Black Space RUN block (red hands) is drawn inside the hidden window,
     so on the 2nd screen a blocked RUN tap just does nothing visible. **Verified on device**:
     FIGHT/RUN art on the bottom, nothing up top, tap FIGHT → ATTACK/SKILL/SNACK/TOY.
   - **0.0.16 battle screen rework** (user feedback: polaroids duplicate the top screen;
     "deal ×1 / take ×1" unclear). Polaroids removed. New: an effects window listing only
     members whose emotion changes their stats ("AUBREY ATK×1.3 DEF×0.5"); per enemy, only
     members with an emotion edge, "deals ×1.5 / takes ×0.8" (deals = their attack's damage on
     that enemy, takes = its attack on them); no edge → "No emotion edge: normal damage both
     ways." Acting member's name bright. Verified with OMORI HAPPY, AUBREY ANGRY, bunny SAD.
   - **0.0.17 (versionCode 22), 2026-11-29: three swipe pages** (user's layout). Tab bar
     MATCHUPS | BATTLE | CHART, opens on BATTLE (middle). Swipe left (finger moves left) →
     CHART, only when item 136 is owned; swipe right → MATCHUPS (effects + enemies). BATTLE =
     the buttons big and centred, laid out like the sheet (ATTACK/SKILL/SNACK/TOY 2×2,
     FIGHT/RUN stacked), max 480 dp wide, bigger hand cursor; "…" while the game isn't waiting
     for a command. Pages slide in from their side. **Verified on device**: FIGHT/RUN and
     the 2×2 grid centred, tap FIGHT works, both swipes, CHART after `gainItem(136)` in memory.
   - **0.0.18 (versionCode 23), 2026-11-29: BACK button (= B).** `omorids.cancelWindow()`:
     first active window with a cancel handler of skill / item / enemy / actor (target) /
     actor command (FIGHT/RUN has none). `battle.back` = "skill" | "item" | "target" |
     "command"; `omorids.tapBack()` → that window's `processCancel()` (cancel sound + the
     game's handler). App: `onCommand(-1)` = back. BATTLE page: BACK under the buttons, or
     alone with "Pick a target / skill / snack or toy on the top screen." **Verified on
     device**: ATTACK → target text + BACK → BACK → grid → BACK → FIGHT/RUN.
   - **0.0.19 (versionCode 24), 2026-11-29: turn card** (user: you had to look up to see whose
     move you're choosing; picked "turn card" over a plain name line). Above the buttons on
     BATTLE, while choosing for a member (not at FIGHT/RUN): their portrait (faceset_states
     tile + animated face, same offsets as the game), name, statelist emotion label, stat
     effects, and their edge per visible enemy (deals / takes; "No emotion edge on any foe."
     if none). App-only, uses existing state. **Verified on device**: OMORI HAPPY card with
     two edges; stays during target pick; after OMORI's target → AUBREY ANGRY card.
   - **0.0.20 (versionCode 25), 2026-11-29: turn card pinned to the top** of BATTLE (user: it
     moved down on ATTACK/SKILL/…). Only the part below (buttons ↔ "pick a target" + BACK) is
     centred in the remaining space. **Verified on device**: card at the same y before and
     after ATTACK.
   - **0.0.21 (versionCode 26), 2026-11-29: game-style energy bar, hidden until the game shows
     it** (user just got the bar; an earlier save must not show it). `omorids.energyBar()`
     follows `Scene_Battle._stressBar.visible` (createStressBar: hidden by switch 41 or world
     2/5/6) and sends the background frame + EKG sheet + `_ekgRow`. App draws it like
     Sprite_StressBar: frame of StressBar_<world>, EKG row (290×28 at 20,8) as a 40 px trace
     sweeping at 60 px/s, two-digit count at (320,7). Top-right of the header, 250 dp wide;
     the old pip meter is gone.
     **Atlases:** many system images load from `img/atlases/*` via Atlas Loader.js
     (`$atlasData.source`, from data/Atlas.yaml), and the atlas version can differ from the
     loose file (StressBar_DreamWorld: atlas 360×226 = 5 rows of 45.2; loose file 360×336,
     6 rows). `energy_dw_line` exists only in battleATLAS. Page sends the table once
     (`omoridsNative.setAtlas`); `GameAssets.image()` now checks it first and crops, like the
     game. Battle/party command sheets now come from battleATLAS too.
     **Verified on device**: save 2 with switch 41 off (in memory) → bar top-right matches the
     top screen (colour row, "03"); save 2 as saved (switch 41 on) → `energyBar` null, no bar.
   - **0.0.22–0.0.23, 2026-11-29: OPTIONS spacing fix.** Window_OmoMenuOptionsGeneral draws
     labels at x 100 + i·spacing and the hand at 65 + i·spacing; at the options font (28)
     "TOP SCREEN" is 112 px, so spacing 100 overlapped. CLAMS / BATTLE BUTTONS → 170, FAST
     FORWARD 80 → 100 (hand touched "X1.5"); BATTLE BUTTONS help shortened (ran off the box).
     Verified on device via title → OPTIONS → GENERAL. (Test note: pushing
     Scene_OmoMenuOptions straight from the map crashes in createGoldWindow; open it from
     the title or the pause menu.)
8. **Tap a logged quest → MARI's dialogue about it.** In-game, choosing a quest in MARI's quest
   menu plays her line for it (`setQuestMessageIndex` in CE 63). To find out: which function
   `Scene_OmoriQuest` calls on OK, and if we can run it from the map (message on the top
   screen). Logged quests only, never pending ones. Two-way, like 7.
   - **BUILT in 0.0.24 (versionCode 29), 2026-11-30.** The game's OK handler
     (`Scene_OmoriQuest.onQuestListOk`) shows `$dataQuests.quests[id].text[messageIndex]`, a
     list of language keys (e.g. `XX_QUEST.message_30` = {faceset `MainCharacter_Mari`,
     faceindex 2, text}), first via `$gameMessage.showLanguageMessage`, the rest queued.
     `omorids.playQuestLine(id)` does the same on the map; queued lines are shown from a
     `Scene_Map.update` wrap as soon as the previous message closes (before the player can
     move). Only when `omorids.canTalkToMari()`: Scene_Map, no scene change, no message, no
     event running, nothing queued — exported as `state.canTalk`. App: logged quest cards are
     tappable while `canTalk`; `onQuestLine(id)` → `evaluateJavascript`. **Verified on
     device** (slot 3 loaded in memory, not saved): tap BASIL → MARI's box + face on the top
     screen with her BASIL line; `canTalk` false while it shows, true after.
   - **0.2.1 (versionCode 32), 2026-11-30, player feedback:** (1) the line closed by itself:
     quest lines end in `\^` ("close without input"), which in MARI's menu hands over to her
     standby question; `omorids.showQuestLine` strips `\^` from `$gameMessage._texts`, so the
     player closes it like any message. Verified: still open after 8 s, A closes it. (2) Quest
     cards showed MARI's full line; asked for a short description instead. **None exists** in
     the game's data (`$dataQuests.quests[id]` = world/name/text; language files hold only
     dialogue: `XX_QUEST` 108 MARI lines, `XX_QUEST_TRACKER` 55 tracker lines,
     `XX_BLUE.Quest_Names`). So logged cards show the name only; the MAP objective strip still
     shows the main quest's current line.
12. **Dialogue backlog on Select** (decided in 11.17: "yes, and it must look good").
    **BUILT in 0.2.1–0.2.2 (versionCode 32–33), 2026-11-30.** Recording: `Window_Message.startMessage`
    wrap → `omorids.recordMessage()`: `$gameMessage.allText()` through the game's converter;
    speaker = the `\x1bn<NAME>` name-box code (YEP message macros: `\mar` → `\n<MARI>`), text =
    `cleanText` (now also strips `<br>`/`<brl>`), face = `faceName()`/`faceIndex()`. Last 40 kept,
    duplicates of the previous line skipped, cleared on `DataManager.loadGame` /
    `setupNewGame`; `state.backlog` = last 30. Select: `ThorPad.onSelect` (consumed, never
    forwarded; OMORI's "tab" mapping is unused) toggles a flag in GameActivity; the
    Presentation shows `BacklogScreen` over any context. Look: OMORI's message (black box,
    white frame), name tag above, face box right (img/faces, 106 px cells), highlights in
    yellow; newest at the bottom (`reverseLayout` + `Alignment.Bottom`, 0.2.2 fix), CLOSE button.
    **Verified on device** (slot 3 in memory): 4 real lines (MARI, AUBREY, KEL, HERO) with
    their faces and B.E.D. highlights; empty state "No dialogue yet."; Select opens/closes.
    Test note: `XX_QUEST_TRACKER` entries name faces like `05_MARI_OW` that exist in neither
    `img/faces` nor an atlas; showing them raw hangs Window_Message (`updateLoading` waits on
    the face forever). The game's own event never does that; don't use them in tests.
13. **Auto text (auto-advance dialogue)** (11.17: "yes, later").
    **BUILT in 0.2.3 (versionCode 34), 2026-11-30.** OPTIONS → GENERAL **"AUTO TEXT: OFF / SLOW
    / NORMAL / FAST"** (`omoridsAutoText`, default OFF, spacing 130). `Window_Message.isTriggered`
    wrap (the same hook Olivia_SkipCutscene uses): while `pause` (page end or a `\!` wait) and no
    sub-window is active, report a press after `clamp(45 + 1.6·len, 60, 480)` frames × rate
    (1.5 / 1 / 0.6), len = `$gameMessage.allText()` length. Choices are never auto-answered.
    Help text points to the backlog (Select). **Verified on device** (FAST set in memory):
    4 lines played through with no input, ~3–4 s each; OPTIONS row fits.
14. **SNACKs from the 2nd screen** (11.17: "using items from the bottom screen").
    **BUILT in 0.2.7 (versionCode 38), 2026-11-30.** Same flow as OMORI's item menu
    (Scene_OmoMenuItem → Scene_ItemBase): user = movable member with the best `pha`;
    `Game_Action.setItemObject`; targets = the chosen member, or the whole party when
    `isForAll`; refused with the buzzer when no target would change (`testApply`, e.g. full
    HEART); `user.useItem` consumes it; `apply` × `numRepeats` + `applyGlobal`; the menu's heal
    SE by animationId (212/114 heart, 213 juice). List = SNACK category
    (`isConsumableItem`, not `HideInMenu`) that `user.canUse` (menu occasion); items the menu
    special-cases (`Bestiary`, `AlbumGroup`, `NoTarget`, `BeforeApplyEval`) are left to the
    game. Only while `canUseItems` (Scene_Map, no event, no message, no scene change).
    `state.snacks` / `canUseItems` / `lastUse` {seq, item, ok, results [name, hp, mp deltas]}.
    App: PARTY → tap a member → "SNACKS FOR <NAME>" sheet: portrait + live HEART/JUICE, snack
    rows (icon, name, ALL tag, description, ×count), result line ("TOFU: AUBREY +5 HEART").
    **Verified on device** (slot 3 in memory, AUBREY's HEART lowered in memory): TOFU 17→22,
    consumed; full-HEART KEL → refused, not consumed. Gear swap with stat preview (same
    11.17 line) not built yet: separate step.
15. **Gear swap with stat preview** (11.17, party & gear).
    **BUILT in 0.2.8 (versionCode 39), 2026-11-30.** Same rules as OMORI's equip menu
    (Omori Main Menu - Scene Equip.js): slots 0/1 named by `$dataSystem.equipTypes`; locked when
    `!isEquipChangeOk(slot)` or `isEquipTypeLocked(etype)` (OMORI's SHINY KNIFE is locked);
    choices = `$gameParty.equipItems()` with the slot's `etypeId` that the member `canEquip`,
    plus REMOVE (the menu lists null); preview = `JsonEx.makeDeepCopy` + `forceChangeEquip`,
    stats = the menu's `_params` [0,1,2,3,6,7,[100,8]] with its names (HEART/JUICE overrides),
    green #69ff90 up / red #ff2b2b down; equip = `changeEquip` (swaps with the bag) +
    `SoundManager.playEquip`, only while `canUseItems`. `state.gear` all the time; the preview
    only on request (`omorids.previewEquip` → `state.equipPreview`, matched by actor/slot/key).
    App: the member sheet on PARTY has SNACKS | GEAR; GEAR = slot boxes (current item),
    choice rows (icon, name, description, count), preview grid + EQUIP. **Verified on device**
    (slot 3 in memory, nothing saved): HECTOR off KEL (REMOVE → EQUIP) then onto HERO; a weapon
    given in memory showed JUICE 25→35 and ATTACK 9→19 in green.
16. **Rumble** (11.17: "Rumble: yes").
    **BUILT in 0.2.9 (versionCode 40), 2026-11-30.** Hardware: the Thor's motor is Android's
    default vibrator (dumpsys vibrator_manager: id 0, AMPLITUDE_CONTROL, prebaked CLICK/THUD/
    HEAVY_CLICK); the "Odin Controller" input device has no vibrator of its own. OMORI has no
    rumble code (only "vibrate" in a name filter). OPTIONS → **"RUMBLE: OFF / LIGHT / STRONG"**
    (`omoridsRumble`, default LIGHT, scale 0.6 / 1). Triggers (`omorids.rumble(ms, amp)` →
    `omoridsNative.rumble` → `VibrationEffect.createOneShot`, AudioAttributes USAGE_GAME,
    VIBRATE permission): party member hit (`Game_Actor.performDamage`, 70 + 250·ratio ms,
    110 + 145·ratio amp, ratio = hpDamage / mhp); screen shakes (`Game_Screen.startShake`,
    duration·16.7 ms, 50 + 20·power amp) — skipped for 150 ms after a hit, because OMORI's
    actor performDamage itself shakes (5,5,10); KO in battle (`performCollapse`, 320 ms, 255).
    **Verified on device** (test battle from save 2): 15-HEART hit on AUBREY → 177 ms at 0.40,
    shake (8,5,30) → 501 ms at 0.49, in dumpsys vibrator_manager for our uid; no double pulse.
17. **Faraway day card** (11.16 #5; scoped to the card by the player, errands skipped).
    **BUILT in 0.2.10 (versionCode 41), 2026-11-30.** Shown under the MAP in Faraway (var 22 = 2):
    the save menu's chapter text + DAY / SUNSET / NIGHT with a drawn sun / horizon / moon.
    - **Day:** var 23 "Save Menu Chapter" is only written by CE3 "★ Picnic Save" just before a
      save, so it lags. `omorids.liveChapter()` runs CE3's own tree live: sw 222 → ???, var 1101
      = 1 → MOVING DAY, sw 1057 → ONE DAY LEFT (??? on maps 356/380), sw 1222 → ONE DAY LEFT,
      sw 1112 → TWO DAYS LEFT, sw 995 → THREE DAYS LEFT, else PROLOGUE; text through
      `XX_BLUE.Chapter_Names` (translated, like the save menu).
    - **Time of day:** Faraway map editor names carry it ("PLAYER'S HOUSE (SUNSET)", "HOBBEEZ
      (NIGHT)"); streets don't (children of "FARAWAY TOWN (DAY + SUNSET)"), so: own suffix →
      parent's → sw 464 "FA NIGHT" → sw 159 "IS IT SUNSET" → DAY. Both switches are only used
      in map events (scan of all 518 maps, decrypted in memory, nothing written).
    - **Errands: not built.** Faraway has no quest log; errands exist only as ~140 "Q- … (Start)
      / (End)" switches with dev labels, some pairs incomplete. Would need our own names per
      errand; revisit once the player reaches Faraway.
    - **Verified on device** (slot 3 in memory, flags set by hand, never saved): every chapter
      branch, phase for maps 14/18/78/83/63/13/22 + street fallbacks, screenshots of all three
      phases in the Faraway skin, card gone when var 22 = 1. Real Faraway play still unchecked.
18. **Sidebar styles + clock & battery** (11.16 options #1, 11.17 "sidebar styles: yes";
    App/platform "clock/battery in the sidebar").
    **BUILT in 0.2.11 (versionCode 42), 2026-11-30**, all in omorids.js 1c (DOM layers behind /
    beside the game canvas; page is 833×469 CSS px, game 625 px wide → 104 px per sidebar).
    - OPTIONS **"SIDEBARS: BLUR / WORLD / BLACK"** (`omoridsSidebars`, default BLUR = the old
      ambient fill; its per-frame copy stops when not BLUR). WORLD = our own CSS patterns, no
      game art, by var 22: Headspace pastel sky + chalk dots (dimmed), Faraway olive hatching,
      Black Space (3–5) faint grid + vignette. White Space has no world value of its own → pastel.
    - OPTIONS **"CLOCK & BATTERY: OFF / ON"** (`omoridsClock`, default ON): time + drawn
      battery (green while charging, red ≤ 15 %) top of the left sidebar, in OMORI_GAME2.
      WebView has no Battery Status API → `omoridsNative.sidebarInfo()` (BatteryManager
      capacity / isCharging + `DateFormat.is24HourFormat`). Hidden when there are no sidebars.
    - **Verified on device:** screenshots of BLUR, WORLD in all three worlds, BLACK; clock
      "11:49" (device is 12 h) + 88 %; OPTIONS list (12 entries) scrolls without overlap.
9. **FOE FACTS! journal tab (later).** Item **128 "FOE FACTS!"**, note `<Bestiary>`. Hidden until
   `hasItem($dataItems[128])`. To find out: the bestiary plugin's data (which foes are seen,
   the text per foe), then show it on the second screen with `img/enemies` art.
   - **BUILT in 0.2.3–0.2.4 (versionCode 34–35), 2026-11-30.** Source: Omori Bestiary.js +
     `languages/en/Bestiary.yaml` (85 entries: name, `conditionalNames` by switches, `text`
     with "- NAME" signed notes, `conditionalText` lines unlocked by switches, `background`
     battleback, `listIndex` order, `character`). Seen = `$gameParty._defeatedEnemies`, which
     the game fills when a foe *appears* in battle (die/appear/onBattleStart), not only on
     defeat. `omorids.foes()` (cached by seen list + the relevant switches): only met foes, in
     listIndex order; names via the game's own `Window_OmoBestiaryEnemyList.enemyName`;
     conditional lines inserted like `onEnemyListOk`; art from
     `$dataEnemies[id]._sideviewBattler` (YED: filename → `img/sv_actors/`, sizes, motion
     `other` else `walk` → row, frames); bg `img/battlebacks1/<name>`. 0.2.4: the journal's
     hard line breaks (made for its narrow window) joined within each note, blank lines
     kept. App: tab **FOES** only while `state.foes` exists (item owned); list with the
     game's hand + "n / 85 FILED", entry = battleback + animated battle sprite + name tag,
     notes in a scrolling game window. **Verified on device** (slot 3 in memory, item given
     in memory): 2 of 85 (LOST SPROUT MOLE, BOSS), both pictures and notes; tab hidden
     without the item. The other 3 seen ids (950/940/945) have no journal entry.
10. **Look & feel pass on the rest of the companion** (review 2026-11-29; game UI files checked
    in `img/system`, all `.rpgmvp`, same loader as the portraits):
    - **Window skins everywhere:** `Window_DreamWorld` (purple fill, white frame),
      `Window_Faraway` (olive, cream frame), `Window_BlackSpace`, chosen by world. One
      `GameWindow` composable that draws the 9-slice frame and replaces every grey card
      (quest cards, objective strip, legend, battle rows). Biggest win, ~1–2 h.
      **BUILT in 0.0.13 (versionCode 18), 2026-11-29**, new file `GameWindow.kt`. Facts from
      the game: OMORI's `Window._refreshFrame` (Archeia_CoreChanges.js) tiles 24 px corners/
      edges from the skin's frame area (96,0)-(192,96); edge bands are uniform (checked per
      pixel), so we stretch. Frame = 1 px fill, 3 px line. `standardBackOpacity` = 255
      (Omori BASE.js). Skin by var 22: ≤ 1 DreamWorld, 2 Faraway, ≥ 3 BlackSpace (same split
      as the battle command art). Text = palette line colour, dim text own pick. 1 game px =
      1 dp; small boxes crop corners (1:1) instead of scaling. Fallback (image not loaded yet):
      the same layout drawn in the palette colours. Applied to: tab bar (selected tab
      inverted), map-name box, MAP frame around the sketchbook page, objective strip, quest
      cards (badges square), battle party rows (acting member gets the game's `cursor_menu`
      hand instead of a white border), waiting screen. PARTY left as is (player liked it).
      Verified on device (save 2 in memory): MAP, QUESTS, PARTY screenshots; frame pixels
      match the skin (2 px gap, 7 px line on screen). Battle rows not seen in a real fight yet.
    - **Battle:** party rows → the game's `player_box` (polaroid card: face, name bar,
      heart/juice rows) and `enemy_box`. Energy → `StressBar_*` art. Enemy names → small
      `img/enemies` sprite. Emotion chips → the colours/font the game uses. ~2–3 h.
      **BUILT in 0.0.14 (versionCode 19), 2026-11-29.** Read from Omori Battle System.js:
      the game's polaroid = `faceset_states` tile (100 px, 4 per row, index
      `actor.statusBackIndex()` = state meta `StateBackIndex`) at (7,17), face at (4,15)
      masked to (7,25,100,92), `player_box` over it, `statelist` label (134×24 rows, index
      `statusListIndex()` = state meta `World_<w>_StateListIndex` / `StateListIndex`)
      centred at (57,14). Ours draws exactly that, scaled to the column width; the HP/JUICE
      panel is covered with name + changed stats (the game shows HP/JUICE already). Active
      member's card lifts 8 dp (the game slides it up). Enemies: one window row each, with
      the battle sprite (YED sideview sheet from the live `Sprite_Enemy._mainSprite`: path,
      frame size, motion row = emotion row, frames from `<Sideview Battler Frames>`),
      name, `statelist` label (same rule applied to enemies), then deal/take multipliers lined
      up under each card. Energy stays our meter in a game window (StressBar art skipped:
      the code reads 5 rows of 67.2 px from a 6×56 px sheet, unclear). New exports:
      `party[].label/back`, `enemies[].label/art`, `emotionChart`. Verified on device with
      troop 14 started from save 2 in memory, emotions added by script: ECSTATIC/ANGRY
      backgrounds + labels, SAD/ANGRY enemy sprites + labels, multipliers. Not seen yet: the
      lift during a real turn, 3–4 enemies, Faraway/Black Space battles.
    - **QUESTS:** list styled like MARI's quest menu: `img/system/quest` bubble icons (open,
      done, new), a MARI face from `img/faces` in the header. ~1 h.
      **BUILT in 0.0.24.** `img/system/quest` turned out to be the map's speech-bubble
      markers, not menu art, so not used. Header window = MARI's face
      (`img/faces/MainCharacter_Mari`, 106 px cells, 4 per row) + the menu's own header text
      (`getPluginText('questMenu','header')` = "MARI'S ADVICE") + "Tap a quest to hear MARI's
      advice." Groups INCOMPLETE / COMPLETE (`questStates`) in the menu's colours
      (Window_OmoriQuestTypes: rgba(228,50,14) / rgba(0,161,4)); OPEN/DONE badges dropped,
      MAIN/NEW kept.
    - **Tab bar + cursor:** the game's `cursor_menu` hand next to the selected tab, tab
      labels in the window-skin box. ~30 min.
      **BUILT in 0.0.24:** `GameTabBar` (GameWindow.kt), used by traveling and battle. Hand
      slot reserved on every tab; battle energy bar now `widthIn(max = 220.dp)` so the header
      fits with CHART.
    - **Icons:** `hp_icon`/`mp_icon` replace our drawn heart/drop; weapon/charm icons from
      `itemWeapon`/`itemCharms` atlases on PARTY. ~1 h.
      **BUILT in 0.0.24–0.0.25:** `hp_icon`/`mp_icon` (16×16 loose files) on HEART/JUICE and
      skill costs; gear icons the way `Window_Base.drawItemIcon` does it
      (`DataManager.getItemIconGraphicsData`: itemWeapons 9×5, itemCharms 7×13, cell =
      IconIndex), exported as `weaponIcon`/`charmIcon`. 0.0.25: icons 14 dp and two spacers
      removed, the third skill was cut off.
    - **Keep the MAP sketchbook look:** it already matches the emotion chart's graph-paper
      drawing style. Only the frame/legend get the window skin.
    - **Waiting screen** (`StatusScreen`, still a debug list) → game-styled "waiting for
      OMORI…" card. ~20 min.
      **BUILT in 0.0.24:** one centred game window, "OMORI-DS" + "Waiting for OMORI…" /
      "Load a save to begin." (title) / "Choosing a save…" (file screen).
    - All of the above **verified on device** 2026-11-30 (screenshots of title, MAP, QUESTS,
      PARTY, battle header).
11. **Cocoon launcher integration (look into later).** The player uses Cocoon on the Thor;
    goal: Cocoon treats our app as OMORI, so its scraping (art, metadata) works. Not
    researched yet, nothing confirmed. To find out how Cocoon matches Android apps
    (package name? a user-editable game entry? a per-app scrape override?). Changing our
    package id to the Steam one isn't possible (OMORI has no Android package), so the likely
    route is a manual match/override in Cocoon. Check Cocoon's docs/settings first.
    - **Researched 2026-11-30 (Cocoon wiki + release notes):** Cocoon's "Android Games" smart
      folder "automatically finds installed games, excludes non-game apps" (how it decides is
      not documented). Android Games is a scraping platform (IGDB / LaunchBox / SteamGridDB),
      matching on the **title**; package names are never mentioned. Manual route (wiki): Y →
      Edit App → change name / artwork / "track them as games" / assign a platform; then Scrape
      Game from the Edit menu, and "change the search title if Cocoon finds the wrong game".
      Steam's `.steamappid` tag files are for Steam only.
    - **0.2.6 (versionCode 37):** manifest now has `android:appCategory="game"` +
      `android:isGame="true"` (the standard Android "this is a game" signals; checked in the
      built APK with aapt2: appCategory=0 = CATEGORY_GAME, isGame=true).
      **Player-checked 2026-11-30: "works well enough" — step closed for now.** Revisit only
      if scraping/matching needs more (e.g. a Cocoon-side override).

---

## 1. TL;DR

- **OMORI is an RPG Maker MV game running on NW.js** (Chromium + Node.js).
  All game logic is JavaScript, and it is easily the most moddable engine
  in our project family.
- **On the Thor it already runs**: Windows build, DroidDeck Proton 11, top
  screen. The bottom screen (display 4, 1080×1240) is free.
- **Bridge is easier than any previous project.** A OneLoader mod is a plain
  JS plugin with Node.js access (`require('fs')`), so it can write
  `Z:\storage\emulated\0\OmoriDS\state.json` exactly like GKDS does.
  It *might* even serve a localhost WebSocket for push updates and two-way
  commands (unverified, Phase 0 spike).
- **Context switching is cheap to detect.** RPG Maker exposes scene, battle,
  message box, running event and map ID as plain globals. A PokeDaisy-style
  "screen follows what you're doing" companion fits naturally.
- **Biggest design constraint is spoilers, not tech.** OMORI is a story game
  with a major late twist. The companion must never show what the game hasn't.

---

## 2. What we learned from our own projects (carry-over)

1. **Ground truth in the mod, display logic in the app.**
2. **Verify on live data, never guess at an API.**
3. **Torn reads happen**: write temp file + rename; app retries on parse failure.
4. **Compose `remember` keys = narrow fields**, never the whole state object.
5. **Mod changes need a full game restart.** Say so on every deploy.

DroidDeck-specific (from DS-Graveyard, proven):
- Wine's `Z:` = proot `/`, which bind-mounts the real sdcard. **No root at
  runtime**, the app just needs "All files access".
- Root only for one-time setup: putting files inside DroidDeck's private
  storage.

---

## 3. What other companions taught us

**PokeDaisy** (GBA Pokémon, built for the Thor):
- The companion **follows the game state**: party, battle, map, Pokédex,
  inventory, guide. Reads emulator memory.
- Creator's rules worth copying verbatim: *"Everything can be turned off so
  each player chooses how they want to play"* and *"the companion disappears
  into the experience"* (it styles itself like the game's own menus).
- Spoiler-conscious guide built from the game's own data.

**Peanuts Native** (Switch ports, Thor-first): bottom screen becomes a live
**map or party panel**, interactive overlays with haptics.

**stardew-thor-dual-screen** (from Mistria research): *"It adds, it never
duplicates."* No mirrored HUD, no free items, no revealing what the game hides.

---

## 4. OMORI facts

### 4.1 The game

- 2020 psychological horror RPG by OMOCAT. JRPG-style turn-based combat.
- **Two main worlds**, swapped as the story goes:
  - **Headspace** (dream world): colorful, playable as OMORI with AUBREY, KEL,
    HERO. Combat, dungeons, side quests, clams (currency), Mari's picnic
    (save + heal), watermelons, mailboxes, Toys/Snacks/Charms.
  - **Faraway Town** (real world): playable as SUNNY. Story days, day/sunset
    phases, lots of NPC dialogue and side quests, few fights.
  - Plus special spaces (White Space, Black Space…) — treat as spoilers.
- **Combat core = emotions.** Each fighter has an emotion with 3 tiers
  (e.g. Happy → Ecstatic → Manic). Triangle: **Happy beats Angry, Angry beats
  Sad, Sad beats Happy.** Each emotion changes stats (Happy: +speed/luck,
  −hit; Sad: +defense, damage goes to JUICE; Angry: +attack, −defense).
  Party shares an **ENERGY** bar for follow-up attacks.
- HP + JUICE (mana). Skills per character. Bestiary text exists in the game
  files (`languages/en/Bestiary.HERO`) — whether it's player-facing needs a
  check.

### 4.2 How it runs on the Thor (checked live, 2026-11-28)

| What | Finding |
|---|---|
| Host | DroidDeck `com.droiddeck.launcher`, `DroidDeck-Proton 11-12.6` |
| Build | **Windows** `OMORI.exe` (NW.js), Steam AppId **1150690** |
| Game path | `/data/data/com.droiddeck.launcher/files/linuxfs/root/.local/share/Steam/steamapps/common/OMORI/` (owner `u0_a192`, root to reach) |
| Processes | `OMORI.exe` browser (~690 MB RSS) + renderer (~860 MB) + crashpad |
| Screen | Game on **display 0** (1080×1920 panel). Display 4 "Screen-2" 1080×1240, free |
| Window | `package.json`: 640×480, `--limit-fps=60` |
| Saves | `www/save/` — RPG Maker local mode, only `config.rpgsave` so far |
| Mods | **No `www/mods`** → OneLoader not installed yet |
| Node in game | `node.dll` present, plus `greenworks-*.node` native addons loaded from `js/libs` → Node integration is on (strong evidence, not yet proven by our own code) |

### 4.3 Architecture of the game

- Boot: `www/index.html` → pixi.js → `rpg_core/managers/objects/scenes/
  sprites/windows.js` → `plugins.js` → `main.js` (`SceneManager.run(Scene_Boot)`).
- **Everything is encrypted**: 172 plugins as `.OMORI`, data (`Actors`,
  `Items`, `MapXXX`…) as `.KEL`, maps as `.AUBREY`, dialogue YAML as `.HERO`,
  `Atlas.PLUTO`. Steam passes the decryption key as a launch argument.
  **OneLoader handles decryption** and lets mods add/replace files on top.
- Plugin groups are visible by name: `BATTLE`, `BATTLE_CORE`, `CORE`,
  `EVENTER`, `ITEMS`, `MAP`, `MAP_MOVEMENT`, `MENU`, `MESSAGE`…
- Dialogue lives in YAML (`languages/en/*.HERO`): one file per cutscene,
  per side quest, per NPC area. The file names alone show the whole
  structure (e.g. `sidequest_farawaytown_*`, `XX_QUEST_TRACKER`).
- **At runtime everything is already decrypted in memory** as standard RPG
  Maker globals: `$dataActors`, `$dataItems`, `$dataSkills`, `$dataStates`,
  `$dataEnemies`, `$dataMapInfos`, `$gameParty`, `$gameTroop`,
  `$gameSwitches`, `$gameVariables`, `$gameMap`, `$gameMessage`.
  Our mod reads these. No decryption code of our own needed.

### 4.4 Modding

- **OneLoader** (rphsoftware): the standard loader, drop-in over the game
  folder. Mods = folder or zip in `www/mods/`, each with a `mod.json`
  (`manifestVersion`, `id`, `name`, `version`, `files`). Writes
  `latest.log` in the game folder. Flags: `--no-mods` (safe mode).
- OneLoader's older ancestor GOMORI documents that a plugin that doesn't
  replace an existing one loads as a new plugin. Exact `files` keys for a
  JS plugin: check the schema `rph.space/oneloader.manifestv1.schema.json`.
- Install = extract release zip into the game folder, overwrite. On the
  Thor that means a root copy into DroidDeck's storage, once.

### 4.5 Findings from the decrypted plugins (2026-11-28)

The files were decrypted locally for research only. They live in the session
scratchpad and never go into a repo. Method, from OneLoader's MIT
`encryption.js`: AES-256-CTR, key = the Steam launch argument, IV = the
first 16 bytes of each file. Pulled from this device: 172 plugins plus
the key data files.

| System | Where it lives | Use for us |
|---|---|---|
| World | `$gameVariables.value(22)` (see section 5). Also saved per save file as `info.worldIndex` | Theme switching, spoiler gating |
| Emotions | States 6–20: HAPPY/ECSTATIC/MANIC, SAD/DEPRESSED/MISERABLE, ANGRY/ENRAGED/FURIOUS, AFRAID/PANIC/STRESSED OUT | Battle screen |
| Energy | `$gameParty.stressEnergyCount` (0–10, starts at 3) | Follow-up availability |
| Quests | `$gameParty._questList` → `{id, world, complete}`. The game only adds a quest once the player has it | Quest list, **spoiler-safe for free** |
| Bestiary | `$gameParty._defeatedEnemies` (ids) | Enemy cards unlock on defeat, **spoiler-safe for free** |
| Photo album | `Game_Party.albumHasPicture(album, index)` etc. | Album progress |
| Battle input | `BattleManager.inputtingAction().setSkill(id)`, `Scene_Battle.selectNextCommand()`, skill/item/enemy windows with `ok` handlers | Touch battle commands |
| Equip | `actor.changeEquip(slot, item)` (used by the game's own equip menu) | Charm/weapon swap |
| Own scenes | `Scene_OmoriQuest`, `Scene_OmoriBestiary`, photo album, item, equip, skill | Open the game's menu with one tap |
| Mouse | `DisableMouse.js` blanks `TouchInput._onMouseDown`, so the game ignores the mouse | Touch must go through our bridge, not Wine mouse events |
| Cutscene skip | `Olivia_SkipCutscene.js`: hold Cancel on scenes that have a `<Enable Skip>` label | "Hold to skip" button |
| Minigames | `YIN - Minigame - *` (Blackjack, Snake, SpaceInvaders, PizzaDelivery, PetRocks…) | Context screens later |

---

## 5. Detecting what the player is doing

All raw signals exported by the mod; the app decides the screen.

| Signal | Source (standard RPG Maker MV) | Confidence |
|---|---|---|
| Scene | `SceneManager._scene.constructor.name` (`Scene_Map`, `Scene_Battle`, `Scene_Title`, `Scene_Gameover`, OMORI's custom menu scene) | High |
| In battle | `$gameParty.inBattle()`, `BattleManager._phase` | High |
| Dialogue | `$gameMessage.isBusy()`, `isChoice()`, speaker via OMORI's message plugin | Medium (speaker name = custom plugin) |
| Cutscene | `$gameMap.isEventRunning()` while no message is open | Medium |
| Map / area | `$gameMap.mapId()` → `$dataMapInfos` name + parent folder | High |
| World | **`$gameVariables.value(22)`** — named "World Value (WS/FA/DW/BS)" in `System.json`. 1 = Dream World (also the default for 0), 2 = Faraway, 3/4 = Black Space, 5 = a final-battle mode (spoiler), 6 = unknown | High (read from the decrypted code, section 4.5) |
| Moving | player position changing, no event running | High |

App-side state machine: `title → traveling ⇄ dialogue ⇄ cutscene ⇄ battle`,
crossed with `world = headspace | faraway | special`. A short debounce
(~400 ms) stops the screen flickering between a line of dialogue and a step.

---

## 6. Companion ideas, per context

Guiding rules (from section 3):
1. **It adds, it never duplicates.** No HP bars that are already on screen.
2. **Spoiler-safe by construction.** Only show things the save has seen
   (visited maps, met enemies, owned items). Special spaces → companion goes
   quiet.
3. **Quiet is a valid state.** Dialogue and cutscenes get a calm screen,
   not a busy one.
4. **Look like the world you're in.** Headspace = pastel, sketchy; Faraway =
   muted, day/sunset tint; White Space = plain white, nearly empty.
5. **Everything toggleable.**

### 6.1 Battle (Headspace) — the strongest screen

```
┌──────────────────────────────────────┐
│  EMOTION CHART                        │
│      HAPPY ──beats──▶ ANGRY           │
│        ▲                 │            │
│      beats            beats           │
│        │                 ▼            │
│       SAD ◀───────────────            │
├──────────────────────────────────────┤
│ OMORI  SAD      DEF↑ dmg→JUICE        │
│ AUBREY ANGRY    ATK↑ DEF↓   ▶ vs SAD  │
│ KEL    HAPPY    SPD↑ LCK↑   ✕ vs SAD  │
│ HERO   NEUTRAL                        │
├──────────────────────────────────────┤
│ SPROUT MOLE (SAD)  — weak to ANGRY    │
│ "Bestiary" line once encountered      │
└──────────────────────────────────────┘
```
- Matchup arrows: who has the advantage on which enemy *right now*.
- Exact stat modifiers per emotion tier (the game only shows a face).
- Enemy card only after first encounter (spoiler rule).
- Later: turn-order preview, follow-up options available at current ENERGY.

### 6.2 Traveling — Headspace

- **Area card**: area name, picnic/save spots seen here, watermelons found.
- **Quest list**: side quests started/done (from switches/variables, names
  from the game's own quest tracker text).
- **Party at a glance**: equipped weapon + charm per member, skills learned
  (useful because the in-game menu is several button presses deep).
- Clams count, notable toys/snacks.

### 6.3 Traveling — Faraway Town

- **Day card**: Day N, day/sunset, big sketchy "DAY 2" header. Muted palette.
- **Errands for today**: real-world side quests open/done
  (`sidequest_farawaytown_*` maps one-to-one onto quests).
- **Photo album progress** (album text exists in `ALBUM.HERO`) — shown only
  as photos the player has collected.
- No party/combat panels here — SUNNY alone, mostly a story stretch.

### 6.4 Dialogue / cutscene

- Default: **calm screen** — area name + speaker portrait-free name tag.
- Option: **backlog** — the last ~20 lines with speaker names, scrollable by
  touch (RPG Maker has no built-in backlog; this is a real addition).
- Choices: never preview outcomes.

### 6.5 Menus, title, game over

- Title: last save summary (play time, area, day).
- Game over: nothing, or a single line. Respect the mood.
- Special spaces (White Space, Black Space…): plain screen in the space's
  color. Possibly the most atmospheric thing the companion does.

### 6.6 Two-way: app → game

**Yes, possible, and simpler than Mistria.** The mod is plain JS with Node,
so it can poll a `commands.json` cheaply (`fs.statSync` mtime check every
~100 ms) and run each command *through the game's own functions*. Same
protocol as Mistria-DS: app writes `{seq, cmd, args}`, mod acks
`{seq, ok, err}` in the next `state.json`.

Two ways to execute a command:
- **A. Drive the game's own windows** (preferred): select index *i* in the
  open skill/choice/item window and call its `processOk()`. The game's UI,
  sounds and rules stay in charge, and nothing gets out of sync.
- **B. Call game functions directly** (`actor.changeEquip`,
  `SceneManager.push(Scene_OmoriQuest)`), only on a safe scene
  (`Scene_Map`, no event running, no message open). The mod refuses
  anything else and returns `err: "busy"`.

Interaction ideas, ranked by value ÷ effort:

| # | Interaction | Context | How | Effort |
|---|---|---|---|---|
| 1 | **Tap a dialogue choice** | Dialogue | Choice window: select + `processOk` | Small |
| 2 | **Open the game's quest log / bestiary / album with one tap** | Traveling | `SceneManager.push` on idle map | Small |
| 3 | **Touch battle commands**: pick skill → see full description, JUICE cost, emotion effect → tap target | Battle | Drive the battle windows (A) | Medium, highest value |
| 4 | **Charm & weapon swap** from a party screen, with stat diff preview | Traveling (Headspace) | `actor.changeEquip` (B) | Medium |
| 5 | **Tap-to-walk** on a schematic map drawn from passability data (no game art) | Traveling | RPG Maker's built-in `$gameTemp.setDestination(x, y)` | Medium, **needs testing** (mouse is disabled, but destination-walk may still work) |

Later / maybe: "hold to skip cutscene" button, snack use out of battle,
text-speed toggle.

**Won't do (cheats, or could break the story):** teleporting, adding items or
clams, editing switches/variables, saving outside Mari's picnics,
auto-battle.

---

## 7. Routes

### Primary: OneLoader mod + JSON file bridge
- `Mod/omori-ds/mod.json` + one JS plugin.
- On an interval (e.g. every 250 ms, write only if changed) build a state
  object and `fs.writeFileSync(tmp)` + `fs.renameSync` to
  `Z:\storage\emulated\0\OmoriDS\state.json`.
- On boot, export static `gamedata.json` (actor/state/skill/item/enemy/map
  names) **from the player's own decrypted game at runtime** — nothing from
  the game ships in the APK, same model as GKDS `gamedata.json`.

### Upgrade: localhost WebSocket (Phase 0 spike)
- Node `http`/`net` in the mod listens on `127.0.0.1:<port>`. proot shares
  Android's network namespace, so the app *should* reach it. Gives push
  updates (no polling) and a natural channel for commands.
- Fall back to the file bridge if Wine/proot blocks it.

### Setup step inside the app (OneLoader + our mod)

Feasible. The Thor is rooted (Magisk), and BOICA already shells out to `su`.
OneLoader is **MIT** (v1.5, 2025-04-06, 191 KB zip), so the APK can bundle
it with its license file.

Setup screen flow:
1. **Check root**: `su -c id`. No root → show manual instructions instead.
2. **Find the game**: default DroidDeck path (section 4.2). Also parse
   Steam's `libraryfolders.vdf` in case of a second library.
3. **Detect state**: OneLoader present (`www/modloader/` exists)?
   Our mod present, and which version (`www/mods/omori-ds/mod.json`)?
   Game running (`OMORI.exe` in `ps`)? → refuse until it's closed.
4. **Install**: back up `www/index.html` → `index.html.omorids-orig`
   (OneLoader replaces it). Unzip OneLoader + our mod from APK assets into
   app cache, then `su -c cp -r` into the game folder, `chown` to the
   folder's owner (read with `stat`, currently `u0_a192`, never hardcoded),
   `chmod`.
5. **Verify**: "Start OMORI now". The app waits for the mod's first
   `state.json` → "Bridge OK ✓". Fails → show the tail of OneLoader's
   `latest.log`.

Extras for free:
- **"Update mod" button**: the same step pushes newer mod versions. This
  replaces our manual `adb push` routine.
- **Repair**: a Steam file check or game update restores the original
  `index.html` and silently disables OneLoader. The app detects
  "modloader folder present but index.html is original" and offers a
  one-tap reinstall.
- **Uninstall**: restore the backup, remove `www/modloader` and our mod.

Open questions for Phase 0: OneLoader's first-run behaviour under Proton,
and whether its built-in updater (it checks online) needs disabling.

### Fallback: save-file reader, no mod
- Read `www/save/fileN.rpgsave` (LZ-string JSON). Only updates on save, so
  no live context. Last resort.

---

## 8. Phases

### Phase 0 — Feasibility spikes (gate: no app code until 0.1–0.4 pass)

| # | Spike | Pass when |
|---|---|---|
| 0.1 | OneLoader installs + boots under DroidDeck Proton | `latest.log` lists mods, game plays normally |
| 0.2 | Hello mod writes `Z:\storage\emulated\0\OmoriDS\hello.json` | File readable from Android with no root |
| 0.3 | Context signals live | Log shows scene / battle / message / map changes while playing |
| 0.4 | World detection | One signal cleanly separates Headspace / Faraway |
| 0.5 | Command round-trip | App writes `{seq, cmd:"ping"}`; mod acks in `state.json` within ~200 ms |
| 0.6 | One real command | "Open quest log" from the app opens `Scene_OmoriQuest` on the top screen |
| 0.7 | Tap-to-walk | `$gameTemp.setDestination` moves the player despite `DisableMouse.js` |
| 0.8 | Localhost socket (optional) | Android `curl 127.0.0.1:<port>` from adb shell gets a reply |

Do 0.1 by hand (root copy). If it passes, build the in-app setup screen
in Phase 1 and use it for every later mod deploy.

About 1 evening for 0.1–0.3 if OneLoader behaves under Proton.

### Phase 1 — Read-only MVP + setup (about 2 weekends)
- In-app setup screen (install / update / repair OneLoader + mod).
- Context state machine + 3 screens: **Battle**, **Traveling**, **Quiet**.
- Emotion chart + party emotions + enemy weakness.
- Area card, world-themed styling.

### Phase 2 — Content (2–3 weekends)
- Quest lists (both worlds), Faraway day card, album progress, backlog.
- Spoiler audit pass on every string the app can show.

### Phase 3 — Interactions (2–3 weekends)
- Choice tap, one-tap game menus, then touch battle commands, then
  equip swap and tap-to-walk (section 6.6 order).

---

## 9. Open decisions (need your call)

1. **Project name/folder**: `OMORI-DS` (matches `TUNIC-DS`, `Mistria-DS`)?
2. **Spoiler strictness**: hide only unseen things (default), or also hide
   world labels until the game names them?
3. **Backlog**: worth Phase 1, or Phase 2?
4. **Has the save got progress yet?** Only `config.rpgsave` exists — a few
   minutes of real play gives Phase 0 real data to test against.

## 10. Risks

- **OneLoader under Proton on ARM** — untested by us. Mitigation: it's pure
  JS inside the game's own NW.js, so Proton shouldn't care; check 0.1.
- **Game updates** can break OneLoader until it updates.
- **Mood**: an over-busy companion would hurt a horror game. Quiet-by-default
  during story beats.
- **Licensing**: game text is OMOCAT's. Runtime export from the player's own
  copy, personal sideload only, no assets in the APK.
  **Clarified 2026-11-29 (player's call):** the companion *may* use the game's own assets
  (fonts, portraits, icons, …) as long as they're read at runtime from the player's game
  folder — same as the game itself. The only line is: never ship them in the APK. (The
  earlier "own fonts and drawings only" wording in the design-pass note was stricter than
  this reason needs; it came from BOICA, where the reason was Nicalis-specific.)

## 11. Alternative: native port (Dual Souls-style), 2026-11-28

### 11.1 What Dual Souls does, and why OMORI is much easier

**Dual Souls** (igawa6/dualsouls) runs Hollow Knight natively on the Thor:
AssetRipper exports the player's own copy into a Unity project, which is
rebuilt with Unity for Android. The APK carries the compiled game code, and
an on-device xdelta patch rebuilds the game data from the player's files. The
bottom screen runs live inside the same app: HUD, map, inventory, charms,
dialogue overlays, fade sync. It's a heavy pipeline: a Linux build machine,
35-minute full builds, hand-rebuilt shaders, version-pinning traps.

**OMORI needs none of that.** RPG Maker MV is already a web engine. The
whole game is HTML + JS + assets, and NW.js only adds Node APIs on top.
A native port means:
1. Run `www/` in an Android **WebView** (native ARM Chromium, WebGL on the
   Adreno 740).
2. Shim the Node/NW.js calls the game makes. Measured in the decrypted code:
   `fs` (~42 calls), `path` (~40), `nw.gui` / `nw.Window` (window size and
   fullscreen), `nw.App.argv` (the key), `crypto` (2× AES-256-CTR decrypt),
   `os.platform()` (Mac checks only), greenworks (Steam: on failure it only
   logs a warning). `child_process` is used only in developer test mode.
3. Supply the key from the player's own Steam install.

### 11.2 It already exists: fifomori/android + nwcompat (both MIT)

- **fifomori/android** — "OMORI+NWCompat launcher for Android". Java,
  ~10 classes: `GameActivity` (fullscreen WebView), `NwCompat`
  (`@JavascriptInterface` fs: stat / readdir / mkdir / read / write, sync
  and async), `NwCompatPathHandler` (serves the game folder + its own
  patched files to the WebView). Releases up to **v1.4.0-beta (2025-04-22)**,
  last push 2026-07-31, 52 stars.
- **fifomori/nwcompat** — the JS layer: `node/fs.js`, `path.js`, `nw.js`,
  `greenworks.js`, `achievements.js`, `virtual-gamepad.js`, plus patches:
  `gamepad.js`, `performance.js`, a **PIXI upgrade**, an OMORI video player
  fix, OneLoader support (with chromori's limits: unzip mods first, some
  asset patches unsupported).
- Setup today: copy `www` to the phone, pick the folder, paste the key.
- Built on earlier work (AltimitSystems mv-android-client, Gwitr/OMORI-Android).

So the native route is **"fork a working MIT port and add our companion as
a second display inside it"**, not "port a game".

### 11.3 Native architecture for OMORI-DS

```
┌──────────── one APK ────────────────────────────────────────┐
│ GameActivity (display 0, top)        Presentation (display 4) │
│  WebView ── game www/ (player's)      Compose companion UI    │
│   ├ nwcompat shims (fork)                 ▲          │        │
│   └ omorids.js  ── push(json) ──────────┘          │        │
│        ▲ (JavascriptInterface, same process)          │        │
│        └──── evaluateJavascript(cmd) ◀──────────────┘        │
└──────────────────────────────────────────────────────────────┘
```
- **Our "mod" becomes an injected script** (`omorids.js`), served by the path
  handler like nwcompat's patches. No OneLoader, no root, no file bridge.
- **State**: script calls `OmoriDS.push(json)` a few times per second (only
  on change) → Kotlin `StateFlow` → Compose.
- **Commands**: Kotlin → `evaluateJavascript("OmoriDS.run({...})")` on the UI
  thread. Same frame, near-zero latency (file bridge: ~100–250 ms).
- **Second screen**: an Android `Presentation` owned by `GameActivity`, the
  same model as Dual Souls and stardew-thor-dual-screen. It fades or
  dims along with the game.
- **Setup screen** (replaces the OneLoader installer):
  1. Import `www/` — **one tap from the DroidDeck install on this device**
     (root copy, 1.6 GB), or a folder picker for a copy from a PC.
  2. Key — auto-read from the running DroidDeck `OMORI.exe` command line
     (root) or paste it. Validate by decrypting `data/System.KEL` → must
     parse as JSON.
  3. Optional: import / export `.rpgsave` saves (same format both sides).
- Nothing from the game ships in the APK: the player imports their own
  copy and key. That's cleaner than Dual Souls, whose APK carries compiled
  game code.

### 11.4 Comparison

| | **A. DroidDeck + OneLoader mod** (sections 4–8) | **B. Native WebView fork** |
|---|---|---|
| Game runs today | Yes (Proton 11, x86 NW.js emulated in proot) | Expected (existing APK); **not yet tested on the Thor** |
| Fidelity | 100% original NW.js | nwcompat patches (PIXI upgrade, video fix): possible small render/audio bugs, "beta" |
| Performance / battery | x86 emulation + Wine + proot; ~1.5 GB RSS | Native ARM Chromium; expected much lighter — **measure** |
| Launch | DroidDeck → Steam → Proton → game | Tap the app |
| Root needed | Install (once) + every mod update | Only for one-tap import from DroidDeck (or none, via a PC copy) |
| Bridge | JSON files, ~100–250 ms, polling, torn-read care | In-process, same frame, push |
| Two-way | Yes, via `commands.json` | Yes, direct JS calls; snappier touch battle input |
| Screen ownership | Two apps; companion must stay on display 4 | One app owns both screens (Dual Souls / PokeDaisy model) |
| Deploy loop | `adb push` mod + **full game restart** | `adb install -r`, game reload in seconds |
| Steam | Achievements + cloud saves work | Lost (nwcompat has a local achievements shim); saves separate |
| Upstream risk | DroidDeck / Proton / OneLoader updates | Our fork vs upstream; Android WebView updates |
| Shareable with other Thor owners | Hard (DroidDeck + root + mod install) | Easy: APK + "import your own copy" |
| Effort to companion MVP | Phase 0 (~1 evening) + setup screen (~1 weekend) + file bridge | Spike (~1 evening) + fork & Presentation skeleton (~1 weekend); bridge is simpler |

Companion features (sections 5–6) cost the same either way: the same RPG
Maker globals, the same spoiler rules, the same Compose screens. Only the
transport changes. That makes B mostly a **swap of the bottom layer**,
not a different project.

### 11.5 Recommendation

**Lean B (native), gated on a one-evening spike with the stock fifomori APK.**
B removes the three weakest parts of A (root installs, file polling, game
restarts per mod change), owns both screens like Dual Souls, and can be shared
with others. Its main risk is that WebView fidelity or speed on the Thor
falls short, and a spike settles that before we write any code.

**Spike N0 (stock `com.cafeed28.omori` v1.4.0-beta, no code of ours):**

| # | Check | Pass when |
|---|---|---|
| N0.1 | Install + import `www` + key | Title screen loads |
| N0.2 | Speed | Steady 60 fps in a Headspace battle and a busy map |
| N0.3 | Thor controller | All buttons work, no on-screen pad needed |
| N0.4 | Audio + video | Music has no stutter; a `.webm` cutscene plays |
| N0.5 | Save / load | Save at a picnic, quit, reload |
| N0.6 | Display | Game launches on display 0, leaving display 4 free |

All pass → fork, and plan A's Phase 0 is dropped. Any hard fail → back to
plan A; nothing lost except the evening.

### 11.6 Spike N0 results (2026-11-28)

Setup used (reproducible):
- APK `spike/apk/com.cafeed28.omori-v1.4.0-beta.apk`
  (sha256 `42a7f615…acb0d`), `adb install -r`.
- `www` copied with root from the DroidDeck install to
  `/storage/emulated/0/OMORI/www` (1.6 GB, 13 s).
- `appops set com.cafeed28.omori MANAGE_EXTERNAL_STORAGE allow`.
- Prefs written directly (the app's folder picker keeps only the **last**
  path segment, so it only works for a folder at the storage root):
  `/data/data/com.cafeed28.omori/shared_prefs/com.cafeed28.omori_preferences.xml`
  with `directory` = `/storage/emulated/0/OMORI/www` and `key` = the Steam
  argument; chown `u0_a200`.
- Launch: `am start --display 0 -n com.cafeed28.omori/.MainActivity`, then PLAY.
  **Don't start `.GameActivity` directly**: `MainActivity` creates the `Debug`
  logger, and skipping it crashes the WebView (`Debug.i()` null in
  `onConsoleMessage`). Note for the fork: make the logger lazy.

| # | Result |
|---|---|
| N0.1 | **PASS** — title screen (game v1.0.8), gamepad prompts shown |
| N0.2 | partial — FPS counter reads **118 fps (2–119)** on the title screen (Thor display at 120 Hz). Still to check: a busy map, a battle, and whether game logic stays at 60 updates/s |
| N0.3 | **FAIL in the stock APK, fixable in the fork.** The Thor pad ("Odin Controller", `KEYBOARD \| GAMEPAD \| JOYSTICK`) doesn't reach the game as a gamepad. Unhandled buttons fall back to Android keys: **B → Back** opens the launcher's Menu dialog (its dim layer = the "fade"), **A / D-pad** move focus to an HTML input in the port's hidden button editor → the keyboard opens a numpad (log: IME `onStartInput` for `com.cafeed28.omori`). Reproduced with `input gamepad -d 0 keyevent KEYCODE_BUTTON_B`. Fork fix: `GameActivity.dispatchKeyEvent` / `dispatchGenericMotionEvent` catch gamepad events, set `VirtualGamepad.instance.buttons[i].pressed` through `evaluateJavascript` (nwcompat already feeds that object into `navigator.getGamepads`), and consume the event. Also stop creating the on-screen pad on the Thor. ~1 evening. |
| N0.4 | pending — audio + a cutscene video |
| N0.5 | pending — save / load |
| N0.6 | **PASS** — runs on display 0, display 4 untouched |

### 11.7 Fork vs own app (2026-11-29)

Measured both repos:
- **fifomori/android** (Java shell, ~38 KB in 8 files, 110 commits): WebView
  setup (`OmoWebView`), fs bridge (`NwCompat`), file serving
  (`NwCompatPathHandler`), plus settings, folder picker, logger, Back menu.
  About half of it is what we'd replace anyway: the picker bug, the logger crash,
  B → Back menu, the touch pad, Java instead of our Kotlin/Compose.
- **fifomori/nwcompat** (JS, ~55 KB of patches, 114 commits): Node shims
  (`fs`, `path`, `nw`, greenworks, achievements) and the hard-won fixes: a
  boot-time fix ("reduces boot time from 90 to 25 seconds"), PIXI upgrade,
  uncapped ticker, `GTP_OmoriFixes` / `YED_Tiled` performance patches, a
  video player fix, removed resolution/fullscreen options, plugin "undo"s
  (pixelation, resolution snapping, the Steam overlay fix). Patches register
  as `nwcompat.patches.push({stage, target, name, patch})`.

**Decision proposal: own Kotlin app, vendored nwcompat.**
- Write our own shell: Kotlin, Compose, `Presentation` on display 4, our setup
  flow, native controller → `VirtualGamepad` injection. Port the 2–3 useful
  Java classes (fs bridge, path handler, WebView settings) with attribution
  (MIT).
- Vendor nwcompat unchanged as a git submodule, so upstream fixes come in
  with a submodule bump. Our changes live in our own patch files using
  nwcompat's patch API. **The companion bridge (`omorids.js`) becomes one
  more nwcompat patch.**
- Don't ship nwcompat's on-screen pad UI on the Thor.

### 11.8 Own app shell — milestone 1 (2026-11-29, app 0.1.2 / versionCode 3)

`Omori-DS/App`, `com.omorids.companion`, Kotlin + Compose (Mistria toolchain),
nwcompat as the submodule `vendor/nwcompat` (built by `tools/build-nwcompat.sh`,
copied into the APK by the Gradle task `copyNwcompat`).

Verified on the Thor:
- Title screen boots on display 0 from `/storage/emulated/0/OMORI/www`.
- **Companion `Presentation` on display 4** shows "Bridge OK" with live
  `scene` / `map` / `world` / `inBattle` / `message` pushed from `omorids.js`.
- **Controller path**: injected `input gamepad keyevent DPAD_RIGHT` moves the
  title cursor (a quick tap survives thanks to the 50 ms hold); `BUTTON_B` no
  longer opens a dialog or dims the screen. Still to do: the real Thor pad, by hand.

Bugs found and fixed on the way:
- **Unescaped `%` in asset names** (`$FA_AUBREY_RUN%(8).rpgmvp`): the game requests
  them raw; `Uri.getPath()` mangles the invalid `%(8` escape → "Loading Error".
  Fix: `encodedPath` + lenient `%XX` decoding (`GameWebView.decodeLenient`).
- `require("virtual-gamepad")` isn't exposed at runtime (bundled by esbuild);
  the VirtualGamepad is taken from `navigator.getGamepads()[0]` instead.
- PLAY was below the fold on 1080p → moved under the title.

Debug tips: debug builds call `setWebContentsDebuggingEnabled(true)`; forward with
`adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>` and drive the page
over CDP (`Runtime.evaluate`). JS console lines land in logcat as `OmoriDS-js`.
Screenshots per display: `screencap -d <id>` with the ids from
`dumpsys SurfaceFlinger --display-id` (top `…561667`, bottom `…158084`).

Known small things: the Android gesture bar still shows on the bottom screen;
world 0 (unset, e.g. on the title screen) is labelled Dream World.

### 11.9 Roadmap: Steam achievements (logged 2026-11-29)

**Started 2026-12-02 (player: start this, next app version = 0.4.0).** Findings:
- The app's local record `www/save/nwcompat.json` is still `{}` — nothing unlocked yet
  (player is in the prologue). nwcompat's greenworks shim stores `achievements[id] = true`.
- OMORI unlocks through Archeia_Steamworks.js: `require("./js/libs/greenworks")`,
  `SceneManager._steamInitialized = steamworks.initAPI()` at start, plugin command
  `steamworks activateachievement <NAME>` → `steamworks.activateAchievement(name, ok, err)`.
  DroidDeck's copy ships greenworks-win64.node + steam_api (runs under Proton).
- Sync script written: `App/app/src/main/assets/droiddeck/omorids_steam.js` — loaded after
  main.js by one added `<script>` line; 8 s after start it reads
  `save/omorids_achievements.json` (the app's list) and unlocks each not-yet-achieved one via
  greenworks (getAchievement → activateAchievement), then writes `save/omorids_steam.json`
  {steamStarted, known names, unlocked, already, errors}.
- **Phase-0 test installed in DroidDeck's copy** (root): `www/index.html` backed up as
  `index.html.omorids-orig`, script tag added after main.js, owner 10192, no achievements list
  → it unlocks nothing (never unlock unearned achievements on the player's real account), it
  only reports whether Steam starts and which achievements it knows. Waiting for the player to
  start OMORI in DroidDeck once.
- **Phase 0 PASSED (2026-12-02, player started OMORI in DroidDeck):** `steamStarted: true`, Steam
  knows all **84** achievements (names like `FOES_FILED`, `GOOD_MORNING` — spoilery, never shown
  in the companion), no errors.
- **BUILT in 0.4.0–0.4.1 (versionCode 65–66).** `SteamSync.kt`: `localAchievements()` (the app's
  nwcompat.json → ids with true), `sendToDroidDeck()` (root: pipes the script from the app's
  assets and `save/omorids_achievements.json` into DroidDeck's www, keeps index.html.omorids-orig,
  re-adds the `<script>` line if missing, DroidDeck's owner via `stat`), `lastReport()` (reads
  save/omorids_steam.json). Setup screen: "Steam achievements" — none yet / unlocked here N, on
  your Steam account M (from the last report), K waiting → "start OMORI in DroidDeck once", last
  DroidDeck start time; sends on every open when there's something to send (root only then).
- **Two device gotchas found (0.4.1):** (1) Magisk ran the app's `su` in the app's own mount
  namespace, where Android 11+ hides other apps' /data/data → DroidDeck "not installed", every
  command returned 1. Fix: `su --mount-master` (`GameSetup.suCommand`, used everywhere —
  also fixes the DroidDeck copy and key reading). (2) A Magisk prompt left to time out during
  my first-run test was saved as **deny forever** for the app (policy=1); the player switched it
  on in Magisk's Superuser tab. Never let a root prompt time out during a test.
- **End-to-end verified (0.4.1):** the app's record set to a made-up `OMORIDS_SYNC_TEST` (original
  backed up) → opening the app wrote the list + script + index line into DroidDeck's copy
  (checked) and showed "1 waiting" (screenshot) → player started OMORI in DroidDeck → report:
  steamStarted true, errors `["OMORIDS_SYNC_TEST: Achivement name is not valid."]`, nothing
  unlocked. Cleaned up after: app record back to `{}`, test list removed (script + index line
  stay; without a list they do nothing). First real unlock still to come in play.
- Not done: a PC route (same script in the PC's OMORI — files could be copied by the player),
  automatic syncing right after a session (now: on the next app open).

**Without DroidDeck: the app as its own Steam client (researched + test started 2026-12-02).**
- Steam Web API `ISteamUserStats/SetUserStatsForGame` is publisher-only (publisher key, secure
  server, 403 otherwise) → not usable. Route left: Steam's CM protocol, like the Steam client.
- Login: `Authentication.BeginAuthSessionViaQR` (QR, approved in the Steam phone app) is a
  standard protocol call; SteamKit/node/Rust libraries support it; GameNative on the device is
  built on JavaSteam (the Java port). Achievements: `ClientGetUserStats` (schema + per-stat
  achievement bits) / `ClientStoreUserStats2` (what the real client sends) — storing from a
  non-Valve client is **not documented**; to be tested last, only on an already-unlocked one.
- Read-only test built, **0.4.2–0.4.3 (versionCode 67–68)**: `SteamTest.kt` + "Steam test (read
  only)" under ADVANCED. JavaSteam **1.5.0** (last release on Kotlin 1.9; 1.5.1+ need Kotlin 2.x,
  app is on 1.9.24), protobuf-java 4.26.1 (JavaSteam lists it runtime-only), ZXing 3.5.3 for the
  QR, SpongyCastle 1.58.0.0 (JavaSteam's CryptoHelper loads `org.spongycastle` on Android —
  crashed in 0.4.2 without it), Gradle heap 4 GB (D8 ran out of memory). APK 21 → 45 MB.
  Kotlin note: the package `in.dragonbra` must be imported as `` `in`.dragonbra``. Flow:
  connect → QR (re-drawn when Steam rotates it) → poll → logOn(accountName + refresh token, not
  saved) → one ClientGetUserStats for 1150690 → parse the binary-KeyValues schema (stat → bits
  → name) + achievement blocks (unlock time per bit) → show count + unlocked names → log off.
- **Verified so far (0.4.3):** connects to Steam, Steam starts a QR login, the code is shown
  (screenshot); cancelled before anyone approved.
- **Read test PASSED (0.4.3, 2026-12-02):** player scanned the QR with the Steam phone app and
  approved → logOn OK → ClientGetUserStatsResponse eresult 1 (OK), schema parsed: **84**
  achievements (matches Steam's count), **66 unlocked** on the player's account, all by API name
  (AGAINST_ALL_ODDS, ALT_F4, …). So login + reading work without DroidDeck and without root.
- **Next: write test** (ClientStoreUserStats2), only on an achievement already unlocked on the
  account (no real change possible), only after the player agrees. If Steam accepts it, the
  no-DroidDeck route is viable; then decide how the login is kept (refresh token, encrypted).
  Built in **0.4.4 (versionCode 69)**: "Write test (ALT_F4)" button under ADVANCED. Sends
  nothing unless ALT_F4 is unlocked; value = the stat's current bitmask from unlocked bits only;
  aborts if Steam's stored stat value disagrees; crc_stats from the read. Then re-reads and
  compares the unlock list, ALT_F4's unlock time and crc.
- **Write test ACCEPTED (0.4.4, 2026-12-02):** sent stat 1 = -32769 (0xFFFF7FFF; ALT_F4 = bit
  2) → ClientStoreUserStatsResponse eresult 1 (OK), 0 failed validation, not out of date.
  Re-read: 66 → 66 (same list), ALT_F4 unlock time unchanged, crc unchanged. So Steam takes a
  store from this client. Not yet proven: a NEW bit actually unlocking (only provable with a
  real in-play unlock). Next: keep the login (persistentSession + refresh token in Android
  Keystore-encrypted storage), then sync nwcompat.json unlocks straight to Steam.
- **Built 0.4.5–0.4.6 (versionCode 70–71): `SteamAccount.kt`** replaces SteamTest (and the
  ADVANCED test buttons). "Sign in with Steam" on the setup screen → QR with
  persistentSession = true → {account, refresh token} AES-GCM encrypted with an Android
  Keystore key in prefs `omorids_steam`. Fixed LOGIN_ID 0x4F4D4453 so it can't replace
  DroidDeck/GameNative's Steam session on the same device. Sync (on setup-screen open when an
  unlock isn't confirmed yet, or "Send now"): silent logOn → read → for ids in nwcompat.json
  that are in Steam's list and not unlocked: new stat value = Steam's stored value | new bits →
  one ClientStoreUserStats2 → read back, confirmed ids saved as `onSteam`. Ids not in Steam's
  list are never sent. Token rejected (InvalidPassword/AccessDenied/Expired/Revoked/
  InvalidSignature) → login forgotten, "Sign in again". "Sign out of Steam" forgets it locally.
  DroidDeck route stays as the fallback while not signed in.
- **Sign-in VERIFIED (0.4.6, 2026-12-02):** QR sign-in → "up to date (66 of 84)"; force-stop +
  relaunch → still signed in; Send now → silent logOn, no QR, same answer. Prefs file holds only
  `login` (encrypted, no plain JWT) + `onSteam`. Small wording bug: the first sync right after
  the QR also says "Signed in without a QR code" (fixed in 0.4.7). Still open: a real new unlock.

**DEEDS (achievement list) + quiet re-unlocks, 0.4.7–0.4.12 (versionCode 72–77), 2026-12-02.**
- Steam's schema (from ClientGetUserStatsResponse, binary KeyValues) has everything: per bit
  `name`, `display.name/desc` (english, japanese, koreana, schinese), `display.hidden`,
  `display.icon` / `icon_gray` (jpg names on Steam's public CDN
  `cdn.akamai.steamstatic.com/steamcommunity/public/images/apps/1150690/<name>`, no CORS
  header). 84 achievements in stats 1–3 (32/32/20 bits); stat 4 = INT ACHIEVEMENTS_COUNT.
  **82 of 84 are hidden.** SteamAccount caches it as `files/steam_achievements.json` (schema
  tree + unlock times) on every read; nothing ships with the app.
- `AchievementList.kt`: list JSON for the game (`omoridsNative.achievements(lang)`), Steam
  language from the game's; icons fetched once into `files/ach_icons/`, served to the WebView at
  `http://game/omorids-ach/<name>` (GameWebView). Load them with a plain `Image`, not
  `Bitmap.load` (that asks for the encrypted `.rpgmvp` version).
- omorids.js 3n: (a) `Game_System.unlockAchievement` wrapper: with OPTIONS → ACHIEVEMENT
  POPUPS: NEW ONLY (default; player asked for the setting), an id already on the Steam account is
  recorded in nwcompat.json silently (no popup); ALWAYS = nwcompat's popup as before.
  (b) Title: 4th command **DEEDS** (player's word; "ACHIEVEMENTS" didn't fit 640 px), gap 44.
  Panel slides in over the title like OPTIONS: header "DEEDS  66 / 84" + "Y: SHOW SECRETS",
  8×3 icon grid (own selection frame: the window cursor sat off-centre in OMORI's skin), info box
  with the big icon, name, description, "UNLOCKED <date>" / "LOCKED" / "UNLOCKED (GOING TO
  STEAM)". Hidden + locked = "???" until Y. B closes; commands slide back.
- **Verified on the Thor (0.4.12):** button fits, panel opens with 84 / 66 from the cache, icons
  load, hidden one shows ???, close returns to the menu. Not yet: the quiet re-unlock (needs an
  in-play unlock), controller navigation by hand, Y reveal by hand.
- 0.4.13: the four title commands centred on the game (player: the +16 cursor offset looked
  off-centre).
- **2nd screen, 0.4.14–0.4.15 (versionCode 79–80):** `DeedViews.kt`. (1) While DEEDS is open,
  `state.deed` (omorids.deedView: selected item, ??? for a locked secret unless Y) → Ctx.DEEDS:
  the icon at 192 dp + name, description, status in a game window. (2) A new unlock (the
  unlockAchievement wrapper, only when nwcompat's popup actually showed) sets
  `omorids.deedUnlock {seq, at, name, desc, icon, steam: 0 goes to Steam / 1 already there /
  2 not signed in}` + a rumble (180 ms); the poller sends it for 8 s only, and a card drops in
  from the top over any screen for 5.5 s. Icons via `rememberDeedIcon` (AchievementList cache,
  FilterQuality.None).
- **Verified on the Thor (0.4.15):** DEEDS open → the 2nd screen shows the selected deed large;
  a pretend unlock (display data only, nothing unlocked, nothing sent) → the card drops in, fits
  the width, leaves by itself. Not yet: a real unlock in play (card + rumble + popup choice).
- **Feedback round, 0.4.16 (versionCode 81):** (1) Not signed in / no DroidDeck: DEEDS uses
  nwcompat's own list (vendor `node/achievements.js`, MIT, copied to assets as
  `omorids/nwcompat-achievements.js` by copyNwcompat; parsed in AchievementList, names in "…"
  or '…' — 2 entries use single quotes). 84 with names, descriptions, icons; no secret flags,
  so every locked one counts as secret; unlocked = this app's nwcompat.json; status "UNLOCKED
  (SIGN IN TO SEND TO STEAM)". Unlocks still record locally and go to Steam on the first sync
  after signing in. (2) Sorted: unlocked first, then locked, game order within each.
  (3) The reveal key is the Thor's X (RPG Maker "shift"): hint says "X: SHOW SECRETS".
  Verified: sort 66 then 18; offline list 84/84 with icons + descriptions (cache moved aside
  and put back); header shows X.

**Status: achievements do NOT reach Steam in the native app.** Verified in
`vendor/nwcompat/node/greenworks.js`: `activateAchievement` only sets
`nwcompat.savedData.achievements[id] = true`, writes it to
`<www>/save/nwcompat.json` (on the Thor: `/storage/emulated/0/OMORI/www/save/nwcompat.json`,
currently `{}`) and shows an in-game popup (icon loaded from Steam's CDN).
There's no Steam client on Android, and Steam's Web API can't set achievements
for players (`SetUserStatsForGame` is publisher-only), so a direct unlock isn't
possible.

Options, best first:
1. **Sync via DroidDeck (recommended).** A tiny OneLoader mod on the DroidDeck
   copy reads `nwcompat.json` at boot and calls the real
   `greenworks.activateAchievement(id)` for each unlocked id. The player launches
   OMORI in DroidDeck once → the real Steam client unlocks them under their own
   account. Could be a button in our setup screen ("Sync achievements to Steam"):
   copy the JSON across (root), then launch DroidDeck. Phase 0 check: does the
   DroidDeck copy's greenworks actually initialise under Proton (it logged
   "Initialized Steamworks API" in the native app only because nwcompat fakes it).
2. Same, but from a PC: copy `nwcompat.json` to the PC install with the same mod.
3. Accept local-only achievements; show them on the companion screen instead.

Related: **saves are separate too** (`<www>/save/*.rpgsave` on shared storage vs
the DroidDeck copy). The same sync step could copy saves both ways, after
checking which one is newer. ~~Whether OMORI uses Steam Cloud for saves is unchecked.~~ Checked
2026-12-02: it doesn't (see 11.19).

### 11.19 Save sync: no Steam Cloud → backup / restore (2026-12-02, 0.4.17 / versionCode 82)

**Research (read-only):** OMORI has **no Steam Cloud**. Store API categories for 1150690:
Single-player, Steam Achievements, Full controller support, Remote Play on Phone/Tablet, Family
Sharing (no 23 "Steam Cloud"); a 2021 Steam forum post says the same. Archeia_Steamworks defines
`SteamManager.saveTextToCloud/readTextFromCloud`, but nothing in the game calls them. No
`userdata/*/1150690` on the PC's Steam or DroidDeck's. The player's saves exist only in the
app's `www/save` (slots 1–4, 7); PC + DroidDeck copies hold only config.rpgsave. (appinfo.vdf's
new format keeps key names in a string table, so "ufs" isn't searchable as text.)

**Options weighed:** backup/restore to a picked folder (chosen), DroidDeck save sync (root),
auto-synced folder (Syncthing/Drive) later on top of backup/restore.

**Built (`SaveBackup.kt`, MainActivity "Saves" section):**
- Files: `file<N>.rpgsave`, `global.rpgsave`, `TITLEDATA` (same files as the PC's www/save).
  Not config.rpgsave (device settings) or nwcompat.json.
- **Back up saves:** Android's folder picker (OpenDocumentTree, persisted permission, folder
  remembered in prefs `backupFolder`) → new subfolder `OMORI saves yyyy-MM-dd HHmm`; exact file
  names (renamed back if a provider adds an extension). "Back up to another folder" re-picks.
  Android blocks the storage root and Download itself as a tree: use e.g. Documents/OMORI.
- **Restore saves:** pick a folder; if it holds no saves, the newest `OMORI saves …` folder
  inside is used. Dialog names the folder + slots. Before copying: the current saves go to
  `files/save_backups/<time>/` (10 newest kept); copy via `.restoring` temp + rename; slots not in
  the backup stay. Refused while the game is open (`GameActivity.running`).
- **Verified on the Thor:** backup to Documents/OMORI → 7 files, sha256 identical; restore of the
  same backup (newest subfolder auto-picked) → saves identical, config/nwcompat untouched, safety
  copy made. Not yet: a save from here loading in the PC game (expected: same RPG Maker files).
- **0.4.18:** restore refusal tested with the game running behind the setup screen ("Close the
  game first, then restore."). Saves text no longer suggests Downloads or claims PC use works.

### 11.20 Suspend and resume (2026-12-02, 0.4.18 / versionCode 83)

Measured on 0.4.17: Home already froze the game (frame count stopped, WebAudio suspended, same
page), but (1) reopening from the launcher put the setup screen on top of the running game,
(2) playtime kept counting: GTP_OmoriFixes' `Playtime_Manager` uses Date.now(), so a night
suspended would have added hours to the save.
- `MainActivity.onCreate`: `GameActivity.resumable` → straight back into the game (singleTask).
  The setup screen is reachable again after quitting the game.
- `GameActivity.current` replaces the static `running` flag (a closing game can't clear a new one's).
- omorids.js 1a: more than 2 s without a game update (wall clock) = away →
  `Playtime_Manager.accumulator` moves along. The 250 ms state poller skips while `document.hidden`.
- **Verified on the Thor:** Home 20 s → launcher → same session, sound running, 2nd screen back,
  D-pad moves OMORI, playtime skips the time away; background CPU 0–0.6 %; Quit → launcher → setup
  screen; save files identical before/after.
- **Sleep/wake VERIFIED (2026-12-02, player + CDP):** power button, 4 min 42 s paused, plugged in: same session, audio running,
  2nd screen back; 310 s of clock time, 28 s on screen, playtime +28 s (01:37:08 to 01:37:36).
- **Not tested:** a long sleep (hours) on battery.
- **Limit:** if Android ends the app in the background, the game restarts from the last save. No
  hidden save is made (player's decision, 11.16).

### 11.10 Battle screen v1 + roadmap items (2026-11-29, app 0.2.2 / versionCode 6)

**Battle screen (built; first real battle checked 2026-11-29: energy 3, four NEUTRAL
members, acting member outlined, one enemy — all matching the game screen. The enemy
shows as "BOSS" because that is literally its name in `Enemies` (id 365); scripted states
299 "FIRST HIT" / 300 "PLOT ARMOR" have no stat effect. Live emotion change verified
too: AUBREY SAD vs BOSS HAPPY → deal ×1.5 / take ×0.8; HERO ANGRY → deal ×0.8 / take ×1.5;
stat lines DEF ×1.25 · SPD ×0.8 and ATK ×1.3 · DEF ×0.5; energy 5. No outline while
nobody is choosing an action (acting id 0), as intended).** Energy meter, emotion triangle (emotions present in the
fight drawn bright), party × enemy grid with *deal ×* / *take ×* per pairing, emotion
+ tier chips, only the stats the emotion changes, "no skills" when AFRAID, white outline
on the acting member. No HP/JUICE (the game shows those).
- Numbers come from the game itself: `Game_Action.setAttack()` + `calcElementRate`
  (overridden by `YIN_OmoriFixes`, which makes an emotional attacker hit with its emotion
  element only, so ×0.8/×0.65/×0.5 disadvantages apply; plain MV would hide them behind
  the ×1 "Physical" element). Stat lines from `paramRate`. Validated live over CDP with
  throwaway battlers: HAPPY→ANGRY ×1.5 / back ×0.8, ECSTATIC→ENRAGED ×2 / ×0.65,
  MANIC→FURIOUS ×2.5 / ×0.5, boss "SPACE EX ANGRY"→HAPPY ×0.8.
- Emotion states: 6–8 / 10–12 / 14–16 / 18–20 + boss copies 119–126, 197 (reported by
  their plain emotion, so the boss variant isn't named). Enemies **transform** on emotion
  change (`<TransformEmotion>`), so `addState` on a battler outside a battle scene throws.
- Bottom panel is only **~537×468 dp** (1080×1240 px, density 369). Design for that.

**Roadmap: quitting from the game's menu — FIXED in 0.2.1.** It used to leave a black
screen: RPG Maker's `SceneManager.terminate()` → `window.close()` does nothing in a
WebView. `omorids.js` now routes both to `omoridsNative.quit()` → `finishAndRemoveTask()`.
Verified by calling `SceneManager.exit()` over CDP.

**Roadmap: black sidebars on the top screen.** The game renders 640×480 (4:3, confirmed
via `Graphics.width/height`); on the 1920×1080 top screen that's 1440×1080 with 240 px
black on each side. Options, cheapest first:
1. **Ambient fill:** a blurred, darkened, stretched copy of the game frame behind the
   game, refreshed a few times a second (like "ambient mode" on video players). Works
   in every scene, no game changes, small GPU cost. Recommended first step.
2. **World-themed frame:** our own drawn patterns per world (Headspace pastel, Faraway
   muted, White Space plain white), switched by variable 22. No game assets.
3. **Small overlay in the bars:** e.g. area name, or a tiny party-emotion strip. Use
   sparingly: the bottom screen already carries the companion ("adds, never duplicates").
4. **Extend the game to 16:9** (e.g. 854×480 via `Graphics`/YEP_CoreEngine screen size).
   Real widescreen, but OMORI's menus, battle UI, pictures and cutscenes are placed for
   640 px and small maps would show their edges. Big, case-by-case effort. Check first
   whether a community widescreen mod exists.

### 11.11 Roadmap: 2× speed toggle on R2 (logged 2026-11-29)

Like PokeDaisy's fast-forward. **Feasible and cheap** (checked in the code):
- RPG Maker's loop (`SceneManager.updateMain`, `rpg_managers.js:1974`) is a fixed-step
  accumulator: one game update per `_deltaTime` (1/60 s) of real time, independent of the
  display's frame rate. OMORI's overrides (`Omori BASE.js:872` window shake, `WaitFPS.js`
  fps sampling) only wrap the original, so the accumulator stays in charge.
- **2× = `SceneManager._deltaTime = 1 / 120`** → two logic steps per frame; back to
  `1 / 60` for normal. Music keeps its pitch (WebAudio runs on its own clock); sound
  effects just fire sooner. Video cutscenes (YSP player) stay real-time.
- Input: R2 is already caught by `ThorPad` (bit 7) and the game ignores it. Plan: handle R2
  natively as a toggle (on press, not forwarded), pass the speed through `padState()` (or a
  separate `omoridsNative.speed()`), and set `_deltaTime` in `omorids.js` each poll.
- Show a small "2×" badge, e.g. in the top screen's sidebar (ties in with 11.10) or on the
  bottom screen.

Watch-outs before shipping:
- Timing-based moments get twice as hard at 2×: OMORI's map QTEs (`Omori Map QTE.js`),
  the minigames (`YIN - Minigame - *`, e.g. Snake / Space Invaders / Pizza Delivery) and
  battle follow-up timing. Option: auto-drop to 1× in those scenes, restore afterwards.
- Logic cost doubles at 2×; fine on the Thor at 640×480, but check the fps counter in a
  busy battle.
- Never let it change the save: speed is app state only, reset to 1× on each launch.

### 11.12 2× speed + ambient sidebars — shipped (2026-11-29, app 0.3.0 / versionCode 7)

- **R2 = 2× toggle.** Caught natively (`ThorPad`: key `BUTTON_R2` or analog
  `AXIS_RTRIGGER`/`AXIS_GAS` press edge, 250 ms debounce), never forwarded to the game,
  passed as the 4th field of `padState()`. `omorids.applySpeed` sets
  `SceneManager._deltaTime = 1/(60·speed)`, forces 1× in `Scene_BlackJack`,
  `Scene_PetRocks`, `Scene_Snake`, `Scene_SpaceInvader` and while the map-QTE switch
  (`_TDS_.MapQTE.params.activeQTESwitchID`) is on, and reports the applied speed via
  `omoridsNative.speedApplied` → "2×" badge (native `TextView`, top-right of the top
  screen). Starts at 1× every launch. Verified: `_deltaTime` 0.00833 on `Scene_Map`,
  badge shown, render still 118 fps.
- **Ambient fill.** A 48×27 canvas behind the game (`z-index 0`, fixed, full screen),
  refreshed with `drawImage(Graphics._canvas)` after every 4th `renderScene` (must be in
  the same task as the render: WebGL without `preserveDrawingBuffer`), CSS
  `blur(14px) brightness(0.5) saturate(1.3)` + `scale(1.15)`. Verified on the boot splash
  and in the playground map; no visible fps cost.
- Ideas for later: toggles for both in a settings screen; ambient doesn't pick up `.webm`
  cutscenes (they play in a separate `<video>` element); widescreen (11.10 option 4) still open.

### 11.13 Game ran at ~2× all along; fixed-step loop (2026-11-29, app 0.3.1 / versionCode 8)

**Bug found via the speed toggle** ("badge shows, game not faster"):
- OMORI 1.0.8's `GTP_OmoriFixes` replaced RPG Maker's fixed-step loop: `updateMain` does
  one game update per call, no `_deltaTime` accumulator, so 11.11's `_deltaTime` plan
  was wrong. nwcompat (`patches/omori/performance.js`) drives it from a PIXI ticker
  **without maxFPS**, one update per display frame.
- Measured live: **113–120 game updates/s** on the Thor's 120 Hz top screen → the whole
  game ran ~1.9× since our app started (walking, animations, battle timing). Side effect:
  the playtime counter (frame-based) in saves made with ≤0.3.0 is inflated ~2×. Cosmetic.
- fifomori/android avoids this by forcing the window to 60 Hz (`OmoWebView.setFrameRate`),
  which we hadn't ported. (Its own FPS counter also showed 118 on the Thor, so that mode
  switch may not take effect here anyway.)
- **Fix:** `omorids.js` patch `omorids-loop` replaces `SceneManager.update` with a
  fixed-step accumulator: 1/60 s of game time per update, `speed` × real time
  (max 8 updates per tick, 0.25 s hitch cap), and **no render on ticks without an
  update** (renders at 60 fps on a 120 Hz screen → less GPU). It must be set during the
  onload patches, before `SceneManager.initGraphics` binds `this.update` to the ticker.
  2× speed now multiplies that accumulator.
- **Verified on the Thor (0.3.1):** 1× → 60.0 updates/s, 60 renders/s; R2 → 119.7
  updates/s; R2 again → 60.0. Hands-on walk test by the player pending.

### 11.14 Our own entry in the game's OPTIONS (2026-11-29, app 0.4.0 / versionCode 9)

No modloader needed: `omorids.js` patches the game's own options window directly.
- OPTIONS → GENERAL lists entries built by `Window_OmoMenuOptionsGeneral.makeOptionsList`
  from the language file (`optionsMenu.general`: `{text, options, help, spacing,
  boolIndex}`, key = `ConfigManager` property) and applied by `processOptionCommand`
  (a `switch` on the row index). nwcompat (`patches/omori/misc.js`) already wraps both
  to hide resolution/fullscreen, shifting indexes by 2.
- Patch `omorids-options` appends **FAST FORWARD (R2): X1.5 / X2 / X3 / X4** (default X2,
  spacing 80 like the game's X1/X2 entry) after nwcompat's list and handles it before
  their index shifting runs. Persisted as `omoridsFastForward` in the game's own
  `config.rpgsave` via `ConfigManager.makeData`/`applyData`; `restoreDefaultConfig`
  resets it. The list shows 4 rows, so ours is reached by scrolling.
- R2 toggles on/off; the amount comes from the option. Badge shows the applied speed.
- Verified: list contents over CDP; X3 → 180.0 updates/s with a "3×" badge.
- The same pattern can carry later options (ambient sidebars on/off, companion toggles).

### 11.15 20 save slots, menu-close flash fix, Start = B (2026-11-29, app 0.0.5 / versionCode 10)

Versioning switched to `0.0.x` at the user's request (0.4.0 → 0.0.4 at versionCode 9).

- **Black flash when closing the pause menu.** Measured with a per-frame brightness probe:
  returning to `Scene_Map` rendered ~5 fully black frames (~130 ms) while the scene
  loaded (`started: false`, `ImageManager.isReady()` false); opening the menu has no
  loading phase. Cause: RPG Maker skips rendering an unstarted scene, and the WebGL canvas
  had no `preserveDrawingBuffer`, so nothing kept the last frame (the ambient copy went
  black too). Fix: patch `omorids-keep-frame` recreates nwcompat's `Graphics._createRenderer`
  with `preserveDrawingBuffer: true`. **Verified by the player: no flash anymore.** Start
  opens/closes the menu; a save in slot 7 works.
- **20 save slots.** `Omori Save & Load.js` hardcodes 6 (`createfileWindows` loop and the
  `% 6` in `onCommandWindowOk`); `DataManager.maxSavefiles()` is already 20 and the screen
  already scrolls/navigates by `_fileWindows.length`. Patch `omorids-save-slots` builds 20.
  Desktop/DroidDeck OMORI only lists slots 1–6 (matters for the save-sync roadmap item).
  Possible polish: wrapping from slot 1 to 20 scrolls 28 px/frame (~1 s); could snap.
- **Start = B.** OMORI's own gamepad map (`ConfigManager.setDefaultGamepadKeyMap`):
  0 ok, 1 escape (menu + cancel), 2 shift, 3 tag, 4/5 page, 8 tab, 9 = placeholder
  `NINE9`. `ThorPad` now sends Start as button 1, so it opens/closes the menu like B.

### 11.16 Roadmap brainstorm (2026-11-29)

Already on the roadmap: traveling screen, battle-screen design pass, OMORI look & feel for
the second screen, Steam achievement/save sync.

**More companion screens** (bottom screen, context-switched):
1. **Dialogue backlog** — last ~20 lines with speaker, scrollable by touch. RPG Maker has none.
2. **Area map** — schematic minimap from passability data (no game art), player + events,
   later tap-to-walk (`$gameTemp.setDestination`, section 6.6 #5).
3. **Quest log / bestiary / album** — from `$gameParty._questList`, `_defeatedEnemies`,
   album data; spoiler-safe by construction (section 4.5).
4. **Party & gear** — skills with JUICE cost, charm/weapon swap with stat preview (6.6 #4).
5. **Faraway day card** — day/time, today's errands.

**Options to add to the game's own OPTIONS menu** (same pattern as FAST FORWARD, 11.14):
1. **Ambient sidebars:** blur / world-themed / black.
2. **Hidden settings that already exist in `ConfigManager`** but aren't in OMORI's menu
   (seen in `makeData()` keys): `screenEffectsEnabled` / `screenEffectsIntensity` (could be a
   real accessibility win for the shake/flash-heavy horror parts), `battleAnimations` /
   `battleAnimationSpeed`, `menuAnimations`, `commandRemember`, `battleCamera`. Verify what
   each still does in 1.0.8 before exposing it.
3. **Auto-advance dialogue** (hands-free text, handheld-friendly).
4. **Companion settings:** on/off, spoiler strictness, which screens auto-switch.
5. **Rumble** (Thor has a motor): on hits, QTEs, the battle "double damage" sound cue.

**App / platform:**
- Suspend on close/sleep and instant resume (WebView pause/resume; never a hidden save): built 0.4.18, see 11.20.
- One-tap game import from DroidDeck + save import/export (setup screen).
- ~~Screenshot button (game canvas → Pictures)~~ (scrapped by the player 2026-12-02), clock/battery in the sidebar (built 0.2.11).

**Later: popular OMORI mods.** Top downloads on mods.one (2026-11-29): Omori en Español
(130k), REVERIE: CHAPTER 4 (51k), OneLoader (48k), Improved Save & Load Menu (33k), THE
DREAMER (30k), AUTUMN BREAK (25k), Self-Cheat Guide (24k), NEMURI modpack (24k), Community
Enhancement Pack (23k), OMORI Console (21k), Customisable Difficulty (19k), Smile More (18k).
- Route: nwcompat already supports OneLoader (fifomori shipped an "Enable OneLoader" toggle:
  `index-oneloader.html` + `nwcompat-loader-oneloader.js`). Known limits from chromori:
  zipped mods must be unzipped; OneLoader's asset patching through XHR is partly unsupported.
- Conflicts to expect: our own patches touch the same code as some mods (20 save slots vs
  "Improved Save & Load Menu", our OPTIONS entry vs "Mod Configs", the battle screen vs
  "More Info"). Each needs a check; ours should step aside when a mod covers the same thing.
- Story/translation mods change text and data; the companion must read names from the game
  at runtime (already the rule), never from built-in tables.

**Other RPG Maker games (Rakuen, To The Moon): not with this stack.**
- Our stack is nwcompat = RPG Maker **MV** (NW.js / JavaScript). It already supports OMORI and
  *In Stars and Time*; other MV (and likely MZ) games are realistic targets.
- **Rakuen** was built in RPG Maker **XP** (Ruby/RGSS), and its 2023 update moved it to a
  custom **Ebitengine** engine — neither runs in a WebView.
- **To The Moon** is RPG Maker **XP** too (desktop ports used the open-source MKXP engine);
  its official Android/iOS release is a separate rebuild (reported as Unity) by X.D.
- XP/VX Ace games would need an mkxp-z-based player instead of a WebView: a different project,
  though the companion + Presentation half could be reused.

### 11.17 Roadmap decisions (2026-11-29, player's call)

Companion:
- **Dialogue backlog: yes, and it must look good.** Trigger: **Select**. Free: OMORI maps it to
  `tab`, which only YEP's stock `Scene_Equip` reads, and OMORI replaced that scene with its
  own. Handle natively like R2 (consume, don't forward).
- **Traveling screen vs area map:** the traveling screen is the bottom screen's *mode* while
  walking around; the area map is one possible panel in it (others: quests, party). See the
  proposal in the reply of this date; to be decided.
- **Quest log: yes.** **Bestiary: probably.**
- **Photo album: on hold.** Some late-game photos are not something to surface on a second
  screen; discuss before building.
- **Party & gear: yes**, especially **using items from the bottom screen**.

Options:
- Sidebar styles: yes, details later. Auto-advance dialogue: yes, later. **Rumble: yes.**
- Companion settings: later, once the second screen has real content.
- **Hidden built-in settings: skip for now.** First find out *why* OMORI hides them.

Mods:
- Interested in **story/mechanics mods** (REVERIE, THE DREAMER, AUTUMN BREAK, NEMURI, CEP,
  Customisable Difficulty, …). Not now: Omori en Español, Improved Save & Load Menu (we have
  20 slots; maybe revisit), Self-Cheat Guide.

Other games: **In Stars and Time** (owned, RPG Maker MV) logged as an idea in
`../Ideas/In-Stars-and-Time.md` — reuse this shell later.

### 11.18 Traveling screen v1 (2026-11-29, app 0.0.6 / versionCode 11)

Bottom screen outside battles: touch tabs **MAP (default) · QUESTS · PARTY**, tab kept
across battles. Routing in `CompanionPresentation`: battle → `BattleScreen`, map loaded
(`player != null && mapId > 0`) → `TravelingScreen`, else the status screen.
- **MAP:** walkability from `$gameMap.isPassable` (works with OMORI's Tiled collision
  maps; checked on FOREST PLAYGROUND, 42×46: open area, north path, south/east exits all
  recognisable). **Fog of war:** a tile is revealed once it has been on screen
  (`displayX/Y` + `screenTileX/Y`, checked every 250 ms on `Scene_Map`); stored per map as a
  "0/1" string in `$gameSystem._omoridsSeen` → inside the player's own save file, per save.
  Layout pushed separately (`omoridsNative.pushMap`, only on change, ≤ 2/s); player position
  + visible event sprites (`characterName`, not transparent, on seen tiles) in the 250 ms
  state. Drawn as a 1-px-per-tile bitmap scaled with `FilterQuality.None`; fits the whole
  map, or follows the player at 6 dp/tile when the map is too big. Area name from
  `$gameMap.displayName()`. Verified on device (screenshot): revealed rect = game screen.
- **QUESTS:** `$gameParty._questList` filtered to `SceneManager.currentWorldIndex()`,
  names via `XX_BLUE.Quest_Names`, text = `$dataQuests.quests[id].text[messageIndex]`
  message keys. Text goes through the game's own `Window_Base.convertEscapeCharacters`
  (expands macros such as `\mar` → name box `MARI`), then codes are stripped: name box →
  "MARI: ", `\c[n]` highlights → bold.
- **PARTY:** level, HEART/JUICE bars, weapon + charm (`equips()[0/1]`), equipped skills
  from `_equippedSkills` with `skillMpCost`. **Items not yet:** `$gameParty.items()` also
  holds hidden technical items ("DW Polaroid 1", "Dreamworld Album (Hidden)"); needs the
  item menu's own filtering — together with "use items from the bottom screen".
- Multi-display input: touching the bottom screen moves Android's focus to that display;
  `CompanionPresentation` forwards key/motion events to `GameActivity` so the controller
  keeps working after a tap.

### Roadmap: design passes (logged 2026-11-29)

- **Battle screen: make it actually useful and fun.** v1 is correct but plain. Revisit
  what helps mid-fight (skills + JUICE cost for the acting member, follow-ups at the
  current ENERGY, a clearer "who should hit whom", turn order) and how it feels to use.
- **Second screen look & feel in line with the game.** Review the whole companion's
  visual style against OMORI's (hand-drawn, sketchy, per-world palettes: Headspace
  pastel, Faraway muted, White Space plain). Game assets read from the player's folder
  are allowed (see Risks → Licensing); never shipped in the APK.
- **Tap-to-walk on the map: SCRAPPED for now** (player, 2026-12-03: not interested).
- **2026-12-03: both design passes picked up next.** Research (test battle, save 2 in memory,
  troop 14, never saved): turn order = YEP BEC "dtb", speed formula `agi` + skill speed (+
  attackSpeed for ATTACK), sorted once all commands are in (`BattleManager.makeActionOrders`),
  so before that it can only be predicted from agi (live: BUNNY 10, MOLE 9, OMORI 6, KEL 5,
  AUBREY 3, HERO 2). Follow-ups are chain skills `<ChainSkill…>` with `<EnergyCost: 3>`
  (ATTACK AGAIN, TRIP, LOOK AT / PASS TO / CALL <friend>) and 10 for RELEASE ENERGY;
  the game's own list is `Window_ChainSkillList`.
- **Player's picks (2026-12-03):** battle: skills + JUICE, turn order strip, follow-ups ready —
  "first see them working, then decide if I like them there or elsewhere". Best-target hint:
  parked (maybe later, "might be too cheaty"). Look & feel: world backgrounds + polish.
- **BUILT in 0.4.20–0.4.21 (versionCode 85–86), 2026-12-03.**
  - omorids.js `turnInfo(acting)`: equipped skills {name, cost, ok = canUse}; follow-ups from
    the ATTACK skill = first `skill` entry of the actor's `<BattleCommandsList>` (OMORI 21,
    AUBREY 64, KEL 103, HERO 143; `attackSkillId()` is always 1 "PLAY" in OMORI), its
    `meta.chainSkillList` {dir: skillId}, learned only, ready = `canUse` (same rule as the
    game's follow-up bubbles, `Window_OmoriBattleActorStatus.setupACSBubbles`; checked live:
    false at 0–2 energy, ATTACK AGAIN / TRIP true from 3, RELEASE ENERGY from 10). Names lose
    " CHECK" / " (n)". `turnOrder()`: living friends + visible foes sorted by speed = the
    slowest picked action's `speed()` if any (foes pick at turn start), else agi.
  - TurnCard: skills row (JUICE cost teal, dim when not usable) and follow-ups row (arrow +
    name + energy cost pink, dim until ready), both FlowRow so RELEASE ENERGY wraps instead of
    being cut. TurnOrderStrip on top of the BATTLE page while the game waits for a command
    (FIGHT/RUN included): faces / foe sprites, fastest first, acting member outlined.
  - `Backdrop.kt` `worldBackdrop()`: the WORLD sidebar patterns redrawn natively, darker
    (Headspace dimmed pastel + chalk dots, Faraway olive hatching, Black Space grid +
    vignette), behind BATTLE, TRAVEL and BACKLOG pages (story logo + status stay black).
    MATCHUPS with 1–2 foes: 88 dp sprites, taller rows.
  - **Verified on device** (test battles, saves 2/3 in memory, var 22 set by hand, never
    saved; screenshots): strip BUNNY, MOLE, OMORI, KEL, AUBREY, HERO; OMORI card with
    SAD POEM 5 / GUARD / OBSERVE and ↑ ATTACK AGAIN 3 → TRIP 3 ↓ RELEASE ENERGY 10; ANGRY
    OMORI with two edge lines + energy 10 still fits above BACK; map in all three worlds;
    MATCHUPS big sprites. Not checked: 3–4 foes with edges (card could get tight).
- **Player feedback on 0.4.21 (2026-12-03) → BUILT in 0.4.22 (versionCode 87):**
  - World backgrounds: liked, kept.
  - Backlog: the line on screen showed on the 2nd screen too. Now read at `startMessage` into
    `omorids.pendingLine`, added at `Window_Message.terminateMessage` (or when the next message
    starts without one). Verified: test message open → backlog 0 + pending; A → backlog 1.
  - "No emotion edge" wording → "Even match with every foe." (turn card) / "Even match:
    normal damage both ways." (MATCHUPS, neutral foe).
  - "Made YE OLD SPROUT MOLE sad, still no edge": not a number bug. The damage triangle needs
    an emotional *attacker* (YIN_OmoriFixes calcElementRate), so a SAD foe vs a NEUTRAL party
    is ×1 both ways. MATCHUPS now shows what the foe's own emotion does (its paramRate, e.g.
    SAD: DEF×1.25 SPD×0.8), "<EMOTION> friends hit it harder." once HERO's chart is owned
    (item 136; triangle HAPPY>ANGRY>SAD>HAPPY), and "No friend has the edge on it yet." when
    the foe is emotional but nobody has an edge. Enemy `rates` added to the export.
  - Turn order moved from the BATTLE page to MATCHUPS (its own window, 50 dp tiles,
    "fastest first").
  - Skills hidden until HERO explains them: `basils_path.message_152–154` in map 96 event 3
    "BOSS FIGHT" (scan of all 517 maps), which sets its self switch B after the YE OLD SPROUT
    MOLE fight (troop 545) → `omorids.skillsExplained()` = self switch [96, 3, "B"]. The guide
    book (CE73, battle_book) also explains JUICE but is optional. PARTY tab still lists skills
    (the game's own menu shows them too).
  - JUICE icon: the game's drop from img/system/player_box (fill at 8,147 13×11; cut 6,145
    17×15) before each skill cost, dimmed with the skill.
  - **Verified on device** (save 3 in memory, never saved): self switch off → no skills row;
    on → SAD POEM [drop] 5; MATCHUPS with turn order + two SAD foes (screenshots).
- **Player feedback on 0.4.22 (2026-12-03) → BUILT in 0.4.23 (versionCode 88):**
  - Backlog empty: shows nothing (no "No dialogue yet."). Order flipped: newest on top, so
    lines flow down from the game screen; conversation divider below a conversation's oldest line.
  - White flash on SELECT: the AnimatedContent cross-fade let the Presentation window's white
    background through. A `worldBackdrop()` Box now sits behind the switcher.
  - Battle encounter transition mirrored: CE 85–97 "★ Encounter (…)" show picture 68/69/80
    (bt_general, bt_faraway, battle_transition_curtain, humphrey_border…) and slide it ~20
    frames. omorids.js 3n sends those pictures + the screen tone each frame on Scene_Map
    (`omoridsNative.encounter`); `EncounterOverlay` draws them from the player's img/pictures
    (640×480 scaled to cover the panel), then holds black until the battle screen shows and
    fades out over 450 ms (3 s fallback if no battle comes).
  - Follow-ups showed in the YE OLD SPROUT MOLE fight before HERO introduces them: now hidden
    while the game hides its ENERGY bar (switch 41; troop 544), since HERO explains the bar and
    follow-ups together in troop 545.
  - **Verified on device** (save 2 in memory, never saved): CE 86 + troop 544 → curtain sweep,
    black hold, fade into battle (screenrecord contact sheet), no follow-ups, `bar:false`; troop
    14 with switch 41 off → ATTACK AGAIN / TRIP / RELEASE ENERGY; SELECT recorded at 20 fps, no
    white frame; empty backlog blank; two test lines → newer on top.
- **Player feedback on 0.4.23 (2026-12-03) → BUILT in 0.4.24–0.4.25 (versionCode 89–90):**
  - Emotion stats as signed percentages, coloured good/bad for the player ("DEF +25%  SPD -20%";
    a foe's rise is red) on MATCHUPS, party effects and the turn card (player's pick).
  - "deals / takes" → "hits / hit by" (player's pick).
  - Target cards: the game's hand cursor on the current pick, others dimmed (the frame-coloured
    outline was invisible on the window frame).
  - Victory text (party was victorious, EXP, CLAMS, items: BattleManager.display* push into
    Window_BattleLog at the top) hidden up top during `BattleManager._victoryPhase` and shown
    centred on the 2nd screen (battle export `victory`).
  - \c[n] words in the backlog/quests use the game's own colour (Window.png textColor; \c[1]
    "SKILLS" = #6095ff blue) instead of a fixed yellow: marker \u0002#rrggbb.
  - Cutscene chains: a new event with 0 lines (or after a cutscene, while events keep running)
    keeps the story kind, so the map no longer flashes between events (outside BASIL's house).
  - Video cutscenes (ysp.VideoPlayer; 129 uses, e.g. whitespace_something.webm after STAB) count
    as a cutscene while a video plays.
  - Queue fails: RELEASE ENERGY flashes dropped; encounter overlay carries its black over in
    composition (the game erases its picture ~120 ms before Scene_Battle; the old effect-based
    hold left one frame of map); top-screen touch targeting (`omorids.touchTarget`: enemy
    sprite bounds / face windows → tapTarget). OMORI leaves TouchInput dead, so a document
    `pointerdown` listener converts with Graphics.pageToCanvasX/Y (0.4.25).
- **Player feedback on 0.4.25 (2026-12-03/04) → BUILT in 0.4.26–0.4.27 (versionCode 91–92):**
  - Top-screen tap on the other side (a foe while friends are being picked, or the reverse,
    for actions with canChangeTargetGroups) switches sides and picks in one tap
    (`omorids.swapTargets` is synchronous, checked).
  - SKILL / SNACK / TOY on the 2nd screen (player's pick over tapping the top list): the game's
    open list window (_skillWindow / _itemWindow, _data, isEnabled) as 2-column tappable cells
    with JUICE cost or count + description; tap = select + processOk (`omorids.tapListItem`).
  - Follow-ups: the battle log's showChainSkillList → hideChainSkillList span (~2.2 s per
    friend's ATTACK; updateChainkSkillInput polls Input.isTriggered(dir) during the whole
    attack animation, only 9 of 511 frames are in the "chainSkillInput" wait mode). A tap feeds
    that direction into the game's own check for one frame (`omorids.chainTap`). Top screen: tap
    a bubble (face windows' _acsBubbleSprites, getBounds); 2nd screen: a FOLLOW-UP overlay with
    the friend's face and the choices in arrow layout (to be judged by the player: may be much).
  - Friend target cards all the same width (the window now fills the card) + space after names.
  - Victory box fixed at 200 dp (5 lines, newest 5).
  - Video cutscene: not fixed. The STAB video isn't any ysp.VideoPlayer call found in the maps
    (videos listed: whitespace_something = a door scene on map 5/88, endings, credits…). Joint
    test planned: player plays up to the STAB scene, then we trigger and watch it live.
  - **Verified on device** (save 2 in memory + switch 41 off, nothing saved): AUBREY's SKILL list
    on the 2nd screen → tap PEP TALK → friend grid equal widths; top-screen tap on the bunny →
    PEP TALK targets FOREST BUNNY; follow-up windows tracked per friend (OMORI/KEL/AUBREY/HERO);
    top-screen bubble tap → ATTACK AGAIN (skill 46); 2nd-screen bubble tap → ATTACK AGAIN;
    `chainTap(1)` → TRIP (49); victory box same size after each line. Not tried: SNACK/TOY
    lists with items (save 2 has none), tapping a friend box up top.
- **Joint STAB test + player feedback on 0.4.27 (2026-12-04) → BUILT in 0.4.28 (versionCode 93):**
  - STAB "video": it isn't a video. After the STAB the game transfers to map 78 (PLAYER'S HOME
    (NIGHT), ev20 / CE171 "★ Wake: Night") and plays picture 20 "omori_wakeup_night" cut into
    640x480 frames (setupPictureCustomFrames 1920x960, 3x2 + setPictureAnimation), with no
    dialogue lines, so the line count saw nothing. `omorids.animPicturePlaying()`: any shown
    picture with custom frames ≥ 560 px wide counts as a cutscene (also the day wake-up
    omori_wakeup_day and the endgame whitespace_intro). Real ysp videos (end_battle_*.webm…)
    use ids 1 and 2, already covered. Map data for searches: DataManager.loadDataFile(name,
    "MapNNN.KEL") (encrypted files, decrypted by the game's loader).
  - Snack descriptions: only the part before the first `<br>`.
  - JUICE icon: the crop carried the status box's white behind the drop (a white square on our
    dark windows). The white is now cut away and the black outline drawn white.
  - 2nd-screen follow-ups now use the game's own clouds (img/system/ACS_Bubble, 7x2 frames of
    128x97, index = skill ChainSkillIcon; RELEASE ENERGY at full energy = 2, or 3 alone) with
    the bobbing ACSArrows arrow at the game's positions; energy cost under each cloud.
    **Verified on device** (save 2 in memory, nothing saved): clouds ATTACK AGAIN / TRIP /
    RELEASE ENERGY (greyed at 4 energy) around OMORI's face; JUICE drop clean in the SKILL list.
- **0.4.29 (versionCode 94), same day:** the player pointed out the wake-up comes after the name
  input, so the part before it was still missed. That part is CE34 "★ Stab Function": CE174
  "★ Stab: Animation" (the stab is a character-sprite animation, FA_OMORI_STAB frames on map
  events), then on the first stab "-- Slide: Looking at Photos" (full-screen plain pictures),
  CE173 counter, "-- Slide: Floating Sheets", "★ Stab: Days Left", then "★ Wake: Night/Day" →
  map 78. None has dialogue lines. `omorids.sceneEventRunning()`: any interpreter in the main
  chain whose _list is one of the common events named "★ Stab Function" / "★ Stab: …" /
  "★ Wake: …" / "-- Slide: …" = a cutscene. Verified by hot-injecting it and reserving CE179
  (Looking at Photos): logo from the first frame to the end. Follow-up clouds shrunk to
  120x91 dp (the 3-row block ran into the header).
- **Scan of all events for scenes without dialogue (2026-12-04) → hotfix 0.4.30 (versionCode 95):**
  every common event + every map event page that shows a full-screen picture (≥600x440);
  dialogue = ShowMessage plugin commands / 101 / 401 (OMORI's lines are ShowMessage).
  609 events show pictures (301 images). Found: rule 2 (framed picture) caught
  "lighting_overlay" (framed 640x480, 51 uses, up the whole time on PLAYER'S HOME (NIGHT), up
  to opacity 255) → 0.4.29 would show the logo while walking there. 0.4.30: skip pictures named
  overlay/gradient/lighting, blend ≠ normal, and only while a blocking event runs (checked:
  overlay alone = no, wake-up + event = yes, wake-up without event = no).
  Rule 2 now also catches (framed, opaque): area logos (area intros), mirror views, drawings /
  photos (pictures_fa_extra / pictures_dw_extra), before-bed scenes, 00_Intro, eyes_open,
  before_white_space / player_please_help, sleepover, group_hug, daysleft.
  Still missed (plain pictures, ≤3 lines): night/horror scenes (map 78 ev10 living room + MARI
  window, map 503, family_photo_horror map 311, no_fingers map 315, basil_house_eyes map 434,
  you_died map 344, happy_chair map 317), Kel at the door (map 425) and morning intro (map 14
  ev114), BREAK interludes (CE384–394), item views (CE65–84, 598, 600), telescope views, Fear
  effects (dark_overlay + fear_*; "Fear" events, trigger 1). Encounters / game over / RELEASE
  ENERGY have their own handling.
  Open question for the player: should short "look at" views (drawings, mirrors, signs,
  telescope, area logos) show the logo or keep the map? → **keep the map** (player, 2026-12-04).
- **General scene-picture rule, 0.4.31 (versionCode 96):** `omorids.scenePicture(p)` replaces the
  framed-picture rule. A cutscene while a blocking event runs when a picture is up that is
  full-screen as drawn (frame or bitmap × scale ≥ 600x440), opacity > 0, normal blend, shown
  during the current run (Game_Screen.showPicture tags `_omoridsRun` = omorids.run.id), and not:
  a layer (`LAYER_PICTURE`: overlay / gradient / lighting / parallax / "!…" / SW_Ambience /
  SW_Wide / SW_BG / SW_Thorns / pluto_platform/party / raintown_sky / black|white_screen /
  border / bt_* / battle_* / release_energy|stress) or a look-at view (`LOOK_PICTURE`: mirror,
  view_*, area_logos, pictures_fa/dw_extra, the DW_ item drawings and signs, dw_free_jobs,
  SW_Tier_List, ancient_code, emotions_guide, recipe_for_disaster, pessis_thing(_no_bg),
  black_key, family_photo_*, ws_door, ws_laptop*, hangman_laptop, lightbulbs). Checked after
  the line count, so a long conversation over a picture keeps the running dialogue.
  **Verified on device** (save 2 in memory, nothing saved): CE65 Small Sketch → map; CE403
  MIRROR VIEW → map; CE384 BREAK: CLUB SANDWICH → logo (breaktime_frame); CE933 Basil Something
  Ending → logo (blind_eye); map 78 arrival: lighting alone → map, name_input → logo; after
  ev20's self-switch A (as when the wake-up ends): walking with lighting_overlay up → map, a
  later event → map; 2nd-screen screenshot shows the map.
- **Player feedback 2026-12-04 → BUILT in 0.4.32 (versionCode 97):**
  - Maps forgot what was seen (FOREST PLAYGROUND after a night). Cause: during a transfer
    Scene_Map loads the NEW `$dataMap` while `$gameMap.mapId()` is still the old map, so
    loadMap/revealScreen wrote a blank grid of the new map's size over the old map's entry. Seen
    in the saves: map 92 stored with 4000 tiles (= map 95), map 87 with 7200 (= map 78).
    `omorids.mapReady()` (Scene_Map, not transferring, DataManager.isMapLoaded) now gates both.
    Entries already overwritten can't be recovered; wrong-size ones reset on the next visit.
    **Verified** (save 4 in memory, never saved): 78 → 92 → 78 → 92, map 78 kept 1888/7200,
    map 92 rebuilt at its real 1932.
  - PLAYER'S HOME (NIGHT) map split into rooms: map 78 is 8 rooms on 90x80 (same for the day
    houses 14/15). `omorids.findRooms`: walkable tiles within 3 tiles of each other = one room;
    with 2+ rooms only the player's room (+2 tile margin) is pushed, player/markers relative to
    it, `MapLayout.room` keys the zoom/pan state. Open maps checked live are one room (92, 95,
    96, 106, 152, 154, 182, 440, 359). **Verified**: MOM'S ROOM alone on the 2nd screen.
  - RELEASE ENERGY hits (queue fail): the 80% black dim is gone, effects play straight over the
    battle page.
  - Hands on the stairs: not on map 78 (its Stairs event ev61 only plays player-sprite frames).
    Recorded live with the player: it's map 322 "FEAR OF HEIGHTS" (the dream staircase after
    bed), parallel ev16: picture 69 dark_overlay → opacity 100 and picture 68
    fear_hands_effect_2 (origin centre, 320,180) 150% → 65%, opacity 0 → 255 over 990 frames,
    plus a hair displacement filter and the tone easing to dark.
- **0.4.33 (versionCode 98), same day:** fear pictures mirrored through the encounter overlay
  (omorids.js 3n): any `fear_*` picture (FEAR OF HEIGHTS, CE955 VERTIGO, CE956 CRIPPLE, CE957
  SUFFOCATE, CE926 Drag Down) plus its `dark_overlay*`, same position / scale / opacity on the
  cover-fitted 640x480 stage, over the map. `fear: true` = no black hold when it ends. The hair
  displacement filter isn't mirrored.
- **Player feedback on 0.4.33 (2026-12-05) → 0.4.34 (versionCode 99):** the hands they meant are
  `FEAR_HANDS_2` (map 322 ev13 "Fear of Heights" at y 47: picture 88, setupPictureCustomFrames
  450x550 in 3 cells of 150x550, animation [0,1,2] every 4 frames = the wrinkling, "createFilter
  hand displacement 5087" = displacement on picture 88 (target 5000 + id − 1), y = var 111 =
  3·playerY − 120, so it closes in as you near the bottom; facing up → self switch B → the
  hand grabs, battle 441). ev21 HAND EVENT is the small `FEAR_HANDS` (36x219) variant. Both
  already matched `fear_`, but were drawn as the whole sheet. Now: the current cell goes along
  (`frame`), fear pictures are drawn stretched to the panel (hands on the game's edges sit on
  ours; encounters still cover-fit), and `wobble` pictures sway in 40 strips (two sine waves) in
  place of the displacement filter (player: "they aren't moving around like in the game").
- **Night mood, same build 0.4.34 (player's picks 1–3 of 5, 2026-12-05):** ideas offered:
  1 night map, 2 stairs that sink, 3 heartbeat rumble, 4 small unsettling things (flicker,
  trembling marker, passing shadow), 5 fingers reaching in from the panel edges. **4 and 5
  parked until after the next test.** omorids.js 3o `mapMood()`: "night" on maps named
  `HOME (NIGHT)` (78/79/80), "stairs" on FEAR OF HEIGHTS (322) with `depth` 0..1 = player y
  over the walkable range, bottom cut at the "BLOCK PLAYER" event (y 7..87; the column below
  only leads to the exit). App: night palette (near-black paper, blue-grey ink) + a radial dark
  with a soft light around Sunny (night 5.5 tiles, 82%; stairs 6 → 1.6 tiles, 55% → 97% with
  depth, eased 600 ms); the stairs open zoomed to ~14 tiles. Heartbeat (`updateHeartbeat`, on
  Scene_Map.update, via omorids.rumble so OPTIONS → RUMBLE applies): from depth 0.08, 55 ms +
  40 ms 170 ms later, every 1.5 s → 0.5 s with depth, paused while Sunny faces up.
  **Verified on device** (save 4 in memory, nothing saved): night house map dark with light;
  stairs at depth 0.16 and 0.66 (screenshots: smaller light, darker); heartbeat 55/159 +
  40/109 every ~0.85 s at 0.66, none while facing up.
- **0.4.35 (versionCode 100), 2026-12-05:**
  - Victory box showed "you got 50\G": the lines only lost a few escape codes. Now through
    `omorids.cleanText` (the game's convertEscapeCharacters: \G → TextManager.currencyUnit
    " CLAMS", \V[n], \N[n]…), colour markers dropped. Checked live: `You got 50\G!` →
    `You got 50 CLAMS!`.
  - Parked night ideas built (player, after liking 0.4.34). Pick 4, MapPanel on mood maps,
    one shared clock: `drawFlicker` (in ~2 of 3 9 s windows a double dip to 55% / 40% black),
    `drawPassingShadow` (night homes; in most 24 s windows a soft dark blob slides along one
    edge over 3.2 s), Sunny's marker trembles on the stairs from depth 0.45 (up to 2.2 dp).
    Pick 5, `drawCreepingFingers` on the stairs: 5 black fingers per bottom corner (one from the
    side), drawn as 3 tapering, curling segments with a cold pale rim (black on black
    vanished), from depth 0.2 growing to a third of the panel, flexing slowly; a dark band at
    the bottom edge. Legend and "pinch to zoom" hint hidden on mood maps. **Verified**
    (screenshots, save 4 in memory): fingertips peeking at depth 0.49, long fingers at 0.95.
    Flicker / shadow are random-timed, not caught on a screenshot.
- **0.4.36 (versionCode 101), 2026-12-05:** player tried 0.4.35: **map flicker and creeping
  fingers removed** (code deleted), trembling marker kept, passing shadow kept (not
  mentioned). Legend and hint back on mood maps (only hidden for the fingers).

Resource use on the title screen: app ~265 MB RSS + WebView renderer
~285 MB = **~550 MB** (DroidDeck: ~1.5 GB for the two game processes alone,
before Steam / wineserver). CPU ~0.9 + 0.7 cores while rendering the title.

## 12. Sources

- On-device recon, 2026-11-28 (processes, game folder, displays).
- Decrypted game plugins + data (local scratchpad only), 2026-11-28.
- OneLoader: <https://github.com/rphsoftware/OneLoader> (MIT; read
  `www/modloader/encryption.js`, `www/index.html`, `www/mods/oneloader/mod.json`)
- OMORI modding wiki: <https://omori-modding.gitbook.io/wiki> (mod.json,
  installing mods, decryption/playtest).
- GOMORI: <https://github.com/Gilbert142/gomori>
- Dual Souls: <https://github.com/igawa6/dualsouls> (README, docs/BUILDING.md)
- fifomori/android: <https://github.com/fifomori/android> (MIT; read GameActivity,
  NwCompat, NwCompatPathHandler)
- fifomori/nwcompat: <https://github.com/fifomori/nwcompat> (MIT)
- chromori: <https://github.com/fifomori/chromori> (MIT, nwcompat's ancestor)
- PokeDaisy: <https://github.com/lidor30/pokedaisy>, creator interview
  <https://gardinerbryant.com/beyond-the-second-screen-the-story-of-pokedaisy.md>
- Peanuts Native coverage:
  <https://androidauthority.com/peanuts-native-switch-games-android-3734983>
