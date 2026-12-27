# Omori Dual Space

[![Tests](https://github.com/jvdwijk/Omori-Dual-Space/actions/workflows/tests.yml/badge.svg)](https://github.com/jvdwijk/Omori-Dual-Space/actions/workflows/tests.yml)
[![Available on Recompa](https://recompa.app/badge-en.svg)](https://recompa.app/port/omorids/)

The OMORI port with a spoiler-safe companion: quests, map and battle info on the second screen.
Built for, and tested on, the **AYN Thor**.

<!-- GIF goes here: a short recording of both screens (put it in docs/screenshots/ and link it). -->

- **Map** with fog of war: only the rooms you've been to.
- **Quests** in MARI's style, plus Faraway Town **errands** and today's goal.
- **Battles:** emotion matchups and turn order, commands by touch.
- **Fast forward** on R2 and a **dialogue backlog** on SELECT.
- **Save backup** to a folder you pick.
- Runs inside the app, with your own copy of OMORI (Steam download built in).

| Battle | Exploring |
|:-:|:-:|
| ![A battle: the fight on the top screen, OMORI's turn with skills and the ATTACK / SKILL / SNACK / TOY buttons on the bottom screen](docs/screenshots/battle.png) | ![Exploring: the game on the top screen, the area map and MARI's hint on the bottom screen](docs/screenshots/map.png) |
| **Shopping** | **Deeds** |
| ![Shopping at the mailbox: the shop on the top screen, prices and how many of each you already have on the bottom screen](docs/screenshots/shop.png) | ![DEEDS on the title screen: Steam achievements on the top screen, the selected one large on the bottom screen](docs/screenshots/deeds.png) |

<sub>Top screen above, bottom screen below, as on the AYN Thor. The achievement grid is blurred to keep later ones unspoiled.</sub>

## What you get

### Top screen: OMORI itself
- Runs in the app itself. No PC, no streaming, no Wine.
- Selective widescreen: battles, big open maps, the title and save screens fill the screen;
  everything else stays 4:3 with sidebars (blur, world art or black) and a clock & battery.
- Steady game speed on the Thor's 120 Hz screen, fast forward on R2, auto text, rumble,
  20 save slots.
- All extras can be switched on or off in the game's own OPTIONS menu (EXTRAS tab).

### Bottom screen: the companion
- **Battles by touch:** commands, skill / snack / toy lists, targets and follow-ups.
  Emotion matchups, turn order and the emotion chart.
- **Map** with fog of war per room, markers and your current objective.
- **Quests** in MARI's style. Tap one to hear her advice on the top screen.
- **Party:** use snacks and swap gear, with a stat preview.
- **Pocket:** everything you carry. At a shop it turns into **SHOP** and shows how many of
  each item you already own.
- **Foes:** the FOE FACTS! journal.
- **Faraway Town:** errands with the game's own lines, today's goal, and a town map.
- **Backlog** of the dialogue, and a quiet screen during story scenes.

It only ever shows what your save has already seen, so it won't spoil anything.

### Steam
- Download OMORI from Steam inside the app. Sign in by scanning a QR code with the Steam app
  on your phone; your password never touches this app.
- Achievements are sent to your own Steam account, and Steam shows you as playing OMORI.
- Back up and restore your saves to a folder you pick.

## Requirements
- AYN Thor (Android 11 or newer). Other dual-screen devices are untested.
- Your own copy of OMORI (version 1.0.8, the current release). The app comes without the
  game; it plays the copy you own. Signing in to Steam is optional: it downloads the game
  for you and sends your achievements. Without it, bring the game files yourself (see
  Install).
- Root is optional. It's only needed for the advanced setup routes (copying the game from
  DroidDeck, reading the key from Steam's files).

## Install
1. Download `OmoriDualSpace-v….apk` from the latest
   [release](https://github.com/jvdwijk/Omori-Dual-Space/releases/latest) on the Thor.
2. Open it and allow your browser or file manager to install apps when Android asks.

Later versions show up on the start screen as **UPDATE TO V…**; one tap installs them.

On first start:
1. Sign in to Steam with the QR code.
2. Let the app download OMORI.
3. Press PLAY.

**Without Steam sign-in:** copy OMORI's files from a PC (`steamapps/common/OMORI`) to the
device, internal storage or SD card. On the setup screen press **CHOOSE FOLDER** and pick the
`www` folder, or the OMORI folder that holds it. The app reads the files where they are; it
doesn't move or copy them. It gets the game's key from Steam anonymously, with no account
needed. To stay fully offline, pick `Steam/appcache/appinfo.vdf` from a PC that has OMORI
installed under **ADVANCED** instead.

## Does it run well for you?

Tell other players on [Recompa](https://recompa.app/port/omorids/), the catalog of Android
ports. Install the Recompa app, open OMORI, pick **Omori Dual Space**, then tap **Report how it
runs** at the bottom of the page. No account needed. If you have Recompa, the app asks after
about 90 minutes of play; SAVES & STEAM has a REPORT HOW IT RUNS button for everyone.

Something broken? Open an issue on [GitHub](https://github.com/jvdwijk/Omori-Dual-Space/issues).

## Controls

| Button | What it does |
|---|---|
| A | Confirm, talk, advance text |
| B or START | Cancel; open and close the menu |
| R2 | Fast forward on / off (set the speed in OPTIONS → EXTRAS) |
| L2 | Zoom the map: 1×, 1.5×, 2× (menus and text stay their size) |
| SELECT | Dialogue backlog on the bottom screen |
| D-pad, X, Y, L1, R1 | As in OMORI on PC with a controller |
| Touch, top screen | Menus, dialogue, the title and save screens (OPTIONS → EXTRAS → TOUCH) |
| Touch, bottom screen | The companion: battle commands, tabs, snacks, gear |

## Building from source
You need JDK 17 and the Android SDK.

```sh
git clone --recursive https://github.com/jvdwijk/Omori-Dual-Space.git
cd Omori-Dual-Space/App
./gradlew assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

Cloned without `--recursive`? Run `git submodule update --init` to fetch `vendor/nwcompat`.

Tests for the game patches need Node 20 or newer and nothing else: `node --test test/*.test.js` from
the repo root. How the code fits together is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Troubleshooting

### Setup and the Steam download
- **"Steam was busy, trying another server…"** That's normal: the app retries by itself.
  If it ends with "Steam refused the sign-in", wait a few minutes and try again.
- **"The QR code ran out after 5 minutes."** Press SIGN IN WITH STEAM for a new code and
  scan it with the Steam app on your phone.
- **"This Steam account doesn't have OMORI."** Sign in with the account that owns the game.
- **"Not enough free space"** The download is about 1.7 GB and needs 2.0 GB on the device.
- **The download stopped.** It keeps running with a notification while the app is closed.
  If it stops anyway, open the app and press RESUME DOWNLOAD; it carries on where it was.
- **You already have OMORI's files.** Press CHOOSE FOLDER on the setup screen and pick the
  `www` folder or the OMORI folder (internal storage or SD card). A `www` folder at
  `Internal storage/OMORI/www` is found by itself. "No OMORI here" or "needs index.html +
  data/System.KEL" means the folder isn't the right one.
- **"Steam's key doesn't open this copy of OMORI."** The files are from another version
  of the game. Download it through the app instead.

### Updates
- **No update shows.** The start screen checks when you open it, at most once a minute,
  and needs internet. The newest version is always on the
  [Releases](https://github.com/jvdwijk/Omori-Dual-Space/releases) page; what changed in
  each version is in [CHANGELOG.md](CHANGELOG.md).
- **Android asks about "Install unknown apps".** Switch it on for Omori Dual Space, go
  back and tap UPDATE again.
- **"signed with a different key"** Your copy was built somewhere else. Uninstall Omori
  Dual Space and install the latest release. The game and your saves in
  `Internal storage/OMORI` stay; you only sign in to Steam again.

### Saves and Steam
- **Where are my saves?** In `Internal storage/OMORI/www/save`. The app doesn't sync them
  through Steam, so use BACK UP on SAVES & STEAM now and then.
- **Saves from a PC.** Copy the `.rpgsave` files from `www/save` in the PC game's folder
  to a folder on the Thor, then use RESTORE on SAVES & STEAM.
- **Achievements don't reach Steam.** Sign in on SAVES & STEAM. Achievements you got
  before signing in are sent then.
- **Does it need root?** No. Only the ADVANCED setup options and SEND THROUGH DROIDDECK
  use root, and only when you tap them.

## How it works
- A Kotlin / Jetpack Compose app. OMORI (RPG Maker MV on NW.js) runs in a WebView on the top
  screen; [nwcompat](https://github.com/fifomori/nwcompat) stands in for NW.js.
- Our patches in `App/app/src/main/assets/omorids/` change the game and send its state to
  the app on every tick.
- The companion is an Android `Presentation` on the second display.
- Fonts, faces, icons and window art are read at runtime from your own game folder.
  They are never shipped in the APK or stored in this repo.

## Privacy
Omori Dual Space has no server of its own. It doesn't collect analytics, track you or show
ads. It only talks to Steam and GitHub, and only for the things below.

**Steam sign-in.** You sign in by scanning a QR code with the Steam app on your phone, so
your password never goes through this app. Steam then gives the app a login token. The app
stores it encrypted with a key that stays inside your device (Android Keystore), so a copy of
the app's data is no use anywhere else. SIGN OUT deletes the token, the key and the saved achievement list.

**What goes online:**
- **Steam:** downloading your copy of OMORI, unlocking your achievements, and showing
  "In-Game: OMORI" with play time. Your Steam friends can see that status. Turn it off with
  SHOW AS PLAYING on the SAVES & STEAM screen.
- **Steam, without signing in:** if you bring your own game files, the app asks Steam for
  OMORI's key anonymously. No account details are sent.
- **Steam's image server:** the achievement icons on the DEEDS screen.
- **GitHub:** checking whether a newer release exists. Nothing about you is sent.
- **Recompa:** never contacted by the app. It only checks on the device whether the Recompa
  app is installed, and REPORT HOW IT RUNS opens it (or its website when it isn't installed).

**What stays on your device:** your saves, the save backups and your settings. The app never
uploads them.

**Permissions, and why:**
- **All files access:** your OMORI folder and saves are in shared storage.
- **Install apps:** for the in-app updater. Android asks you to confirm every update.
- **Notifications:** progress while OMORI downloads.
- **Vibrate:** rumble.
- **Internet:** Steam and GitHub.

**Root** is never needed. The app only asks for it if you press SEND THROUGH DROIDDECK
(ROOT).

## Use of AI
This app is built with [Claude Code](https://claude.com/claude-code), Anthropic's AI coding
assistant. Claude wrote most of the code. I decide what gets built and how it should look,
and I test every change on the AYN Thor while playing. Each commit that Claude worked on
says so with a `Co-Authored-By: Claude` line.

No AI-generated images are used. The game's art on screen is read from your own copy of OMORI.

## Credits
- [nwcompat](https://github.com/fifomori/nwcompat) by cafeed28 (MIT), runs the game in a WebView.
- [JavaSteam](https://github.com/Longi94/JavaSteam) (MIT), Steam sign-in, download and achievements.
- [ZXing](https://github.com/zxing/zxing) (Apache 2.0), QR codes.
- zstd-jni (BSD), XZ for Java (0BSD), Spongy Castle (MIT), Protocol Buffers (BSD), used by the
  Steam download.

## License
The code in this repository is under the [MIT License](LICENSE). That covers this app only,
not the game.

OMORI and everything in it is © OMOCAT, LLC. Omori Dual Space is a player's side project
and has no connection to OMOCAT.
