# Architecture

How Omori Dual Space is put together, for anyone who wants to read or change the code.
For what the app does and how to install it, see the [README](../README.md).

## The big picture

```
 Top screen (display 0)                     Bottom screen (second display)
┌──────────────────────────────┐           ┌──────────────────────────────┐
│ GameActivity                 │           │ CompanionPresentation        │
│  └ GameWebView               │  state    │  (Jetpack Compose)           │
│     ├ player's OMORI www/    │ ────────▶ │  BATTLE / TRAVEL / STORY /   │
│     ├ nwcompat (NW.js shim)  │           │  BACKLOG / DEEDS / STATUS    │
│     └ omorids/ (our patches) │ ◀──────── │                              │
│                              │  actions  │                              │
└──────────────────────────────┘           └──────────────────────────────┘
        ▲ ThorPad (controller)
```

OMORI is an RPG Maker MV game made for NW.js (Chromium plus Node). Android has no NW.js, so:

1. The app runs the player's own `www/` folder in an Android WebView.
2. [nwcompat](https://github.com/fifomori/nwcompat) (MIT, a git submodule in `vendor/nwcompat`)
   stands in for Node's `fs`, `path`, `crypto` and the rest that OMORI expects.
3. Our own patches, in `App/app/src/main/assets/omorids/`, change the game: widescreen,
   zoom, touch, sharp pixels, extra options. They also read the game's state and send it to
   the app.
4. The bottom screen is a native Android `Presentation`, drawn with Compose. It never
   draws inside the game. It only shows what the page sent.

The rule between the two halves: **the page sends raw game state, the app decides what to
show.** Spoiler rules, layouts and wording live in Kotlin, not in the patch file.

## Loading the game

`GameWebView.kt` serves everything from a made-up host, `http://game/<path>`:

- Our own files come from the APK assets first: `index.html`, nwcompat's `bundle.js` and
  our patch files in `omorids/`.
- Everything else comes from the player's game folder.

`assets/index.html` is nwcompat's page with one change: our patch files load right after
`bundle.js`, one `<script>` each in numbered order, before the game's own scripts. Each patch registers with nwcompat's patch API:

```js
nwcompat.patches.push({ stage: "onload", target: "omori", name: "omorids-zoom", patch() { … } });
```

nwcompat runs the patches once the target script has loaded, after its own patches for the same
stage. A patch usually wraps a game method: it keeps the original and calls it.

No game files ship with the app. Fonts, faces, icons and window art for the bottom screen
are read at runtime from the player's folder (`GameAssets.kt`). Encrypted `.rpgmvp` images are
decoded with the key the page hands over once the game's database has loaded.

## The two bridges

The page sees two JavaScript interfaces (`addJavascriptInterface` in `GameWebView.kt`):

| Name in JS | Kotlin | What for |
|---|---|---|
| `nwcompat` | `NwCompatBridge.kt` | The native half of nwcompat: file reads and writes in the game folder. Ported from fifomori/android (MIT), with the same method names and return formats. |
| `omoridsNative` | `OmoriDsBridge.kt` | Ours. The page pushes game state (`push`, `pushMap`), battle events (`battleAnimation`, `battleHit`, `encounter`), rumble, achievements and quit. The page reads the controller state here (`padState`). |

`OmoriDsBridge.kt` turns the pushed JSON into one `GameState` data class. Compose watches
it, so the bottom screen updates by itself. Actions go the other way: a button on the bottom
screen runs a small script in the page (for example, a battle command).

## The patch files

`assets/omorids/` holds 20 files (~5.2k lines, 34 patches), one per topic. `index.html` loads
them in their numbered order, and that order matters: a later file may wrap a method that an
earlier one wrapped, and uses the helpers that earlier files define. A new file gets the next
number and its own `<script>` line in `index.html`. The load test checks both.

| File | What is in it |
|---|---|
| `01-input.js` | Controller, data cache fix, game loop and fast-forward |
| `02-options.js` | Our OPTIONS entries (EXTRAS tab) and idle activity |
| `03-sidebars.js` | The 4:3 side bars (BLUR / WORLD / BLACK) |
| `04-widescreen.js` | Widescreen per map, FILL, boxed 4:3 scenes |
| `05-system.js` | Last frame while loading, 20 save slots, quitting |
| `06-state.js` | Raw state helpers for the companion: emotions, party, victory |
| `07-map.js` | Area map with fog of war, rooms |
| `08-quests.js` | Quests and MARI's quest lines |
| `09-auto-text.js` | AUTO TEXT |
| `10-mood.js` | Rumble and night moods |
| `11-journal.js` | FOE FACTS!, dialogue backlog, clams |
| `12-battle-commands.js` | Battle commands on the 2nd screen |
| `13-touch.js` | TOUCH on the top screen: targets, menus, chain taps |
| `14-party.js` | Party, SNACKs, ITEMS and shop, gear |
| `15-battle-visuals.js` | Battle pictures, encounters, animations and hits |
| `16-story.js` | Scene pictures and story scenes |
| `17-state-push.js` | The state push to the app |
| `18-achievements.js` | Achievements (DEEDS) |
| `19-touch-title.js` | TOUCH on the title screen and the save list |
| `20-pixels-zoom.js` | PIXELS (sharp scaling) and the L2 zoom |
| `21-errands.js` | ERRANDS: Faraway Town errands from the game's `Q-` switches, and today's main-story goal (TODAY) from its story switches and a few self switches. Goals finished by reaching a place are kept in the save under `_omoridsStoryDoneLines`, keyed by the goal's text key, so new rows never shift them (saves from 0.7.14-0.7.22 used row numbers and are moved over once) |
| `22-town.js` | TOWN: which Faraway places and houses you've been to, for the town map |

The same patches, grouped by area:

| Area | Patches | What they do |
|---|---|---|
| Input | `omorids-thor-pad`, `omorids-rumble` | Copy the Thor's buttons into nwcompat's virtual gamepad every time the game polls. Rumble goes back to Android. |
| Core | `omorids-data-cache`, `omorids-loop` | Fix a mix-up in the game's map-event cache. Run the game at a fixed step of 1/60 s, with the fast-forward speeds on top. |
| Options | `omorids-options`, `EXTRAS` | Our settings, as an EXTRAS tab inside the game's own OPTIONS menu, stored in the game's config. |
| Screen | `omorids-widescreen`, `omorids-ambient`, `omorids-keep-frame`, `omorids-pixels`, `omorids-zoom` | Widescreen per map, the blurred side bars, sharp pixel scaling and the L2 camera zoom (see below). |
| Mood | `omorids-heartbeat`, `omorids-activity` | Night moods, and idle detection for DIM WHEN IDLE. |
| Story | `omorids-quest-log-seen`, `omorids-quest-lines`, `omorids-auto-text`, `omorids-backlog`, `omorids-scene-pictures`, `omorids-story-scenes` | Quests, dialogue history and cutscene detection for the bottom screen. |
| Battle | `omorids-battle-commands`, `omorids-battle-picture`, `omorids-encounter`, `omorids-battle-animations`, `omorids-battle-hits`, `omorids-victory` | Battle state, and commands from the bottom screen. |
| Touch | `omorids-touch`, `omorids-touch-targets`, `omorids-chain-taps`, `omorids-touch-title`, `omorids-touch-files` | The TOUCH setting: menus, dialogue, the title and the save list. |
| State | `omorids-state`, `omorids-clams`, `omorids-save-slots`, `omorids-achievements`, `omorids-quit` | The state push itself, achievements, and quitting back to the launcher. |

Shared helpers hang off one global object, `omorids` (`omorids.option(...)`, `omorids.isWide()`,
`omorids.atmosphere()`, …), defined at the top of `01-input.js`, so patches can use each
other's answers.

### Widescreen per map

OMORI is drawn for 640×480. Most maps work fine at 960×540, but some rooms only have art for
4:3, and showing them wide reveals black edges or the next room. So the choice is made for
each map:

- When a map loads (`Scene_Map.createDisplayObjects`), `omorids.mapWantsWide()` looks at the
  map's size, its rooms and what is on screen. Battles, open areas and menus go wide.
- Small rooms and maps made of several small rooms stay 4:3 with side bars (BLUR, WORLD or
  BLACK).
- With 4:3 ROOMS on FILL, a big single room fills the wide screen by zooming in and cutting a
  bit off the top and bottom.
- `Scene_Map.update` checks again every 10 frames, because a picture or a camera move can
  change the answer partway through a map. Going to 4:3 happens at once. Going back to wide
  waits a second and never happens while a message is open.

This was tested by entering every map of the game on the device and recording what each one
chose.

### Sharp pixels and zoom

- **PIXELS: SHARP** draws the game at exactly 2× (1920×1080 wide, 1280×960 in 4:3), so every
  game pixel is a 2×2 block.
- **Zoom (L2)** draws the map layers into a texture first, then draws that texture bigger
  with a nearest-pixel shader that snaps to whole screen pixels. That keeps 1.5× crisp too.
- **The zoom steps back to 1×** while the game sets a mood: cutscenes, scary moments,
  full-screen pictures. `omorids.atmosphere()` and `omorids.zoomPictureUp()` decide this. L2
  does nothing then, and no label shows.

## The Android side

All Kotlin is in `App/app/src/main/java/com/omorids/companion/`.

| File | Role |
|---|---|
| `MainActivity.kt`, `Launcher.kt` | The launcher: PLAY, setup steps and SAVES & STEAM. |
| `GameSetup.kt`, `GameFolders.kt`, `Prefs.kt` | Find the game folder (or turn a folder the player picked into its path) and the game key, and keep the app's settings. |
| `GameActivity.kt` | The game on the top screen. Owns the bottom screen while it runs. |
| `GameWebView.kt`, `NwCompatBridge.kt`, `OmoriDsBridge.kt` | The WebView and its two bridges. |
| `ThorPad.kt` | Controller state in standard-gamepad order. A short tap is held until the game has polled it, so it can't get lost. |
| `CompanionPresentation.kt` | The bottom screen. Picks a screen from what the player is doing. |
| `BattleScreen.kt`, `TravelingScreen.kt`, `BacklogScreen.kt`, `MapPanel.kt`, `PartyPanel.kt`, `ItemsPanel.kt`, `GearPanel.kt`, `FoesPanel.kt`, `DeedViews.kt`, … | The screens and panels. |
| `GameWindow.kt`, `Backdrop.kt`, `GameAssets.kt` | Draw boxes like the game's own windows, using the player's window art. |
| `SteamAccount.kt` | Steam QR sign-in. The login token is encrypted with an Android Keystore key. |
| `GameDownload.kt`, `DownloadService.kt` | Download the game from Steam (JavaSteam's depot downloader), then check every file. The service keeps the download running in the background. |
| `SteamPresence.kt`, `SteamSync.kt` | "In-Game: OMORI" with play time, and sending unlocked achievements. |
| `SaveBackup.kt` | Back up saves to a folder the player picks, and restore them. |
| `Updater.kt` | Check GitHub Releases for a newer version. Install only an APK signed with the same key. |

Each Steam feature uses its own login id, so they never kick each other (or another Steam
client on the device) off.

## Building and releasing

- `tools/build-nwcompat.sh` builds the nwcompat submodule. Gradle copies the result into the
  APK assets.
- `cd App && ./gradlew assembleDebug` builds the app. Signing reads `App/keystore.properties`,
  which is git-ignored. Without it the build is signed with Android's debug key and can't
  update a release install.
- `tools/release.sh` makes a GitHub release `v<versionName>` with the APK and `recompa.json`.

## Testing

### Automated tests

```
node --test test/*.test.js
```

Node 20 or newer, no packages to install. `test/harness.js` loads the patch files into a Node
`vm` context in `index.html`'s order, with just enough of a browser for them to run. The game
itself isn't loaded: each test stubs the few game objects a helper reads. `gameMap()` draws a
map as text, `.` for walkable tiles, so a test reads like the room it describes.

The tests cover:

- **Loading:** every part runs, `index.html` lists exactly the files in the folder, and the 34
  patches register in the expected order.
- **Options:** defaults, bad stored values, hidden and derived options, the speed badge cycle.
- **Rooms:** when walkable tiles count as one room, separate rooms, thin strips.
- **Widescreen:** which maps go wide, FILL or stay 4:3, night moods, and when FILL and the zoom
  step back for pictures and atmosphere.
- **Story:** when a scene counts as a cutscene or long dialogue (lines, cutscene files, the
  stab and wake-up events, videos), the grace period after it, and counting lines ahead.
- **Pictures:** what counts as a full-screen picture, the battle face boxes, and how a
  full-screen battle animation's sheets are moved for widescreen.
- **Text:** how dialogue and quest text is cleaned for the bottom screen (names, colours,
  control codes).
- **Battle:** emotions and their tiers.

Kotlin helpers that need no Android calls have JUnit tests in `App/app/src/test`: run `cd App && ./gradlew testDebugUnitTest`.

What the tests don't run: the patch bodies themselves. A patch wraps the game's own classes, so
it only runs inside the real game, and the tests only check that it registers. Drawing (the
zoom, sharp pixels, the side bars) and the Kotlin side are tested on the device.

### On the device

- Debug builds turn on WebView debugging, so the page can be inspected and driven over
  Chrome DevTools (`adb forward` to the WebView's socket).
- `tools/scene-watch.js` records what a scene does frame by frame (event commands, pictures,
  screen size), to see why something happens.
- Release builds have debugging off, so checks there go by screenshot.
