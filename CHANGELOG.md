# Changelog

What changed in each release of Omori Dual Space. New versions show up in the app on the
start screen as **UPDATE TO V…**; the APKs are on the
[Releases](https://github.com/jvdwijk/Omori-Dual-Space/releases) page.

<!--
How releases use this file (tools/release.sh):
- Write player-facing notes under "## Unreleased" as work is verified.
- To release: rename "## Unreleased" to "## [x.y.z] - YYYY-MM-DD" (x.y.z = versionName in
  App/app/build.gradle.kts), add a fresh empty "## Unreleased" above it, commit, push, then
  run tools/release.sh. The script publishes that version's section as the release notes.
- Headings inside a version use "###".
-->

## Unreleased

### Handhelds with one screen

Omori Dual Space now also works on a device without a second screen (tested on the AYN Odin 2 Portal).

- While walking, SELECT or the small arrow at the right edge slides the companion in: MAP, PARTY, POCKET and LOG. It steps aside for messages and menus.
- In battle, the game sits on the left and the companion on the right, with the same touch commands.
- On the AYN Thor nothing changes.

### New defaults

WIDESCREEN is now ON and SIDEBARS is WORLD for new installs. Options you already saved stay as they are.

## [0.7.31] - 2026-12-29

Faraway Town in widescreen, calmer buttons at X4, and a bottom screen that keeps up.

### TODAY inside HOBBEEZ

On the first day, the TODAY card on ERRANDS now also changes inside HOBBEEZ: after the scene there, and again once you've found what you came for, until you pay for it.

### TODAY at sunset

On each of the three days, the TODAY card now also follows the story into the evening, wherever a friend says where to go next. Nights and the last day stay without a goal.

### Faraway Town

- Money shows as $ instead of CLAMS: the counter, the shop, dialogue and the text after a fight.
- The streets are now widescreen.
- On the MAP tab, the ROOM button is now called AREA.

### Back to the title

The bottom screen no longer keeps showing the map after you go back to the title screen.

### Battle lists

The MORE buttons on a long SKILLS, SNACKS or TOYS list now match the other windows and sit next to BACK, so they no longer cover the list.

### Fast-forward

Holding a button repeats at the same pace at every speed. At X4, a normal press no longer counts as two.

### Launcher

On the "How does it run?" card, D-pad right now goes to PLAY.

## [0.7.22] - 2026-12-27

Use game files you already have, and a way to tell others how it runs.

### Own game files: CHOOSE FOLDER

Got OMORI's files already, for example copied from a PC? On the setup screen, CHOOSE FOLDER lets you pick the `www` folder, or the OMORI folder that holds it, on internal storage or an SD card. The app plays the files where they are: nothing is moved or copied.

### How does it run?

If you have the Recompa app, the start screen asks after about 90 minutes of play whether you'd tell other players there how Omori Dual Space runs on your device. OPEN RECOMPA opens its page; NOT NOW asks once more a day later, and that time DON'T ASK AGAIN ends it. Without Recompa you're never asked, and SAVES & STEAM has a REPORT HOW IT RUNS button for everyone. The app itself never sends anything.

### TODAY on day 3

The TODAY card on ERRANDS now also follows the story on the third day.

## [0.7.14] - 2026-12-27

Faraway Town gets its own bottom screen.

### ERRANDS in Faraway Town

A new ERRANDS tab next to MAP in Faraway Town. Each errand shows one line that changes as you go: the person's own words when they ask and when they thank you, a short hint in between. Errands are grouped as TO DO, MISSED (left until the day was over) and DONE. Nothing shows before you start an errand.

### TODAY: where the story goes next

At the top of ERRANDS, a gold TODAY card shows your current goal in the story, in your friend's own words from the scene that gave it. It changes once each story scene is over, so it never shows anything the game hasn't told you yet.

### TOWN map

- Pinch out on the room map (or tap TOWN) for a drawn map of Faraway Town: streets, the park, the plaza and the houses along them. Pinch in (or tap ROOM) to go back; the map shrinks and fades between the two.
- Places you've been are drawn in; the rest of town shows as faint dashed outlines. Houses stay dashed until you've been inside, then get their owner's name when tapped.
- Open errands get a red pin on the house of the person who asked, and today's goal gets a gold star.

### Faraway Town on the map

- The bottom-screen map looks like a printed town map in Faraway: off-white paper, grey streets, a green park, warm floors indoors. Walls are hatched only along the paths, and trees and benches are filled in, so the way through reads first.
- Roads that lead to another part of town get an arrow sign, with the place's name once you've been there.
- People show up as people, not as grey squares. Tap one for the name the game shows when they talk (SMELLY HOBO, OLD LADY), else a cleaned-up label. Pets and cats get a paw mark.
- Characters waiting off-stage on the map's edge are no longer drawn.

### Days left and sunset

- The day card shows the last days as a row of calendar boxes. Days gone by are crossed out, today is filled in, and the last box is left blank.
- At sunset the day card glows orange and the map paper turns warm.

### Fixes

- The QUESTS tab is hidden in worlds without quests, so it no longer opens on an empty list in Faraway.
- Swiping in from the left or right edge of the bottom screen switches tabs instead of going back.

## [0.6.73] - 2026-12-23

### App icon

Omori Dual Space has its own icon now: a white lightbulb on black, instead of the plain Android icon. It also works with Android's themed (single-color) icons.

### Zoom respects the game's atmosphere

The L2 zoom now also steps back to 1× during cutscenes, the night scene, OMORI alone at night and fear effects, so these moments keep the game's own framing. Big 4:3 rooms that fill the screen go back to their 4:3 box for them, then fill again afterwards. L2 does nothing meanwhile.

### Fixes

- A new install shows controller button prompts (A CONFIRM / B CANCEL) from the start, not keyboard keys. You can still switch it under OPTIONS → GENERAL → GAME INPUT TYPE.
- The download notification no longer misses updates on a fast connection.

### For developers

- The game patches are split into 20 files by topic in `App/app/src/main/assets/omorids/`, loaded in order by `index.html`. The code itself is unchanged.
- A test suite for the patches: `node --test test/*.test.js` (Node 20+, nothing to install). `tools/release.sh` runs it before every release.
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how the app fits together.

## [0.6.69] - 2026-12-23

### 4:3 rooms can fill the screen

New in EXTRAS: **4:3 ROOMS: BOX / FILL** (FILL by default, with WIDESCREEN on). Big one-room maps that used to sit in the 4:3 box now fill the screen edge to edge, at exactly 3× so the pixels stay crisp. You see a little less of the room above and below you. Small rooms, buildings with several rooms, and scenes with cutscene art or room lighting stay in the 4:3 box. In these rooms L2 goes FILL → 2× → FILL.

### Fixes

- L2 does nothing where the zoom has to stay at 1× (cutscenes, areas with lighting such as CATTAIL FIELD). It used to show the ZOOM label anyway.
- The 1.5× zoom is crisp now. Lines looked uneven before, like on the kitchen counter.
- Opening OPTIONS → LOAD from the pause menu in a 4:3 room and going back showed a black screen behind the menu. The room shows again.

## [0.6.65] - 2026-12-23

### Zoom on L2

Press **L2** while walking to zoom the map: 1×, 1.5×, 2× and back. Pixels stay crisp at every step, and text boxes and menus keep their normal size. The view follows you and never shows past the edge of the map. In cutscenes the zoom steps back to 1× by itself. Like fast forward, it starts at 1× every time you open the game.

## [0.6.64] - 2026-12-23

### Sharp pixels

New setting: **OPTIONS → EXTRAS → PIXELS** (SHARP by default).

- **SHARP:** every game pixel shows as a crisp block at exactly 2× size. Wide areas fill the screen; 4:3 rooms are a little smaller, with thin bars above and below.
- **SMOOTH:** the softer look from earlier versions. It now fits the screen exactly instead of being one pixel too wide.

The change applies right away, no restart needed. If you picked a PIXELS setting in an earlier build, the app keeps your choice.

### Steam sign-out

**SIGN OUT** (on SAVES & STEAM) now also deletes the saved achievement list, so nothing of the account stays behind. DEEDS then shows the offline list until you sign in again.

## [0.6.62] - 2026-12-22

### Touch controls

New setting: **OPTIONS → EXTRAS → TOUCH** (on by default). Tap the top screen to play the menus without a controller.

- **Menus:** tap an entry to point at it, tap it again to open it. Tap empty space to go back one step. Tap a panel that's showing (like the AUDIO settings under the AUDIO tab) to open it.
- **Dialogue:** tap to move the text on, tap a choice to pick it.
- **Title screen:** NEW GAME, CONTINUE, OPTIONS and DEEDS take taps.
- **Saves:** swipe through the save list, tap a file, tap it again to load or save.
- **Party:** tap a portrait to pick a party member (EQUIP, SKILLS, POCKET, TAG).
- **Options:** slide the AUDIO volume bars, tap a value (like FAST or WALK) to set it.
- **Battle:** tapping enemies and friends to target works as before.

Tapping the map doesn't walk, and two fingers no longer zoom the screen or open the menu.

## [0.6.49] - 2026-12-22

- New versions now show in the version line under DUAL SPACE: "UPDATE TO V… ›" in green. PLAY stays the main button.
- The start screen checks for updates again each time you come back to it, not only when the app starts.

## [0.6.46] - 2026-12-22

- The update notice on the start screen is now a small line under PLAY ("v… is out · size" with an UPDATE button), so PLAY stays the main button.

## [0.6.45] - 2026-12-22

The first release of Omori Dual Space.

**Install:** download `OmoriDualSpace-v0.6.45.apk` from the release on your AYN Thor and open it. You need your own copy of OMORI on Steam; see the [README](https://github.com/jvdwijk/Omori-Dual-Space#readme).

**From now on:** new versions show up on the start screen as **UPDATE TO V…**.
