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
│     └ omorids.js (patches)   │ ◀──────── │                              │
│                              │  actions  │                              │
└──────────────────────────────┘           └──────────────────────────────┘
        ▲ ThorPad (controller)
```

OMORI is an RPG Maker MV game made for NW.js (Chromium plus Node). Android has no NW.js, so:

1. The app runs the player's own `www/` folder in an Android WebView.
2. [nwcompat](https://github.com/fifomori/nwcompat) (MIT, a git submodule in `vendor/nwcompat`)
   stands in for Node's `fs`, `path`, `crypto` and the rest that OMORI expects.
3. Our own patch file, `App/app/src/main/assets/omorids.js`, changes the game: widescreen,
   zoom, touch, sharp pixels, extra options. It also reads the game's state and sends it to the
   app.
4. The bottom screen is a native Android `Presentation`, drawn with Compose. It never
   draws inside the game. It only shows what the page sent.

The rule between the two halves: **the page sends raw game state, the app decides what to
show.** Spoiler rules, layouts and wording live in Kotlin, not in the patch file.

## Loading the game

`GameWebView.kt` serves everything from a made-up host, `http://game/<path>`:

- Our own files come from the APK assets first: `index.html`, nwcompat's `bundle.js` and
  `omorids.js`.
- Everything else comes from the player's game folder.

`assets/index.html` is nwcompat's page with one change: `omorids.js` loads right after
`bundle.js` and before the game's own scripts. Each patch registers with nwcompat's patch API:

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

## The patch file

`omorids.js` (~5.3k lines, 34 patches) is grouped by topic. In the order they appear:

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
`omorids.atmosphere()`, …), so patches can use each other's answers.

Splitting this file into one file per area is planned.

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
| `GameSetup.kt`, `Prefs.kt` | Find the game folder and the game key, and keep the app's settings. |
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

There are no automated tests yet. Changes are checked on the device:

- Debug builds turn on WebView debugging, so the page can be inspected and driven over
  Chrome DevTools (`adb forward` to the WebView's socket).
- `tools/scene-watch.js` records what a scene does frame by frame (event commands, pictures,
  screen size), to see why something happens.
- Release builds have debugging off, so checks there go by screenshot.

A test suite comes with the planned split of `omorids.js`.
