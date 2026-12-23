# Omori Dual Space (folder Omori-DS) — plan and working notes

A dual-screen companion for **OMORI** on the AYN Thor (same family as BOICA, DS-Graveyard,
Mistria-DS, TUNIC-DS). Our own Kotlin app runs the player's OMORI in a WebView on the top
screen; the companion is a Compose `Presentation` on the bottom screen.

- **Name:** "Omori Dual Space" (launcher label; "OMORI DUAL SPACE" on screen). Folder `Omori-DS`,
  package `com.omorids.companion`, code names `omorids` stay (a new package id = a separate app).
- **Status (2026-12-20): 0.6.7, versionCode 176** (0.6.7: edge fill for rooms in black. 0.6.6: save screen stretch fixed. 0.6.2-0.6.5: OMORI alone at night + black letter vision, see that section. 0.6.1: X4 at full speed again, see Performance. 0.6.0 at the player's request: SHOW AS PLAYING on Steam, see "In-game on Steam") (0.5.57: 0.5.57: Steam sign-in over WebSocket only; Steam's TCP servers refuse every logon with ServiceUnavailable since about 2026-12-16) (0.5 at the player's request, after selective widescreen). Patch bump + versionCode +1 on every deploy.
- **History:** this file was condensed on 2026-12-05. The full dated log (every round of
  feedback, research notes, the original DroidDeck/OneLoader plan) is in git: `git show
  c908913:PLAN.md`.

---

## 1. Roadmap

### Focus (player, 2026-12-05)
1. **Polish the dream world (Headspace) sections** as the player plays them, plus the small
   items below.
   **Headspace polish called ready by the player (2026-12-22)**; playthrough has reached the
   real world (Faraway Town).
2. **Faraway Town by day** (the next big step, now relevant: the player is there as of
   2026-12-22). Night house + the stairs (FEAR OF HEIGHTS) are done (0.4.34–0.4.36).

### Open items
- **PIXELS setting: BUILT (0.6.63, 2026-12-23; checked on the Thor: wide exactly 1920×1080,
  4:3 1280×960 centred, taps land). Default SHARP since 0.6.64 (player: "make SHARP the
  default").** EXTRAS → PIXELS: SMOOTH (nwcompat's
  free, smoothed scale; now snapped to exactly 2.0× when within 1%, wide was 2.001×) / SHARP
  (whole-number device scale + image-rendering pixelated: 1920×1080 wide, 1280×960 in 4:3 with
  60 px bars). Sidebar band (curtains, clock) follows via the --omorids-band CSS var. Applies
  live. Test: wide map, 4:3 room, menus, battle, title, taps still landing, sidebars/clock width.
- **Sign-out clears the achievement list (0.6.63, untested).** SteamAccount.signOut deletes
  steam_achievements.json; DEEDS falls back to nwcompat's list (all hidden, offline). Icons stay.
- **TOUCH setting: BUILT (0.6.50–0.6.51, 2026-12-22, player: "go ahead, build the TOUCH
  setting").** OPTIONS → EXTRAS → TOUCH: OFF / ON, default ON. OMORI ships RPG Maker's touch
  input switched off (every TouchInput handler checks `_touchInputEnabled` and a dev tool's
  `Draggable.inEditMode`, which isn't in the game); the setting drives that switch. Patch
  `omorids-touch` in omorids.js. On top of RPG Maker's own tapping: no tap-to-walk; hidden
  windows (battle menus, which live on the 2nd screen) ignore taps; battle targets keep our
  own tap code (the game's target windows don't take taps, so no double pick); tap outside
  the active menu = back (not in battle, not on choice / number windows); a quick tap
  advances text (RPG Maker wanted the finger still down a frame later; found in testing).
  **Checked on device (save 11):** no walk on map tap; pause menu → POCKET → TOYS by taps,
  outside taps back out to the map; battle enemy tap picks once; YES/NO choice by tap,
  outside tap ignored; text advance; TOUCH OFF turns it all off; row + help text in EXTRAS.
  0.6.52 (player: "did the game zoom itself in?", "why does tapping with two fingers trigger
  the menu?"): the WebView never had zoom off, so a pinch / two-finger touch zoomed the page
  ~1.15×. Zoom off in GameWebView settings + index.html (viewport min/max scale 1,
  touch-action none). Two-finger tap (RPG Maker's cancel, opened the pause menu on the map)
  is off; tap outside = back covers it. Checked: no zoom after start, menu taps still land.
  0.6.53–0.6.56 (player: "make the menu buttons tappable"): title screen NEW GAME / CONTINUE /
  OPTIONS / DEEDS take taps (tap = hand there, tap again = A; patch omorids-touch-title, last
  in the file so DEEDS's own wrapper sees the A). Save / load screen: tap a file = pick it,
  again = A, beside the files = back (omorids-touch-files; before it a tap on a file counted
  as "outside the SAVE / LOAD box" and went to the title). The "Load this file?" prompt draws
  its rows 28 px under RPG Maker's row boxes; taps now follow the drawn rows (only windows
  shifted half a row or more; the file prompt is the only one). **Checked on device:** all of
  it, title → OPTIONS / DEEDS / CONTINUE → file → prompt YES / NO → back.
  0.6.57 (player: "you should still be able to swipe in your saves list. so swipe, tap and
  another tap to confirm"): drag scrolls the 20 files with the finger (stops at FILE 1 / FILE
  20); file taps count on release without a drag, so a swipe never picks; after a swipe the
  list stays where it was left until the hand moves. **Checked on device:** swipe, tap FILE 8,
  tap again → "Load this file?", NO by tap, both list ends.
  0.6.58 (player: tapping a party member under EQUIP backed out of EQUIP): "SELECT WHO?" is a
  1×1 window with the four members as child windows and the portraits drawn above them, so
  every tap was "outside". A tap on a member's box or portrait (110 px above) is that member.
  Shared by EQUIP / SKILLS / POCKET / TAG. Checked live in the player's running game (patched
  in memory): AUBREY's portrait tap moved the hand, menu stayed open.
  0.6.59 (player: "it might be nice to be able to slide music volumes"): OPTIONS → AUDIO bars
  follow the finger (touch a bar = that row + that volume, drag keeps setting it; through the
  game's own updateVolumeBar, heard at once, saved like the buttons). Pause menu and title
  options share the window. **Checked live** (patched in memory in the player's game): BGS
  drag 90→30, BGM drag 70→99, BGM tap → 68; volumes put back to 70/90 after.
  0.6.60 (player: tapping into the AUDIO settings under the highlighted AUDIO tab backed out;
  "clicking into the audio settings screen feels more like a confirm"): a tap outside the
  active menu but on another menu panel that's showing = A on the active menu; empty space is
  still back, and so is a menu you came from (windows remember which menu's OK activated
  them, so a tab tap while in AUDIO is back). Also: in the pause menu a tap on the party
  opens the highlighted entry. **Checked on device (save 11):** tab → panel tap opens AUDIO,
  GENERAL tab tap goes back to the tabs, empty space leaves OPTIONS.
  0.6.61 (player: "make tapping option values change them too"): GENERAL and EXTRAS values
  take taps (value n of a row sits at x + 100 + n × spacing; the tap picks row + value through
  the game's own processOptionCommand). **Checked on device (save 11):** BATTLE TEXT FAST /
  SLOW / MEDIUM (battleLogSpeed followed), EXTRAS SIDEBARS BLUR / WORLD (config followed);
  settings put back. Not covered: CONTROLS (key rebinding) and SYSTEM (plain menu, taps work).
  0.6.62, code review of b9539ec (8 findings, 3 fixed): a back / open tap is used up so a
  window updating later the same frame can't act on it too; the "which menu opened which"
  link only counts within 60 frames of the OK; option taps skip rows without options /
  spacing (no NaN). Not changed, checked as not real: the load prompt (the gesture code stops
  once the prompt is up, _canSelect is false then; tested), choice taps advancing text
  (Window_Message waits while a choice is open; tested), the Draggable stub (the game's touch
  handlers already reference it, nothing else). **Checked on device:** POCKET → SNACKS → TOFU →
  USE / TRASH by taps (USE greyed in the test save, buzzes like A), one empty-space tap = one
  level back from USE / TRASH to the map.
- **IDEA (player, 2026-12-22): on-screen touch buttons.** A setting in the game's own OPTIONS
  (EXTRAS tab, like the rest of ours) that shows touch input buttons on screen, for playing
  without a controller. Not the scrapped tap-to-walk: this is a D-pad and action buttons.
  To look at: nwcompat's VirtualGamepad (what ThorPad already feeds), layout over the 4:3
  sidebars vs widescreen, hiding them when a controller is used.
- **IDEA (player, 2026-12-22): single-screen devices.** Rework the app so it also works with
  one screen; the player will test it on the AYN Portal 2. Today the companion is a
  `Presentation` on the second display, and the launcher assumes one too. To work out: how
  the companion shows on one screen (switch / overlay / split), which parts make sense there,
  and that the Thor keeps working exactly as now.
- **NEXT TEST SESSION (player, 2026-12-23): clean install from the release APK.** Uninstall,
  install v0.6.64 from GitHub Releases, Steam QR sign-in, game download/setup. Wipes the app's
  own data (Steam sign-in, app settings); game files and saves in Internal storage/OMORI stay.
  Ask the ISAT session for the Thor first.
- **L2 camera ZOOM: BUILT (0.6.65, 2026-12-23; player picked 1× → 1.5× → 2×).** ThorPad
  consumes L2 (key + analog edge) → omorids.cycleZoom; app state, 1× each start; "ZOOM X…"
  label (its z-index gets reset to 0 by something in the game: set with !important).
  Patch omorids-zoom: the map-space layers (_baseSprite, _reflectSurfaceSprite, _weather,
  _mapFogContainer) render at 1× into a RenderTexture, shown as one sprite (NEAREST in SHARP)
  cropped around the player inside the map; layers hidden via renderable. 1.5× in SHARP sets
  the renderer resolution to 2 (screen's own) with NEAREST on all textures: windows/text
  identical. Dark rooms: _ambienceLightOverlaySprite moved and scaled to match. Back to 1×
  while the camera scrolls / Galv cam / screen zoom / a video / a picture is up (except
  black/white_screen, area cards, HUD, fear effects).
  Checked on the Thor: 1.5× crisp 3×3 blocks, 2× crisp, menu over zoom and back, text box
  sharp at resolution 2, label. Not checked: a dark room, a 4:3 room, a cutscene scroll,
  performance over a longer walk.
  - **TO LOOK AT (player, 2026-12-23): zoom back to 1× where the game builds atmosphere.**
    Cutscenes and spooky parts (night scene, omorids.spook / mapMood, fear effects, Black
    Space...) should show the game's own framing. Today it only steps back for camera scrolls,
    pictures and videos; work out which signals mark "atmosphere" and hold the zoom there too.
  - 0.6.66: 1.5× had rows of 2 and 4 screen px. Two causes: PIXI's mediump fragment precision
    (10 bits on the Thor) → own PIXI.Mesh with a highp shader that snaps samples to pixel
    centres; and OMORI's six spriteset filters at resolution 1 → they follow the renderer
    (filterResolution). Checked: run lengths all multiples of 3.
  - 0.6.67: OPTIONS → LOAD → back in a 4:3 room left the menu wide over a black backdrop.
    setResolution copies the old backdrop when growing; changeScene restores the menu's size
    (menuSize). Checked on the Thor.
  - 0.6.68: **4:3 ROOMS: BOX / FILL** (EXTRAS, FILL default; player: "make these rooms
    widescreen again while keeping them sharp"). omorids.mapCanFill: one room, ≥20×15, walkable
    width ≥18, no zoom-holding picture → map built wide (omorids.fillMap) and the zoom floor is
    1.5 (640×360 of the room, 3 screen px per game px). L2 there: FILL → 2× → FILL. A picture
    rebuilds it to 4:3 (the map update check). Checked: CATTAIL FIELD ENTRANCE crisp, L2, menu,
    BOX/FILL switch. Not checked: a cutscene in a FILL room, a small room staying boxed.
  - 0.6.69: L2 does nothing while the zoom is held or off a map (player: label showed in
    CATTAIL FIELD, held by its lighting_overlay picture). Checked with that picture shown.
- **TODO: controls list.** Our own buttons are documented nowhere as a list: README only says
  "fast forward on R2"; SELECT (backlog) only shows in the AUTO TEXT help. Ours: R2 fast
  forward, SELECT backlog, START = B (menu/cancel), later L2 zoom. OMORI's own: L1 hangman,
  R1 world map, X/Y as in the game.
- **NEXT SESSION (player, 2026-12-23): split omorids.js + a test suite.** Comparison board:
  Maintainability 3 vs their 4 (one 5k-line file). Do both together.
- **Directories (2026-12-23).** The player submitted the app to recompa.app. Others:
  - GAFT (andreyvelsk/GAFT): PR adding content/<slug>/index.md (frontmatter title,
    description, date, slug, category game, project_page = our GitHub repo, tags, media).
  - codm2000/Dual-Screen-Games: PR adding a README table row (Project 🤖 | Game | Description).
  - aynthor-recomps/aynthor-dualscreen-recomps: no submission process, one maintainer.
  - recompa.app extra: a recompa.json release asset + the GitHub topic "recompa" makes the
    catalog pick up each new release by itself.
- **IDEA (LOW PRIO, player 2026-12-23: "I do like the idea"; a shared device isn't relevant
  for them right now): profiles.** Several people on one device, each with
  their own profile: own saves, own achievements, own Steam sign-in (or none). The game files
  are shared: one download (Steam, DroidDeck or copied from a PC) serves every profile.
  To discuss before building:
  - Benefit: shared handhelds (family, siblings) without overwriting each other's saves or
    unlocking DEEDS on the wrong Steam account. Cost: who actually shares a Thor? 20 save
    slots already go a long way.
  - Saves don't sync with Steam today (SaveBackup: the Steam plugin's cloud calls are never
    used). Per-profile cloud saves would be new work on top, not part of profiles itself.
    Player (2026-12-23): fine for OMORI, but separate saves per profile still stand; cloud
    save sync matters if profiles go into the other apps too (games with Steam Cloud).
  - Per profile: www/save (or a save folder per profile switched in before start),
    nwcompat.json (local unlocks), steam_achievements.json, the Keystore token (one alias per
    profile), and maybe our options/companion prefs. Shared: www, game key, icons.
  - Where to pick: a profile row on the launcher; switching only while the game isn't running.
- **IDEA (to look at, player 2026-12-22): INVENTORY tab, opened by itself at a shop.** A new
  bottom-screen tab with what the party carries; when the player talks to a shop
  (Scene_OmoriItemShop, also the mailbox shop) the tab opens on its own, so you see what you
  have while buying. Not decided yet whether it goes in. First work out how to show it nicely:
  - What OMORI's own menu splits it into (SNACKS / TOYS / IMPORTANT, plus weapons and charms
    not equipped), and which of those matter while shopping.
  - Layout on the 2nd screen without scrolling (PARTY cards just hit that limit): icons +
    counts in a grid per category? Prices of what's on sale next to how many you own?
  - What the bridge already exports: the snack list for SnackSheet / GearPanel's gear;
    check `$gameParty` items / weapons / armors for the rest, and how to spot the shop scene.
  - Then a mock-up for the player to pick from before building.
  - **Findings (CDP on 1.0.8, title screen, 2026-12-22):**
    - Menu (Scene_OmoMenuItem, Window_OmoMenuItemCategory) has 3 tabs: SNACKS
      (`DataManager.isConsumableItem`), TOYS (`isToyItem`: itypeId 1 + "is Toy" tag), IMPORTANT
      (`isKeyItem`: itypeId 2), all skip `meta.HideInMenu`. Sort: `meta.ListIndex` else id;
      IMPORTANT then by `meta.ItemPriority` (high first). Each row is name + "x<count>". Every
      item's maxItem is 99. Weapons / charms aren't in the item menu (EQUIP only; GearPanel has them).
    - Data: 392 items (245 regular, 147 key, 145 HideInMenu, 113 AlbumGroup polaroids),
      58 weapons, 111 armors (charms). Icons: `meta.IconIndex` (we already draw these, ItemIconImage).
    - Shop = `Scene_OmoriItemShop` (omorids.js already detects it, line ~922). Goods come from
      `$gameTemp._shopData`: `shopType` 0 = buy (goods [type 0/1/2 = item/weapon/armor, id,
      priceMode, price]), else sell (from `$gameParty.allItems()`). Its list
      (Window_OmoriShopItemList.drawItem) shows **only name + price: not how many you own** —
      that's the companion's real value here ("you have 4 of these").
    - Bridge today exports only the menu-usable snacks (`omorids.snacks`, filtered by
      `user.canUse`) and equippable gear (`omorids.gear`); a full inventory needs a new
      `omorids.inventory()` (3 categories, counts, icons, descriptions) + `state.shop`
      (open, buy/sell, goods with price + owned count).
  - **Mock-up (2026-12-22), player to pick:** https://claude.ai/artifact/X7SyY8x7hGziMVfhDEE155
    - B: ITEMS tab between PARTY and FOES. Pocket tabs SNACKS / TOYS / IMPORTANT with counts,
      8-wide icon grid with xN badges (no badge on IMPORTANT), detail strip below (icon, name,
      "N of 99", description, USE ON… for snacks, reusing SnackSheet's use path).
    - C: while Scene_OmoriItemShop is open the ITEMS tab turns into SHOP and is picked by itself;
      back to the last tab on leaving. Goods list: icon, name, YOU HAVE (new / xN / "x99 full"),
      price (struck through if too dear). Detail panel: have, after 1 more, cost, clams left,
      warning at 99 or too few CLAMS. Buying stays on the top screen. Sell mode: same list from
      your own items.
    - Names/prices/descriptions in the mock-up are samples; the real ones come from $dataItems.
  - **BUILT in 0.6.25 (versionCode 194), 2026-12-22 (player: "build the items tab and shop mode").**
    - omorids.js 3g2: `omorids.inventory()` (3 pockets, labels from
      `LanguageManager.getPluginText('itemMenu','categories')`, the menu's own filter + sort,
      cached on `$gameParty._items`) and `omorids.shop()` (reads the shop's own list window:
      `_itemListWindow._data`, `price(i)` = halved when selling, `worldCurrencyUnit()`, cursor
      `index()` while `active`). Both checked against the decrypted plugins
      (Omori Item Shop.OMORI, Omori Main Menu - Scene Item.OMORI), not yet on a live shop.
    - Kotlin: ItemsPanel.kt (ITEMS grid + detail + USE ON per member via useSnack; SHOP list
      follows the game's cursor). CompanionPresentation: a shop keeps the TRAVEL screen (wins
      over STORY: the shopkeeper's event is still running) and switches to ITEMS, back to the
      previous tab on leaving. Tab reads SHOP while a shop is open; clams show on ITEMS/SHOP.
    - **Device-tested by Claude on save 11 (OTHERWORLD, MAILBOX SHOP event 25), 0.6.25-0.6.28:**
      all three pockets match the bag (19 / 12 / 9); USE ON with full HEART gives "no effect" and
      keeps the item; the shop switches the tab to SHOP, prices and counts match the top screen,
      the highlight follows the game's cursor, SELL shows half prices, leaving puts MAP back.
      Fixes from that run: 0.6.26 USE ON 2x2 (KEL was cut off), fixed cell height (3rd row
      cut off); 0.6.27 cells 64 dp so two-line names fit; 0.6.28 gap after long shop names.
    - 0.6.29-0.6.31 shop restyle (player: "white text and icon on the black tiles + blue
      background is kinda ugly"): drawn like the game's own shop windows instead of the world
      skin: black windows with a white frame, no per-row tiles, the game's hand cursor
      (cursor_menu) on the picked row, bare icons, windows only as tall as their content,
      columns narrowed (HAVE 50 / PRICE 62 dp, detail 196 dp), long names wrap to 2 lines.
      Checked on device (save 11, MAILBOX SHOP).
    - 0.6.32 (player: "make the ITEMS grid match the shop", "call it POCKET, same as game"):
      tab renamed POCKET (the pause menu's name; enum stays TravelTab.ITEMS). Grid and detail
      in the same black framed windows, pockets as a row with the hand cursor, no cell tiles
      (white frame on the picked one only), counts as plain "×N", windows sized to content.
      Checked on device (save 11, SNACKS 19 and TOYS 12).
    - 0.6.33-0.6.36 (player: "what happens when the items dont fit", "lets try 10 columns"):
      more than 24 items → 10 columns (fits 30), names 8 sp, icon 22 dp; past 30 the grid
      scrolls with a bottom fade + "▼ more" and a top fade once scrolled. Tested on save 11
      with 6 and 13 extra snacks given in memory only (gainItem, never saved; reloaded after).
      Long names still cut at 10 wide: "STAR FRUIT SO…". 0.6.34 pushed the icon down for the
      count and lost the 2nd name line; 0.6.35 put it back (the count fits beside the icon).
      Player: "10 looks fine". 0.6.37: "▼ more" is tappable (the whole faded strip), scrolls
      75% of the visible grid; checked on device with 32 snacks. 0.6.38: "▲ more" at the top
      once scrolled, tappable the same way, scrolls back up; checked with 42 snacks.
      0.6.39: the same "▲ / ▼ more" moved into one shared piece (ScrollHints.kt, MoreEdges)
      and added to the SHOP list (SELL ran past the screen), battle SNACKS/TOYS/SKILLS list,
      PARTY snack sheet, QUESTS and GEAR choices. Only shows while there is more that way.
      Installed; not yet seen on device (verify queue: more-edges, more-battle).
      0.6.40: also on the FOES list (player asked).
      0.6.41–0.6.42: the black box looked out of place on FOES and QUESTS (player). FOES now
      fades into its own window colour (skin.fill) like the shop; QUESTS gets a small game
      window in the right corner (in the middle it covered quest titles). Checked on device
      with save 11: both show, "▼ more" scrolls to COMPLETE, "▲ more" shows top right.
      Black box kept for lists of black rows (party snacks, battle list, gear).
      (Random test snacks showed TASTY SODA / ORANGE JUICE / BREAD twice: $dataItems has
      more than one item with those names; the menu lists them the same way.)
    - Note: the game's own shop does show "(OWN: N)", but only for the row under the cursor;
      the companion shows it for every row at once.
    - Loading a save from CDP for tests: `DataManager.loadGame(n)`, `$gameSystem.onAfterLoad()`,
      reserveTransfer to the same spot + requestMapReload, `SceneManager.goto(Scene_Map)`.
- **DONE: in-app game download through Steam (planned + built 2026-12-22, player's pick).** Came out of
  the comparison with Plus-Cloud/OmoriDS (artifact https://claude.ai/artifact/Y9MsE3uaaj42Ut7MhYA8Me).
  Their one-APK install (no DroidDeck, no root) is the biggest thing they have that we don't.
  Moon-DS already does depot downloads; port that, not their code (no license).
  Player's decisions: old setup routes (DroidDeck copy, appinfo.vdf, pasted key) **stay as a
  fallback under ADVANCED**; the in-app updater waits until the repo goes public (see On hold).
  Steps:
  1. **Toolchain:** Kotlin 1.9.24 → 2.2.21 + `org.jetbrains.kotlin.plugin.compose` (drop
     `kotlinCompilerExtensionVersion`), JavaSteam 1.5.0 → 1.8.0 + `javasteam-depotdownloader:1.8.0`,
     `org.tukaani:xz:1.13`, `zstd-jni:1.5.7-12@aar` (Moon-DS build.gradle.kts). Re-check SteamAccount
     against the 1.8.0 API (QR sign-in, `tryMark` busy-server retry, stats). Build + test sign-in,
     achievement sync, SHOW AS PLAYING before anything new. ~1–2 h.
  2. **Probe, before coding the flow:** PICS product info for 1150690 → which depot (OmoriDS uses
     1150694 "English, Windows" — verify ourselves), its manifest gid + size, and whether the
     launch arguments carry the 32-char key (our `keyFromAppinfo` reads the same field from
     appinfo.vdf). Also test whether an **anonymous** session gets the key (OmoriDS claims it does;
     unverified). Log only, never commit the key. ~30 min.
  3. **Downloads.kt** from Moon-DS (one game, so simpler): into `<external files>/game/`,
     pause = `close()`, resume revalidates, SHA-1 file check vs manifest → `omorids-install.json`,
     update check by manifest gid, free-space check (~1.75 GB download, ~2.5 GB room).
     Carry over Moon-DS's lessons: `depotPercentComplete` is 0–1; byte counts are cumulative;
     `android:largeHeap="true"` (OOM in VZipUtil at 256 MB); 8 decompress threads; generation
     number so an old watcher can't fail a new job; `rememberUpdatedState` in tap handlers. ~2 h.
  4. **DownloadService** (foreground, dataSync, wake + Wi-Fi lock, progress notification with
     Pause, POST_NOTIFICATIONS on first download). Copy from Moon-DS. ~45 min.
  5. **Setup flow:** STEP 1 becomes "Sign in with Steam" → STEP 2 "Download OMORI" (progress on
     both screens) → key from PICS saved like today's key → ready. Found folder / DroidDeck / vdf /
     paste move to ADVANCED. Existing installs keep working untouched. ~1.5 h.
  6. **Test on the Thor:** fresh install (`pm clear` on a test copy, not the player's saves), download,
     pause/resume, kill mid-download, update path (fake manifest id), boot to title, existing
     DroidDeck-copied install still loads. Back up saves first. ~1 h.
  Total about a day of work. Risk: step 1 (Kotlin 2.2 upgrade) touches every Compose file's build;
  do it as its own build + deploy before step 3.
  - **Step 1 DONE: 0.6.8 (versionCode 177), 2026-12-22.** Kotlin 2.2.21 + compose plugin,
    JavaSteam 1.8.0, protobuf 4.31.1, depotdownloader 1.8.0 + xz 1.13 + zstd-jni 1.5.7-12 (not used
    yet). API changes in 1.8.0: `beginAuthSessionViaQR(...)` returns a future (`.get()`);
    `pollingWaitForResultCompat()` → `pollingWaitForResult()`; `KeyValue.name` is nullable;
    `PersonaStatesCallback` → `PersonaStateCallback` with `friendId` / `gamePlayedAppId`.
    Tested on the Thor: saved login signs in; presence "Steam shows us playing app=1150690";
    SEND NOW → "Signed in without a QR code. Steam is up to date (66 of 84 on your account)".
    **Not tested:** a fresh QR sign-in (needs sign out + the player's phone) and the busy-server
    retry on 1.8.0.
  - **Step 2 DONE: 0.6.9 (versionCode 178), 2026-12-22.** Debug-only `SteamProbe.kt`
    (`adb shell am start -n com.omorids.companion/.MainActivity --ez steamProbe true`, tag
    `OmoriDS-probe`; never logs the key). PICS app info for 1150690, change 41059484:
    - **Anonymous logon gets everything** (no access token needed, same answer as signed in):
      depots, manifests and the key. So the key lookup needs internet once but no account.
    - **Key:** launch entries 0 (`OMORI.exe`, windows) and 1 (macOS nwjs) carry `--<32 chars>`
      (args length 34); it **equals the key this app already stores**. Entries 2 (macOS
      Chowdren) and 3 (linux `run.sh`) have no args.
    - **Depot to download: 1150694** (windows, english): public gid 1684408267486790136,
      size 2,039,368,158 B installed, 1,747,243,040 B download. Others: 1150695 macOS en,
      1150696/97 ja, 1150698/99 ko (`koreana`), 1150692/93 zh (`schinese`), each win + mac.
      1150691 is empty (no fields). 2126640/41/42 (win/mac/linux, the Chowdren build named in
      launch 2 + 3) have **no public manifest**: not downloadable on the public branch.
    - Branches: public buildid 8879120 (updated 2022-06-07 = v1.0.8, the last update), plus old
      v1.0.0–v1.0.7 branches. Updates will be rare.
    - Our current `www/` is 1739 MB; the depot is ~1945 MiB, so ~200 MB is the NW.js runtime we
      don't use. Step 3: check whether the 1.8.0 DepotDownloader takes a file filter (only
      `www/`); if not, download all and delete the rest after the file check.
  - **Step 3 DONE (engine, no UI yet): 0.6.10 (versionCode 179), 2026-12-22.** `GameDownload.kt`
    (ported from Moon-DS Downloads.kt): its own Steam session (WebSocket, login id "OMDL" so it
    never kicks presence / achievement sessions, busy-server retry), license list → PICS (latest
    gid + sizes; key saved to Prefs only if the app has none) → DepotDownloader depot 1150694 →
    SHA-1 file check → `omorids-install.json` (gid) in the folder. Pause / resume / update.
    - **Where:** shared storage (default `/storage/emulated/0/OMORI`, so `www/` is where the app
      already looks). Not `Android/data`: saves live in `www/save` and would go with an uninstall.
      The app already has All files access. Saves aren't in the manifest: a test file in
      `www/save` survived an update run.
    - **Whole depot kept** (~200 MB NW.js extra): the 1.8.0 file filter (`filesToDownloadRegex`)
      sits in the internal `DepotDownloader.Config`, not on `AppItem`; not worth relying on.
    - **OOM fix: `OmoriApp` (Application) sets `kotlinx.coroutines.io.parallelism=8` first.**
      JavaSteam's VZipUtil keeps an 8 MB ThreadLocal buffer per thread; the downloader unpacks on
      Dispatchers.IO (up to 64 threads) → 64 × 8 MB = the whole 512 MB largeHeap, OutOfMemoryError
      ~15 s in (twice, also with 4/4/1 workers). Moon-DS's small games never filled the pool.
      With the cap: heap 30–120 MB through the whole download. Plus `android:largeHeap="true"`.
    - **Tested on the Thor** (test folder `/storage/emulated/0/OMORI-dltest`, not the player's
      install), 4 downloads / 4 unpackers / 1 writer: full download 1742 MiB in 527 s (avg
      ~3.3 MB/s; many small files on FUSE), file check **5778 OK, 0 wrong** in 14 s, manifest
      1684408267486790136. Deleted `www/audio` (986 MB) → restart validated the rest (started at
      55 %), **pause** at 88 % worked, **resume** finished in 64 s, check 5778 OK. **Update**
      (gid set to 1) → 17 s, nothing fetched, gid back.
    - Debug-only adb trigger (MainActivity, also onNewIntent):
      `am start --activity-single-top -n com.omorids.companion/.MainActivity --es dlTest <folder>`
      / `--ez dlPause true`; logs `OmoriDS-download` every 5 s. MainActivity is standard
      launchMode: without `--activity-single-top` the intent never reaches onNewIntent.
    - **Workers: 8 downloads / 8 unpackers / 4 file writers.** Full download into a fresh folder:
      1787 MiB in **219 s** (vs 527 s with 4/4/1), heap peak 235 of 512 MB, check 5778 OK.
  - **Step 4 DONE: 0.6.11 (versionCode 180), 2026-12-22.** `DownloadService` (from Moon-DS):
    foreground service type dataSync, started by `GameDownload.start`; progress notification
    (%, MB/s, **Pause** action), partial wake lock (max 3 h) + Wi-Fi lock FULL_HIGH_PERF;
    stops itself when the download isn't busy and leaves a note. Manifest: FOREGROUND_SERVICE,
    FOREGROUND_SERVICE_DATA_SYNC, POST_NOTIFICATIONS, WAKE_LOCK.
    - **Tested on the Thor** (test folder, app sent Home 3 s after start): service
      `isForeground=true`, notification id 1 with 1 action, wake lock + Wi-Fi lock held. Pause
      action fired as root (`su -c am start-foreground-service -a
      com.omorids.companion.PAUSE_DOWNLOAD -n com.omorids.companion/.DownloadService`; the
      service isn't exported) → paused at 77 %, service gone, locks released, note "Paused at
      77 %". Resumed in the background → installed in 56 s, check 5778 OK, note "Installed",
      service and locks gone. Test folders deleted afterwards.
    - **Not done here:** asking POST_NOTIFICATIONS on screen (Android 13; granted with `pm grant`
      for the test). That's step 5 (first tap on DOWNLOAD). Without it the service still runs,
      only the notification is hidden.
  - **Step 5 DONE: 0.6.13 (versionCode 182), 2026-12-22.** Setup (MainActivity `SetupScreen`):
    - STEP 2 = "Download OMORI from Steam": not signed in → QR sign-in (`SteamAccount.signIn`);
      signed in → sizes + free space, DOWNLOAD OMORI / RESUME DOWNLOAD (n %) / TRY AGAIN;
      running → line (% · MB/s, or checking), progress bar, PAUSE. Main button always focused
      (A works). First DOWNLOAD asks POST_NOTIFICATIONS (Android 13), starts either way.
      Target `DOWNLOAD_DIR` = parent of `Prefs.DEFAULT_GAME_DIR` (Internal storage/OMORI).
      Installed → gameDir = .../OMORI/www, key from Prefs (the download saved Steam's).
      2nd screen hint: "Downloading OMORI · n %" / "Checking OMORI's files · n %".
      `GameDownload.scan` marks a folder with `.DepotDownloader` but no install file as Paused
      (RESUME after an app restart).
    - STEP 3 = key: tries the key the download saved, then **`GameDownload.fetchKey()`**
      (anonymous Steam session, step 2 finding) automatically; button GET THE KEY FROM STEAM.
      Root (DroidDeck key) only after Steam fails. Key checks run twice, 1 s apart.
    - **Old routes under ADVANCED**: DroidDeck copy (root looked for only once ADVANCED is open,
      so a first run never shows a Magisk prompt), copy-it-yourself text + SEARCH AGAIN,
      PICK APPINFO.VDF (step 3), manual folder / key fields.
    - **Tested on the Thor, real first run:** player's `OMORI` renamed to hidden `.OMORI-real`
      (findGameDir skips dot folders), prefs without gameDir/key (backup of saves + prefs on the
      PC first). Step 2 showed signed in + DOWNLOAD OMORI focused → A → download 1787 MiB in
      ~215 s, check 5778 OK → straight to the ready screen (PLAY, "No saves yet") → PLAY → title
      screen V1.0.8 + DUAL SPACE V0.6.13, CONTINUE greyed. Then restored: 14 saves, prefs equal
      to the backup.
    - **Bug found + fixed in that test (0.6.12):** right after the download, STEP 3 said "Steam's
      key doesn't open this copy" with the right key (same System.KEL SHA-1 as the player's, key
      32 chars in prefs); pressing GET THE KEY a moment later passed, and a key-only rerun passed
      in < 14 s. Cause not pinned down (download's key write vs the screen's fetch at the same
      moment). 0.6.13: prefs key tried first + each check retried after 1 s → full first run
      passed without stopping at STEP 3.
    - **Not tested in step 5:** QR sign-in, notification prompt, no-license account, full disk
      (the last two done in step 6).
  - **Step 6 DONE (edge cases): 0.6.14 (versionCode 183), 2026-12-22.** Debug extras on
    MainActivity (`dlFreeBytes`, `dlNoLicenses`, `dlPause`, `dlTest`), test folder
    /storage/emulated/0/OMORI-edgetest (deleted after):
    - Full disk (`dlFreeBytes` 500 MB) → "Not enough free space: 2042 MB needed." PASS.
    - **Bug found + fixed:** an account without OMORI made the downloader fetch nothing, then
      "No manifest saved". 0.6.14: `GameDownload.owns()` checks the licenses' packages (PICS)
      for app 1150690 first → "This Steam account doesn't have OMORI. Sign in with the account
      that owns it." PASS (`dlNoLicenses`).
    - Normal path still downloads after the check (0.4 %, then paused + folder deleted). PASS.
    - POST_NOTIFICATIONS prompt: permission revoked, OMORI hidden again (step 5 method), player
      pressed DOWNLOAD → prompt shown, allowed (flag USER_SET), download started (275 MB).
      Test download deleted, folder + prefs restored, 18 saves hash-identical. PASS.
    - **Still needs the player:** QR sign-in (SAVES & STEAM → sign out → scan with the Steam
      phone app). Queue check `omori-ds--steam-qr-180`.
- **Launcher contrast + focus + text: 0.6.15-0.6.16 (versionCode 184-185), 2026-12-22.**
  Measured on a screenshot: body text `Color.Gray` was 2.4-2.7:1 on the backdrop
  (#43514C-#4F4250). Now `LauncherBody` = Skin.DREAM.dim #C9B8F2 (≈ 4.9:1); LauncherGood
  #A5D66F, LauncherBad #FFAB91 (both ≥ 4.5:1). Focused OmoButton = white window + skin.fill
  text (was a 9 px vs 7 px white frame, couldn't see which was selected). SAVES & STEAM text:
  "14 saves on this device" (not the slot list), shorter sign-in line, no "On your Steam
  account: n" while signed out (it was the old DroidDeck report, showed 0), waiting line
  points to sign-in first. 0.6.17-0.6.18 (versionCode 186-187): QR sign-in on SAVES & STEAM
  was cut off at the bottom → while signing in, intro hidden, white 260 dp square from the
  start (step text inside until the code comes, no jump), CANCEL beside it and focused, focus
  back to SIGN IN after; "Sign in above" + DroidDeck report hidden while signing in; 2nd screen
  "Scan the QR code on the top screen". "Sign-in: CancellationException" was shown when
  CANCEL / the 5 min limit disconnected (cancels JavaSteam's poll): now "Cancelled." or "The
  QR code ran out after 5 minutes…" (timeout text not seen on device yet).
  **QR sign-in PASSED on the Thor (player, 0.6.18, 2026-12-22)**; queue check
  `omori-ds--steam-qr-180` = pass. 0.6.19 (versionCode 188), signed-in view: SEND NOW focused
  after a QR sign-in; SEND NOW / SIGN OUT no longer disabled while a sync runs (a disabled
  button can't hold focus, pressing SEND NOW lost the controller's place; presses while
  running are ignored); one count line "11 unlocked in this app, all on Steam." + note "Steam
  is up to date. Your account has 66 of 84." (was two counts that looked contradictory + a
  doubled "Signed in."); playing text without the doubled "Show as playing: on." → SHOW AS
  PLAYING button fits on screen.
- **Setup left-half panel: 0.6.20 (versionCode 189), 2026-12-22** (player's idea during a
  fresh-user test). Setup's left half shows ADVANCED's options when open (`advancedOptions`;
  toggle stays on the right; SAVES & STEAM keeps both inline), the STEP 2 Steam QR code at
  340 dp while signing in (white square from the start), else the logo. Heading "SET UP" (was
  "DUAL SPACE" twice). `autoFocus()` re-asks focus when the window gets focus: on a fresh
  start from the launcher ALLOW ALL-FILES ACCESS showed as not selected.
  0.6.21 (versionCode 190): left half animates (AnimatedContent: 160 ms fade/slide out, 320 ms
  in, 1/12 width; direction by mode order logo → ADVANCED → QR) instead of a hard swap. Folder
  / Key fields = `PadTextField`: D-pad only selects (white frame, "Press Ⓐ to type"), A /
  Enter / tap opens the keyboard, Done or B (2nd B, the IME takes the 1st) ends typing and
  focus returns to the field. Tested on the Thor (IME shown only after A).
  0.6.22-0.6.23 (versionCode 191-192): ADVANCED panel fits without scrolling: only the
  current step's options (`advStep`: step 2 = other ways + folder, step 3 = appinfo.vdf + key,
  step 1 / SAVES & STEAM = folder + key), labels inside the field frames, 24 sp heading,
  12 dp gaps, 15 sp text, shorter path texts, button "READ KEY FROM DROIDDECK (ROOT)". "No OMORI
  www/ here" only for a typed-in folder (was orange for every new user). Step 2 text shortened
  (ADVANCED was below the screen). Bug: step 2 never selected SIGN IN (focus asked while
  "Looking for OMORI…" showed, never repeated) → also asked when the search ends, once per
  state (else ADVANCED's own search pulled focus off HIDE ADVANCED). Steps 1 + 2 checked on
  the Thor; step 3's panel not seen yet.
  Fresh-user test recipe (2026-12-22, scratchpad fresh-setup.sh / fresh-restore.sh): force-stop,
  PC backup (saves + tar of shared_prefs + files), `mv` app's shared_prefs + files to
  /data/local/tmp/omorids-real (same partition keeps owner + SELinux label; the Keystore key
  stays, so the restored Steam login still decrypts), OMORI → .OMORI-real, `pm revoke`
  POST_NOTIFICATIONS + `appops set MANAGE_EXTERNAL_STORAGE default`. Restore = reverse + rm the
  test download; saves hash-identical after.
- **PARTY cards: labels dropped, 0.6.24 (versionCode 193), 2026-12-22** (player's pick of 3:
  drop labels / drop stats / drop skills). The 4th skill was cut off and the bottom screen
  can't scroll. WEAPON / CHARM / SKILLS labels gone (icons and juice costs say it; empty slot
  reads "No weapon" / "No charm"), a thin line above the skills. PASSED on the Thor (player,
  all 4 skills visible).
  "OMORI has no Steam Cloud" is unverified (only a 2021 forum
  post); could check PICS `ufs` with SteamProbe.
- **Launcher redesign: BUILT in 0.5.54-0.5.55 (versionCode 165), 2026-12-13** (player's pick,
  after In Stars and Time's 0.0.18). Launcher.kt + MainActivity.kt.
  - Ready screen: hanging logo left; DUAL SPACE + version, PLAY (focused on open, A / Enter /
    D-pad centre), one line "12 saves · no backup · Steam on", SAVES & STEAM. OmoButton = a game
    window with focusable() (not clickable(): no focus in touch mode, so A did nothing before).
  - SAVES & STEAM page: saves (backup / restore) + GAME (folder, TITLE MUSIC, ADVANCED) left,
    Steam achievements right, on the Headspace backdrop. B / BACK returns with PLAY focused.
  - Setup only while something is missing: "STEP n OF 3" and that step alone.
  - 2nd screen: LauncherPresentation (Headspace backdrop, logo, "Press A to play" /
    "Press B to go back" / "Finish setting up on the top screen").
  - Status bar hidden. Prefs.lastBackupAt (set on a good backup). GameAssets.font no longer a
    lazy (one load per game folder).
  - 0.5.55 (point 5): OmoriLogo(alive = true) on the launcher: bulb + string sway 0.45 deg
    (6.4 s), and in about half of each 7 s window a short flicker (bulbFlicker, wall-clock
    seeded, so both screens flicker together). LauncherMusic: bgm user_title (the title's
    default; the other title tracks belong to special endings) decrypted from .rpgmvo (16-byte
    header, first 16 bytes XOR the image key) to cache/launcher_title.ogg, looping, fades in to
    35% volume, stops on leaving. Off switch: SAVES & STEAM, TITLE MUSIC.
  Checked on the Thor: both screens (screenshots), D-pad down + A opens SAVES & STEAM, B back
  with PLAY focused, music player started (dumpsys audio). Flicker not caught on a screenshot.
  Waiting for the player's look.
- **Code review fixes: BUILT in 0.5.52 (versionCode 162), 2026-12-07.** /code-review high over
  App/app/src/main. Fixed: (1) a done-but-not-told quest that a newer quest replaces gets
  UPDATED again (0.5.51 had made it COMPLETE + NEW); trackerWalk shared by both quest checks;
  questsDoneNow has its own try/catch. (2) ThorPad: Start / pad Back / DPAD_CENTER use internal
  bits 9 / 7, folded into B / A in state(), so releasing Start no longer releases a held B.
  (3) GameSetup.runSu: output read on its own thread, so the su timeout works (an unanswered
  Magisk prompt used to block forever); SteamSync uses it. (4) copyFromDroidDeck drains merged
  stderr while polling (a full stderr pipe could stall the copy). (5) Achievement icons: one
  download per icon (lock), unique temp file, length check, disconnect. Left: GameAssets.font is
  a lazy pinned to the first game folder (only matters when switching folders); a rare overlap
  in section 0's data-cache fix (two CallEvents for different maps at the same moment).
  Tested on the Thor (save 12 in memory): QUESTS shows DAISY'S DILEMMA + STICK IN THE MUD
  first in COMPLETE with TELL MARI (screenshot); after CE 63 ran, MARI logged exactly those two
  and the badges were gone. Start/B via sendevent on /dev/input/event9 (Odin Controller,
  BTN_EAST 305 = B, BTN_START 315): B held + Start down/up → mask stays 2; Start tap opens and
  closes Scene_Menu. Note: a held escape (B or Start, ~0.5 s) doesn't open the menu on the map,
  only a tap does; same for plain B, so it's the game's input timing, not this change.
- **Done quests marked before MARI: BUILT in 0.5.51 (versionCode 161), 2026-12-07.** Player:
  finished STICK IN THE MUD and DAISY'S DILEMMA still showed as active (OMORI only updates the
  log when MARI's tracker runs). Player picked "DONE · tell MARI" over moving them silently or
  leaving it. omorids.questsMariWouldComplete: last reachable setQuestCompleteState per quest in
  CE 63 (same branch test as questsMariWouldLog), 0.9 ms, cached 1 s. Logged quests it says are
  done go to COMPLETE first with a green TELL MARI badge and "Done! Talk to MARI to mark it
  complete." Save untouched. Steps (setQuestMessageIndex) not used: the order rule got BASIL's
  wrong (3 vs MARI's 7). Checked live: exactly FlowerPuzzle + StickInTheMud. Waiting for test.
- **Stuck after JUNKYARD (X) conveyor: FIXED in 0.5.50 (versionCode 160), 2026-12-07, confirmed
  by the player the same day.** Player: after the 404 fight, went down and landed in the previous
  area unable to move. Cause: nwcompat's patches/omori/performance.js caches loadDataFile by
  variable name, so YEP_CallEvent's `$callEventMap` kept the first map ever called from (149).
  Map 151 ev5 (conveyor, "CallEvent 2, Page 2" → teleport to map 142) ran map 149's ev2
  (teleport to 150 at 1,4); common event 401 CONVEYOR START then looped moveToPoint(5,3) on
  the wrong map. Proven live (asked Map151, got 28×30 map 149). Fix: omorids.js section 0
  re-reads a name asked for with a different file. Any CallEvent across maps was affected.
- **Widescreen: selective version BUILT in 0.4.42 (versionCode 107), 2026-12-05**, details in
  section 4 (1h). The 0.4.41 version made every scene wide; the player's test found the title
  boxed in, the option only working after a restart, the next room showing beside Basil's house,
  the hangman pickup looking wrong and the night-door sprite showing below the edge: OMORI's
  content is made for 640×480. So now only battles, open maps, the title (0.4.43), the boot splashes and the save / load
  screen (0.5.1) and the night scene (0.5.2) are wide. Picking up the hangman puzzle
  works fine (player). Night door scene confirmed fixed by the player (0.5.2). 0.5.3: night maps no longer
  switch to 4:3 for scene pictures (the stairs, and the 4:3 → wide jump after the door, "felt
  weird"): they stay wide and the picture gets black bars at the sides. Waiting for the
  player's test.
  0.5.4 (player's finds): the Faraway day card said DAY on FEAR OF HEIGHTS (no (NIGHT) in its
  name, FA NIGHT switch off there): night-scene maps (mapMood) now count as NIGHT. The map title
  said "MOM'S ROOM" all over the player's house: that is the game's own leftover display name on
  maps 14 / 18 / 78; shown as HOME (omorids.MAP_TITLES). 0.5.3 brought the door sprite back
  (0.5.2 only hid it because the scene picture switched the map to 4:3): while a scene picture is
  up, the black frame (all four sides) now sits over the pictures (after _pictureContainer, under
  the screen fades), so outside 640×480 is black as in 4:3. Door confirmed by the player (0.5.4).
  0.5.6 (player's finds): the R1 world map and the hangman (L1) stretched the picture when opening
  and closing (the size switched wide → 4:3 → wide around them), and after a few R1 opens the
  party sat off centre: coming back, the map shifted the camera for the size change although the
  camera was never placed for 4:3. Now both scenes keep the size they're opened from: built as at
  640×480 (Graphics._width/_height swapped during create only), moved to the middle, the blurred
  game behind them (the player wanted to see the game behind the hangman). The hangman's
  all-letters "crash" run stays 4:3 (it closes the game and places a sprite by Graphics' size).
  The camera now shifts only by the size it was placed for (omorids.cameraSize: set by
  performTransfer and by every map build). Tested from save 6 in memory: 3× R1 and the hangman,
  960×540 the whole time, camera unchanged.
  0.5.7 (player): the R1 map got a frame like the hangman's windows (a Window_Base 640×480 in
  the game's skin, background off) instead of floating on the blurred game. The key that opens
  an overlay closes it: R1 ('pagedown') the map, L1 ('pageup') the hangman (same conditions as
  their cancel; L1 no longer pages the hangman's letter list up, R1 still pages down). Tested
  from save 6 in memory with simulated presses.
  0.5.8 (player's pick of 3 ideas, the floating mirror in FOREST PLAYGROUND showed on the wide
  map: it comes with a message, so the map couldn't switch to 4:3): open maps now stay wide
  through full-screen scene pictures; while one is up, the map around 640×480 is dimmed (60%
  black) and a window-skin frame sits round the picture, like the R1 map (omorids.updatePictureFrame,
  over the pictures, under the fades). Pictures are clipped to 640×480 meanwhile (a sprite-sheet
  picture showed its next frame beside it in a test). Night maps keep their black frame. Tested
  with the mirror event's own commands from save 6 in memory: framed during the message, gone
  after. 0.5.9 (player): after the mirror a white 640×480 box stayed over the map: PIXI makes a
  mask renderable again when it is unset, so the clip mask drew itself; now kept
  renderable = false. Checked with a screenshot after closing the mirror (0.5.8's test only
  read flags). Confirmed by the player: mirror, R1 map and hangman (0.5.9, committed de38b03).
- **World map on the 2nd screen: built in 0.5.5, removed in 0.5.6** (player: not enough value).
  The research stays useful: Omori BlackLetterMap.js draws img/system/blackletter_bg plus
  per-area overlays (switches 23–29 / 900–906, names 30–36); letters = items 850–875 (common
  event 160; variable 19 is reused elsewhere). The hangman stays in game only (L1).
  The player looked through all seven title looks with a temporary Y switch (0.4.44–0.5.0):
  approved; the switch was removed in 0.5.1.
  Research notes: existing mods give no usable code (mods.one "Omori Widescreen" page wouldn't
  load; NotKurator/Omori-FullScreenFix has no source and forbids changes; Plus-Cloud/OmoriDS, another
  Thor app with 960×540, has no license).
- **Mods via OneLoader.** Player wants story / mechanics mods (REVERIE, THE DREAMER, AUTUMN BREAK,
  NEMURI, CEP, Customisable Difficulty). nwcompat supports OneLoader (fifomori's "Enable
  OneLoader": `index-oneloader.html`); limits: zipped mods must be unzipped, some XHR asset
  patching unsupported. Expected clashes: our 20 save slots, our OPTIONS entries, the battle
  screen. Ours should step aside where a mod covers the same thing. Not now: Omori en Español,
  Improved Save & Load Menu, Self-Cheat Guide.
- **Settings reorganised: BUILT in 0.5.17–0.5.18 (versionCode 128), 2026-12-05.** Player: no
  settings on the 2nd screen ("not on both screens"), too many entries in GENERAL. Now:
  - GENERAL: only the game's own entries again.
  - New tab **EXTRAS** (second after GENERAL since 0.5.19, category window 5 columns): WIDESCREEN,
    SIDEBARS, FAST FORWARD, AUTO TEXT, RUMBLE, TOP SCREEN EXTRAS, STORY ON 2ND SCREEN, UNLOGGED
    QUESTS. A Window_OmoMenuOptionsGeneral subclass, in both option screens (title + pause menu);
    in the pause menu it copies GENERAL's slide (x, y, height, openness) every frame.
  - Merged: CLAMS + BATTLE BUTTONS + ENERGY BAR (TOP) → TOP SCREEN EXTRAS: SHOW / MOVE (old
    defaults) / MINIMAL (also hides the energy bar); CUTSCENES + LONG DIALOGUE → STORY ON 2ND
    SCREEN: LOGO / DIALOGUE / OFF. Old keys still answer via omorids.OPTION_FROM; saved choices
    migrate in applyData.
  - SYSTEM: CLOCK & BATTERY, **DIM WHEN IDLE** (new: OFF / 1 MIN / 5 MIN, no touch on the 2nd
    screen for that long → 85% black overlay, not in battle or the backlog; a new context or a
    touch wakes it, the waking touch doesn't reach the button), ACHIEVEMENT POPUPS. LEFT / RIGHT /
    OK change them.
  Checked: both option screens, all tabs (screenshots), dim after 1 min + tap to wake.
  0.5.24–0.5.25 (player): TOP SCREEN EXTRAS and STORY ON 2ND SCREEN hidden (`hidden: true`,
  omorids.option returns their default: MOVE, LOGO), so EXTRAS has 6 entries. DIM WHEN IDLE
  counts playing as activity: any held button or top-screen touch sets omorids.lastActivity
  (Input.update / TouchInput.update hooks), sent as state.activeAt in 10 s steps; the companion
  dims after that long without a touch *and* without game input. Checked: lit after 80 s of
  presses without touches, dark 75 s after the last press.
  0.5.26–0.5.27 (player feedback): save list no longer crashes after saving and backing out
  (_saveIndex -1 skipped in the jump code). Victory text on the 2nd screen is tappable (= A,
  omorids.tapOk). AUTO TEXT listed FAST → OFF like BATTLE TEXT (`order` in OPTIONS; stored
  values unchanged). JUICE drop: the light grey fades into the game's dark-teal outline (no
  white edge). Widescreen rule: one room of 30×17+ tiles, or a night map. Walkable patches
  under ROOM_MIN (20) tiles no longer count as a room, so PINWHEEL FOREST EAST (map 99, an
  11-tile strip at its left edge) is wide. Checked: map 99 wide, home (night) still 8 rooms,
  save list index -1 no error, auto text order.
  0.5.28: wide → 4:3 map change re-centres the camera on the player (Galv camNorm, no scroll)
  instead of shifting it by half the size difference: a camera held at the map edge at 960 wide
  ended up 5 tiles off (FOREST ALCOVES, map 426). Event cameras still get the shift.
  0.5.29–0.5.30 (player): the boot loading screen is wide. Scene_Boot already runs when our
  onload patch lands, so SceneManager.updateScene sizes it from the option each frame (the
  config loads during boot), and the lamp (Loading.png, 640×480, "screen" blend) is drawn at
  the real bottom-right instead of centred. Shops (Scene_OmoriItemShop) keep the size they're
  opened from (keepsSize): wide over wide maps; its windows go by Graphics' size. Checked: boot
  recording, mailbox shop over PINWHEEL FOREST EAST (wide) and FOREST ALCOVES (4:3).
  0.5.31: unlogged quests = what MARI's tracker (common event 63) would log right now: every
  branch around an addQuest evaluated with Game_Interpreter.command111 (if true / else of a
  false if), not just the nearest switch. HECTOR showed while holding the HECTOR rock (armor
  50, which MARI's tracker checks first); its nearest switch was an unrelated outer one (1546).
  Checked live: the result matches MARI's log, BasilHouse still dropped as replaced.
  0.5.32 (player's idea): a one-room map over a moving / looping parallax (loopX/Y or Sx/Sy set)
  can be wide from 20×15 tiles: the parallax fills past the map's edges (NEIGHBOUR'S ROOM, map
  88, 29×28, Space_parallax). Still parallaxes stay out (often the room's own art).
  0.5.33: breaktime_frame (the white border round the screen while playing cards with friends)
  is a layer picture: stretched to the screen edges, no framed / dimmed 4:3 box.
  0.5.34: fear effects over the map (FEAR_PICTURE: fear_spiders_effect, fear_hands_effect*)
  aren't scene pictures: no frame, and scaled evenly ×1.5 round their centre so they reach the
  wide edges (PYREFLY FOREST's spider legs; the dark overlay was clipped with the box).
  0.5.35 (player): 4:3 ↔ wide transition. setResolution calls omorids.sideCurtain when the size
  flips: two black curtains over the side bands; to wide they slide outwards (the view opens
  from 4:3), to 4:3 they fade so the sidebars fade in. CURTAIN_MS = 380.
  0.5.36 (player: "still a bit abrupt"): the sidebars and clock fade with the game
  (omorids.gameBrightness: $gameScreen brightness on map/battle, the scene's _fadeSprite, the
  black_screen picture), so transfers go dark all over before the size flips. Player: "much
  smoother". Committed as ec1bb60.
  0.5.37 (player): GAME OVER wide (Scene_Gameover in the wide list). Its RETRY? question and
  YES / NO use 4:3 numbers: moved by the wide offset after createRetryWindows.
  0.5.38: a room also needs ROOM_SIDE (4) tiles both ways: CATTAIL FIELD (map 119, 99x55) had
  its bottom row walkable and cut off (99 tiles, 99x1), which made it 2 rooms and kept it 4:3.
  0.5.39 (player): SKILL / SNACK / TOY cards all the same height (description minLines 2). A
  long list scrolls on its own below the turn card (card stays at its spot from the buttons
  layout, remembered via onGloballyPositioned), BACK pinned under it; the game's cursor row is
  kept in view (BringIntoViewRequester). Player asked pages vs scroll: scroll picked.
  0.5.40 (player): telescope / binoculars views (MASK_PICTURE: view_telescope, view_binoculars,
  black masks with a hole) extend their black over the sides on a wide map: the scene-picture
  dim goes to full black and the frame hides while the mask shows (VIEW: OTHERWORLD, map 490).
  0.5.41 (player): the battle list scrolls to the cursor on every move, not only on open (one
  BringIntoViewRequester per row, after a frame). The speed badge uses OMORI_GAME2.ttf.
  0.5.42 (player): full-screen animations on a friend (Sprite_BattleFaceAnimation layer): the
  face cells (second sheet, pattern 100+, e.g. 0_face_transition) move out by the wide offset
  towards their corner, onto the portrait. AUBREY's HEADBUTT (anim 30) flashed a square beside
  her box. Checked by recording a staged battle (in memory).
  0.5.43 (player asked to check every attack): audit of all 45 full-screen battle animations.
  0.5.42 missed real skills (they play on the target's layer) and would have split OMORI's face
  grid. Now per sheet, worked out from the cells (omorids.animSheetKinds): "portrait" sheets
  (60%+ cells on the face boxes: HEADBUTT, HERO's CHARM/CAPTIVATE/MESMERIZE/SMILE/SNACK TIME/
  LOOK AT HERO, KEL's RALLY, foes' FIRE MAGIC, SWING MACE, BREAD ROLL, HOOLIGANS, BULLET HELL,
  SNOW STORM, EVIL COOKIES, SPROUT TRAIN hits) move towards their corner; their other sheet
  follows off the middle row ("near": RALLY's hat; SPROUT TRAIN's sprouts stay joined); "grid"
  pictures (a frame with 10+ points of the 4×3 tile grid: CALM DOWN/FOCUS/PERSIST/OVERCOME and
  BROKEN versions, FINAL ATTACK, VAPORS, PEPPER SPRAY, SPIDER WEBS, BLAST MUSIC) scale evenly to
  cover the screen. The rest (big art in the middle, things flying across) stays as drawn.
  0.5.44 (player: "OH YEAH" next to KEL?): "row" kind, a friend animation drawn in one row
  beside a box row. KEL's FLEX (arm out of his box + "OH YEAH", y 135) moves rigidly towards
  his box; HERO's CALL OMORI/AUBREY/KEL and LOOK AT HERO speech bubbles (y -96) move towards
  their side. Not yet seen on screen (built while the player had the game open).
  Also 0.5.44 (player): title screen shows "DUAL SPACE V<app version>" under the game's V1.0.8
  (createVersionText wrapper, omoridsNative.appVersion() = BuildConfig.VERSION_NAME), drawn
  under the DEEDS panel. Checked live on the title screen.
  Also 0.5.44 (player: HEADBUTT worse in 0.5.43, AUBREY shown twice): her art is one picture
  of 6 tiles; "near" moved the lower tiles only. Tiled sheets (omorids.isTiledSheet: two cells
  in a row/column 150-260 px apart in a frame) no longer follow the boxes. "near" is now only
  LOOK AT HERO 2 / SNACK TIME bubbles, RALLY's hat, CHARM's sparkle. Hot-fixed live in the
  running game too (helpers redefined over CDP).
  0.5.45-0.5.46 (player: HEADBUTT's box cover missing): friend skills play full-screen
  animations in the battle field (Spriteset_Battle), under the face boxes, so cells meant for a
  box were hidden, in 4:3 too (only a sliver showed). "portrait" cells from an animation in the
  battle field are drawn by a twin sprite in an overlay at the top of the scene
  (omorids.cellOnTop; twins removed in Sprite_Animation.remove). The target of a position-3
  animation is a plain Sprite_Base, so 0.5.45's "target is Sprite_Enemy" test never matched;
  0.5.46 goes by the layer (omorids.inBattleField). Checked on the player's save 9, troop 40:
  HEADBUTT's black-to-white cover sits exactly on AUBREY's face square, CHARM's smiling HERO on
  his box (also hidden before), FLEX's arm + OH YEAH out of KEL's box.
  0.5.47 (player: turn card too big with 3 U.F.O.s, squeezing the skill list): same foe with the
  same edge is one row "vs U.F.O. ×3"; while the skill/snack list is open the card leaves out
  its skills and follow-ups rows (TurnCard compact), the list gets that room.
  0.5.48 (player: JUNKYARD (I), map 142, 29×30, not wide): maps 28-29 wide can be wide when
  their biggest walkable piece spans 20+ tiles (c.mainRoomW from findRooms); MV centres a map
  narrower than the screen (16-32 px black each side). Scanned all 517 maps (.KEL read via
  Encryption.decrypt, then visited in a throwaway new game): newly wide JUNKYARD (I)/(VIII),
  MARINA HALL TO BOSS, HUMPHREY BOSS ROOM, SPROUTMOLE TOWN 4, MARI COFFIN (all six screenshotted,
  fine); RECITAL STAGE, LIGHTHOUSE, Mari's Tree stay 4:3 (2+ rooms); tiny rooms/corridors
  (SHRINKING/VERY SMALL/SMALL REPEATING ROOM, GATES TO THE TREE, TRAIN STATION, BAKING ROOM)
  stay 4:3 by the 20-tile rule. The 14 moving-background ones were already allowed.
  0.5.49 (player: "move to corner"): HUD_PICTURE (junk_key_N, at 590,12) keeps its corner on a
  wide screen (x + 2·offset when right of 320, y likewise below 240). Checked live in the
  player's JUNKYARD (I) (display-only patch over CDP): top-right, same margin as in 4:3.
  Also 0.5.49 (player: "remove the frame for the tag pictures"): the JUNKYARD tag photos
  (DW_T_JY, the photo's own sky/junk background, transparent around it, + DW_T_HEROKEL etc.)
  are CARD_PICTUREs: no frame or dim, they float over the wide map. Set live in the player's
  game; the photo had closed before a screenshot.
  Also 0.5.49 (player: picnic conversations, 5+ lines, never used the logo/backlog): BREAK TIME
  (cooler → CE399) chat comes from "breaktime_chatter", shown by the map's parallel "BreakCam"
  event (JUNKYARD (IV), map 145, EV15 page 1, 8 lines), not the main event, so the line count
  never saw it. Any breaktime_chatter line is now a long dialogue (kind 2) from its first line,
  while its message is open + the grace (omorids.breakChatKind).
  Player declined: fear effects toggle, start tab, battle page choice. Waiting for the player's test.
- **Look-at views.** Drawings, signs, photos, mirrors, telescope views and area logos keep the
  map (0.4.31, `omorids.LOOK_PICTURE`); the player tests it and may want something else there.
- **Faraway errands** on the day card: skipped for now. Faraway has no quest log; errands exist
  only as ~140 "Q- … (Start) / (End)" switches with dev labels. Revisit once the player is there.
- **Pause menu in widescreen: BUILT in 0.5.10 (versionCode 120), 2026-12-05** (player: on a
  wide map the menu should stay wide). Scene_Menu and its pages (Scene_OmoMenuItem / Skill /
  Equip / Options) keep the size (keepsSize). boxScene: built and run as at 640×480 (create,
  start, update, stop, terminate under as640, which now also swaps Graphics._boxWidth /
  _boxHeight), everything but the backdrop in a box at the 640×480 offset, clipped to it (the
  game keeps a cursor mark just off screen); later addChild calls go into the box. The window
  layer is moved, not boxed (it clips to its own screen rect: OPTIONS was cut off). Tested from
  save 6 in memory: menu, EQUIP, POCKET, SKILLS, OPTIONS laid out right, camera unchanged after.
  Player confirmed: "pause menu works".
- **MARI's advice (quest log) in widescreen: BUILT in 0.5.12 (versionCode 122), 2026-12-05.**
  Scene_OmoriQuest went 4:3 and stretched for a frame on exit. Now in keepsSize + boxScene like
  the pause menu (its windows are direct children, the map snapshot is _backgroundSprite).
  Checked save 5 in memory: opens centred over the wide map, closes with no stretch frame
  (screenrecord), camera unchanged. Waiting for the player's test.
- **Quest replaced by a newer one: BUILT in 0.5.10.** QUESTS showed two BASIL quests (BasilHouse
  logged + Missing unlogged, with UNLOGGED QUESTS: SHOW); MARI's tracker removes BasilHouse when
  it logs Missing (both under switch 981). omorids.loadQuestReplaces reads that from the tracker
  (removeQuest under the same switch as another quest's start → replaced; finds Missing →
  BasilHouse and Abandoned → Missing). The old quest shows once with UPDATED ("Something new
  happened. Talk to MARI to update it."), the unlogged one is hidden.
  0.5.12: player saw two BASIL quests again after MARI logged Missing (BasilHouse's start switch
  1559 stays ON after its removeQuest). A start-switch-ON quest that a logged quest replaces
  (following the chain, so Abandoned hides Missing and BasilHouse) is no longer pending. Checked
  with the player's quest list in memory: one BASIL. Waiting for the player's test.
- **Area card fade-out: FIXED in 0.5.11 (versionCode 121), 2026-12-05** (player: "seems a bit
  odd"). The card ("VAST FOREST", picture area_logos, a sprite sheet shown by an autorun event
  on entering an area) counted as a full-screen scene picture: before 0.5.8 the map switched
  to 4:3 and back around it, since 0.5.8 it got the dim + frame, which popped off as it faded.
  omorids.CARD_PICTURE excludes it from scenePictureUp. Recorded with screenrecord walking from
  PATH TO BASIL (I) into PINWHEEL FOREST WEST (save 5 in memory): the card fades over the wide
  map. Player: "looks nice".
- **Cutscene videos in widescreen: FIXED in 0.5.13 (versionCode 123), 2026-12-05.** The old note
  ("sidebars miss .webm cutscenes, separate <video> element") was wrong: ysp.VideoPlayer draws a
  PIXI sprite into the spriteset's _videosContainer, so BLUR already copies it. The real gap: the
  sprite sits at 0,0 at its 640×480 size, i.e. in the left part of a wide map. The container now
  moves by wideOffset and omorids.sceneVideoUp gives it the scene-picture dim + frame (and side
  bars on letterboxed maps). Checked on map 92 with whitespace_something.webm muted: centred,
  framed, frame gone after stopVideoById. Waiting for a real video scene in play.
- **Open MARI's advice / FOE FACTS! from the 2nd screen: BUILT in 0.5.13.** QUESTS: tap MARI's
  header. FOE FACTS!: "OPEN ON TOP SCREEN" under the FILED count. omorids.openGameScreen pushes
  Scene_OmoriQuest / Scene_OmoriBestiary (the book needs item 128), only while canTalkToMari (map,
  free to walk). Checked (save 5 in memory): quest log opens wide, FOE FACTS! opens 4:3 like from
  POCKET, both return to the wide map.
- **POCKET crash in widescreen: FIXED in 0.5.14 (versionCode 124), 2026-12-05** (player: crash on
  FOE FACTS! from POCKET, "this.parent.canUse is not a function"; since 0.5.10, any item). The
  USE / TOSS box asks its parent (the scene before boxing) canUse. The box now passes canUse,
  hasComment and _legendWindow through to the scene (scan of every this.parent.X in Window_/Sprite_
  code: only these). Checked: the same onItemListOk call, then USE opens FOE FACTS!.
- **FOE FACTS! in widescreen: BUILT in 0.5.16 (versionCode 126).** At 4:3 it left POCKET 4:3 after
  it and the map stretched back on closing. Now keepsSize + boxScene, the screen it came from
  blurred behind it, and the box's clip removed: the foe page's own rectangle mask nested inside
  it kept clipping, so only the left page showed (0.5.15). Checked: from POCKET (back to a wide
  POCKET) and from the 2nd screen, foe picture in place.
- **Save list jump: FIXED in 0.5.13.** updatePlacement scrolled 28 px a frame, so wrapping 1 ↔ 20
  (or opening on a late latest slot) slid through the list. Any jump of more than one slot now
  lands at once (same end position). Checked: 1 → 20 and 20 → 1 within one frame.
- **STRESS OUT: cut (2026-12-05).** CE913 "Release Stress" only fires for the real-world
  character (actor 8 gets STRESSED OUT, Faraway battles), and its animation is mostly the
  character, not a battle effect. Revisit only if Faraway shows something else.

### On hold / decided against
- **In-app updater: BUILDING (2026-12-22, repo public at github.com/jvdwijk/Omori-Dual-Space).**
  - Release key: `H:\Projecten\AYN Thor\keys\omori-dual-space.jks` (outside every repo; cert
    SHA-256 63:40:9D:40:…:11:F1), password in `App/keystore.properties` (git-ignored). Every
    build, debug included, is signed with it (build.gradle.kts), so PC builds and releases
    install over each other. Losing the key = installed copies can never update again.
  - The Thor moved to the new key on 2026-12-22 (0.6.43): uninstall + install, with
    files/ + shared_prefs/ copied back over root (saves are in shared storage anyway).
    Needed again after: all-files access (`appops set … MANAGE_EXTERNAL_STORAGE allow`),
    Magisk grant (new uid), Steam QR sign-in (the token is tied to the old Keystore).
  - `Updater.kt`: launcher checks `releases/latest` once per app start; "UPDATE TO V…" under
    the version on the ready screen → "install unknown apps" switch if needed → download to
    cache → check package, newer versionCode, same signer → PackageInstaller session; its
    answers come back to MainActivity (ACTION_STATUS). Quiet when offline / no release.
  - `tools/release.sh`: signed release APK `OmoriDualSpace-v<ver>.apk` + `gh release
    create v<ver>` with the `## [<ver>]` section of CHANGELOG.md as notes (or a notes file as
    argument); refuses with uncommitted or unpushed work or an empty section.
  - 0.6.44: the launcher no longer asks for root by itself (player): achievements without a
    Steam sign-in only go through DroidDeck from "SEND THROUGH DROIDDECK (ROOT)" on SAVES & STEAM.
  - Releases: v0.6.45 (first, 2026-12-22), v0.6.46, v0.6.49. **Checked on device:** the
    in-app update 0.6.44 → 0.6.45 (button, Android's dialog, app back as 0.6.45).
  - Launcher (player, two reviews): the version line under DUAL SPACE is the notice,
    "v0.6.49 · UPDATE TO V0.6.50 ›" with the action in green; progress / errors in the same
    spot. Checks again whenever the launcher comes to the front, at most once a minute
    (GitHub's API can answer from a cache for a minute; a check right after a release missed it).
  - Test without a release (debug builds): `am start -n com.omorids.companion/.MainActivity
    --es fakeUpdate 9.9.9` shows the notice (its UPDATE fails on purpose).
- **Photo album:** on hold; some late-game photos shouldn't surface on a 2nd screen. Discuss first.
- **Hidden built-in settings** (`screenEffectsEnabled`, `battleAnimations`, …): skip until we
  know why OMORI hides them.
- **Best-target hint:** parked ("might be too cheaty"). **Tap-to-walk:** scrapped.
- **Screenshot button:** scrapped. **Night map flicker, creeping fingers:** built, removed by the
  player (0.4.36); don't re-propose.
- **Attack effects on foes:** removed (0.4.39); the 2nd screen has the follow-up bubbles then.
  Only a foe's attack on a friend shows.
- **Won't do (cheats / story-breaking):** teleporting, adding items or clams, editing switches,
  saving outside MARI's picnics, auto-battle, hidden saves on suspend.

### Not proven yet
- A real new Steam achievement unlock in play (card + rumble + quiet re-unlock + Steam sync).
- A save from this app loading in the PC game (expected: same RPG Maker files).
- A long sleep (hours) on battery; root key-read from DroidDeck with root granted; the in-app
  "copy from DroidDeck" button.

---

## 2. Player's rules and decisions (don't relitigate)

- **It adds, it never duplicates.** Battle: add info the game doesn't show, or declutter the top
  screen. A plain mirror is not enough.
- **Spoiler-safe by construction.** Only what the save has seen: logged quests, met foes, owned
  items (EMOTION CHART item 136, FOE FACTS! item 128). Achievement names are spoilery: 82 of 84
  are hidden, shown as ??? until X.
- **Quiet is a valid state.** Story scenes get the logo or the running dialogue, never a busy screen.
- **Game assets:** may be read at runtime from the player's own game folder (fonts, faces,
  icons, window skins, animations); never shipped in the APK. Nothing decrypted goes into the repo.
- **Everything toggleable** through our entries in the game's own OPTIONS menu (section 4).
- **Tests use saves loaded in memory, never saved.** Never install over a running game without
  checking `topResumedActivity` and the player's OK (or a save).
- One tap confirms a target (no select-then-confirm). Battle buttons default to the 2nd screen.
- Commits: `feat:` / `fix:` / `chore:` + short description, only when the player asks.
- **Releases (player, 2026-12-22):** a release is not a version step.
  1. Dev builds: patch bump on every install to the Thor; never released.
  2. Regular release: when a batch of player-visible work has passed on the verify queue;
     Claude suggests it (end of such a session), the player decides. Notes cover everything
     since the last release, written for players in CHANGELOG.md under `## Unreleased`.
  3. Every 0.x jump (the player's milestones) always gets a release, with fuller notes.
  4. Hotfix: a bug in a released version that breaks play or setup is released right away.
  Publish only when the player says so: rename `## Unreleased` to `## [<ver>] - <date>`, add a
  new empty `## Unreleased`, commit + push, run `tools/release.sh`.

---

## 3. How to work

### OMORI alone at night (0.6.2-0.6.5, 2026-12-20)
Player: from CATTAIL FIELD on, OMORI is alone and the game turns spooky; the friends don't come
back, it goes on to White Space and then the real world. Wanted: "subtle like the night house,
static and muted colours".
- Game marks: switch 1488 "Otherworld_Night" (FOREST PLAYGROUND ev1 p4 turns it on; nothing turns
  it off), party = OMORI only, tint -68 (CATTAIL FIELD ENTRANCE ladder, after switch 994), the
  game's fear_hair picture. PHOTO FRAME (map 213, under CATTAIL BARN) has tint 0, no music, BGS
  AMB_scary_swell, black with white lines: so the tint can't be the trigger.
- omorids.spook(): 1488 on + party = actor 1 only + var 22 <= 1. "field" when the map has a
  parallax (CATTAIL FIELD), "dark" when not (PHOTO FRAME). Sent as state.spook. White Space and
  the real world end it by themselves (their own looks; var 22 > 1).
- field: whole 2nd screen through a colour filter (35% saturation, 85% brightness), static over
  the map. dark: Skin.BLACK windows, night map palette + the night house's light around OMORI,
  static. WORLD side bars: Black Space grid in both. BLUR follows the game anyway.
- MapStatic (MapPanel.kt): grey grain ~8 fps, max alpha 16 (field) / 11 (dark), a band drifting
  down. 0.6.2 used 26: too loud on black.
- Checked on the Thor with save 12 in memory (friends removed in memory, nothing saved): field
  and dark looks shown, spook "" with the full party.
- 0.6.4 (bottom screen recorded walking into CATTAIL FIELD): the old room flashed "dark" ~0.6 s
  ($dataMap is null while the next map loads), then grey snapped on. Now spook() keeps its last
  value while loading/transferring, and the colours + static fade in over 1.5 s.
- 0.6.5 black letter vision: picking up a black letter (PHOTO FRAME etc.) runs common event 37:
  cut to black, ~3 s in DESCENT (map 148), back. Switch 1129 "[Blackletter Null]" (only CE 37
  sets it) is on for the whole vision. The push then resends the last state from before it
  (visionHold: map, player, markers, spook, story...) + state.vision; pushMapIfChanged is skipped,
  so DESCENT is never drawn or marked seen. MapStatic swells to alpha 150 in 0.4 s, settles in 1.2 s.
  Player chose this over hiding it silently or showing DESCENT. CE 161 "Blackletter Descent" (the
  real trip there later) doesn't touch 1129.

### In-game on Steam (0.6.0, 2026-12-18)
Player: like In Stars and Time 0.1.8-0.1.9. Port of its SteamPresence.kt (same code, OMORI's app
1150690, login id "OMDP"; SteamAccount's sync sessions use "OMDS").
- A second Steam session while GameActivity is on screen: onResume starts it, onPause (sleep, app
  switch, quit) sends "no games" and logs off. Offline: retries 3 s growing to 60 s; the game never
  notices. Another device playing on the account: we take our report back and wait.
- Once signed in it also sends deeds unlocked while offline (SteamSync.localAchievements vs onSteam).
- Switch: SAVES & STEAM > STEAM ACHIEVEMENTS > SHOW AS PLAYING (pref playingOn, default on).
- Log: `adb logcat -s OmoriDS-steam` ("Steam shows us playing app=1150690" is Steam's own answer).
- Device-tested by Claude (0.6.0): in game within 2 s of start; sleep sent "stopped" within about
  1 s; after unlock (player) in game again within 2 s; Wi-Fi off 60 s: in game again 12 s after
  Wi-Fi came back.
- Not tested: hours going up on Steam, another device playing, the switch on screen.

### Edge fill: rooms floating in black look wide (0.6.7, 2026-12-20)
Player (PLAYER'S HOUSE (DAY) bedroom, 90x80 map of rooms in black): with WIDESCREEN on, extend
such rooms by making the sidebars black (or whatever colour the game's background is), not by
showing more of the map.
- Section 1c (omorids-ambient): after each render, every 15th frame (~4/s), the canvas' left and
  right 2 px columns are drawn into a 2x32 probe canvas (willReadFrequently) and read back. All 64
  samples within 6 of each other = one solid colour. Two such samples in a row put a full-screen div
  (z 1, under the game canvas, over BLUR/WORLD) in that colour, fading in 300 ms; two misses fade
  it out. Off while the game is wide or WIDESCREEN is OFF; BLACK sidebars look the same anyway.
- The edge colour is the real frame's, so it follows fades and tints by itself.
- Tried live (injected the same code by CDP in the bedroom): edges rgb(0,0,0), screen black
  edge to edge. The faint grey line at the right screen edge is not ours (also there before,
  under the WORLD pattern).

### Save screen to 4:3 map stretch (player, 2026-12-18): FIXED in 0.6.6 (2026-12-20)
- Player: going from the save screen back to a non-widescreen area stretches the screen for a moment.
- 2026-12-18 not reproduced (save 3, VAST FOREST). 2026-12-20 the player recorded it at the picnic
  basket in the HOME room (map 14), and push/pop of Scene_OmoriFile by CDP then showed it too:
  5-9 frames of the wide save menu squeezed into 4:3. Cause: Scene_Map.createDisplayObjects
  switches to 640x480, nothing draws until the map starts, and the WebView keeps showing the last
  frame stretched to the new canvas size.
- Fix: one black frame (empty PIXI.Container) right after that switch. Tested live with the same
  patch: save menu, black, room fades in; no squeezed frame. Opening the save menu (4:3 to wide)
  showed nothing wrong, left alone.

### Performance (0.5.56, 2026-12-16)
After In Stars and Time's power work. 45 s per screen, its measure.sh (copy on the Thor:
/data/local/tmp/measure.sh, run as root). Trust GPU / CPU; power is estimated while charging and
drifted about 1.2 W between the two rounds.

| Screen | Before (0.5.55) | After (0.5.56) |
|---|---|---|
| Night house, wide | 56% GPU, 52% CPU, 6.8 W | 14%, 20%, 4.6 W |
| Night house, 4:3 WORLD | 46% GPU, 53% CPU | 11%, 19% |
| VAST FOREST, 4:3 WORLD, 1x | 12% GPU | 11% (nothing changed there) |
| VAST FOREST, 4:3 BLUR, 1x | 14% GPU | 11%, same as WORLD |
| VAST FOREST, X4 | 22% GPU, 119 draws/s | 11%, 59 draws/s, still 240 updates/s |
| Launcher | 14% CPU, 125 fps | 8% CPU |

- The 60 fps cap itself was already there (1a).
- Night map (MapPanel moodTime): redrew the whole map at 120 fps all the time. Now only while the
  shadow passes (~30 fps) or the marker trembles (~60 fps).
- Deep on the stairs (map 322) is still 37% GPU / 48% CPU, because the tremble redraws the map.
  Option if it matters: the marker on its own layer.
- 0.6.1 (player, 2026-12-18: X4 felt much slower): the ~12 ms per-tick limit below dropped game time.
  Measured on FOREST PLAYGROUND at X4: 211-225 updates/s with it, 240 without (standing and walking).
  Removed. That map draws only 40-47 frames/s at X4 (3.4 ms per update fills the main thread).
- X4 once ran at 18 draws / 144 updates a second for about 50 s (8 updates per tick), then
  recovered. Not reproduced, cause unknown. The loop now stops after ~12 ms of updates per tick
  in fast-forward, so a slow moment should lower the speed, not the frame rate (untested).

### Build and deploy
```
cd App
./gradlew.bat assembleDebug -q        # check the output for "e:" lines
adb install -r app/build/outputs/apk/debug/app-debug.apk
```
omorids.js is an app asset: a reinstall + relaunch picks it up (no separate game restart).
Builds take a while; run them in the background. Check a build really succeeded before
installing (a failed build once left the old APK to be tested by mistake).

### Device
- Displays: top `4630946441858561667`, bottom `4630946482288158084`
  (`dumpsys SurfaceFlinger --display-id`). Screenshot: `MSYS_NO_PATHCONV=1 adb shell screencap -d
  <id> -p /data/local/tmp/x.png`. Recording: `screenrecord --display-id <id>`; ffmpeg tile for
  contact sheets.
- Start: `am start -n com.omorids.companion/.MainActivity`, tap PLAY (`input -d 0 tap 1440 500`).
  If the game is suspended, MainActivity jumps straight back into it.
- Root: always `su --mount-master` (`GameSetup.suCommand`; Magisk's per-app namespace hides other
  apps' /data/data). **Never let a Magisk prompt time out** in a test: it's saved as deny forever.

### CDP (driving the game)
Debug builds enable WebView debugging: `adb forward tcp:9333
localabstract:webview_devtools_remote_<pid>` (pid from `pidof com.omorids.companion`), then
`Runtime.evaluate` (scratchpad `cdp.js -e "<expr>"`; wrap in an IIFE when declaring `const`).
JS console → logcat tag `OmoriDS-js`.
**Scene watcher** (`node tools/scene-watch.js <log>`, attaches to the running game, changes
nothing): logs every event command plus per-frame diffs of each map event (image, frame,
priority, opacity, sprite visibility, draw order), pictures, screen size and spriteset layers.
2026-12-07: EMS + cheese scene (map 149, ev56 CHEESE runs it, ev57 ems) played correctly in
widescreen; EMS switches between priority 2 (z 5, above the 96×96 cheese) and 1 (z 3, same row
order, cheese at y 18 is drawn over EMS at y 17). **"EMS disappears" bug: CAN'T REPRODUCE
(player, 2026-12-07)**: two watched runs both played correctly. If it returns, run the watcher
and check ev57's prio / frame / `bmp loading`.

### Test recipes
- **Load a save in memory:** wait for `Scene_OmoriTitleScreen`, then `DataManager.loadGame(N);
  $gamePlayer.reserveTransfer(mapId, x, y); SceneManager.goto(Scene_Map)`.
- **Test battle** (needs a loaded map first, else a null `events` crash):
  `$gameMap._interpreter.clear(); $gameMessage.clear(); $gameSwitches.setValue(41,false);
  BattleManager.setup(14,true,false); SceneManager.push(Scene_Battle)` (troop 14 = FOREST BUNNY
  + LOST SPROUT MOLE). Switch 41 off = energy bar + follow-ups shown. Press A with `adb shell input
  keyevent KEYCODE_BUTTON_A`.
- Saves: 2 = early Headspace (battles), 3 = Headspace with quests / MARI, 4 = night house.
- Map data for searches: `DataManager.loadDataFile(name, "MapNNN.KEL")`.
- Don't: push `Scene_OmoMenuOptions` straight from the map (crashes in createGoldWindow; open it
  from title or pause menu); show `XX_QUEST_TRACKER` faces like `05_MARI_OW` (hangs
  Window_Message); hop to folder map ids (wedges the game).

---

## 4. What's built

### Top screen (omorids.js, one nwcompat patch file)
Sections are labelled in the code (`// 1a.`, `// ── 3k.` …; note: "3n" is used twice, for the
encounter transition and for achievements).
- **1** Thor controller → nwcompat's VirtualGamepad (`ThorPad`: native, consumed; Start = B,
  Select = backlog, R2 = fast forward).
- **1a** Fixed-step loop: exactly 60 updates/s × speed (OMORI 1.0.8's GTP_OmoriFixes runs one
  update per display frame = ~2× on the Thor's 120 Hz screen). No render on ticks without an
  update. Suspended time doesn't count towards playtime.
- **1b** Fast forward on R2 (X1.5 / X2 / X3 / X4 from OPTIONS; tap the badge to step through).
  Forced 1× in minigames (BlackJack, PetRocks, Snake, SpaceInvader) and map QTEs.
- **1c** Sidebars (BLUR / WORLD / BLACK) + clock & battery; both hidden while the game is wide.
- **1h** Widescreen (own option WIDESCREEN: OFF / ON since 0.4.42; 0.4.41's SIDEBARS: WIDESCREEN
  is migrated to ON + BLUR). 960×540 = 2× on the 1080p screen, only where it adds something:
  battles, the night scene (0.5.2: omorids.mapMood maps, letterboxed), boot + splash logos, the title screen (0.4.43), save / load (0.5.1), and maps with one room of at least 30×17 tiles (`omorids.mapCanBeWide`, from
  `findRooms`), unless a full-screen non-layer picture is up. Everything else is a real
  640×480 with the sidebars. Non-map scenes are sized in a `SceneManager.changeScene` wrap,
  maps in `Scene_Map.createDisplayObjects` (after the transfer, before sprites exist). On a
  map a check every 10 frames rebuilds the map at the other size (`SceneManager.goto(Scene_Map)`
  with the transfer fade skipped; to 4:3 at once, back to wide after 1 s; never during a
  message or transfer). Resizing remakes nwcompat's backdrop render texture and, when shrinking,
  renders the old scene into it centre-cropped (the pause menu over a wide map keeps its
  blurred backdrop). Pictures keep 640×480 coordinates shifted to the centre; full-screen
  `LAYER_PICTURE`s are stretched. Battle windows at x 140 move to the centre; the low-HP
  overlay is stretched. Title (0.4.43): all seven looks (TITLEDATA, written on save from switches
  444–448: 0/446 White, 444 Black, 445 Red, 447/449 Player ending, 448 Sky ending) have a flat or
  tiling background, so they extend as is; the logo (x 167) moves to the middle, the A/B hints to
  the corner, and OPTIONS / DEEDS stay 640 wide in the middle (the option windows report 620
  instead of Graphics.width - 20 while a wide title is up). Verified on device: all seven looks at
  960×540, OPTIONS, DEEDS, title → save screen (4:3) → title. Night scene (0.5.2): the night homes and FEAR OF HEIGHTS are wide despite their many rooms
  (they stay dark), with 30 px black bars above and below so the view keeps the game's 480 px
  height (the night door scene keeps a sprite just below it). Fixed along the way: the camera was
  centred for the old size (performTransfer runs before createDisplayObjects), so it now moves
  by half the size change; pictures pinned to the map are drawn at map coordinates and are no
  longer shifted or stretched. Verified on device with save 4 (in memory): Sunny centred,
  bedroom centred. Boot / splash (0.5.1): GALV_AnimatedSplashScreens' scene (not global, matched by
  constructor name) centres its logos; its background is an 816×624 white picture, so a white
  fill goes behind it. Save / load (0.5.1): the SAVE_MENU_BG parallax tiles; command box and file
  list move 160 px; the list scrolls by Graphics' height, so it shows a little more. Verified on
  device: OMOCAT logo and CAUTION screen full width; save screen, scroll to file 20, prompt
  centred. **Verified on device** (save 2,
  0.4.42): title 4:3; Forest Playground wide;
  pause menu backdrop; Basil's real-world house (46) and the Old Shoe interior (98, Headspace
  Basil's house) 4:3 with no neighbouring room; battle wide; live option toggle on the map
  (no fade); config migration.
- **1d** Quit from the game's menu → `finishAndRemoveTask`. **1f** keep the last frame while a
  scene loads (`preserveDrawingBuffer`). **1g** 20 save slots.
- **1e** Our options (stored in `config.rpgsave`, `tab` field): EXTRAS tab (WIDESCREEN, SIDEBARS,
  FAST FORWARD, AUTO TEXT, RUMBLE, TOP SCREEN EXTRAS, STORY ON 2ND SCREEN, UNLOGGED QUESTS) and
  SYSTEM (CLOCK & BATTERY, DIM WHEN IDLE, ACHIEVEMENT POPUPS). Spacing per EXTRAS entry matters
  (labels at x 100 + i·spacing); help texts over ~65 characters lose their end in the help window.
- **3b2 / 3b3** Clams and battle buttons off the top screen (recorded show/hide, `visible` forced
  false; input still works). The energy bar sits at H − 56 with buttons on the 2nd screen, H − 140
  above the game's buttons otherwise, and slides up to H − 140 while the SKILL / SNACK / TOY list
  is open (0.4.40).
- **3d** Auto text (wait from the characters since the last `\!` stop). **3i** Rumble (hits,
  shakes, KO; heartbeat on the stairs).
- **3k / 3m / 3p** Battle animations sent to the app: full-screen picture animations (RELEASE
  ENERGY picture mirror, off), RELEASE ENERGY's hits (`/RELEASE ENERGY/` battle animations), foe
  attacks on friends (`Game_Battler.startAnimation`, position ≠ 3, subject is a foe).
- **3l** Story scenes: cutscene = a line from a `*cutscenes*` file in the main interpreter chain,
  scene common events (★ Stab / ★ Wake / -- Slide), video, or a full-screen scene picture
  (`scenePicture`, minus `LAYER_PICTURE` / `LOOK_PICTURE`). Long dialogue = 3+ lines (looking
  ahead with `linesAhead()`). Victory text moves to the 2nd screen.
- **3n** Encounter transition + fear pictures (`fear_*` + `dark_overlay*`, with frames and wobble).
- **3o** Night mood: "night" on `HOME (NIGHT)` maps, "stairs" + depth on FEAR OF HEIGHTS (322).
- Touch on the top screen: foes, friend boxes and follow-up bubbles are tappable (OMORI leaves
  TouchInput dead; a document `pointerdown` listener converts coordinates).

### Bottom screen (Kotlin)
Context order in `CompanionPresentation`: BACKLOG (Select) → BATTLE → STORY → DEEDS → TRAVEL →
STATUS, cross-faded with `AnimatedContent` over a `worldBackdrop()`.
- **TRAVEL** (`TravelingScreen`): tabs MAP · QUESTS · PARTY · FOES, swipe or tap.
  - MAP (`MapPanel`): sketchbook map from `isPassable`, fog of war per map in the save
    (`$gameSystem._omoridsSeen`, gated by `mapReady()`), auto-reveal at 95 % walkable seen, rooms
    split on house maps (only the current room), markers (npc / save / shop), tap for names,
    pinch zoom. Objective strip with the main quest's step. White Space = soft white static.
    Night palette + light around Sunny; stairs darken with depth, marker trembles, passing shadow.
    Faraway day card (chapter + day / sunset / night).
  - QUESTS: MARI'S ADVICE header; logged quests (tap = MARI's line on the top screen when free);
    unlogged ones optional. PARTY: menu-style cards, SNACKS and GEAR from the 2nd screen with stat
    preview. FOES: FOE FACTS! journal once the item is owned.
- **BATTLE** (`BattleScreen`): pages MATCHUPS · BATTLE · CHART. BATTLE = the game's command art as
  touch buttons, turn card (face, emotion, skills + JUICE, follow-ups), SKILL / SNACK / TOY lists,
  target picker, follow-up clouds, BACK, victory box. MATCHUPS = emotion effects in signed %,
  hits / hit by per foe, turn order. CHART = HERO's emotion chart (item 136). Overlays: RELEASE
  ENERGY hits, foe-attack cards (`HitOverlay`), encounter / fear overlay.
- **STORY**: OMORI's title logo, or the running dialogue (backlog view, newest on top).
- **DEEDS**: the selected achievement large; new-unlock card drops in over any screen.
- Setup screen (`MainActivity`): game folder found by itself, copy from DroidDeck (root), key from
  `appinfo.vdf` (root or a picked file), Steam sign-in, save backup / restore.

### Steam achievements
- nwcompat's greenworks shim only records unlocks in `www/save/nwcompat.json`. The app is its own
  Steam client (`SteamAccount.kt`, JavaSteam 1.5.0): QR sign-in, refresh token AES-GCM in Android
  Keystore, fixed LOGIN_ID 0x4F4D4453. Sync = read stats → OR in new bits → `ClientStoreUserStats2`
  → read back. Write accepted by Steam (tested on an already unlocked bit); a new real unlock is
  still unproven. Fallback without sign-in: `SteamSync.kt` hands the list to DroidDeck's copy
  (script + `<script>` line; unlocks when OMORI starts there).
- DEEDS on the title screen (4th command) from Steam's cached schema (`files/steam_achievements.json`),
  or nwcompat's own list when not signed in. Already-unlocked ids re-unlock quietly (option).
- **Busy-server retry (0.5.53, 2026-12-13):** Ayn Stars And Time showed "Steam refused the sign-in:
  ServiceUnavailable" while Steam itself was up (one login server busy). Logon answers
  ServiceUnavailable / TryAnotherCM / Busy / Timeout now mark that server BAD
  (`client.servers.tryMark(currentEndpoint, config.protocolTypes, BAD)`, API checked in the 1.5.0
  jar) and reconnect, which picks the next server; at most 2 retries (1.5 s, 3 s), then the error.
  A QR-approved login is kept for the retry (no second QR). Same patch in ISAT 0.0.21.

### Save backup / restore
OMORI has **no Steam Cloud**. `SaveBackup.kt`: back up `file<N>.rpgsave`, `global.rpgsave`,
`TITLEDATA` to a picked folder (dated subfolder); restore picks the newest, keeps a safety copy
(10 newest), refused while the game runs.

---

## 5. Game facts and gotchas

- **Engine:** RPG Maker MV on NW.js; nwcompat (MIT, vendored as `vendor/nwcompat`) shims Node /
  NW.js in a WebView. Our script is one more nwcompat patch (`stage: "onload"`). Files are
  encrypted (AES-256-CTR, key = Steam launch argument); at runtime everything is plain `$data*` /
  `$game*` globals. Images: `.rpgmvp` = 16-byte header + PNG with the first 16 bytes XOR
  `encryptionKey`. Many system images come from atlases (`$atlasData`, data/Atlas.PLUTO), which
  can differ from the loose file.
- **World:** `$gameVariables.value(22)`: 1 Headspace (also 0), 2 Faraway, 3/4 Black Space, 5 final
  battle, 6 unknown. White Space has no value of its own (map names 87 / 308 / 388).
- **Emotions:** states 6–20. Triangle HAPPY > ANGRY > SAD > HAPPY, needs an emotional *attacker*
  (YIN_OmoriFixes calcElementRate). Energy `$gameParty.stressEnergyCount` 0–10; follow-ups 3,
  RELEASE ENERGY 10. Bar hidden by switch 41 (HERO explains it in troop 545); skills explained =
  self switch [96, 3, "B"].
- **Quests:** only CE 63 "★★ MARI QUEST TRACKER" fills `_questList`, run by MARI's events (switch
  714). Main quests: `BasilHouse`, `Missing`. No quest descriptions exist in the data.
- **Bestiary:** `_defeatedEnemies` fills when a foe *appears*. Text in `Bestiary.yaml`.
- **Battle internals:** turn order = YEP BEC "dtb", sorted once all commands are in; target windows
  `_enemyWindow` (sorted by sprite x) / `_actorWindow` (status index ≠ screen order); follow-ups are
  polled with `Input.isTriggered(dir)` during the attack animation; foe hits animate on a child of
  Sprite_Enemy, friend hits on Sprite_BattleFaceAnimation (hook the battler, not the sprite).
  Animation rate `Yanfly.Param.AnimationRate` (4).
- **Pictures:** custom frames in `p._frameData.frames` / `p.customFrame()`; `createFilter` target =
  5000 + picture id − 1. Transfers load the new `$dataMap` before `$gameMap.mapId()` changes.
- **Android / Kotlin traps:** Android's ICU regex needs `\}` escaped; a parameter named
  `animation` inside `ComposeView.apply {}` resolves to `View.getAnimation`; JavaSteam's package
  must be imported as `` `in`.dragonbra``; asset names with raw `%` need lenient decoding.

---

## 6. Sources
- fifomori/android and fifomori/nwcompat (MIT): <https://github.com/fifomori/android>,
  <https://github.com/fifomori/nwcompat>; chromori (nwcompat's ancestor).
- OneLoader (MIT): <https://github.com/rphsoftware/OneLoader>; OMORI modding wiki:
  <https://omori-modding.gitbook.io/wiki>.
- PokeDaisy (companion design ideas): <https://github.com/lidor30/pokedaisy>.
- Decrypted plugins and data: local scratchpad only, never in a repo.
